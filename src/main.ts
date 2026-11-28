import { exportCSV } from "./export/csv";
import { ObservationStore } from "./data/storage";
import { createPanel } from "./ui/panel";
import { TrainingRecorder } from "./training/recorder";
import {
  captureAfter,
  captureBefore,
  restorePreviousTrackerLayout
} from "./torn/gym-page";

let notice = "";
let renderPanel = () => {};

const store = new ObservationStore(() => {
  notice = "Saved data could not be read or migrated; check the browser console.";
});

const recorder = new TrainingRecorder({
  captureAfter,
  getData: () => store.getData(),
  saveData: (data) => store.saveData(data),
  renderPanel: () => renderPanel(),
  setNotice: (value) => {
    notice = value;
  }
});

const panel = createPanel({
  getData: () => store.getData(),
  getStorageState: () => store.getState(),
  getNotice: () => notice,
  setNotice: (value) => {
    notice = value;
  },
  getPendingCount: () => recorder.pendingCount,
  onExport: () => {
    const data = store.getData();
    if (!exportCSV(data)) {
      notice = "There are no observations to export.";
      panel.render();
    }
  },
  onClear: () => {
    recorder.cancelPending();
    notice = "";
    try {
      store.clearData();
    } catch (error) {
      console.error("[Gym Tracker] Could not clear saved observations:", error);
      notice = "Saved observations could not be cleared; check the browser console.";
    }
    panel.render();
  }
});
renderPanel = panel.render;

document.addEventListener(
  "click",
  (event) => {
    if (!(event.target instanceof Element)) return;
    const button = event.target.closest('button[aria-label^="Train "]');
    if (button) void recorder.recordClick(captureBefore(button));
  },
  true
);

document.addEventListener(
  "input",
  (event) => {
    if (
      event.target instanceof HTMLInputElement &&
      event.target.closest("#gymroot")
    ) {
      panel.render();
    }
  },
  true
);

const controlsObserver = new MutationObserver(() => {
  const controlsExist = Boolean(document.querySelector('button[aria-label^="Train "]'));
  if (controlsExist !== panel.hasGymControls()) panel.render();
});

restorePreviousTrackerLayout(panel.element);
controlsObserver.observe(document.body, {
  childList: true,
  subtree: true,
  attributes: true,
  attributeFilter: ["aria-label"]
});

document.body.append(panel.element);
panel.render();
