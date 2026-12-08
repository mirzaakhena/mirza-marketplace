---
type: task
priority: medium
lane: standard
blocked_by: []
related: [261208233401, 261208234101, 261206220807, 261201204107]
touches: [packages/explorer/src, packages/explorer/test, packages/explorer/README.md, docs/konsep/use-case.md, test/skill.test.ts, TEMUAN.md]
created: 2026-12-08 23:36
---

## Background
The owner, 2026-12-08, on the combination test helper and its page: "A" = remove both. State transition tests stay. This reverses the owner's decision of 2026-12-02 that added them; the audit found not one combination test in any application.

Broker note: the use-case rule text and the live test view also mention combinations; they change with it.

## Request
Remove combination tests from Skeleto: the helper `assertCombination`, the Combinations page of the viewer, and every mention of them. State transition tests (`assertTransition`) stay and behave as before.

## Done when
- [x] `skeleto-explorer/transition` no longer exports `assertCombination` or `CombinationCheck`, and the result type no longer has `combinations`.
- [x] `skeleto-explorer build` writes no `combinations.html` and no page links to it.
- [x] The live test view, while it still exists, shows transition events as before and says nothing about combinations.
- [x] UC-22 in `docs/konsep/use-case.md`, the explorer README, and the skill and example tests no longer mention combinations; a search for `ombination` and `ombinasi` finds them only in history records (`TEMUAN.md`, `DEFINISI_ULANG.md`, the audit).
- [x] `TEMUAN.md` records that the owner's decision of 2026-12-08 reverses the one of 2026-12-02.
- [x] A result file written earlier that still has a `combinations` key does not break `build`.
- [x] Transition tests and their results work as before; `npm run typecheck && npm test && npm run build` passes.

## Out of scope
- Removing the live test view (261208233401).
- Merging or rewriting UC-19, UC-22 and UC-23 (261206220807).

<!-- k2:record — written by k2 only; do not edit by hand -->

## Decisions
- Lane standard: removes public helper and a page; recoverable from git.

## Handoff
Removed assertCombination, CombinationCheck/CombinationCase, the result key combinations, the Combinations page and its live-view sentences, plus docs and tests; TEMUAN section 38 records why. assertTransition, the result file shape for transitions and merging by case name are unchanged. Unknown keys in an old result file are ignored, so build does not break on them. Merge tests now use transition cases only; two tests in transition.test.ts took over replace-by-name and old-file coverage.

## Review
- 2026-12-09 standard, round 1, at 31c15db: passed.
  1: built a copy of the branch; importing dist transition.js lists only assertTransition; no 'ombinat' anywhere in explorer dist, so no CombinationCheck type or combinations key in the declarations
  2: build of the library example wrote 11 pages, no combinations.html; no page mentions or links it
  3: real node:test run with the built reporter and assertTransition: events 'Pay: OrderStage Open -> Paid proven' and '... Paid -> Open not proven' with message; a fresh result with a combinations case produced no event; served page has no 'ombinat' and says 'No transition proven yet in this run.'
  4: git grep and grep -r for ombination|ombinasi: only TEMUAN.md, AUDIT_PEMAKAIAN.md, audit/count.py, audit/hasil.txt; UC-22, README, skill test and example tests read in the diff
  5: TEMUAN.md section 38 states the 2026-12-08 decision reverses the 2026-12-02 one (judged by reading)
  6: build with old-shape result files holding combinations (filled and empty) exited 0, 11 pages, none of the old content on any page
  7: real assertTransition passed a matching move, rejected a wrong one, wrote both cases, build marked the use case unproven; assertTransition code is untouched in the diff; full suite passed at submit
  note: wording leftovers now that there is one helper: 'What the helpers write' in packages/explorer/src/result.ts, and 'helper ... what they write' in a comment in test/skill.test.ts
