import { describe, expect, it } from "vitest";
import {
  getObservationValues,
  getPercentage,
  isFiniteNumber
} from "../src/data/observations";

describe("observation normalization", () => {
  it("derives percentages and legacy gain-per-train values", () => {
    expect(getPercentage(75, 100)).toBe(75);
    expect(getPercentage(75, 0)).toBeNull();

    const values = getObservationValues({
      gym: "Front Line",
      statName: "Strength",
      batchSize: 5,
      gain: 25,
      happyBefore: 80,
      happyMaxBefore: 100
    });

    expect(values.gainPerTrain).toBe(5);
    expect(values.happyPercent).toBe(80);
  });

  it("prefers explicit gain-per-train and rejects invalid finite values", () => {
    expect(getObservationValues({
      gym: "Front Line",
      statName: "Strength",
      batchSize: 5,
      gain: 25,
      gainPerTrain: 4.5
    }).gainPerTrain).toBe(4.5);
    expect(isFiniteNumber(Infinity)).toBe(false);
  });
});
