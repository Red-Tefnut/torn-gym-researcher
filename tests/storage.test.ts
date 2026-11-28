import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { ObservationStore } from "../src/data/storage";

class MemoryStorage implements Storage {
  private values = new Map<string, string>();

  get length(): number {
    return this.values.size;
  }

  clear(): void {
    this.values.clear();
  }

  getItem(key: string): string | null {
    return this.values.has(key) ? this.values.get(key)! : null;
  }

  key(index: number): string | null {
    return [...this.values.keys()][index] ?? null;
  }

  removeItem(key: string): void {
    this.values.delete(key);
  }

  setItem(key: string, value: string): void {
    this.values.set(key, value);
  }
}

describe("observation storage", () => {
  beforeEach(() => {
    Object.defineProperty(globalThis, "localStorage", {
      value: new MemoryStorage(),
      configurable: true
    });
  });

  afterEach(() => {
    Reflect.deleteProperty(globalThis, "localStorage");
  });

  it("migrates legacy rows and preserves observation fields", () => {
    localStorage.setItem("tornGymGainTracker_v1", JSON.stringify([{
      timestamp: "2026-01-01T00:00:00.000Z",
      gym: "Front Line",
      statName: "Strength",
      batchSize: 2,
      statBefore: 100,
      gain: 10,
      customField: "preserved"
    }]));

    const store = new ObservationStore(() => {
      throw new Error("Unexpected read failure");
    });

    expect(store.getData()).toEqual([expect.objectContaining({
      gym: "Front Line",
      statName: "Strength",
      gain: 10,
      customField: "preserved"
    })]);
  });

  it("writes indexed rows and decodes them on the next read", () => {
    const store = new ObservationStore(() => {});
    store.saveData([{
      gym: "Baldr's Gym",
      statName: "Speed",
      batchSize: 1,
      statBefore: 50,
      gain: 4
    }]);

    expect(store.getData()).toEqual([expect.objectContaining({
      gym: "Baldr's Gym",
      statName: "Speed",
      gain: 4
    })]);

    const stored = JSON.parse(localStorage.getItem("tornGymGainTracker_v1")!);
    expect(stored[0]).not.toHaveProperty("gym");
    expect(stored[0]).not.toHaveProperty("statName");
  });
});
