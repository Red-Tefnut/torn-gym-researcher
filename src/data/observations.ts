export interface Observation {
  timestamp?: string;
  gym: string;
  statName: string;
  batchSize?: number | null;
  statBefore?: number | null;
  happyBefore?: number | null;
  happyMaxBefore?: number | null;
  happyPercentBefore?: number | null;
  energyBefore?: number | null;
  energyMaxBefore?: number | null;
  statAfter?: number | null;
  gain?: number | null;
  gainPerTrain?: number | null;
  energyAfter?: number | null;
  energyMaxAfter?: number | null;
  energyConsumed?: number | null;
  energyPerTrain?: number | null;
  gainPerEnergy?: number | null;
  happyAfter?: number | null;
  happyMaxAfter?: number | null;
  happyPercentAfter?: number | null;
  recordedAt?: string;
  [key: string]: unknown;
}

export interface ObservationValues {
  gym: string;
  statName: string;
  batchSize: number | null;
  statBefore: number | null;
  happyRaw: number | null;
  happyPercent: number | null;
  energyBefore: number | null;
  gainPerTrain: number | null;
}

export interface TrainingBefore {
  timestamp: string;
  gym: string;
  statName: string;
  batchSize: number | null;
  statBefore: number | null;
  happyBefore: number | null;
  happyMaxBefore: number | null;
  happyPercentBefore: number | null;
  energyBefore: number | null;
  energyMaxBefore: number | null;
}

export interface BarValue {
  current: number | null;
  maximum: number | null;
}

export interface TrainingAfter {
  statAfter: number | null;
  happyAfter: BarValue | null;
  energyAfter: BarValue | null;
}

export function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

export function getPercentage(
  value: number | null | undefined,
  maximum: number | null | undefined
): number | null {
  return value !== null && value !== undefined &&
    maximum !== null && maximum !== undefined && maximum > 0
    ? (value / maximum) * 100
    : null;
}

export function getObservationValues(row: Observation): ObservationValues {
  const happyPercent = isFiniteNumber(row.happyPercentBefore)
    ? row.happyPercentBefore
    : getPercentage(row.happyBefore, row.happyMaxBefore);
  const gainPerTrain = isFiniteNumber(row.gainPerTrain)
    ? row.gainPerTrain
    : isFiniteNumber(row.gain) && isFiniteNumber(row.batchSize) && row.batchSize > 0
      ? row.gain / row.batchSize
      : null;

  return {
    gym: row.gym,
    statName: row.statName,
    batchSize: row.batchSize ?? null,
    statBefore: row.statBefore ?? null,
    happyRaw: row.happyBefore ?? null,
    happyPercent,
    energyBefore: row.energyBefore ?? null,
    gainPerTrain
  };
}
