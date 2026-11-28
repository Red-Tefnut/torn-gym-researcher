import type { Observation } from "./observations";

const STORAGE_KEY = "tornGymGainTracker_v1";
const GYMS_STORAGE_KEY = `${STORAGE_KEY}_gyms`;
const STAT_NAMES_STORAGE_KEY = `${STORAGE_KEY}_statNames`;

export interface StorageState {
  readFailed: boolean;
  writeFailed: boolean;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

export class ObservationStore {
  private readFailed = false;
  private writeFailed = false;

  constructor(private readonly onReadFailure: () => void) {}

  getState(): StorageState {
    return { readFailed: this.readFailed, writeFailed: this.writeFailed };
  }

  getData(): Observation[] {
    try {
      const value: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
      if (!Array.isArray(value)) throw new TypeError("Stored data is not an array.");
      if (value.some((row) => !isRecord(row))) {
        throw new TypeError("Stored data contains an invalid observation.");
      }

      const rows = value as Record<string, unknown>[];
      const hasLegacyRows = rows.some(
        (row) => Object.hasOwn(row, "gym") || Object.hasOwn(row, "statName")
      );
      const hasIndexedRows = rows.some(
        (row) => Object.hasOwn(row, "gymId") || Object.hasOwn(row, "statNameId")
      );
      const gyms = hasIndexedRows ? this.readStringList(GYMS_STORAGE_KEY) : [];
      const statNames = hasIndexedRows ? this.readStringList(STAT_NAMES_STORAGE_KEY) : [];
      const data = rows.map((row) => this.decodeObservation(row, gyms, statNames));

      this.readFailed = false;
      if (hasLegacyRows) this.saveData(data);
      return data;
    } catch (error) {
      this.readFailed = true;
      console.error("[Gym Tracker] Could not read or migrate saved observations:", error);
      this.onReadFailure();
      return [];
    }
  }

  saveData(data: Observation[]): void {
    if (this.readFailed) throw new Error("Refusing to overwrite unreadable saved data.");
    try {
      if (!data.length) {
        localStorage.setItem(STORAGE_KEY, "[]");
        localStorage.setItem(GYMS_STORAGE_KEY, "[]");
        localStorage.setItem(STAT_NAMES_STORAGE_KEY, "[]");
        this.writeFailed = false;
        return;
      }

      const gyms = this.readStringList(GYMS_STORAGE_KEY);
      const statNames = this.readStringList(STAT_NAMES_STORAGE_KEY);
      const gymIds = new Map(gyms.map((name, index) => [name, index]));
      const statNameIds = new Map(statNames.map((name, index) => [name, index]));
      const getId = (name: string, list: string[], ids: Map<string, number>): number => {
        if (!ids.has(name)) {
          ids.set(name, list.length);
          list.push(name);
        }
        return ids.get(name)!;
      };
      const indexedData = data.map((row) => {
        const gym = typeof row.gym === "string" ? row.gym : "";
        const statName = typeof row.statName === "string" ? row.statName : "";
        const {
          gym: _gym,
          statName: _statName,
          gymId: _gymId,
          statNameId: _statNameId,
          ...fields
        } = row;
        return {
          ...fields,
          gymId: getId(gym, gyms, gymIds),
          statNameId: getId(statName, statNames, statNameIds)
        };
      });

      localStorage.setItem(GYMS_STORAGE_KEY, JSON.stringify(gyms));
      localStorage.setItem(STAT_NAMES_STORAGE_KEY, JSON.stringify(statNames));
      localStorage.setItem(STORAGE_KEY, JSON.stringify(indexedData));
      this.writeFailed = false;
    } catch (error) {
      this.writeFailed = true;
      throw error;
    }
  }

  clearData(): void {
    this.readFailed = false;
    this.saveData([]);
  }

  private readStringList(key: string): string[] {
    const raw = localStorage.getItem(key);
    if (raw === null) return [];
    const value: unknown = JSON.parse(raw);
    if (!Array.isArray(value) || value.some((entry) => typeof entry !== "string")) {
      throw new TypeError(`Stored ${key} dictionary is invalid.`);
    }
    return value;
  }

  private decodeObservation(
    row: Record<string, unknown>,
    gyms: string[],
    statNames: string[]
  ): Observation {
    if (Object.hasOwn(row, "gym") || Object.hasOwn(row, "statName")) {
      return {
        ...row,
        gym: typeof row.gym === "string" ? row.gym : "",
        statName: typeof row.statName === "string" ? row.statName : ""
      };
    }

    const gymId = row.gymId;
    const statNameId = row.statNameId;
    if (
      !Number.isInteger(gymId) ||
      typeof gymId !== "number" ||
      gymId < 0 ||
      gymId >= gyms.length ||
      !Number.isInteger(statNameId) ||
      typeof statNameId !== "number" ||
      statNameId < 0 ||
      statNameId >= statNames.length
    ) {
      throw new TypeError("Stored observation references an invalid dictionary entry.");
    }
    const { gymId: _gymId, statNameId: _statNameId, ...fields } = row;
    return { ...fields, gym: gyms[gymId], statName: statNames[statNameId] };
  }
}
