import {
  getObservationValues,
  isFiniteNumber,
  type Observation,
  type ObservationValues
} from "../data/observations";

export interface AdjustedRow extends ObservationValues {
  gym: string;
  statName: string;
  batchSize: number;
  statBefore: number;
  happyPercent: number;
  gainPerTrain: number;
}

interface CompleteAdjustedRow extends AdjustedRow {
  happyRaw: number;
  energyBefore: number;
}

interface AdjustedModel {
  batchSizes: number[];
  batchColumns: Map<number, number>;
  continuousColumns: Map<ContinuousField, number>;
  continuousStats: Map<ContinuousField, { mean: number; scale: number }>;
  coefficients: number[];
  inverse: number[][];
  covariance: number[][];
  residuals: number[];
  rows: AdjustedRow[];
  featuresFor(row: FeatureRow): number[];
  columnCount: number;
  sampleCount: number;
  degreesOfFreedom: number;
}

type ContinuousField = "statBefore" | "happyRaw" | "happyPercent" | "energyBefore";
type FeatureRow = Pick<AdjustedRow, "batchSize" | "statBefore" | "happyPercent"> &
  Partial<Pick<AdjustedRow, "happyRaw" | "energyBefore">>;

export interface ModelDiagnostics {
  sampleCount: number;
  rawHappinessRmse: number | null;
  percentHappinessRmse: number | null;
  energyEffect: {
    estimate: number;
    intervalLow: number;
    intervalHigh: number;
  } | null;
}

export interface AdjustedComparison {
  rows: AdjustedRow[];
  batchSize: number;
  bulkRows: AdjustedRow[];
  singleRows?: AdjustedRow[];
  noOverlap?: boolean;
  insufficientFit?: boolean;
  singleGain?: number;
  bulkGain?: number;
  efficiencyRatio?: number;
  intervalLow?: number;
  intervalHigh?: number;
  batchEffectPercent?: number;
  adjustedSingleClick?: number;
  adjustedBulkClick?: number;
  quality?: "Limited" | "Good";
  overlap?: number;
  diagnostics?: ModelDiagnostics | null;
}

function isAdjustedRow(row: ObservationValues): row is AdjustedRow {
  return row.gym.length > 0 &&
    row.statName.length > 0 &&
    isFiniteNumber(row.batchSize) &&
    row.batchSize > 0 &&
    isFiniteNumber(row.statBefore) &&
    isFiniteNumber(row.happyPercent) &&
    isFiniteNumber(row.gainPerTrain);
}

function isCompleteAdjustedRow(row: AdjustedRow): row is CompleteAdjustedRow {
  return isFiniteNumber(row.happyRaw) && isFiniteNumber(row.energyBefore);
}

function invertMatrix(matrix: number[][]): number[][] | null {
  const size = matrix.length;
  const augmented = matrix.map((row, index) => [
    ...row,
    ...Array.from({ length: size }, (_, column) => Number(index === column))
  ]);

  for (let column = 0; column < size; column++) {
    let pivot = column;
    for (let row = column + 1; row < size; row++) {
      if (Math.abs(augmented[row][column]) > Math.abs(augmented[pivot][column])) {
        pivot = row;
      }
    }

    if (Math.abs(augmented[pivot][column]) < 1e-10) return null;
    [augmented[column], augmented[pivot]] = [augmented[pivot], augmented[column]];

    const divisor = augmented[column][column];
    augmented[column] = augmented[column].map((value) => value / divisor);
    for (let row = 0; row < size; row++) {
      if (row === column) continue;
      const factor = augmented[row][column];
      augmented[row] = augmented[row].map(
        (value, index) => value - factor * augmented[column][index]
      );
    }
  }

  return augmented.map((row) => row.slice(size));
}

function fitAdjustedModel(
  rows: AdjustedRow[],
  { happinessField = "happyPercent", includeEnergy = false }:
    { happinessField?: "happyRaw" | "happyPercent"; includeEnergy?: boolean } = {}
): AdjustedModel | null {
  const batchSizes = [...new Set(rows.map((row) => row.batchSize))].sort((a, b) => a - b);
  const continuousFields: ContinuousField[] = ["statBefore", happinessField];
  if (includeEnergy) continuousFields.push("energyBefore");
  const continuousStats = new Map<ContinuousField, { mean: number; scale: number }>();
  for (const field of continuousFields) {
    const values = rows.map((row) => row[field]);
    if (!values.every(isFiniteNumber)) return null;
    const mean = values.reduce((sum, value) => sum + value, 0) / rows.length;
    const scale = Math.sqrt(
      values.reduce((sum, value) => sum + (value - mean) ** 2, 0) / rows.length
    );
    continuousStats.set(field, { mean, scale });
  }

  let columnCount = 1;
  const continuousColumns = new Map<ContinuousField, number>();
  for (const [field, stats] of continuousStats) {
    if (stats.scale > 0) continuousColumns.set(field, columnCount++);
  }
  const batchColumns = new Map<number, number>();
  for (const batchSize of batchSizes) {
    if (batchSize === 1) continue;
    batchColumns.set(batchSize, columnCount++);
  }

  const featuresFor = (row: FeatureRow): number[] => {
    const features = Array(columnCount).fill(0) as number[];
    features[0] = 1;
    for (const [field, column] of continuousColumns) {
      const stats = continuousStats.get(field)!;
      const value = row[field];
      features[column] = isFiniteNumber(value)
        ? (value - stats.mean) / stats.scale
        : 0;
    }
    const batchColumn = batchColumns.get(row.batchSize);
    if (batchColumn !== undefined) features[batchColumn] = 1;
    return features;
  };

  const crossProducts = Array.from(
    { length: columnCount },
    () => Array(columnCount).fill(0) as number[]
  );
  const responseProducts = Array(columnCount).fill(0) as number[];
  for (const row of rows) {
    const features = featuresFor(row);
    for (let i = 0; i < columnCount; i++) {
      responseProducts[i] += features[i] * row.gainPerTrain;
      for (let j = 0; j < columnCount; j++) {
        crossProducts[i][j] += features[i] * features[j];
      }
    }
  }

  const inverse = invertMatrix(crossProducts);
  const degreesOfFreedom = rows.length - columnCount;
  if (!inverse || degreesOfFreedom <= 0) return null;

  const coefficients = inverse.map((row) =>
    row.reduce((sum, value, index) => sum + value * responseProducts[index], 0)
  );
  let residualSumSquares = 0;
  const residuals: number[] = [];
  for (const row of rows) {
    const features = featuresFor(row);
    const prediction = features.reduce(
      (sum, feature, index) => sum + feature * coefficients[index],
      0
    );
    const residual = row.gainPerTrain - prediction;
    residuals.push(residual);
    residualSumSquares += residual ** 2;
  }

  return {
    batchSizes,
    batchColumns,
    continuousColumns,
    continuousStats,
    coefficients,
    inverse,
    covariance: inverse.map((row) =>
      row.map((value) => value * residualSumSquares / degreesOfFreedom)
    ),
    residuals,
    rows,
    featuresFor,
    columnCount,
    sampleCount: rows.length,
    degreesOfFreedom
  };
}

function dot(left: number[], right: number[]): number {
  return left.reduce((sum, value, index) => sum + value * right[index], 0);
}

function quadratic(left: number[], matrix: number[][], right: number[]): number {
  return dot(left, matrix.map((row) => dot(row, right)));
}

function getRangeOverlap(
  leftRows: AdjustedRow[],
  rightRows: AdjustedRow[],
  field: "statBefore" | "happyPercent"
): { midpoint: number; fraction: number } | null {
  const leftMin = Math.min(...leftRows.map((row) => row[field]));
  const leftMax = Math.max(...leftRows.map((row) => row[field]));
  const rightMin = Math.min(...rightRows.map((row) => row[field]));
  const rightMax = Math.max(...rightRows.map((row) => row[field]));
  const minimum = Math.max(leftMin, rightMin);
  const maximum = Math.min(leftMax, rightMax);
  if (minimum > maximum) return null;

  const unionWidth = Math.max(leftMax, rightMax) - Math.min(leftMin, rightMin);
  return {
    midpoint: (minimum + maximum) / 2,
    fraction: unionWidth === 0 ? 1 : (maximum - minimum) / unionWidth
  };
}

function getTCritical95(degreesOfFreedom: number): number {
  const criticalValues = [
    0, 12.706, 4.303, 3.182, 2.776, 2.571, 2.447, 2.365, 2.306, 2.262,
    2.228, 2.201, 2.179, 2.160, 2.145, 2.131, 2.120, 2.110, 2.101, 2.093,
    2.086, 2.080, 2.074, 2.069, 2.064, 2.060, 2.056, 2.052, 2.048, 2.045,
    2.042
  ];
  return criticalValues[degreesOfFreedom] || 1.96;
}

function getCrossValidatedRmse(model: AdjustedModel): number | null {
  let squaredError = 0;
  for (let index = 0; index < model.rows.length; index++) {
    const features = model.featuresFor(model.rows[index]);
    const leverage = quadratic(features, model.inverse, features);
    const denominator = 1 - leverage;
    if (denominator <= 1e-8) return null;
    squaredError += (model.residuals[index] / denominator) ** 2;
  }
  return Math.sqrt(squaredError / model.rows.length);
}

function getModelDiagnostics(rows: AdjustedRow[]): ModelDiagnostics | null {
  const completeRows = rows.filter(isCompleteAdjustedRow);
  const batches = [...new Set(completeRows.map((row) => row.batchSize))];
  if (
    completeRows.length < 10 ||
    batches.some((batchSize) => completeRows.filter((row) => row.batchSize === batchSize).length < 4)
  ) {
    return null;
  }

  const rawHappinessModel = fitAdjustedModel(completeRows, { happinessField: "happyRaw" });
  const percentHappinessModel = fitAdjustedModel(completeRows);
  const energyModel = fitAdjustedModel(completeRows, { includeEnergy: true });
  const rawHappinessRmse = rawHappinessModel
    ? getCrossValidatedRmse(rawHappinessModel)
    : null;
  const percentHappinessRmse = percentHappinessModel
    ? getCrossValidatedRmse(percentHappinessModel)
    : null;
  const energyColumn = energyModel?.continuousColumns.get("energyBefore");
  const energyScale = energyModel?.continuousStats.get("energyBefore")?.scale;
  let energyEffect: ModelDiagnostics["energyEffect"] = null;

  if (energyModel && energyColumn !== undefined && energyScale && energyScale > 0) {
    const effectPerHundred = energyModel.coefficients[energyColumn] * 100 / energyScale;
    const standardError =
      Math.sqrt(Math.max(0, energyModel.covariance[energyColumn][energyColumn])) *
      100 / energyScale;
    const criticalValue = getTCritical95(energyModel.degreesOfFreedom);
    energyEffect = {
      estimate: effectPerHundred,
      intervalLow: effectPerHundred - criticalValue * standardError,
      intervalHigh: effectPerHundred + criticalValue * standardError
    };
  }

  return {
    sampleCount: completeRows.length,
    rawHappinessRmse,
    percentHappinessRmse,
    energyEffect
  };
}

export function getAdjustedComparisons(data: Observation[]): AdjustedComparison[] {
  const validRows = data.map(getObservationValues).filter(isAdjustedRow);
  const groups = new Map<string, AdjustedRow[]>();
  for (const row of validRows) {
    const key = JSON.stringify([row.gym, row.statName]);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(row);
  }

  const comparisons: AdjustedComparison[] = [];
  for (const rows of groups.values()) {
    const singleRows = rows.filter((row) => row.batchSize === 1);
    const bulkSizes = [...new Set(rows.map((row) => row.batchSize))]
      .filter((size) => size > 1)
      .sort((a, b) => a - b);
    if (!singleRows.length || !bulkSizes.length) continue;

    for (const batchSize of bulkSizes) {
      const bulkRows = rows.filter((row) => row.batchSize === batchSize);
      const statOverlap = getRangeOverlap(singleRows, bulkRows, "statBefore");
      const happyOverlap = getRangeOverlap(singleRows, bulkRows, "happyPercent");
      if (!statOverlap || !happyOverlap) {
        comparisons.push({ rows, batchSize, bulkRows, noOverlap: true });
        continue;
      }

      const pairRows = [...singleRows, ...bulkRows];
      const model = fitAdjustedModel(pairRows);
      if (!model) {
        comparisons.push({
          rows: pairRows,
          batchSize,
          bulkRows,
          singleRows,
          insufficientFit: true
        });
        continue;
      }

      const base = {
        batchSize,
        statBefore: statOverlap.midpoint,
        happyPercent: happyOverlap.midpoint
      };
      const singleFeatures = model.featuresFor({ ...base, batchSize: 1 });
      const bulkFeatures = model.featuresFor(base);
      const singleGain = dot(singleFeatures, model.coefficients);
      const bulkGain = dot(bulkFeatures, model.coefficients);
      const singleVariance = quadratic(singleFeatures, model.covariance, singleFeatures);
      const bulkVariance = quadratic(bulkFeatures, model.covariance, bulkFeatures);
      const covariance = quadratic(singleFeatures, model.covariance, bulkFeatures);
      const efficiencyRatio = bulkGain / singleGain;
      const ratioVariance =
        bulkVariance / singleGain ** 2 +
        bulkGain ** 2 * singleVariance / singleGain ** 4 -
        (2 * bulkGain * covariance) / singleGain ** 3;
      const standardError = Math.sqrt(Math.max(0, ratioVariance));
      const criticalValue = getTCritical95(model.degreesOfFreedom);
      const intervalLow = (efficiencyRatio - criticalValue * standardError) * 100;
      const intervalHigh = (efficiencyRatio + criticalValue * standardError) * 100;
      const overlap = Math.min(statOverlap.fraction, happyOverlap.fraction);
      const quality = singleRows.length < 10 || bulkRows.length < 10 || overlap < 0.5
        ? "Limited"
        : "Good";

      comparisons.push({
        rows: pairRows,
        batchSize,
        bulkRows,
        singleRows,
        singleGain,
        bulkGain,
        efficiencyRatio,
        intervalLow,
        intervalHigh,
        batchEffectPercent: (efficiencyRatio - 1) * 100,
        adjustedSingleClick: singleGain,
        adjustedBulkClick: bulkGain * batchSize,
        quality,
        overlap,
        diagnostics: getModelDiagnostics(pairRows)
      });
    }
  }

  return comparisons;
}
