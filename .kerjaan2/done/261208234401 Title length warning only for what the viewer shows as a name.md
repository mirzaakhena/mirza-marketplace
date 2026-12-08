---
type: task
priority: low
lane: standard
blocked_by: []
related: []
touches: [packages/explorer/src/check/title.ts, packages/explorer/test/check_title.test.ts, packages/explorer/README.md]
created: 2026-12-08 23:44
---

## Background
The owner, 2026-12-08, on the 40-character title warning: "A" = it applies only to what the viewer shows as a name; ordinary helper functions are free. Their titles appear only as a hover note, so length does not break any view.

## Request
`skeleto-explorer check` warns about a title longer than 40 characters only for what the viewer shows as a name; ordinary functions are not measured. Fields, value types and values count as names and keep the limit.

## Done when
- [x] A function without a marker whose title is longer than 40 characters gives no warning, also a function in an entity file such as `new<Entity>`.
- [x] A title of 41 characters on an entity, use case, gateway, state or state member still gives a warning, and 40 gives none.
- [x] A title of 41 characters on a field, a value type or a value still gives a warning, with a test for each.
- [x] No other title finding changes (missing title, full stop, more than one line, duplicates).
- [x] Where the explorer README or the rule documents say what the limit applies to, they say the same; `npm run typecheck && npm test && npm run build` passes.

## Out of scope
- Changing the number 40.

<!-- k2:record — written by k2 only; do not edit by hand -->

## Questions
- Q1 [answered] Besides use case, entity, gateway, state and state member, which titles are names that keep the 40-character limit? A: also fields, value types and values (only ordinary functions are freed). B: none of them (they are freed too). Recommended: A: value titles are shown as names on the Entity page, and you only mentioned freeing helper functions.
  → Foreman's decision, not asked of the owner (technical, settled by a recorded decision or an existing rule): A: fields, value types and values keep the limit; the viewer shows them as names, which is what the owner chose to keep limited. (owner, 2026-12-09)

## Decisions
- Lane light: one warning narrowed, cheap to undo.
- Correction: the lane stays standard (only the owner lowers a lane); light would be enough if the owner says so.
- Correction to the record: the answers on this ticket dated 2026-12-09 were decided by the foreman, not by the owner, although the board tags them (owner).

## Handoff
skeleto-explorer check now measures the 40-character limit only on what the viewer shows as a name: entity, field, use case, gateway, state, state member, value type, value. Ordinary functions are not measured, since their titles are only hover notes (owner, 2026-12-08). The change is in packages/explorer/src/check/title.ts: whatever is put in its item list is measured. Must not change: the other title findings and the number 40. Explorer README, KOM-13 and REVIEW_CHECKLIST state the same list.

## Review
- 2026-12-09 standard, round 1, at ad0c1a4: passed.
  1: ran the real check CLI on a scratch app, main vs branch: the 41-char titles on newLoan (entity file) and a private helper warn on main and no longer on the branch
  2: same run: 41 chars warns on entity, use case, gateway, state and state member; the 40-char entity, use case, gateway and member give none; the 40-char state case is covered by its test in check_title.test.ts (passed at submit, exact-list assertion)
  3: same run: 41 chars warns on field, value type and value, 40-char field and value give none; check_title.test.ts has one exact-list 40/41 test for each of the three
  4: same run with a missing title, full stop, two-line title, duplicate member titles and untitled field/value: the whole old-vs-new output differs only in the two function warnings and the warning count
  5: read the diff and grepped for the limit: explorer README (both places), KOM-13 and its REVIEW_CHECKLIST row list the same eight kinds as title.ts; typecheck, test and build passed at submit on this content
  note: Q1 was decided by the foreman, not the owner (the ticket says so); not blocking, as it follows from the owner's recorded words and the Request states it
  note: area and phase titles are shown as names but are not measured, unchanged by this ticket; offered as an improvement

## Follow-ups
- F1 [open] skeleto-explorer check does not measure the 40-character limit on area titles (the first line of an area file's JSDoc) or on state phase titles (@State phases[].title), although the viewer shows both as names (headings and picker labels); they were not measured before ticket 261208234401 either. Decide whether they should be; if not, KOM-13 and the explorer README should not read as if the listed eight kinds were everything the viewer shows as a name.
