---
type: task
priority: medium
lane: standard
labels: []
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
- [ ] `skeleto-explorer/transition` no longer exports `assertCombination` or `CombinationCheck`, and the result type no longer has `combinations`.
- [ ] `skeleto-explorer build` writes no `combinations.html` and no page links to it.
- [ ] The live test view, while it still exists, shows transition events as before and says nothing about combinations.
- [ ] UC-22 in `docs/konsep/use-case.md`, the explorer README, and the skill and example tests no longer mention combinations; a search for `ombination` and `ombinasi` finds them only in history records (`TEMUAN.md`, `DEFINISI_ULANG.md`, the audit).
- [ ] `TEMUAN.md` records that the owner's decision of 2026-12-08 reverses the one of 2026-12-02.
- [ ] A result file written earlier that still has a `combinations` key does not break `build`.
- [ ] Transition tests and their results work as before; `npm run typecheck && npm test && npm run build` passes.

## Out of scope
- Removing the live test view (261208233401).
- Merging or rewriting UC-19, UC-22 and UC-23 (261206220807).

<!-- k2:record — written by k2 only; do not edit by hand -->

## Decisions
- Lane standard: removes public helper and a page; recoverable from git.
