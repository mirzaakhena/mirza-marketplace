---
type: task
priority: high
lane: standard
labels: []
blocked_by: []
related: []
touches: []
created: 2026-12-07 04:57
---

## Background
Two sessions can both be right and still decide differently about the same thing. The rules say one area is worked by one session (DEV-13), but entities, fields, value types, business errors, gateway contracts, actor names and outside-system names are shared by many areas and live outside any area folder (for example `src/entity/`). Nothing says who may change such a shared thing. Two sessions in two areas can each add a field for the same purpose under different names (for example `dueAt` and `deadline`), or make two entities for the same role (for example `Member` and `Borrower`). The machine refuses only the same name written twice, not the same meaning under two names. The owner asked (2026-12-07) that things used together by many parts be handled by one session only.

## Request
Add one rule to the development process: a thing shared between areas has one owner at a time. A session that needs a new field or entity first looks in the code and in the glossary for one that already means the same, and uses it. Only one session changes a shared thing at a time; another session that needs a change writes a `// Recommendation <id>` at the place and waits instead of adding it itself. The rule gets a number, a place in the checklist saying who checks it (the reviewer), and a pointer from the skeleto skill.

## Owner decision
Owner (2026-12-09): "Setuju". The owner of a shared thing is the session working the area the thing comes from. The home area of an entity is the area whose use case creates it with `new<Entity>`. A thing with no clear home area (business error, actor name, outside-system name) belongs to the main Core area. A session of another area that needs a new thing on it writes `// Recommendation <id>` at the place and goes on with other work. The rule takes number DEV-25 (DEV-12 and DEV-21 are retired and not reused).

## Done when
- [x] The development process document has a rule, with its own number, that names which things count as shared and states what a second session does when it needs a change.
- [x] The rule defines the owner of a shared thing as in the owner decision above (home area, main Core area when there is none, `Recommendation` for other areas) and says it matters most for parallel sessions, while look-before-adding applies always.
- [x] The rule gives one example with two fields of the same meaning under two names, and says what should have happened.
- [x] The review checklist lists the rule, with who checks it.
- [x] The skeleto skill points to the rule by its number, in one line.
- [x] The rule does not contradict DEV-13 as the owner decided it in ticket 261206220805 (one area, one session at a time).
- [x] `npm test` passes, including the document tests.

## Out of scope
- An automatic check in the explorer (a separate ticket).

<!-- k2:record — written by k2 only; do not edit by hand -->

## Assumptions
- A1 [unseen] Rule number is DEV-32, not DEV-25
  Why: DEV-25 already exists in tahap-depan.md (prototype kept as app), cited in many places and tests; DEV-26..31 also taken
  If wrong: renumber DEV-32 in pengembangan.md, REVIEW_CHECKLIST.md, SKILL.md, docs/README.md, test/readme.test.ts

## Handoff
Added DEV-32 (shared things have one owner at a time) to docs/proses/pengembangan.md, with checklist row, reviewer bullet, docs/README.md range, one SKILL.md line, and numbering test updated. Number is DEV-32 because DEV-25 is taken by the prototype rule. Must not break: DEV-13 one area one session.

## Review
- 2026-12-09 standard, round 1, at 0b35d79: passed.
  1: DEV-32 in docs/proses/pengembangan.md lists the shared things (entity, field, value type, business error, gateway contract, actor name, outside-system name) and says a second session writes // Recommendation <id>
  2: same section: home area = area whose use case creates it with new<Entity>, main Core area when none, Recommendation for others, most important for parallel sessions, look-before-adding always
  3: dueAt vs deadline on Loan example with what should have happened
  4: REVIEW_CHECKLIST.md row DEV-32 (Wajib, Reviewer) plus reviewer bullet
  5: skills/skeleto/SKILL.md line cites DEV-32 in one line
  6: rule states DEV-13 unchanged; read against DEV-13, no conflict (by reading)
  7: k2 recorded typecheck, test and build passing on this content; git diff 0b35d79..HEAD (excluding .kerjaan2) is empty, so I reviewed identical content
  note: DEV-32 is the right number: grep of DEV-N in docs and checklist shows 25-31 taken, 32 next free. Owner text said DEV-25 (taken); owner should confirm (assumption A1)
  note: pre-existing stale range in tahap-depan.md line 3, out of scope
