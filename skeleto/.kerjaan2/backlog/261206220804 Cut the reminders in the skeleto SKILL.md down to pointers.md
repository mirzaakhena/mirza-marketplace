---
type: task
priority: medium
lane: standard
labels: []
blocked_by: []
related: []
touches: []
created: 2026-12-06 22:08
---
## Background
The skeleto `SKILL.md` says "the rules are not written here, they are in `docs/`", but its section "What must not be forgotten" copies the order of use cases, the gateway-form question, the data principles, the notification rule and the transition-test skeleton almost whole. It is 17 KB. Every change to a rule must then be made in two places, and the two can drift apart. Some points also appear twice inside the skill (running only the affected tests, what to do before saying done).

## Request
Reduce that section to short reminders that name the rule number and say where to read it, keeping only what an agent must not forget, and remove the repeated points inside the skill.

## Done when
- [ ] No rule text is copied from `docs/` into `SKILL.md`; each reminder is one line with its rule number.
- [ ] The skill states each working note once.
- [ ] The skill is clearly shorter and every rule it used to mention is still reachable from it.
- [ ] `npm test` passes, including the skill tests.

## Out of scope
- Changing what any rule says.
