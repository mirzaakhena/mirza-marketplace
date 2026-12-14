---
type: task
priority: medium
lane: light
labels: []
blocked_by: []
related: []
touches: []
created: 2026-12-06 07:36
---

## Background
The Actors page (the first page of the explorer) shows one tab per actor, each with a table of that actor's use cases (columns "Use case" and "Name"). A use case that is not built yet carries the text "(not built yet)" right after its title.

## Request
The owner wants the build status in a column of its own, and a filter to show only the use cases that are not built yet, only the built ones, or all of them. All is the default.

## Done when
- [x] The table has a separate status column that says whether each use case is built or not built yet; the "(not built yet)" text no longer follows the title.
- [x] A filter offers All, Built and Not built yet; All is selected when the page opens.
- [x] Choosing Built or Not built yet shows only those rows, on every actor tab, also after switching tabs; choosing All shows every row again.
- [x] When a tab has no use case matching the filter, the page says so instead of showing a bare empty table.
- [ ] (owner) The column and the filter look right on the owner's application.

<!-- k2:record — written by k2 only; do not edit by hand -->

## Assumptions
- A1 [unseen] Not built yet on the Actors page means a Planned comment or a skeleton body, the same rule as the Sequence page; before, the Actors page looked at the Planned comment only.
  Why: One meaning across pages; the two differ only for an application that fails the check.
  If wrong: Use only u.planned in packages/explorer/src/view/index.ts.
- A2 [unseen] The number on each actor tab stays the total of its use cases, and the filter is not kept across a reload.
  Why: The request asks only to filter rows and to open on All.
  If wrong: Recount in the filter script, or store the choice in the address, in view/index.ts.

## Manual checks
- M1 [waiting] (item 5) 1. In the owner's application, run skeleto-explorer build <source folder> <output folder> with the explorer that has this change.
  2. Open <output folder>/index.html.
  3. You should see a Status column (Built / Not built yet) in each actor table and the filter All / Built / Not built yet below the actor tabs, All selected.
  4. Press each filter and switch tabs: only matching rows show, and a tab with none says so.

## Handoff
The explorer's Actors page (packages/explorer/src/view/index.ts) now has a Status column (Built / Not built yet, from planned or skeleton) instead of the text after the title, and a status filter (All default) over all actor tabs, with a message in place of an empty table. The filter is a small page script after tabScript, hidden without script; a test in test/build.test.ts runs it against a stand-in page, so it expects the filter script to be the last IIFE of the page. Areas, Impact and Sequence pages are unchanged. Explorer README line on index.html updated.

## Review
- 2026-12-06 conflict resolution, at 492a4bd: passed.
  Only conflict: explorer README. Ticket's index.html bullet and main's queue search bullet both kept. By diff, each side's changed lines outside .kerjaan2 are identical before and after merge 492a4bd: sequence checkbox, queue search and Actors filter intact, nothing added.
