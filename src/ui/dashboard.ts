import { getObservationValues } from "../data/observations";
import type { Observation } from "../data/observations";
import {
  getAdjustedComparisons,
  type AdjustedComparison
} from "../analysis/comparisons";

interface TimelinePoint {
  timestamp: number;
  gainPerTrain: number;
  gym: string;
  statName: string;
  batchSize: number;
}

let selectedGym = "All gyms";
let selectedStat = "All stats";

function createSvgElement<K extends keyof SVGElementTagNameMap>(
  name: K
): SVGElementTagNameMap[K] {
  return document.createElementNS("http://www.w3.org/2000/svg", name);
}

function formatTimelineDate(timestamp: number): string {
  return new Date(timestamp).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric"
  });
}

function getBatchColor(batchSize: number): string {
  const hue = (batchSize * 137.508 + 210) % 360;
  return `hsl(${hue}, 75%, 70%)`;
}

function getTimelinePoints(data: Observation[]): TimelinePoint[] {
  return data.flatMap((observation) => {
    if (!observation.timestamp) return [];
    const timestamp = Date.parse(observation.timestamp);
    const values = getObservationValues(observation);
    if (
      !Number.isFinite(timestamp) ||
      !Number.isFinite(values.batchSize) ||
      values.batchSize! <= 0 ||
      !Number.isFinite(values.gainPerTrain)
    ) {
      return [];
    }
    return [{
      timestamp,
      gainPerTrain: values.gainPerTrain!,
      gym: values.gym,
      statName: values.statName,
      batchSize: values.batchSize!
    }];
  }).sort((left, right) => left.timestamp - right.timestamp);
}

function createSelect(labelText: string, values: string[], value: string): HTMLLabelElement {
  const label = document.createElement("label");
  label.style.cssText =
    "display:flex;flex-direction:column;gap:3px;color:#bbb;font-size:10px;" +
    "text-transform:uppercase;";
  label.append(document.createTextNode(labelText));

  const select = document.createElement("select");
  select.style.cssText =
    "box-sizing:border-box;width:100%;background:#2a3036;color:#fff;" +
    "border:1px solid #65717b;border-radius:4px;padding:5px;font-size:12px;";
  for (const item of values) {
    const option = document.createElement("option");
    option.value = item;
    option.textContent = item;
    option.selected = item === value;
    select.append(option);
  }
  label.append(select);
  return label;
}

function createTimelineChart(
  points: TimelinePoint[],
  dataCount: number
): HTMLElement | SVGElement {
  if (!points.length) {
    const empty = document.createElement("div");
    empty.textContent = dataCount === 0
      ? "No observations yet. Record training to see gain per train."
      : "No matching observations. Try another gym or stat.";
    empty.style.cssText =
      "min-height:64px;display:flex;align-items:center;color:#bbb;" +
      "border:1px dashed #555;border-radius:5px;padding:8px";
    return empty;
  }

  const width = 360;
  const height = 180;
  const padding = { left: 42, right: 10, top: 12, bottom: 28 };
  const plotWidth = width - padding.left - padding.right;
  const plotHeight = height - padding.top - padding.bottom;
  const gains = points.map((point) => point.gainPerTrain);
  const rawMinimum = Math.min(...gains);
  const rawMaximum = Math.max(...gains);
  const gainPadding = rawMaximum === rawMinimum
    ? Math.max(1, Math.abs(rawMaximum) * 0.1)
    : (rawMaximum - rawMinimum) * 0.1;
  const minimumGain = rawMinimum - gainPadding;
  const maximumGain = rawMaximum + gainPadding;
  const firstTimestamp = points[0].timestamp;
  const lastTimestamp = points[points.length - 1].timestamp;
  const timestampRange = lastTimestamp - firstTimestamp;

  const svg = createSvgElement("svg");
  svg.setAttribute("viewBox", `0 0 ${width} ${height}`);
  svg.setAttribute("role", "img");
  svg.setAttribute(
    "aria-label",
    `Gain per train over time with ${points.length} chartable observation${points.length === 1 ? "" : "s"}. ` +
    "Point colors indicate batch size."
  );
  svg.style.cssText = "display:block;width:100%;height:auto;";

  const gridCount = 4;
  for (let index = 0; index <= gridCount; index++) {
    const y = padding.top + plotHeight * index / gridCount;
    const gain = maximumGain - (maximumGain - minimumGain) * index / gridCount;
    const grid = createSvgElement("line");
    grid.setAttribute("x1", String(padding.left));
    grid.setAttribute("x2", String(width - padding.right));
    grid.setAttribute("y1", String(y));
    grid.setAttribute("y2", String(y));
    grid.setAttribute("stroke", "#4a5158");
    svg.append(grid);

    const label = createSvgElement("text");
    label.setAttribute("x", String(padding.left - 5));
    label.setAttribute("y", String(y + 3));
    label.setAttribute("fill", "#bbb");
    label.setAttribute("font-size", "9");
    label.setAttribute("text-anchor", "end");
    label.textContent = gain.toFixed(gain >= 10 ? 1 : 2);
    svg.append(label);
  }

  for (const [index, point] of points.entries()) {
    const x = timestampRange === 0
      ? padding.left + plotWidth / 2
      : padding.left + (point.timestamp - firstTimestamp) / timestampRange * plotWidth;
    const y = padding.top +
      (maximumGain - point.gainPerTrain) / (maximumGain - minimumGain) * plotHeight;

    if (index > 0) {
      const previous = points[index - 1];
      const previousX = timestampRange === 0
        ? padding.left + plotWidth / 2
        : padding.left +
          (previous.timestamp - firstTimestamp) / timestampRange * plotWidth;
      const previousY = padding.top +
        (maximumGain - previous.gainPerTrain) /
        (maximumGain - minimumGain) * plotHeight;
      const line = createSvgElement("line");
      line.setAttribute("x1", String(previousX));
      line.setAttribute("x2", String(x));
      line.setAttribute("y1", String(previousY));
      line.setAttribute("y2", String(y));
      line.setAttribute("stroke", "#64b5f6");
      line.setAttribute("stroke-width", "2");
      svg.append(line);
    }

    const circle = createSvgElement("circle");
    circle.setAttribute("cx", String(x));
    circle.setAttribute("cy", String(y));
    circle.setAttribute("r", "4");
    circle.setAttribute("fill", getBatchColor(point.batchSize));
    circle.setAttribute("stroke", "#202a33");
    circle.setAttribute("stroke-width", "1");
    const title = createSvgElement("title");
    title.textContent =
      `${formatTimelineDate(point.timestamp)}: ${point.gainPerTrain.toFixed(3)} gain/train · ` +
      `${point.gym} · ${point.statName} · ${point.batchSize} train${point.batchSize === 1 ? "" : "s"}`;
    circle.append(title);
    svg.append(circle);
  }

  const firstLabel = createSvgElement("text");
  firstLabel.setAttribute("x", String(padding.left));
  firstLabel.setAttribute("y", String(height - 8));
  firstLabel.setAttribute("fill", "#bbb");
  firstLabel.setAttribute("font-size", "9");
  firstLabel.textContent = formatTimelineDate(firstTimestamp);
  svg.append(firstLabel);

  if (timestampRange > 0) {
    const lastLabel = createSvgElement("text");
    lastLabel.setAttribute("x", String(width - padding.right));
    lastLabel.setAttribute("y", String(height - 8));
    lastLabel.setAttribute("fill", "#bbb");
    lastLabel.setAttribute("font-size", "9");
    lastLabel.setAttribute("text-anchor", "end");
    lastLabel.textContent = formatTimelineDate(lastTimestamp);
    svg.append(lastLabel);
  }

  const wrapper = document.createElement("div");
  wrapper.append(svg);

  const batchSizes = [...new Set(points.map((point) => point.batchSize))]
    .sort((left, right) => left - right);
  const legend = document.createElement("div");
  legend.setAttribute("aria-label", "Batch size color key");
  legend.style.cssText =
    "display:flex;flex-wrap:wrap;gap:5px 12px;color:#bbb;font-size:10px;margin-top:3px";
  for (const batchSize of batchSizes) {
    const item = document.createElement("span");
    item.style.cssText = "display:inline-flex;align-items:center;gap:5px";
    const dot = document.createElement("span");
    dot.style.cssText =
      `width:8px;height:8px;border-radius:50%;background:${getBatchColor(batchSize)}`;
    item.append(
      dot,
      document.createTextNode(`${batchSize} train${batchSize === 1 ? "" : "s"}`)
    );
    legend.append(item);
  }
  wrapper.append(legend);
  return wrapper;
}

function isCompleteDashboardComparison(
  comparison: AdjustedComparison
): comparison is AdjustedComparison & {
  efficiencyRatio: number;
  intervalLow: number;
  intervalHigh: number;
  batchEffectPercent: number;
  quality: "Limited" | "Good";
} {
  return Number.isFinite(comparison.efficiencyRatio) &&
    Number.isFinite(comparison.intervalLow) &&
    Number.isFinite(comparison.intervalHigh) &&
    Number.isFinite(comparison.batchEffectPercent) &&
    (comparison.quality === "Limited" || comparison.quality === "Good");
}

function createEfficiencyChart(
  comparisons: AdjustedComparison[]
): HTMLElement {
  if (!comparisons.length) {
    const empty = document.createElement("div");
    empty.textContent =
      "No bulk comparison is available for this gym and stat. " +
      "Collect both 1-train and bulk observations.";
    empty.style.cssText =
      "min-height:64px;display:flex;align-items:center;color:#bbb;" +
      "border:1px dashed #555;border-radius:5px;padding:8px";
    return empty;
  }

  const complete = comparisons.map((comparison) => ({
    comparison,
    first: comparison.rows[0]
  })).filter(({ comparison }) => isCompleteDashboardComparison(comparison));
  if (!complete.length) {
    const withheld = document.createElement("div");
    withheld.textContent =
      "Adjusted estimates are withheld. No overlapping ranges or sufficient model fit " +
      "was available for the selected gym and stat.";
    withheld.style.cssText =
      "min-height:64px;display:flex;align-items:center;color:#ffb74d;" +
      "border:1px dashed #66552f;border-radius:5px;padding:8px";
    return withheld;
  }

  const estimates = complete.map(({ comparison, first }) => ({
    comparison,
    first,
    label: `${first.gym} - ${comparison.batchSize} ${first.statName}`
  }));
  const width = 360;
  const height = 38 + estimates.length * 38;
  const padding = { left: 128, right: 16, top: 16, bottom: 18 };
  const plotWidth = width - padding.left - padding.right;
  const allValues = estimates.flatMap(({ comparison }) => [
    100,
    comparison.intervalLow!,
    comparison.intervalHigh!,
    comparison.efficiencyRatio! * 100
  ]);
  const rawMinimum = Math.min(...allValues);
  const rawMaximum = Math.max(...allValues);
  const rangePadding = Math.max(10, (rawMaximum - rawMinimum) * 0.12);
  const minimum = Math.max(0, rawMinimum - rangePadding);
  const maximum = rawMaximum + rangePadding;
  const toX = (value: number) =>
    padding.left + (value - minimum) / (maximum - minimum) * plotWidth;

  const svg = createSvgElement("svg");
  svg.setAttribute("viewBox", `0 0 ${width} ${height}`);
  svg.setAttribute("role", "img");
  svg.setAttribute(
    "aria-label",
    `Bulk batch efficiency comparison with ${estimates.length} valid adjusted estimate${estimates.length === 1 ? "" : "s"}`
  );
  svg.style.cssText = "display:block;width:100%;height:auto;";

  for (let index = 0; index <= 4; index++) {
    const value = minimum + (maximum - minimum) * index / 4;
    const x = toX(value);
    const grid = createSvgElement("line");
    grid.setAttribute("x1", String(x));
    grid.setAttribute("x2", String(x));
    grid.setAttribute("y1", String(padding.top));
    grid.setAttribute("y2", String(height - padding.bottom));
    grid.setAttribute("stroke", "#4a5158");
    svg.append(grid);

    const label = createSvgElement("text");
    label.setAttribute("x", String(x));
    label.setAttribute("y", String(height - 5));
    label.setAttribute("fill", "#bbb");
    label.setAttribute("font-size", "9");
    label.setAttribute("text-anchor", "middle");
    label.textContent = `${value.toFixed(0)}%`;
    svg.append(label);
  }

  const reference = createSvgElement("line");
  reference.setAttribute("x1", String(toX(100)));
  reference.setAttribute("x2", String(toX(100)));
  reference.setAttribute("y1", String(padding.top));
  reference.setAttribute("y2", String(height - padding.bottom));
  reference.setAttribute("stroke", "#81c784");
  reference.setAttribute("stroke-width", "1");
  reference.setAttribute("stroke-dasharray", "4 3");
  svg.append(reference);

  estimates.forEach(({ comparison, label }, index) => {
    const y = padding.top + 18 + index * 38;
    const lowX = toX(comparison.intervalLow!);
    const highX = toX(comparison.intervalHigh!);
    const interval = createSvgElement("line");
    interval.setAttribute("x1", String(lowX));
    interval.setAttribute("x2", String(highX));
    interval.setAttribute("y1", String(y));
    interval.setAttribute("y2", String(y));
    interval.setAttribute("stroke", comparison.quality === "Good" ? "#81c784" : "#ffb74d");
    interval.setAttribute("stroke-width", "4");
    svg.append(interval);

    const estimateX = toX(comparison.efficiencyRatio! * 100);
    const point = createSvgElement("circle");
    point.setAttribute("cx", String(estimateX));
    point.setAttribute("cy", String(y));
    point.setAttribute("r", "5");
    point.setAttribute("fill", comparison.quality === "Good" ? "#81c784" : "#ffb74d");
    point.setAttribute("stroke", "#202a33");
    point.setAttribute("stroke-width", "1");
    const title = createSvgElement("title");
    title.textContent =
      `${label}: ${(comparison.efficiencyRatio! * 100).toFixed(1)}% ` +
      `(95% CI ${comparison.intervalLow!.toFixed(1)}–${comparison.intervalHigh!.toFixed(1)}%, ` +
      `${comparison.quality})`;
    point.append(title);
    svg.append(point);

    const text = createSvgElement("text");
    text.setAttribute("x", String(padding.left - 8));
    text.setAttribute("y", String(y + 3));
    text.setAttribute("fill", "#ddd");
    text.setAttribute("font-size", "9");
    text.setAttribute("text-anchor", "end");
    text.textContent = label;
    svg.append(text);
  });

  const wrapper = document.createElement("div");
  wrapper.append(svg);

  const explanation = document.createElement("div");
  explanation.textContent =
    "Adjusted bulk gain per train compared with 1-train efficiency. " +
    "Dot to the left of 100% shows bulk gains less efficient, dot to the right shows bulk gains more efficient. " +
    "Confidence interval crossing 100% means not yet certain.";
  explanation.style.cssText =
    "color:#bbb;font-size:10px;margin-top:5px";

  const legend = document.createElement("div");
  legend.style.cssText =
    "display:flex;flex-wrap:wrap;gap:5px 12px;color:#bbb;font-size:10px;margin-top:5px";

  const referenceLegend = document.createElement("span");
  referenceLegend.style.cssText =
    "display:inline-flex;align-items:center;gap:5px";
  const referenceLine = document.createElement("span");
  referenceLine.style.cssText =
    "width:18px;border-top:2px dashed #81c784";
  referenceLegend.append(
    referenceLine,
    document.createTextNode("100% = equal gain per train")
  );

  const estimateLegend = document.createElement("span");
  estimateLegend.style.cssText =
    "display:inline-flex;align-items:center;gap:5px";
  const estimateDot = document.createElement("span");
  estimateDot.style.cssText =
    "width:8px;height:8px;border-radius:50%;background:#81c784";
  estimateLegend.append(
    estimateDot,
    document.createTextNode("circle = adjusted estimate")
  );

  const intervalLegend = document.createElement("span");
  intervalLegend.style.cssText =
    "display:inline-flex;align-items:center;gap:5px";
  const intervalLine = document.createElement("span");
  intervalLine.style.cssText =
    "width:18px;border-top:4px solid #81c784";
  intervalLegend.append(
    intervalLine,
    document.createTextNode("line = 95% confidence interval")
  );

  legend.append(referenceLegend, estimateLegend, intervalLegend);
  wrapper.append(explanation, legend);
  return wrapper;
}

export function createDashboardSection(data: Observation[]): HTMLElement {
  const section = document.createElement("section");
  section.id = "gym-tracker-dashboard";
  section.setAttribute("aria-labelledby", "gym-tracker-dashboard-heading");
  section.style.cssText =
    "border:1px solid #557892;border-radius:6px;padding:9px;margin:8px 0;" +
    "background:#202a33";

  const heading = document.createElement("div");
  heading.id = "gym-tracker-dashboard-heading";
  heading.textContent = "Data overview";
  heading.setAttribute("role", "heading");
  heading.setAttribute("aria-level", "3");
  heading.style.cssText =
    "color:#9ecbff;font-size:15px;font-weight:bold;line-height:1";

  const gyms = ["All gyms", ...[...new Set(data.map((row) => row.gym).filter(Boolean))]
    .sort((left, right) => left.localeCompare(right))];
  const stats = ["All stats", ...[...new Set(data.map((row) => row.statName).filter(Boolean))]
    .sort((left, right) => left.localeCompare(right))];
  if (!gyms.includes(selectedGym)) selectedGym = "All gyms";
  if (!stats.includes(selectedStat)) selectedStat = "All stats";

  const filters = document.createElement("div");
  filters.style.cssText =
    "display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:7px;" +
    "border-top:1px solid #495766;margin-top:8px;padding-top:7px";
  const gymLabel = createSelect("Gym", gyms, selectedGym);
  const statLabel = createSelect("Stat", stats, selectedStat);
  const gymSelect = gymLabel.querySelector("select")!;
  const statSelect = statLabel.querySelector("select")!;
  filters.append(gymLabel, statLabel);

  const timeline = document.createElement("div");
  timeline.style.cssText = "margin-top:8px";
  const timelineHeading = document.createElement("div");
  timelineHeading.textContent = "Gain per train over time";
  timelineHeading.style.cssText =
    "color:#ddd;font-size:12px;font-weight:bold;margin-bottom:6px";
  const chartContainer = document.createElement("div");
  timeline.append(timelineHeading, chartContainer);

  const efficiency = document.createElement("div");
  efficiency.style.cssText =
    "border-top:1px solid #495766;margin-top:10px;padding-top:7px";
  const efficiencyHeading = document.createElement("div");
  efficiencyHeading.textContent = "Batch-size efficiency";
  efficiencyHeading.style.cssText =
    "color:#ddd;font-size:12px;font-weight:bold;margin-bottom:6px";
  const efficiencyContainer = document.createElement("div");
  efficiency.append(efficiencyHeading, efficiencyContainer);

  const renderTimeline = () => {
    const points = getTimelinePoints(data).filter((point) =>
      (selectedGym === "All gyms" || point.gym === selectedGym) &&
      (selectedStat === "All stats" || point.statName === selectedStat)
    );
    chartContainer.replaceChildren(createTimelineChart(points, data.length));

    const comparisons = getAdjustedComparisons(data).filter((comparison) => {
      const first = comparison.rows[0];
      return first &&
        (selectedGym === "All gyms" || first.gym === selectedGym) &&
        (selectedStat === "All stats" || first.statName === selectedStat);
    });
    efficiencyContainer.replaceChildren(createEfficiencyChart(comparisons));
  };

  gymSelect.addEventListener("change", () => {
    selectedGym = gymSelect.value;
    renderTimeline();
  });
  statSelect.addEventListener("change", () => {
    selectedStat = statSelect.value;
    renderTimeline();
  });
  renderTimeline();

  section.append(heading, filters, timeline, efficiency);
  return section;
}
