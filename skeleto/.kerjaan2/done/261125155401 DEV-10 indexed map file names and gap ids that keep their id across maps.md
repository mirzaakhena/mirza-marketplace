---
type: feature
priority: high
lane: standard
labels: [rule-change, request-from-nukitu]
blocked_by: []
related: []
touches: [docs/proses/pengembangan.md, docs/proses/utang-teknis.md, REVIEW_CHECKLIST.md]
created: 2026-11-25 15:54
---

## Background

Request from the nukitu application (its session "create-nukitu-mockup", 2026-11-25, with the nukitu owner's agreement recorded in its own docs). Its scenario map `docs/scenarios/contract.json` became too dense, and the owner decided to split it into several maps with no links between them, named with an order index so that they sort: `01-pesanan.json`, `02-pemesanan.json`, `03-terjadwal.json`, and so on. The old gaps `contract-1` to `contract-39` are referred to in many places (decision notes, the Core design, TechDebt markers in code, the gap test), so their ids must not change.

DEV-10 today says a map lives at `docs/scenarios/<process>.json`, `<process>` in snake_case, and a gap id is `<process>-<n>`, unique across all maps and never reused. Under that wording `03-terjadwal.json` would force `03-terjadwal-1` and forbid keeping `contract-11` there.

The Skeleto owner decided on 2026-11-25 to accept both parts of the request:
1. A map file name may start with an order index `NN-` that is not part of the process name: `03-terjadwal.json` is the process `terjadwal`. A file without an index stays valid.
2. A gap id is fixed for its whole life and unique across the application. A gap that moves to another map (because a map was split) keeps its old id; a new gap takes the process name of the map it is created in. Uniqueness across all maps is what a checker verifies.

The checker in Scenario Explorer is adapted by the session that owns it, outside this repository. The nukitu board keeps ticket 261125134703 waiting for this decision.

## Request

DEV-10, and every place in the rule set that repeats it, state the two decisions above: the optional `NN-` order index in a map's file name and how the process name is read from it, and a gap id that is fixed for life, unique across the application, kept when its gap moves to another map, and formed from the process name only when the gap is created.

## Done when

- [x] DEV-10 says that a map file is `docs/scenarios/<process>.json` or `docs/scenarios/NN-<process>.json`, that `NN-` (two digits and a hyphen) only orders the maps and is not part of the process name, and gives an example of each.
- [x] DEV-10 says that a gap id is `<process>-<n>` when the gap is created, never changes afterwards (also when the gap moves to another map), is unique across every map of the application, and is never reused; it gives the example of a gap that keeps its old id after a map is split, and its reason names the references (decisions, TechDebt markers, the gap test) that a changed id would break.
- [x] The DEV-10 row of `REVIEW_CHECKLIST.md` keeps the rule's title word for word and its "checked by" text matches the new wording (unique across all maps, not necessarily named after its current file).
- [x] `docs/proses/utang-teknis.md` and any other place that describes the gap id say the same as DEV-10.
- [x] The gap test in `REVIEW_CHECKLIST.md` still reads every map under `docs/scenarios/`, indexed names included.
- [x] `docs/README.md` records the change as the owner's decision of 2026-11-25, at the request of nukitu.
- [x] `npm run typecheck`, `npm test` and `npm run build` pass.

## Out of scope

- The checker in Scenario Explorer (`lib/maps.js` in `~/Workspace/scenario-explorer`): changed by the session that owns it.
- Splitting nukitu's map: done in nukitu once this lands.

<!-- k2:record — written by k2 only; do not edit by hand -->

## Handoff
DEV-10 now allows map files named NN-<process>.json (NN- only orders, not part of the process name) and makes gap ids fixed for life: formed from the process name at creation, kept when a gap moves maps, unique across the application, never reused. Updated pengembangan.md (DEV-10 and the summary line), REVIEW_CHECKLIST.md row and gap-test comment, utang-teknis.md, and a docs/README.md note. Rule titles unchanged; the gap test code is unchanged because it already reads every .json.

## Review
- 2026-11-25 standard, round 1, at 0fa22af: passed.
  1: pengembangan.md:184 (read) gives both forms docs/scenarios/<process>.json and NN-<process>.json, NN- = two digits + hyphen, ordering only, not part of the process name, with examples stock_transfer.json and 03-stock_transfer.json
  2: pengembangan.md:191 (read): id <process>-<n> at creation, never changes incl. on move, unique across all maps, never reused; contract.json split example keeping contract-11 and new terjadwal-1; reason names decisions, TechDebt markers, gap test
  3: git diff main...HEAD shows the DEV-10 checklist row title column unchanged; checked-by text now says fixed after creation, unique across all maps, not necessarily named after current file, NN- allowed
  4: grep of gap id / <process>- / scenarios across docs, README, skills: utang-teknis.md:31 and pengembangan.md:258 updated and consistent; no other gap id description remains
  5: extracted the gap test from REVIEW_CHECKLIST.md into a copy with docs/scenarios/01-pesanan.json and 03-terjadwal.json; via k2 test --dir it found contract-11 in the indexed map (pass 2 fail 0), and flagged an unknown contract-12 marker (fail 1)
  6: docs/README.md:136 records the DEV-10 change as owner decision 2026-11-25 at nukitu's request
  7: board record: typecheck, test, build passed on cf4008bfa5; not rerun per brief
  note: skills/skeleto/SKILL.md:54 and pengembangan.md:45 still list only docs/scenarios/<process>.json as the map path (shorthand matching the unchanged DEV-10 title; not a gap id description); TEMUAN.md:246 still says <process> = map file name, a historical record
