# Project Plan

## Data overview dashboard

- [x] Support optional minification in the userscript build output.
- [x] Decide which charts and filters belong in the first dashboard version.
- [x] Review the recorded observation fields and define how each chart uses them.
- [x] Add a dashboard section that fits the existing tracker panel and visual style.
- [x] Add a gain-per-train-over-time chart with a useful empty-data state.
- [x] Colour timeline points by batch size and show a matching legend.
- [x] Add filters for gym and stat, and ensure the charts reflect the selected filters.
- [x] Add a batch-size efficiency comparison using existing adjusted estimates and confidence intervals.
- [ ] Check behavior with empty, partial, and larger observation sets.
- [ ] Verify the existing recording, adjusted analysis, CSV export, and clear-data actions still work.
- [x] Add a focused Vitest suite covering observation normalization, storage migration, adjusted comparisons, suggestions, and recording.
- [x] Replace the next-useful-sample wall of text with a structured, colour-coded recommendation card.
- [x] Replace adjusted-analysis wall text with colour-coded accordion cards headed by gym, stat, batch comparison, efficiency, and confidence interval.
- [x] Format recent observations into compact labeled Stat, Gain, Energy, Efficiency, and Happiness sections.
- [x] Start the tracker at its top on load and whenever it is expanded, without initial accordion auto-scrolling.
- [x] Make the collapsed tracker header a two-row layout with status, observation count, title, and full-height arrow control.
- [x] Center the collapsed observation count as a large coloured number and animate changes while the panel stays collapsed.
- [x] Show an icon-led next-sample summary in the collapsed header and stabilize the wider panel's scrollbar and toggle-button sizing.
- [x] Exclude locked training stats from next-sample recommendations.
- [x] Match collapsed and expanded panel widths, show the recommended stat and batch in the sample preview, and span the arrow control across both collapsed-header rows.
- [x] Restore the expanded next-sample label and add a follow-up suggestion for the next unseen batch size.
