import { getAdjustedComparisons, type AdjustedComparison } from "../analysis/comparisons";
import { getNextSampleSuggestion } from "../analysis/suggestions";
import { getPercentage, isFiniteNumber, type Observation } from "../data/observations";
import type { StorageState } from "../data/storage";
import { createDashboardSection } from "./dashboard";
import {
  getBatchSize,
  getEnergy,
  getGymName,
  getHappy,
  getMaxBatchSize,
  getRows,
  getStat,
  getStatName,
  isTrainAvailable
} from "../torn/gym-page";

export interface PanelDependencies {
  getData(): Observation[];
  getStorageState(): StorageState;
  getNotice(): string;
  setNotice(notice: string): void;
  getPendingCount(): number;
  onExport(): void;
  onClear(): void;
}

function isCompleteComparison(
  comparison: AdjustedComparison
): comparison is AdjustedComparison & {
  efficiencyRatio: number;
  singleGain: number;
  bulkGain: number;
  intervalLow: number;
  intervalHigh: number;
  batchEffectPercent: number;
  adjustedSingleClick: number;
  adjustedBulkClick: number;
  quality: "Limited" | "Good";
  overlap: number;
  singleRows: NonNullable<AdjustedComparison["singleRows"]>;
} {
  return Number.isFinite(comparison.efficiencyRatio) &&
    Number.isFinite(comparison.singleGain) &&
    Number.isFinite(comparison.bulkGain) &&
    Number.isFinite(comparison.intervalLow) &&
    Number.isFinite(comparison.intervalHigh) &&
    Number.isFinite(comparison.batchEffectPercent) &&
    Number.isFinite(comparison.adjustedSingleClick) &&
    Number.isFinite(comparison.adjustedBulkClick) &&
    (comparison.quality === "Limited" || comparison.quality === "Good") &&
    Number.isFinite(comparison.overlap) &&
    Boolean(comparison.singleRows) &&
    comparison.singleGain! > 0 &&
    comparison.bulkGain! > 0;
}

function formatObservationValue(value: number | null | undefined): string {
  if (!Number.isFinite(value)) return "?";
  const absolute = Math.abs(value!);
  if (absolute >= 1000) return value!.toLocaleString(undefined, {
    maximumFractionDigits: 2
  });
  if (absolute >= 10) return value!.toFixed(2).replace(/\.?0+$/, "");
  return value!.toFixed(4).replace(/\.?0+$/, "");
}

function formatObservationPercent(value: number | null | undefined): string {
  return Number.isFinite(value) ? `${value!.toFixed(1)}%` : "?";
}

export function createPanel(dependencies: PanelDependencies): {
  element: HTMLElement;
  render(): void;
  hasGymControls(): boolean;
} {
  let isCollapsed = false;
  let hasRendered = false;
  let gymControlsAvailable = false;
  let previousCollapsedObservationCount: number | null = null;
  const panel = document.createElement("section");
  panel.id = "torn-gym-tracker-panel";
  Object.assign(panel.style, {
    position: "fixed",
    top: "100px",
    right: "max(16px, min(90px, 8vw))",
    bottom: "auto",
    zIndex: "999",
    width: "min(420px, calc(100vw - 30px))",
    maxHeight: "65vh",
    overflowY: "auto",
    scrollbarGutter: "stable",
    boxSizing: "border-box",
    background: "#1e1e1e",
    color: "#eee",
    padding: "12px",
    border: "1px solid #777",
    borderRadius: "8px",
    font: "12px/1.5 Arial, sans-serif",
    boxShadow: "0 2px 12px rgba(0,0,0,.5)"
  });

  function addButton(label: string, action: string): HTMLButtonElement {
    const button = document.createElement("button");
    button.type = "button";
    button.dataset.action = action;
    button.textContent = label;
    Object.assign(button.style, {
      background: "#444",
      color: "#fff",
      border: "1px solid #777",
      borderRadius: "4px",
      padding: "6px 9px",
      margin: "3px",
      cursor: "pointer"
    });
    return button;
  }

  function render(): void {
    const data = dependencies.getData();
    panel.replaceChildren();
    const happiness = getHappy();
    const happyPercent = getPercentage(
      happiness?.current ?? null,
      happiness?.maximum ?? null
    );
    const currentRows = getRows().map((row) => ({
      statName: getStatName(row),
      statBefore: getStat(row),
      batchSize: getBatchSize(row),
      maxBatchSize: getMaxBatchSize(row),
      available: isTrainAvailable(row)
    }));
    const suggestion = getNextSampleSuggestion(
      data,
      getGymName(),
      happyPercent,
      currentRows
    );

    const header = document.createElement("div");
    Object.assign(header.style, {
      display: "flex",
      justifyContent: "space-between",
      alignItems: "center",
      gap: "8px",
      marginBottom: "6px"
    });

    const title = document.createElement("div");
    title.textContent = "Gym Gain Tracker";
    Object.assign(title.style, {
      fontSize: "15px",
      fontWeight: "bold",
      minWidth: "0"
    });

    const status = document.createElement("div");
    const trainControlsExist = Boolean(
      document.querySelector('button[aria-label^="Train "]')
    );
    gymControlsAvailable = trainControlsExist;
    const storageState = dependencies.getStorageState();
    let readiness: { text: string; color: string };
    if (storageState.readFailed || storageState.writeFailed) {
      readiness = { text: "Storage unavailable", color: "#e57373" };
    } else if (dependencies.getPendingCount()) {
      readiness = { text: "Recording…", color: "#64b5f6" };
    } else if (!trainControlsExist) {
      readiness = { text: "Waiting for gym controls", color: "#ffcc80" };
    } else {
      readiness = { text: "Ready to record", color: "#81c784" };
    }
    status.setAttribute("role", "status");
    status.setAttribute("aria-live", "polite");
    Object.assign(status.style, {
      display: "inline-flex",
      alignItems: "center",
      gap: "5px",
      flexShrink: "0",
      color: readiness.color,
      fontSize: "11px",
      fontWeight: "bold"
    });
    const indicator = document.createElement("span");
    indicator.setAttribute("aria-hidden", "true");
    Object.assign(indicator.style, {
      width: "8px",
      height: "8px",
      borderRadius: "50%",
      background: readiness.color,
      boxShadow: `0 0 5px ${readiness.color}`
    });
    const readinessText = document.createElement("span");
    readinessText.textContent = isCollapsed && readiness.text === "Ready to record"
      ? "Ready"
      : readiness.text;
    status.append(indicator, readinessText);

    const collapseButton = addButton(isCollapsed ? "▼" : "▲", "toggle");
    Object.assign(collapseButton.style, {
      boxSizing: "border-box",
      flexShrink: "0",
      minWidth: "38px",
      width: "38px"
    });
    collapseButton.setAttribute(
      "aria-label",
      isCollapsed ? "Expand gym tracker" : "Collapse gym tracker"
    );
    collapseButton.setAttribute("aria-expanded", String(!isCollapsed));
    let collapsedCountElement: HTMLDivElement | null = null;
    let animateCollapsedCount = false;
    if (isCollapsed) {
      const sampleSummary = document.createElement("div");
      sampleSummary.setAttribute("aria-label", "Next useful sample");
      sampleSummary.title = suggestion.available
        ? `${suggestion.statName}, ${suggestion.batchSize
          ? `${suggestion.batchSize} train${suggestion.batchSize === 1 ? "" : "s"}`
          : "usual bulk size"} at ${suggestion.statBefore?.toFixed(2)} stat and ` +
          `${suggestion.happiness?.toFixed(1)}% happiness`
        : suggestion.explanation;
      const sampleIcon = document.createElement("span");
      sampleIcon.setAttribute("aria-hidden", "true");
      sampleIcon.textContent = "🖱️";
      const sampleText = document.createElement("span");
      sampleText.textContent = suggestion.available
        ? `Next: ${suggestion.batchSize
          ? `${suggestion.batchSize} ${suggestion.statName} train${suggestion.batchSize === 1 ? "" : "s"}`
          : `usual bulk ${suggestion.statName}`}`
        : suggestion.explanation;
      Object.assign(sampleSummary.style, {
        alignItems: "center",
        color: "#ddd",
        display: "flex",
        fontSize: "13px",
        gap: "6px",
        gridColumn: "1",
        gridRow: "2",
        minWidth: "0",
        overflow: "hidden",
        textOverflow: "ellipsis",
        whiteSpace: "nowrap"
      });
      Object.assign(sampleIcon.style, {
        flexShrink: "0",
        fontSize: "14px"
      });
      Object.assign(sampleText.style, {
        minWidth: "0",
        overflow: "hidden",
        textOverflow: "ellipsis",
        whiteSpace: "nowrap"
      });
      sampleSummary.append(sampleIcon, sampleText);

      const observationCount = document.createElement("div");
      observationCount.textContent = data.length.toLocaleString();
      observationCount.setAttribute(
        "aria-label",
        `${data.length} observation${data.length === 1 ? "" : "s"}`
      );
      Object.assign(observationCount.style, {
        alignSelf: "center",
        color: "#64b5f6",
        fontSize: "25px",
        fontWeight: "bold",
        justifySelf: "end",
        lineHeight: "1",
        minWidth: "2ch",
        textAlign: "center",
        textShadow: "0 0 8px rgba(100,181,246,.35)",
        whiteSpace: "nowrap"
      });
      animateCollapsedCount =
        previousCollapsedObservationCount !== null &&
        previousCollapsedObservationCount !== data.length;
      previousCollapsedObservationCount = data.length;
      collapsedCountElement = observationCount;
      Object.assign(header.style, {
        display: "grid",
        gridTemplateColumns: "minmax(0, 1fr) auto auto",
        gridTemplateRows: "auto auto",
        alignItems: "center",
        columnGap: "10px",
        rowGap: "5px",
        marginBottom: "0"
      });
      status.style.gridColumn = "2";
      status.style.gridRow = "1";
      title.style.gridColumn = "1";
      title.style.gridRow = "1";
      sampleSummary.style.gridColumn = "1";
      sampleSummary.style.gridRow = "2";
      observationCount.style.gridColumn = "2";
      observationCount.style.gridRow = "2";
      Object.assign(collapseButton.style, {
        gridColumn: "3",
        gridRow: "1 / span 2",
        alignSelf: "stretch",
        margin: "0",
        minWidth: "38px",
        width: "38px",
        padding: "6px",
        fontSize: "14px",
        lineHeight: "1"
      });
      header.append(title, status, collapseButton, sampleSummary, observationCount);
    } else {
      previousCollapsedObservationCount = null;
      header.append(title, status, collapseButton);
    }
    panel.append(header);
    if (animateCollapsedCount && collapsedCountElement) {
      requestAnimationFrame(() => {
        collapsedCountElement?.animate(
          [
            { opacity: 0.35, transform: "scale(.72) translateY(4px)" },
            { opacity: 1, transform: "scale(1.12) translateY(0)" },
            { opacity: 1, transform: "scale(1)" }
          ],
          {
            duration: 420,
            easing: "cubic-bezier(.2,.8,.2,1)"
          }
        );
      });
    }
    panel.style.width = "min(420px, calc(100vw - 30px))";
    panel.style.maxHeight = isCollapsed ? "none" : "65vh";
    panel.style.overflowY = isCollapsed ? "hidden" : "auto";
    if (isCollapsed) return;

    const count = document.createElement("div");
    count.textContent = `Recorded observations: ${data.length}`;
    count.style.marginBottom = "8px";
    panel.append(count);

    const collectionGuidance = document.createElement("div");
    collectionGuidance.textContent =
      "Batch size suggestions come from analyzing your training data. Vary batch sizes to improve data collection; " +
      "This tracker only records clicks and never changes your gameplay.";
    collectionGuidance.style.cssText =
      "border-left:3px solid #64b5f6;padding:6px 8px;margin:6px 0;color:#ddd";
    panel.append(collectionGuidance);

    const suggestionSection = document.createElement("section");
    suggestionSection.style.cssText =
      "border:1px solid #555;border-radius:5px;padding:8px;margin:8px 0";
    const suggestionHeading = document.createElement("div");
    suggestionHeading.textContent = "🖱️ Next useful sample";
    suggestionHeading.setAttribute("role", "heading");
    suggestionHeading.setAttribute("aria-level", "3");
    Object.assign(suggestionHeading.style, {
      color: "#9ecbff",
      fontSize: "15px",
      fontWeight: "bold",
      lineHeight: "1"
    });
    const suggestionCard = document.createElement("div");
    Object.assign(suggestionCard.style, {
      display: "grid",
      gridTemplateColumns: "minmax(0, 1fr) auto",
      gap: "8px",
      alignItems: "center",
      marginTop: "7px"
    });
    if (!suggestion.available) {
      const unavailable = document.createElement("div");
      unavailable.textContent = suggestion.explanation;
      unavailable.style.cssText = "margin-top:7px;color:#ffcc80";
      suggestionSection.append(suggestionHeading, unavailable);
    } else {
      const recommendation = document.createElement("div");
      const statLabel = document.createElement("div");
      statLabel.textContent = suggestion.statName ?? "Unknown stat";
      Object.assign(statLabel.style, {
        color: "#bbb",
        fontSize: "11px",
        marginBottom: "2px"
      });
      const batchLabel = document.createElement("div");
      batchLabel.textContent = suggestion.batchSize
        ? `${suggestion.batchSize} train${suggestion.batchSize === 1 ? "" : "s"}`
        : "Use your usual bulk size";
      Object.assign(batchLabel.style, {
        color: "#fff",
        fontSize: "18px",
        fontWeight: "bold",
        lineHeight: "1.2"
      });
      recommendation.append(statLabel, batchLabel);

      const metrics = document.createElement("div");
      Object.assign(metrics.style, {
        display: "flex",
        flexDirection: "column",
        gap: "4px"
      });
      const statMetric = document.createElement("div");
      statMetric.textContent = `${suggestion.statBefore?.toFixed(1) ?? "?"} stat`;
      const happyMetric = document.createElement("div");
      happyMetric.textContent = `${suggestion.happiness?.toFixed(1) ?? "?"}% happy`;
      for (const metric of [statMetric, happyMetric]) {
        Object.assign(metric.style, {
          background: "#2d3e50",
          border: "1px solid #557892",
          borderRadius: "10px",
          color: "#d9efff",
          padding: "2px 7px",
          textAlign: "center",
          whiteSpace: "nowrap"
        });
      }
      metrics.append(statMetric, happyMetric);
      suggestionCard.append(recommendation, metrics);

      const rationale = document.createElement("div");
      rationale.textContent = suggestion.explanation;
      rationale.style.cssText =
        "border-top:1px solid #495766;margin-top:8px;padding-top:7px;color:#ddd";

      const support = document.createElement("div");
      support.textContent = suggestion.nearbySummary;
      if (support.textContent) {
        support.style.cssText =
          "color:#9ecbff;font-size:11px;margin-top:4px";
      }

      const caution = document.createElement("div");
      caution.textContent =
        "Ordinary training only - do not change happiness or energy to create a sample.";
      caution.style.cssText =
        "border-left:3px solid #ffb74d;margin-top:8px;padding:4px 7px;color:#ffe0a3";

      suggestionSection.style.cssText =
        "border:1px solid #557892;border-left:4px solid #64b5f6;" +
        "border-radius:6px;padding:9px;margin:8px 0;background:#202a33";
      suggestionSection.append(
        suggestionHeading,
        suggestionCard,
        rationale,
        ...(support.textContent ? [support] : []),
        caution
      );

      if (suggestion.followUp) {
        const followUp = document.createElement("div");
        followUp.style.cssText =
          "border-top:1px solid #495766;margin-top:8px;padding-top:8px";
        const followUpHeading = document.createElement("div");
        followUpHeading.textContent = "Next unseen batch size";
        followUpHeading.style.cssText = "color:#9ecbff;font-weight:bold";
        const followUpBatch = document.createElement("div");
        followUpBatch.textContent =
          `${suggestion.followUp.batchSize} trains for ${suggestion.statName}`;
        followUpBatch.style.cssText =
          "color:#fff;font-size:15px;font-weight:bold;margin-top:2px";
        const followUpNote = document.createElement("div");
        followUpNote.textContent =
          "After the first suggestion, try this next larger size if the gym allows it; " +
          "it has not been recorded for this gym and stat.";
        followUpNote.style.cssText = "color:#ddd;font-size:11px;margin-top:3px";
        followUp.append(followUpHeading, followUpBatch, followUpNote);
        suggestionSection.append(followUp);
      }
    }
    panel.append(suggestionSection);

    panel.append(createDashboardSection(data));

    const analysis = document.createElement("section");
    analysis.style.cssText = "margin:10px 0";
    const analysisHeading = document.createElement("div");
    analysisHeading.textContent = "Adjusted training analysis";
    Object.assign(analysisHeading.style, {
      color: "#ddd",
      fontSize: "12px",
      fontWeight: "bold",
      marginBottom: "7px"
    });
    analysis.append(analysisHeading);

    // TODO: Add this text somewhere else in the UI when there is more room:
    // "Adjusted estimates use separate gym/stat models and account for starting stat, happiness %, and batch size.
    // Comparisons use shared stat and happiness ranges.
    // Checks compare raw vs. percentage happiness (leave-one-out error) and estimate the starting-energy association.
    // Energy is excluded from the primary model; the association is not causal.
    // Bulk-click happiness is only observed before and after the click. Confidence intervals are approximate."

    const comparisons = getAdjustedComparisons(data);
    if (!comparisons.length) {
      const emptyAnalysis = document.createElement("div");
      emptyAnalysis.textContent =
        "Collect 1-train and bulk clicks for the same stat and gym to compare batches.";
      analysis.append(emptyAnalysis);
    }

    for (const [comparisonIndex, comparison] of comparisons.entries()) {
      const group = comparison.rows;
      const first = group[0];
      const complete = isCompleteComparison(comparison);
      const statusColor = comparison.insufficientFit || comparison.noOverlap
        ? "#ffb74d"
        : complete
          ? comparison.quality === "Good"
            ? "#81c784"
            : "#ffb74d"
          : "#e57373";

      const result = document.createElement("details");
      result.open = comparisonIndex === 0;
      Object.assign(result.style, {
        marginBottom: "7px",
        border: `1px solid ${statusColor}`,
        borderLeft: `4px solid ${statusColor}`,
        borderRadius: "6px",
        background: "#202429",
        overflow: "hidden"
      });

      const resultSummary = document.createElement("summary");
      Object.assign(resultSummary.style, {
        display: "grid",
        gridTemplateColumns: "minmax(0, 1fr) auto",
        alignItems: "center",
        gap: "8px",
        padding: "9px",
        cursor: "pointer",
        listStyle: "none"
      });

      const identity = document.createElement("div");
      const gymLabel = document.createElement("div");
      gymLabel.textContent = first.gym;
      gymLabel.style.cssText = "color:#bbb;font-size:11px";
      const statLabel = document.createElement("div");
      statLabel.textContent =
        `${first.statName} · ${comparison.batchSize || "bulk"} vs 1 train`;
      statLabel.style.cssText =
        "color:#fff;font-size:14px;font-weight:bold;margin-top:2px";
      identity.append(gymLabel, statLabel);

      const headerMetrics = document.createElement("div");
      Object.assign(headerMetrics.style, {
        display: "flex",
        flexDirection: "column",
        alignItems: "flex-end",
        gap: "4px"
      });

      if (complete) {
        const efficiency = document.createElement("div");
        efficiency.textContent =
          `${(comparison.efficiencyRatio * 100).toFixed(1)}% efficient`;
        Object.assign(efficiency.style, {
          color: statusColor,
          fontSize: "13px",
          fontWeight: "bold"
        });
        const interval = document.createElement("div");
        interval.textContent =
          `95% CI ${comparison.intervalLow.toFixed(1)}–${comparison.intervalHigh.toFixed(1)}%`;
        interval.style.cssText = "color:#bbb;font-size:10px";
        headerMetrics.append(efficiency, interval);
      } else {
        const status = document.createElement("div");
        status.textContent = comparison.insufficientFit
          ? "Insufficient fit"
          : comparison.noOverlap
            ? "No overlap"
            : "Unavailable";
        status.style.cssText =
          `color:${statusColor};font-size:11px;font-weight:bold;text-align:right`;
        headerMetrics.append(status);
      }

      resultSummary.append(identity, headerMetrics);
      result.append(resultSummary);
      resultSummary.addEventListener("click", () => {
        requestAnimationFrame(() => {
          if (!result.open) return;
          for (const sibling of analysis.querySelectorAll("details")) {
            if (sibling !== result) (sibling as HTMLDetailsElement).open = false;
          }
          const panelRect = panel.getBoundingClientRect();
          const resultRect = result.getBoundingClientRect();
          const topInset = 8;
          const offset = resultRect.top - panelRect.top - topInset;
          if (panel.scrollHeight > panel.clientHeight && Math.abs(offset) > 2) {
            panel.scrollTo({
              top: Math.max(0, panel.scrollTop + offset),
              behavior: "smooth"
            });
          }
        });
      });

      const resultBody = document.createElement("div");
      resultBody.style.cssText =
        "border-top:1px solid #444;padding:9px";

      if (comparison.insufficientFit) {
        resultBody.textContent =
          `Not enough independent observations to fit the model (${group.length} eligible samples).`;
      } else if (comparison.noOverlap) {
        resultBody.textContent =
          `Adjusted result withheld: no overlapping starting-stat and happiness ranges ` +
          `(1-train n=${group.filter((row) => row.batchSize === 1).length}, ` +
          `${comparison.batchSize}-train n=${comparison.bulkRows.length}).`;
      } else if (!isCompleteComparison(comparison)) {
        resultBody.textContent =
          "Adjusted result unavailable because the model did not estimate positive gains and a valid interval.";
      } else {
        const signedEffect = comparison.batchEffectPercent >= 0 ? "+" : "";
        const metrics = document.createElement("div");
        Object.assign(metrics.style, {
          display: "grid",
          gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
          gap: "6px"
        });

        const metricItems = [
          ["Gain per train", `1: ${comparison.singleGain.toFixed(4)} · ${comparison.batchSize}: ${comparison.bulkGain.toFixed(4)} `],
          ["Gain per click", `1: ${comparison.adjustedSingleClick.toFixed(4)} · ${comparison.batchSize}: ${comparison.adjustedBulkClick.toFixed(4)} `],
          ["Estimated batch effect", `${signedEffect}${comparison.batchEffectPercent.toFixed(1)}%`],
          ["Efficiency interval", `${comparison.intervalLow.toFixed(1)}–${comparison.intervalHigh.toFixed(1)}%`]
        ];

        for (const [label, value] of metricItems) {
          const metric = document.createElement("div");
          metric.style.cssText =
            "background:#2a3036;border:1px solid #4a5158;border-radius:5px;padding:6px";
          const metricLabel = document.createElement("div");
          metricLabel.textContent = label;
          metricLabel.style.cssText =
            "color:#aaa;font-size:10px;text-transform:uppercase";
          const metricValue = document.createElement("div");
          metricValue.textContent = value;
          metricValue.style.cssText =
            "color:#fff;font-weight:bold;margin-top:2px";
          metric.append(metricLabel, metricValue);
          metrics.append(metric);
        }
        resultBody.append(metrics);

        const sampleQuality = document.createElement("div");
        sampleQuality.textContent =
          `Samples: 1-train n=${comparison.singleRows.length}; ` +
          `${comparison.batchSize}-train n=${comparison.bulkRows.length} · ` +
          `Data quality: ${comparison.quality} ` +
          `(overlap ${(comparison.overlap * 100).toFixed(0)}%)`;
        sampleQuality.style.cssText =
          `color:${statusColor};font-size:11px;margin-top:7px`;
        resultBody.append(sampleQuality);
      }

      if (!comparison.noOverlap && !comparison.insufficientFit) {
        const diagnostics = document.createElement("div");
        diagnostics.style.cssText =
          "border-top:1px solid #444;color:#bbb;margin-top:8px;padding-top:8px";
        if (!comparison.diagnostics) {
          diagnostics.textContent =
            "Happiness/starting-energy checks need at least 10 complete samples, including 4 per batch.";
        } else {
          const checks = comparison.diagnostics;
          const happinessCheck =
            isFiniteNumber(checks.rawHappinessRmse) &&
            isFiniteNumber(checks.percentHappinessRmse)
              ? `Happiness LOOCV RMSE (lower is better): raw ${checks.rawHappinessRmse.toFixed(4)}; ` +
                `% ${checks.percentHappinessRmse.toFixed(4)}\n`
              : "Happiness representation comparison unavailable for this sample.\n";
          const energyCheck = checks.energyEffect
            ? `Starting-energy association: ${checks.energyEffect.estimate >= 0 ? "+" : ""}` +
              `${checks.energyEffect.estimate.toFixed(5)} gain/train per +100 energy ` +
              `(95% CI ${checks.energyEffect.intervalLow.toFixed(5)}–` +
              `${checks.energyEffect.intervalHigh.toFixed(5)}); association only, not causal.\n`
            : "Starting-energy association not estimable (insufficient variation or model fit).\n";
          diagnostics.textContent =
            `Additional checks (n=${checks.sampleCount}):\n${happinessCheck}${energyCheck}`;
        }
        diagnostics.style.whiteSpace = "pre-line";
        resultBody.append(diagnostics);
      }

      result.append(resultBody);
      analysis.append(result);
    }
    panel.append(analysis);

    const actions = document.createElement("div");
    actions.append(addButton("Export CSV", "export"), addButton("Clear data", "clear"));
    panel.append(actions);

    if (dependencies.getNotice() || dependencies.getPendingCount()) {
      const notice = document.createElement("div");
      notice.textContent =
        dependencies.getNotice() || "Waiting for the training result…";
      Object.assign(notice.style, {
        margin: "7px 3px",
        color: dependencies.getNotice() ? "#ffcc80" : "#b3d9ff"
      });
      panel.append(notice);
    }

    const divider = document.createElement("hr");
    divider.style.borderColor = "#555";
    panel.append(divider);

    const heading = document.createElement("div");
    heading.textContent = "Recent observations";
    heading.style.fontWeight = "bold";
    panel.append(heading);

    const recent = data.slice(-3).reverse();
    if (!recent.length) {
      const empty = document.createElement("div");
      empty.textContent = "No observations yet.";
      panel.append(empty);
    }

    for (const row of recent) {
      const item = document.createElement("div");
      Object.assign(item.style, {
        border: "1px solid #4d4d4d",
        borderRadius: "5px",
        padding: "8px",
        margin: "6px 0",
        background: "#252525"
      });

      const header = document.createElement("div");
      header.textContent =
        `${row.gym || "Unknown gym"} · ${row.statName} · ${row.batchSize} train${row.batchSize === 1 ? "" : "s"}`;
      header.style.cssText =
        "font-weight:bold;font-size:12px;margin-bottom:7px";
      item.append(header);

      const details = document.createElement("div");
      Object.assign(details.style, {
        display: "grid",
        gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
        gap: "5px"
      });
      const energyPerTrain = Number.isFinite(row.energyPerTrain)
        ? row.energyPerTrain
        : Number.isFinite(row.energyConsumed) &&
            Number.isFinite(row.batchSize) &&
            row.batchSize! > 0
          ? row.energyConsumed! / row.batchSize!
          : null;

      function addDetail(label: string, value: string, fullWidth = false): void {
        const detail = document.createElement("div");
        if (fullWidth) detail.style.gridColumn = "1 / -1";
        const detailLabel = document.createElement("div");
        detailLabel.textContent = label;
        detailLabel.style.cssText =
          "color:#aaa;font-size:10px;text-transform:uppercase;letter-spacing:.3px";
        const detailValue = document.createElement("div");
        detailValue.textContent = value;
        detailValue.style.cssText =
          "color:#eee;font-size:12px;margin-top:1px";
        detail.append(detailLabel, detailValue);
        details.append(detail);
      }

      addDetail(
        "Stat",
        `${formatObservationValue(row.statBefore)} → ${formatObservationValue(row.statAfter)}`
      );
      addDetail(
        "Gain",
        `+${formatObservationValue(row.gain)} · ${formatObservationValue(row.gainPerTrain)}/train`
      );
      addDetail(
        "Energy",
        `${formatObservationValue(row.energyBefore)} → ${formatObservationValue(row.energyAfter)} ` +
        `· net ${formatObservationValue(row.energyConsumed)}`
      );
      addDetail(
        "Efficiency",
        `${formatObservationValue(energyPerTrain)}/train · ` +
        `${formatObservationValue(row.gainPerEnergy)}/energy`
      );
      addDetail(
        "Happiness",
        `${formatObservationValue(row.happyBefore)}/${formatObservationValue(row.happyMaxBefore)} ` +
        `(${formatObservationPercent(row.happyPercentBefore)}) → ` +
        `${formatObservationValue(row.happyAfter)}/${formatObservationValue(row.happyMaxAfter)} ` +
        `(${formatObservationPercent(row.happyPercentAfter)})`,
        true
      );

      item.append(details);
      panel.append(item);
    }

    const footer = document.createElement("div");
    footer.textContent = "Data is stored locally in this browser.";
    footer.style.cssText = "color:#aaa;margin-top:8px";
    panel.append(footer);

    if (!hasRendered) {
      panel.scrollTop = 0;
      hasRendered = true;
    }
  }

  panel.addEventListener("click", (event) => {
    if (!(event.target instanceof Element)) return;
    const action = event.target.closest("button")?.dataset.action;
    if (action === "toggle") {
      const expanding = isCollapsed;
      isCollapsed = !isCollapsed;
      render();
      if (expanding) panel.scrollTop = 0;
      return;
    }
    if (action === "export") dependencies.onExport();
    if (action === "clear" && confirm("Delete all recorded gym observations?")) {
      dependencies.onClear();
    }
  });

  return {
    element: panel,
    render,
    hasGymControls: () => gymControlsAvailable
  };
}
