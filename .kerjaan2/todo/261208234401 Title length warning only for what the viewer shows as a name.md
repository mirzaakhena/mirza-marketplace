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
- [ ] A function without a marker whose title is longer than 40 characters gives no warning, also a function in an entity file such as `new<Entity>`.
- [ ] A title of 41 characters on an entity, use case, gateway, state or state member still gives a warning, and 40 gives none.
- [ ] A title of 41 characters on a field, a value type or a value still gives a warning, with a test for each.
- [ ] No other title finding changes (missing title, full stop, more than one line, duplicates).
- [ ] Where the explorer README or the rule documents say what the limit applies to, they say the same; `npm run typecheck && npm test && npm run build` passes.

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
