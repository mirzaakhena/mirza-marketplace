---
type: feature
priority: low
lane: standard
labels: []
blocked_by: []
related: [261207045701]
touches: []
created: 2026-12-07 04:57
---
## Background
The explorer `check` refuses the same name written twice (value types, titles, actor spellings) but cannot see that two differently named fields or entities mean the same. When two sessions work on different areas, a duplicate with a different name passes every check. A full automatic answer is not possible, because "same meaning" needs the owner. Only hints are possible, for example two fields with the same type and the same title in their JSDoc, or two entities whose fields are almost the same.

## Request
Make `check` give a warning, not an error, when two fields of different entities have the same type and the same JSDoc title, or when two entities have nearly the same set of fields. The warning names both places so a reviewer can look. The owner should first judge, with examples from a real application, whether the warnings are useful and not noisy.

## Done when
- [ ] `check` warns about two fields with different names but the same type and title, naming both places.
- [ ] `check` warns about two entities with nearly the same fields, naming both.
- [ ] Both are warnings only and never stop `npm test` of an application.
- [ ] A test shows each warning appearing, and not appearing for fields that only share a type.
- [ ] (owner) On a real application the warnings are few and worth reading.

## Out of scope
- Deciding by itself that two things mean the same.
