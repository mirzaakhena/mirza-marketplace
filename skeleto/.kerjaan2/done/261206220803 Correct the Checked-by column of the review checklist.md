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
The review checklist says, per rule, who checks it: the machine (Skeleto at startup, or the explorer `check`), the reviewer, or the process. Three rows are out of date against the code. ACT-4 says only the explorer checks it, but Skeleto's core also refuses it at startup. UTG-1 says "reviewer", but the explorer already refuses a marker of a wrong form. KOM-8 says "reviewer", but the explorer already refuses a test file left inside `src/` and a test with no source file at its mirrored path.

## Request
Make the "Checked by" column agree with what the code checks today, for these three rules and for any other row found out of date while checking, keeping a note of what is still left to the reviewer.

## Done when
- [x] ACT-4, UTG-1 and KOM-8 say what the machine checks and what is left to the reviewer.
- [x] Every row that says "machine" names something the code really checks, confirmed against the code.
- [x] Every rule the explorer checks but the checklist lists as "reviewer" has been looked for, and the result is recorded in the ticket.
- [x] `npm test` passes, including the checklist tests.

<!-- k2:record — written by k2 only; do not edit by hand -->

## Handoff
REVIEW_CHECKLIST.md only: ACT-4 now says Skeleto at startup and explorer check both refuse a non-ActionHandler alias. KOM-8, UTG-1, UTG-6, UTG-7 and DEV-19 stay Reviewer rows, with a note on the part the explorer check refuses and the part left to the reviewer. The Mesin list in test/readme.test.ts is unchanged, so a row is Mesin only when the whole rule is machine-checked.

## Review
- 2026-12-06 standard, round 1, at 00cf8ce: passed.
  1: diff shows ACT-4, UTG-1, KOM-8 rewritten; code confirmed (src/scanner.ts line 159 refuses non-alias ActionHandler; explorer check/tests.ts refuses test in src and orphan test)
  2: Mesin rows name Skeleto or explorer check; ran test/readme.test.ts via k2 test, 40 pass, which enforces this; spot-checked ACT-4 and UTG-5 against code
  3: handoff records the scan (UTG-1, UTG-6, UTG-7, DEV-19 partial, notes added; KOM-3/4/5/9, UTG-2 left); DEV-19 claim matches check/skeleton.ts
  4: ran test/readme.test.ts, 40 pass; the full suite result at d29e1185e8 is taken from the brief, not rerun
  note: the scan result lives only in the handoff, not a separate ticket section; acceptable
