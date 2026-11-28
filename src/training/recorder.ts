import {
  getPercentage,
  isFiniteNumber,
  type Observation,
  type TrainingAfter,
  type TrainingBefore
} from "../data/observations";

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export interface RecorderDependencies {
  captureAfter(statName: string): TrainingAfter | null;
  getData(): Observation[];
  saveData(data: Observation[]): void;
  renderPanel(): void;
  setNotice(notice: string): void;
}

export class TrainingRecorder {
  private readonly inFlight = new Set<string>();
  private runId = 0;

  constructor(private readonly dependencies: RecorderDependencies) {}

  get pendingCount(): number {
    return this.inFlight.size;
  }

  cancelPending(): void {
    this.runId++;
  }

  async recordClick(before: TrainingBefore | null): Promise<void> {
    const { renderPanel, setNotice } = this.dependencies;
    if (
      !before ||
      before.statName === "Unknown" ||
      !before.gym ||
      before.statBefore === null ||
      before.batchSize === null ||
      before.batchSize <= 0
    ) {
      setNotice(before && !before.gym
        ? "Could not identify the active gym; this train was not recorded."
        : "Could not read the stat or batch size; this train was not recorded.");
      renderPanel();
      return;
    }

    if (this.inFlight.has(before.statName)) {
      setNotice(`An observation for ${before.statName} is still in progress; this click may not be recorded.`);
      renderPanel();
      return;
    }

    this.inFlight.add(before.statName);
    renderPanel();
    const currentRun = this.runId;

    try {
      let candidate: TrainingAfter | null = null;
      let stableSamples = 0;

      for (let i = 0; i < 40; i++) {
        await sleep(250);
        const after = this.dependencies.captureAfter(before.statName);
        if (!after || after.statAfter === null || after.statAfter === before.statBefore) {
          candidate = null;
          stableSamples = 0;
          continue;
        }

        if (
          candidate?.statAfter === after.statAfter &&
          candidate?.happyAfter?.current === after.happyAfter?.current &&
          candidate?.happyAfter?.maximum === after.happyAfter?.maximum &&
          candidate?.energyAfter?.current === after.energyAfter?.current &&
          candidate?.energyAfter?.maximum === after.energyAfter?.maximum
        ) {
          stableSamples++;
        } else {
          candidate = after;
          stableSamples = 0;
        }

        if (stableSamples >= 2 && candidate) {
          if (currentRun !== this.runId) return;
          const energyConsumed =
            isFiniteNumber(before.energyBefore) &&
            isFiniteNumber(candidate.energyAfter?.current)
              ? before.energyBefore - candidate.energyAfter.current
              : null;
          const gain = candidate.statAfter! - before.statBefore!;
          const result: Observation = {
            ...before,
            statAfter: candidate.statAfter,
            gain,
            energyAfter: candidate.energyAfter?.current ?? null,
            energyMaxAfter: candidate.energyAfter?.maximum ?? null,
            energyConsumed,
            energyPerTrain:
              isFiniteNumber(energyConsumed) && before.batchSize > 0
                ? energyConsumed / before.batchSize
                : null,
            gainPerTrain: gain / before.batchSize,
            gainPerEnergy:
              isFiniteNumber(energyConsumed) && energyConsumed > 0
                ? gain / energyConsumed
                : null,
            happyAfter: candidate.happyAfter?.current ?? null,
            happyMaxAfter: candidate.happyAfter?.maximum ?? null,
            happyPercentAfter: getPercentage(
              candidate.happyAfter?.current ?? null,
              candidate.happyAfter?.maximum ?? null
            ),
            recordedAt: new Date().toISOString()
          };
          this.dependencies.saveData([...this.dependencies.getData(), result]);
          setNotice("");
          renderPanel();
          return;
        }
      }

      if (currentRun === this.runId) {
        setNotice(`No settled stat change detected for ${before.statName}; no observation was saved.`);
        console.warn("[Gym Tracker] Could not detect a settled stat change for:", before);
        renderPanel();
      }
    } catch (error) {
      console.error("[Gym Tracker] Could not save the observation:", error);
      if (currentRun === this.runId) {
        setNotice("The observation could not be saved; check the browser console.");
        renderPanel();
      }
    } finally {
      this.inFlight.delete(before.statName);
      renderPanel();
    }
  }
}
