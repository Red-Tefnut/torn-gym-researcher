# GymTracker project instructions

## Project overview

This is a TypeScript browser userscript for Torn's gym page:
`https://www.torn.com/gym.php*`. The source is modular under `src/`, while
`build.mjs` bundles it into `dist/gymTracker.user.js`. The project also supports
`dist/gymTracker.user.min.js` through the minifying build script.

The userscript records the player's stat and resource values around train-button
clicks and stores observations in browser `localStorage`. It never changes game
state or training controls; it only observes them and renders a side panel.

The original standalone implementation is in the parent directory at
`../gymTracker.js`. The modular implementation in this directory is the source
to update for new work; preserve the standalone only when explicitly requested.

## Current feature state

- Captures gym, stat, batch size, starting stat, happiness, and energy around
  each accepted train click.
- Records settled stat changes, gain, gain per train, energy consumed, energy
  per train, gain per energy, post-click happiness, and recording timestamps.
- Suggests the next useful stat/batch sample from existing gym-specific
  observations and excludes unavailable or locked training stats.
- Computes adjusted bulk-versus-single comparisons by gym and stat. The model
  adjusts for starting stat and happiness percentage, with overlap and fit
  safeguards before showing a result.
- Supplies model diagnostics for happiness representation and starting-energy
  association. Energy association is diagnostic only and must not be described
  as causal.
- Includes a gain-per-train timeline and batch-size efficiency chart with shared
  gym/stat filters.
- Shows structured next-sample recommendations, collapsed-header summary/count
  state, adjusted comparison accordion cards, recent observations, CSV export,
  and clear-data controls.
- Restores tracker and gym-page layouts left by an older panel instance when
  relevant.

## Source map

- `src/main.ts`: userscript entry point, click/input observers, panel wiring,
  storage callbacks, and Gym page layout restoration.
- `src/data/observations.ts`: observation and capture types plus normalized
  values and percentage/legacy gain-per-train helpers.
- `src/data/storage.ts`: versioned local-storage persistence, indexed gym/stat
  dictionaries, legacy-row migration, read/write state, and clearing.
- `src/training/recorder.ts`: pre/post-click polling, settled-result detection,
  pending-run cancellation, and observation saving.
- `src/torn/gym-page.ts`: DOM parsing and capture helpers for Torn Gym values,
  plus compatibility layout cleanup.
- `src/analysis/comparisons.ts`: adjusted regression comparisons, overlap checks,
  confidence intervals, quality labels, and diagnostics.
- `src/analysis/suggestions.ts`: next useful sample and follow-up batch selection.
- `src/ui/panel.ts`: fixed browser-native panel, collapsed/expanded states,
  recommendations, adjusted cards, recent observations, and actions.
- `src/ui/dashboard.ts`: timeline and batch-efficiency dashboard charts and
  shared gym/stat filters.
- `src/export/csv.ts`: CSV columns and browser download behavior.

## Dashboard definitions

- Gain-per-train timeline x-axis: observation pre-click `timestamp`.
- Gain-per-train timeline y-axis: `gainPerTrain`; for older observations derive
  it from `gain / batchSize` only when both values are valid.
- Ignore timeline observations with invalid timestamps, non-positive batch
  sizes, or unavailable gains.
- The timeline is coloured by batch size and has a matching legend.
- Gym and stat filters apply to both dashboard views. “All gyms” and “All stats”
  include every eligible value.
- Batch-size efficiency compares each valid bulk batch size against 1-train
  within the selected gym/stat.
- Plot adjusted bulk-to-single gain-per-train as a percentage. 100% means equal
  gain per train. Keep the existing 95% confidence intervals and Good/Limited
  quality information.
- Preserve overlap and model-fit requirements; do not show or imply a reliable
  estimate when a comparison is withheld or invalid.
- Happiness and energy timeline charts are not part of dashboard v1.

## Data and persistence rules

- Storage keys are `tornGymGainTracker_v1`, `tornGymGainTracker_v1_gyms`, and
  `tornGymGainTracker_v1_statNames`.
- Keep stored observation data backward-compatible. Do not discard unknown
  observation fields or change existing field meanings.
- Legacy observations may contain direct `gym`/`statName` values. Indexed rows
  use `gymId`/`statNameId` with dictionary lists. Storage migration already
  rewrites legacy rows and must remain tolerant of older data.
- If saved data cannot be read, storage refuses to overwrite it. Surface the
  read/write failure through `StorageState` and the console rather than silently
  resetting data.
- The recorder uses a 250 ms polling loop and requires two matching stable
  captures before saving. Preserve pending cancellation semantics and avoid
  duplicate observations for the in-flight stat.
- `gainPerTrain` and `gainPerEnergy` are derived/observed fields used in analysis;
  do not change their formulas casually.

## Build and validation

- Use `npm run build` for the normal validation: strict TypeScript checking plus
  the non-minified userscript bundle.
- Use `npm run build-minify` when a minified bundle is also required.
- The build writes `dist/gymTracker.user.js` and
  `dist/gymTracker.user.min.js`.
- `npm test` runs the focused Vitest suite under `tests/`.
- Vitest covers normalized observations, storage migration/indexing, adjusted
  comparisons and overlap safeguards, next-sample suggestions, and settled
  recording results.
- Add focused behavior tests when a task introduces or changes testable logic,
  preferably alongside an existing module or a new module-local test.
- Before considering UI/data work complete, check relevant empty, partial,
  larger-data, and invalid-data states where practical. Browser/Torn DOM
  behavior may require manual verification because this userscript cannot be
  fully exercised from the build alone.

## Implementation guidance

- Follow the existing browser-native DOM, strict TypeScript, and esbuild
  patterns. Do not introduce framework dependencies or build tooling without a
  clear need.
- Keep source compatible with a standalone browser userscript: no Node APIs,
  framework runtime, module assumptions, or DOM APIs unsupported by the target
  browser.
- Preserve recording, storage, export, adjusted-model, and panel behavior
  unless the agreed scope explicitly changes it.
- Search existing helpers before adding related parsing or analysis logic.
  Reuse `getObservationValues`, storage, capture, adjusted-comparison, and
  suggestion modules rather than duplicating formulas.
- Keep UI text accurate and avoid causal claims. No estimate should be presented
  as reliable outside its overlap/fit/quality safeguards.
- Update directly related documentation and the living plan.

## Working with `planningTracker.md`

- Treat [planningTracker.md](./planningTracker.md) as the project checklist.
- Add planned user-visible work as concise `- [ ]` items.
- Mark an item `- [x]` only after implementation and relevant behavior have been
  checked.
- Leave unfinished, blocked, or unverified items unchecked.
- Split large plans into smaller actionable items and remove stale items when
  scope changes.
- The checklist currently includes pending verification for empty/partial/larger
  observation sets and for recording, analysis, CSV export, and clear-data
  regression behavior.
