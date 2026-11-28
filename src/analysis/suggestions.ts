import { getObservationValues, isFiniteNumber, type Observation } from "../data/observations";

export interface CurrentStatRow {
  statName: string;
  statBefore: number | null;
  batchSize: number | null;
  maxBatchSize?: number | null;
  available?: boolean;
}

interface SampleValues {
  happyRaw: number | null;
  energyBefore: number | null;
  gainPerTrain: number | null;
  gym: string;
  statName: string;
  batchSize: number;
  statBefore: number;
  happyPercent: number;
}

interface Suggestion {
  statName: string;
  statBefore: number;
  batchSize: number | null;
  explanation: string;
  nearbySummary: string;
  score: number;
}

export interface NextSampleSuggestion {
  statName: string | null;
  statBefore: number | null;
  batchSize: number | null;
  followUp: { batchSize: number } | null;
  happiness: number | null;
  explanation: string;
  nearbySummary: string;
  available: boolean;
}

function isSampleValues(
  row: ReturnType<typeof getObservationValues>
): row is SampleValues {
  return row.gym.length > 0 &&
    row.statName.length > 0 &&
    isFiniteNumber(row.batchSize) &&
    row.batchSize > 0 &&
    isFiniteNumber(row.statBefore) &&
    isFiniteNumber(row.happyPercent);
}

export function getNextSampleSuggestion(
  data: Observation[],
  gym: string,
  happyPercent: number | null,
  currentRows: CurrentStatRow[]
): NextSampleSuggestion {
  if (!gym) {
    return {
      statName: null,
      statBefore: null,
      batchSize: null,
      followUp: null,
      happiness: happyPercent,
      explanation: "Select a gym to get a useful-sample suggestion.",
      nearbySummary: "",
      available: false
    };
  }
  if (!isFiniteNumber(happyPercent)) {
    return {
      statName: null,
      statBefore: null,
      batchSize: null,
      followUp: null,
      happiness: null,
      explanation: "Current happiness is unavailable; no suggestion yet.",
      nearbySummary: "",
      available: false
    };
  }

  const observations = data
    .map(getObservationValues)
    .filter(isSampleValues)
    .filter((row) => row.gym === gym);
  const suggestions: Suggestion[] = [];

  for (const row of currentRows) {
    const { statName, statBefore, batchSize: selectedBatchSize } = row;
    if (
      row.available === false ||
      statName === "Unknown" ||
      !isFiniteNumber(statBefore)
    ) continue;

    const samples = observations.filter((sample) => sample.statName === statName);
    const batchSizes = [...new Set(samples.map((sample) => sample.batchSize))]
      .sort((a, b) => a - b);
    const counts = new Map(
      batchSizes.map((size) => [
        size,
        samples.filter((sample) => sample.batchSize === size).length
      ])
    );
    let batchSize: number | null;
    let explanation: string;
    let score: number;
    let nearbySummary = "";

    if (!samples.length) {
      batchSize = 1;
      explanation = "No prior samples exist for this gym/stat; a single train starts a baseline.";
      score = 600;
    } else if (!counts.has(1)) {
      batchSize = 1;
      explanation = "This gym/stat has no single-train baseline yet.";
      score = 500;
    } else {
      const bulkSizes = batchSizes.filter((size) => size > 1);
      if (!bulkSizes.length) {
        batchSize = isFiniteNumber(selectedBatchSize) && selectedBatchSize > 1
          ? selectedBatchSize
          : null;
        explanation = "Single-train samples exist, but no bulk samples do.";
        score = 400;
      } else {
        const statMean = samples.reduce((sum, sample) => sum + sample.statBefore, 0) / samples.length;
        const happyMean = samples.reduce((sum, sample) => sum + sample.happyPercent, 0) / samples.length;
        const statScale = Math.sqrt(
          samples.reduce((sum, sample) => sum + (sample.statBefore - statMean) ** 2, 0) /
            samples.length
        ) || Math.max(Math.abs(statBefore) * 0.01, 1);
        const happyScale = Math.sqrt(
          samples.reduce((sum, sample) => sum + (sample.happyPercent - happyMean) ** 2, 0) /
            samples.length
        ) || 5;
        const weightedCounts = new Map(batchSizes.map((size) => [size, 0]));
        const distances = samples.map((sample) => ({
          sample,
          squared:
            ((sample.statBefore - statBefore) / statScale) ** 2 +
            ((sample.happyPercent - happyPercent) / happyScale) ** 2
        }));
        const nearestDistance = Math.min(...distances.map((item) => item.squared));
        for (const { sample, squared } of distances) {
          weightedCounts.set(
            sample.batchSize,
            (weightedCounts.get(sample.batchSize) ?? 0) +
              Math.exp(-0.5 * (squared - nearestDistance))
          );
        }
        batchSize = [...batchSizes].sort((left, right) =>
          (weightedCounts.get(left) ?? 0) - (weightedCounts.get(right) ?? 0) ||
          (counts.get(left) ?? 0) - (counts.get(right) ?? 0) ||
          Number(right === selectedBatchSize) - Number(left === selectedBatchSize)
        )[0];
        const highestWeightedCount = Math.max(...weightedCounts.values());
        const lowestWeightedCount = weightedCounts.get(batchSize) ?? 0;
        const selectedCount = counts.get(batchSize) ?? 0;
        score = 100 + (highestWeightedCount - lowestWeightedCount) * 20 +
          1 / (1 + selectedCount);
        explanation =
          `This batch size has the lowest distance-weighted support (${lowestWeightedCount.toFixed(2)}).`;
        nearbySummary = `Weighted support (all prior samples): ${batchSizes
          .map((size) =>
            `${size} train${size === 1 ? "" : "s"}: ${(weightedCounts.get(size) ?? 0).toFixed(2)}`
          )
          .join(", ")}.`;
      }
    }

    suggestions.push({
      statName,
      statBefore,
      batchSize,
      explanation,
      nearbySummary,
      score
    });
  }

  const suggestion = suggestions.sort((left, right) => right.score - left.score)[0];
  if (!suggestion) {
    return {
      statName: null,
      statBefore: null,
      batchSize: null,
      followUp: null,
      happiness: happyPercent,
      explanation: "No trainable gym stats were detected; no suggestion yet.",
      nearbySummary: "",
      available: false
    };
  }

  const suggestedRow = currentRows.find((row) => row.statName === suggestion.statName);
  const observedBatchSizes = new Set(
    observations
      .filter((sample) => sample.statName === suggestion.statName)
      .map((sample) => sample.batchSize)
  );
  let followUpBatchSize = Math.max(1, Math.floor(suggestion.batchSize ?? 1)) + 1;
  while (observedBatchSizes.has(followUpBatchSize)) followUpBatchSize++;
  const followUp = isFiniteNumber(suggestedRow?.maxBatchSize) &&
      followUpBatchSize > suggestedRow.maxBatchSize
    ? null
    : { batchSize: followUpBatchSize };

  return {
    statName: suggestion.statName,
    statBefore: suggestion.statBefore,
    batchSize: suggestion.batchSize,
    followUp,
    happiness: happyPercent,
    explanation: suggestion.explanation,
    nearbySummary: suggestion.nearbySummary,
    available: true
  };
}
