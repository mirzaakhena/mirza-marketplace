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
Three rules speak of tests for a risky use case: UC-19 (a risky use case has a transition test), UC-22 (it is marked as risky and the test uses the explorer helper) and UC-23 (a skeleton of `test.todo` entries before the code exists). UC-22 also carries tool details (the helper names, a ticket number) that are not a rule, and UC-19 keeps history of how the guarding grew step by step.

## Request
Keep one rule for the transition tests of a use case, with its steps in order (skeleton before the code, real test when built, risky ones marked), and move the tool details to the explorer's own documentation. Rule numbers are never reused, so the other numbers are retired with a pointer to the one that stays.

## Done when
- [ ] One rule describes the whole life of a transition test; UC-19, UC-22 and UC-23 point to it or are retired with a pointer.
- [ ] The checklist, the skeleto skill and the modeler agent use the new numbers correctly.
- [ ] The tool details are in the explorer documentation and not in the rule.
- [ ] `npm test` passes.
