import { describe, expect, it } from "vitest";
import { getAdjustedComparisons } from "../src/analysis/comparisons";
import { getNextSampleSuggestion } from "../src/analysis/suggestions";
import type { Observation } from "../src/data/observations";

function comparisonRows(gym: string, statName: string): Observation[] {
  return [
    { gym, statName, batchSize: 1, statBefore: 100, happyPercentBefore: 80, gain: 4 },
    { gym, statName, batchSize: 1, statBefore: 108, happyPercentBefore: 72, gain: 5 },
    { gym, statName, batchSize: 1, statBefore: 116, happyPercentBefore: 88, gain: 6 },
    { gym, statName, batchSize: 1, statBefore: 124, happyPercentBefore: 76, gain: 7 },
    { gym, statName, batchSize: 1, statBefore: 132, happyPercentBefore: 84, gain: 8 },
    { gym, statName, batchSize: 10, statBefore: 102, happyPercentBefore: 82, gain: 38 },
    { gym, statName, batchSize: 10, statBefore: 110, happyPercentBefore: 74, gain: 43 },
    { gym, statName, batchSize: 10, statBefore: 118, happyPercentBefore: 86, gain: 48 },
    { gym, statName, batchSize: 10, statBefore: 126, happyPercentBefore: 78, gain: 53 },
    { gym, statName, batchSize: 10, statBefore: 134, happyPercentBefore: 90, gain: 58 }
  ];
}

describe("adjusted analysis", () => {
  it("returns an adjusted estimate for overlapping single and bulk observations", () => {
    const comparisons = getAdjustedComparisons(comparisonRows("Front Line", "Strength"));
    expect(comparisons).toHaveLength(1);

    const comparison = comparisons[0];
    expect(comparison.noOverlap).not.toBe(true);
    expect(comparison.insufficientFit).not.toBe(true);
    expect(comparison.efficiencyRatio).toBeGreaterThan(0);
    expect(comparison.intervalLow).toBeTypeOf("number");
    expect(comparison.intervalHigh).toBeTypeOf("number");
  });

  it("withholds a comparison when stat ranges do not overlap", () => {
    const rows = comparisonRows("Front Line", "Strength");
    const comparisons = getAdjustedComparisons([
      ...rows.map((row) => row.batchSize === 1
        ? { ...row, statBefore: row.statBefore! * 10 }
        : row)
    ]);
    expect(comparisons[0].noOverlap).toBe(true);
  });
});

describe("next-sample suggestions", () => {
  it("starts missing gym/stat data with a single-train baseline", () => {
    const suggestion = getNextSampleSuggestion([], "Front Line", 80, [{
      statName: "Strength",
      statBefore: 100,
      batchSize: 1,
      maxBatchSize: 25,
      available: true
    }]);

    expect(suggestion.available).toBe(true);
    expect(suggestion.statName).toBe("Strength");
    expect(suggestion.batchSize).toBe(1);
  });

  it("excludes locked stats and recommends unseen batches", () => {
    const suggestion = getNextSampleSuggestion([{
      gym: "Front Line",
      statName: "Defense",
      batchSize: 1,
      statBefore: 100,
      happyPercentBefore: 80,
      gain: 4
    }, {
      gym: "Front Line",
      statName: "Defense",
      batchSize: 2,
      statBefore: 110,
      happyPercentBefore: 75,
      gain: 8
    }], "Front Line", 80, [{
      statName: "Defense",
      statBefore: 120,
      batchSize: 2,
      maxBatchSize: 25,
      available: true
    }, {
      statName: "Locked Stat",
      statBefore: 200,
      batchSize: 1,
      maxBatchSize: 25,
      available: false
    }]);

    expect(suggestion.statName).toBe("Defense");
    expect(suggestion.followUp?.batchSize).toBe(3);
  });
});
