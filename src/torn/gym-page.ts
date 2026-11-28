import { getPercentage } from "../data/observations";
import type { BarValue, TrainingAfter, TrainingBefore } from "../data/observations";

export function classWithPrefix(root: ParentNode, prefix: string): Element | null {
  return [...root.querySelectorAll("[class]")].find((element) =>
    [...element.classList].some((name) => name.startsWith(prefix))
  ) || null;
}

export function parseNumber(value: string): number | null {
  const text = value.trim().replace(/,/g, "");
  if (!/^\d+(?:\.\d+)?$/.test(text)) return null;
  const number = Number(text);
  return Number.isFinite(number) ? number : null;
}

function getBarValue(barPrefix: string): BarValue | null {
  const bar = [...document.querySelectorAll("[class]")].find((element) =>
    [...element.classList].some((name) => name.startsWith(barPrefix))
  );
  if (!bar) return null;

  const value = classWithPrefix(bar, "barValue");
  const match = value?.textContent?.trim().match(/^([\d,]+)\s*\/\s*([\d,]+)/);
  if (!match) return null;

  return {
    current: parseNumber(match[1]),
    maximum: parseNumber(match[2])
  };
}

export function getHappy(): BarValue | null {
  return getBarValue("happy");
}

export function getEnergy(): BarValue | null {
  return getBarValue("energy");
}

export function getStat(row: Element): number | null {
  const element = classWithPrefix(row, "propertyValue");
  return element ? parseNumber(element.textContent ?? "") : null;
}

export function getStatName(row: Element): string {
  return row.querySelector("h3")?.textContent?.trim() || "Unknown";
}

export function getRows(): Element[] {
  return [
    ...new Set(
      [...document.querySelectorAll('button[aria-label^="Train "]')]
        .map((button) => button.closest("li"))
        .filter((row): row is HTMLLIElement => row !== null)
    )
  ];
}

export function isTrainAvailable(row: Element): boolean {
  const button = row.querySelector<HTMLButtonElement>('button[aria-label^="Train "]');
  const isLocked = [...row.classList].some((name) => name.startsWith("locked"));
  return button !== null && !isLocked;
}

export function getBatchSize(row: Element): number | null {
  const input = classWithPrefix(row, "inputWrapper")?.querySelector("input");
  return input ? parseNumber(input.value) : null;
}

export function getMaxBatchSize(row: Element): number | null {
  const input = classWithPrefix(row, "inputWrapper")?.querySelector("input");
  return input ? parseNumber(input.max) : null;
}

export function getGymName(): string {
  const gymList = classWithPrefix(document, "gymList");
  const activeGym = [...(gymList?.querySelectorAll("button") || [])].find((button) =>
    [...button.classList].some((name) => name.startsWith("active"))
  );
  const label = activeGym?.getAttribute("aria-label") || "";
  return label.match(/^(.+?)\.\s*Membership cost\b/)?.[1]?.trim() || "";
}

export function captureBefore(button: Element): TrainingBefore | null {
  const row = button.closest("li");
  if (!row) return null;
  const happy = getHappy();
  const energy = getEnergy();

  return {
    timestamp: new Date().toISOString(),
    gym: getGymName(),
    statName: getStatName(row),
    batchSize: getBatchSize(row),
    statBefore: getStat(row),
    happyBefore: happy?.current ?? null,
    happyMaxBefore: happy?.maximum ?? null,
    happyPercentBefore: getPercentage(
      happy?.current ?? null,
      happy?.maximum ?? null
    ),
    energyBefore: energy?.current ?? null,
    energyMaxBefore: energy?.maximum ?? null
  };
}

export function captureAfter(statName: string): TrainingAfter | null {
  const row = getRows().find((item) => getStatName(item) === statName);
  if (!row) return null;

  return {
    statAfter: getStat(row),
    happyAfter: getHappy(),
    energyAfter: getEnergy()
  };
}

export function restorePreviousTrackerLayout(panel: HTMLElement): void {
  const previousPanel = document.getElementById("torn-gym-tracker-panel");
  if (previousPanel && previousPanel !== panel) previousPanel.remove();

  const oldLayout = document.getElementById("torn-gym-tracker-layout");
  const gymRoot = document.getElementById("gymroot");
  if (oldLayout?.parentElement && gymRoot?.parentElement === oldLayout) {
    oldLayout.parentElement.insertBefore(gymRoot, oldLayout);
    oldLayout.remove();
  }

  const contentWrapper = document.querySelector(".content-wrapper.autumn");
  if (
    contentWrapper instanceof HTMLElement &&
    contentWrapper.style.display === "flex" &&
    gymRoot?.parentElement === contentWrapper &&
    contentWrapper.parentElement
  ) {
    contentWrapper.parentElement.insertBefore(gymRoot, contentWrapper.nextSibling);
    for (const child of contentWrapper.children) {
      if (child instanceof HTMLElement && child.style.flex === "0 0 100%") {
        child.style.flex = "";
      }
    }
    for (const property of ["display", "alignItems", "flexWrap", "boxSizing"] as const) {
      contentWrapper.style[property] = "";
    }
  }

  if (gymRoot instanceof HTMLElement && gymRoot.style.flex.startsWith("1 1 0")) {
    for (const property of ["flex", "minWidth", "width", "maxWidth", "boxSizing"] as const) {
      gymRoot.style[property] = "";
    }
  }

  const gymContent = classWithPrefix(document, "gymContent___");
  const contentParent = gymContent?.parentElement;
  if (
    contentParent instanceof HTMLElement &&
    contentParent.style.display === "flex" &&
    gymContent instanceof HTMLElement &&
    gymContent.style.flex === "1 1 520px"
  ) {
    for (const property of ["display", "alignItems", "gap", "flexWrap", "width"] as const) {
      contentParent.style[property] = "";
    }
    gymContent.style.flex = "";
    gymContent.style.minWidth = "";
  }
}
