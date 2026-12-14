---
type: task
priority: low
lane: standard
labels: []
blocked_by: []
related: []
touches: []
created: 2026-12-06 22:08
---
## Background
The rules for tests of an application are in three places: UC-13, UC-14 and UC-15 in the use case document, KOM-15 to KOM-18 in the base-of-components document, and ENT-8 in the entity document. KOM-15 even says "UC-15 guards the same for use cases", and UC-14 was widened to "every test". KOM-15 is very long and tells the same story twice in two examples. KOM-15 is also a workaround for how `Skeleto.start` keeps one container per folder; a backlog ticket asks whether to offer an official fresh start, and if that happens the rule falls away.

## Request
Put all rules about tests in one document, each rule kept with its number, without the doubled examples, so that a reader writing a test reads one place. Say plainly in KOM-15 that the fresh-container helper is a workaround for the one-container-per-folder behaviour.

## Done when
- [ ] One document holds UC-13 to UC-15, KOM-15 to KOM-18 and ENT-8; the old places point to it.
- [ ] No rule number, title or meaning is lost, and the checklist rows point to the right document.
- [ ] KOM-15 has one example and states that its helper is a workaround.
- [ ] `npm test` passes, including the document tests.

## Out of scope
- Offering an official fresh start in the Skeleto API (a separate backlog ticket).
