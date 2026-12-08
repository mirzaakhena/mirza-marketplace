---
type: task
priority: low
lane: standard
labels: []
blocked_by: [261208233601]
related: [261202210802, 261201204103, 261204105601]
touches: []
created: 2026-12-08 23:41
---

## Background
The owner, 2026-12-08: "Sejauh ini hampir semua halaman saya pakai. Tapi saya sebenarnya yakin ada beberapa halaman yang bisa digabungkan. Hanya saja saya belum menelitinya." The outcome wanted first is a proposal the owner decides on, not a change.

Broker note (a guess, not checked): Actors and Plan both list every use case with whether it is built; Components, Impact and Complexity all describe use cases by what they touch.

## Request
Study the pages of the static viewer and propose which can be merged. The outcome is a proposal the owner decides on; no page changes in this ticket.

## Done when
- [ ] A file at the repository root, in plain Indonesian, lists every page the viewer builds with the question it answers and what it shows.
- [ ] It names where pages overlap, with an example from the library example application for each overlap.
- [ ] It proposes the merges one by one, each with what is gained, what is lost, and a recommendation, including keeping the pages apart where that is better.
- [ ] No code, rule document or viewer page is changed.
- [ ] (owner) Each proposal can be answered with yes or no without opening the code.

## Out of scope
- Building any merge (a ticket per approved merge follows).
- The live test view, which is being removed.

<!-- k2:record — written by k2 only; do not edit by hand -->

## Assumptions
- A1 [unseen] The study is written in plain Indonesian, like AUDIT_PEMAKAIAN.md, with no mock-up pages.
  Why: It is for the owner to decide on.
  If wrong: Ask for mock-ups in a follow-up.

## Decisions
- Lane light: a written study only. Waits for 261208233601, so the studied pages are the ones that remain.
- Correction: the lane stays standard (only the owner lowers a lane).
