# Torn Gym Gain Tracker

A browser userscript for recording and exploring your training results on
[Torn's Gym page](https://www.torn.com/gym.php). It helps you compare observed
stat gains across gyms, stats, and train batch sizes.

The tracker observes your normal training clicks. It does not click buttons,
change training settings, or otherwise automate gameplay.

## Features

- Records stat, gym, and batch size alongside pre- and post-training happiness
  and energy values.
- Calculates gain per train, energy per train, and gain per energy.
- Suggests useful next samples based on your own recorded observations.
- Shows gain per train over time and batch-size efficiency charts, with shared
  gym and stat filters.
- Compares bulk training with one-train observations using adjusted estimates,
  confidence intervals, overlap checks, and model-fit safeguards.
- Shows recent observations and exports data to CSV.
- Keeps the tracker in a collapsible panel on the Gym page.

## Install

You need a browser userscript manager, such as Tampermonkey or Violentmonkey.

### Build and install locally

1. Clone or download this repository.
2. From the project directory, build the userscript:

   ```sh
   npm ci
   npm run build
   ```

3. In your userscript manager, create a new userscript and paste in the contents
   of `dist/gymTracker.user.js`.
4. Save the script, then open Torn's Gym page.

The build output includes userscript metadata for `https://www.torn.com/gym.php*`.
To produce an optional minified bundle, run `npm run build-minify`; it writes
`dist/gymTracker.user.min.js`.

## Use

Open the Gym page while the userscript is enabled. The tracker panel appears on
the page and shows its recording status. Train as usual; after a settled stat
change, the observation is saved and the panel updates.

Use the panel to:

- Review the next-sample suggestion and its rationale.
- Filter both dashboard charts by gym and stat.
- Expand adjusted comparison cards to inspect estimates and diagnostics.
- Export observations with **Export CSV**.
- Remove saved observations with **Clear data**.

The comparison charts may withhold estimates when the samples do not overlap or
the model cannot be fit reliably. These are observational estimates, not
guarantees of future results or evidence that a particular training choice
caused a gain. The starting-energy diagnostic is an association, not a causal
effect.

## Data and privacy

Observations are stored in this browser's local storage on Torn. They are not
sent to a project server. Exporting creates a CSV download on your device.
Clearing data removes the tracker's saved observations from the browser.

Local browser data is not a substitute for a backup. Clearing browser data or
using a different browser or device may make these observations unavailable.

## Development

The project uses TypeScript and esbuild. Source files are in `src/`.

```sh
npm ci
npm test
npm run build
```

`npm test` runs the focused Vitest suite. `npm run build` performs strict
TypeScript checking and bundles the userscript.

## Project layout

- `src/training/` — training click recording
- `src/data/` — observation types and local storage
- `src/analysis/` — adjusted comparisons and sample suggestions
- `src/ui/` — tracker panel and dashboard
- `src/export/` — CSV export
- `src/torn/` — Torn Gym page parsing and integration
- `tests/` — focused unit tests
