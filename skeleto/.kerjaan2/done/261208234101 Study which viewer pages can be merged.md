---
type: task
priority: low
lane: standard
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
- [x] A file at the repository root, in plain Indonesian, lists every page the viewer builds with the question it answers and what it shows.
- [x] It names where pages overlap, with an example from the library example application for each overlap.
- [x] It proposes the merges one by one, each with what is gained, what is lost, and a recommendation, including keeping the pages apart where that is better.
- [x] No code, rule document or viewer page is changed.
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

## Manual checks
- M1 [waiting] (item 5) 1. Open PENGGABUNGAN_HALAMAN.md at the repository root.
  2. Read the table 'Jawaban singkat' and, where needed, the section of that proposal.
  3. You should be able to answer each of proposals 1 to 8 with ya or tidak without opening any code.

## Handoff
Added only PENGGABUNGAN_HALAMAN.md (Indonesian) at the root: the 11 viewer pages, seven overlaps and eight yes/no merge proposals. Recommended: merge Actors, Plan and Areas into one use case page, and Impact into Entity; keep the rest apart (11 pages become 8). No page changes. One ticket per merge the owner approves; proposal 2 depends on proposal 1.

## Review
- 2026-12-09 standard, round 1, at 0dfee23: sent back.
  False statements about the built pages (the owner decides from this file). Instance 1, blocking: PENGGABUNGAN_HALAMAN.md overlap B, line 44, 'saling bertautan'. Only Impact links to Entity (view/impact.ts, 'card' link). Entity has no link to Impact: after building the library viewer, the only 'impact.html' in entity.html is the top bar; grep of packages/explorer/src finds it only in view/impact.ts. It matters because proposal 4 argues a card link is enough to keep pages apart. Fix: say the link goes one way only.
  Same kind, fix in the same pass. Instance 2, line 42: 'Tiga tempat memberi nama status yang berbeda', but Actors and Areas both say 'not built yet'; only Plan differs. Instance 3, line 36: the Complexity row lists five details; the built table has six columns ('Domain calls' is missing), while line 88 says 'enam angka'.
  1: all 11 built pages listed with question and contents; counts match the build; one column omitted (instance 3)
  2: overlaps A to G each have an example that matches the build; fails on the false statements above
  3: eight proposals, each with gain, loss and recommendation; 4 to 8 keep pages apart
  4: git diff main...HEAD shows only the new PENGGABUNGAN_HALAMAN.md
  5: (owner) M1 can be followed from a cold start; not judged
- 2026-12-09 standard, round 2, at 571371b: passed.
  1: rebuilt library viewer: 11 pages, all listed; Complexity row now matches the six built detail columns, Entity value types and Rejections search/filters match the build
  2: re-proved: only impact.html links to entity.html, entity has no link back (nor does State link to Entity, as proposal 4 now says); status words for Actors, Areas, Plan stated correctly; overlaps A to G hold
  3: eight proposals with gain, loss, recommendation; only the proposal 4 reason changed, and it matches the built links
  4: git diff --stat main...HEAD shows only PENGGABUNGAN_HALAMAN.md
  5: (owner) M1 can be followed from a cold start; not judged

## Follow-ups
- F1 [open] The explorer README section on the viewer does not describe the State, Sequence, Impact, Complexity and Components pages.
- F2 [ticketed] The explorer example lists a data-changing use case as a query
  → 261209052301
