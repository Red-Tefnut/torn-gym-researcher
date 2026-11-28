import { afterEach, describe, expect, it, vi } from "vitest";
import { TrainingRecorder } from "../src/training/recorder";
import type { Observation } from "../src/data/observations";

describe("training recorder", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("saves a settled training result and derived values", async () => {
    vi.useFakeTimers();

    let data: Observation[] = [];
    const saveData = vi.fn((nextData: Observation[]) => {
      data = nextData;
    });
    const recorder = new TrainingRecorder({
      captureAfter: () => ({
        statAfter: 110,
        happyAfter: { current: 80, maximum: 100 },
        energyAfter: { current: 90, maximum: 100 }
      }),
      getData: () => data,
      saveData,
      renderPanel: vi.fn(),
      setNotice: vi.fn()
    });

    const recording = recorder.recordClick({
      timestamp: "2026-01-01T00:00:00.000Z",
      gym: "Front Line",
      statName: "Strength",
      batchSize: 5,
      statBefore: 100,
      happyBefore: 80,
      happyMaxBefore: 100,
      happyPercentBefore: 80,
      energyBefore: 100,
      energyMaxBefore: 100
    });

    await vi.runAllTimersAsync();
    await recording;

    expect(saveData).toHaveBeenCalledOnce();
    expect(data[0]).toEqual(expect.objectContaining({
      gym: "Front Line",
      statName: "Strength",
      batchSize: 5,
      gain: 10,
      gainPerTrain: 2,
      energyConsumed: 10,
      energyPerTrain: 2,
      gainPerEnergy: 1
    }));
  });
});
