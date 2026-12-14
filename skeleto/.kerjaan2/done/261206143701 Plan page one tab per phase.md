---
type: feature
priority: medium
lane: standard
labels: []
blocked_by: []
related: []
touches: []
created: 2026-12-06 14:37
---

## Background
The Plan page of the explorer lists every use case in the order of work. After a summary and a table per phase, it shows one section for each phase one below the other: Core query, Core command, Supporting query, Supporting command, Generic query, Generic command and Unclassified. The page is long and the reader has to scroll to reach a later phase.

## Request
In the owner's words: make a tab for each of "Core query", "Core command" and the other phases on the Plan page.

## Done when
- [x] Under the summary, every phase (Core query, Core command, Supporting query, Supporting command, Generic query, Generic command, Unclassified) is a tab that shows its number of use cases; choosing a tab shows only the table of that phase.
- [x] The first phase that has use cases is chosen when the page opens.
- [x] The summary and the table with the numbers per phase stay above the tabs, and each phase in that table still leads to its tab when chosen.
- [x] A phase without use cases still says so when its tab is chosen.
- [x] A link to one use case on the Plan page (such as plan.html#<use case>) opens the tab of its phase.
- [ ] (owner) The page reads well on the owner's application.

<!-- k2:record — written by k2 only; do not edit by hand -->

## Manual checks
- M1 [waiting] (item 6) 1. Build the explorer on your application and open plan.html.
  2. See the summary and phase table, then seven tabs with counts, the first non-empty one selected.
  3. Click each tab and a phase link in the table; open plan.html#<use case name> from another phase. Each shows only its own table.

## Handoff
Plan page (packages/explorer/src/view/plan.ts) now shows one tab per phase using the shared tabScript: each phase section carries data-tab, a tablist with counts sits under the summary and phase table, the first non-empty phase has data-first. A small planScript re-fires hashchange when a phase-table link names the address already open, so the tab still switches. Section ids stay the phase slug (Core-query). test/plan.test.ts asserts tabs, panels, order and first tab. Must not break: phase-table links and #use-case deep links.

## Review
- 2026-12-06 standard, round 1, at 6233034: passed.
  1: built example viewer, headless Chrome real mouse clicks on all 7 tabs: labels carry counts (4|3|1|8|0|0|0), each click shows only that phase section
  2: opened plan.html with no hash: Core query selected, only Core-query section visible
  3: summary and phase table sit above the tablist (bounding boxes); real clicks on phase-table links Supporting-command, Core-query, Unclassified switched tab; link to the address already open (after choosing another tab) also switches back
  4: Generic query/command and Unclassified tabs show Nothing in this phase (clicked and via #Unclassified)
  5: plan.html#implExtendLoan opened Core query, #implAssessFine opened Supporting command; setting location.hash in-page also works
  6: (owner) not blocking; Manual checks M1 has cold-start steps ending in what to see
  note: new test is a string-match on HTML; behaviour proven only by my browser run. Project CLAUDE.md rules respected; no extra check commands exist beyond typecheck/test/build already passed
