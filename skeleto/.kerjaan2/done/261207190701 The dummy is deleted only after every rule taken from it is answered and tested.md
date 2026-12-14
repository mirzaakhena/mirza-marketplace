---
type: task
priority: medium
lane: standard
labels: []
blocked_by: []
related: []
touches: []
created: 2026-12-07 19:07
---

## Background
DEV-29 writes each rule that the dummy runs as a Recommendation, and asks for a backend test only once the owner confirmed it as a Decision. DEV-31 lets integration close, and the dummy be deleted, whatever Recommendations are still open. A rule the owner has not confirmed then has no test, and its evidence in the dummy's code (file and line) is gone: a business rule can be lost with no test turning red. The reviewer of the earlier ticket found this.

## Request
Decided by the owner (2026-12-07, agreeing with the foreman's recommendation): the dummy may NOT be deleted before every Recommendation taken from it has been answered by the owner, and each confirmed one has a backend test. An answer "no, that rule is not used" is valid and is recorded too. Also make the summary of DEV-29 among the things a reviewer can check mention the test and the Recommendation state, as the checklist row does.

## Done when
- [x] DEV-31 and its checklist row say the dummy is not deleted while any Recommendation taken from it is unanswered or any confirmed one lacks a backend test; an answer that the rule is not used is valid and stays written.
- [x] The summary of what a reviewer can check for DEV-29 agrees with the checklist row.
- [x] The discovery skill and the modeler agent agree where they speak of deleting the dummy; no other rule contradicts this.
- [x] The repository's tests, typecheck and build pass.

<!-- k2:record — written by k2 only; do not edit by hand -->

## Assumptions
- A1 [unseen] A rejected dummy rule is written as '// Decision <id> (Recommendation): <rule> => Tidak dipakai.', and UTG-7 (rejected recommendations are deleted) gets that one exception.
  Why: The owner said a 'not used' answer is recorded too; UTG-7 would otherwise contradict it.
  If wrong: Change the wording in DEV-29, UTG-7, the modeler agent and the DEV-31 checklist row.
- A2 [unseen] The deletion condition holds only for a prototype whose code is carried on; a thrown-away mock-up may still be removed under DEV-16.
  Why: DEV-29 and DEV-31 apply only to carried-on prototypes, and only there are dummy rules written as Recommendations.
  If wrong: Add the same condition to DEV-16 for thrown-away prototypes.

## Handoff
DEV-31: the dummy folder is not deleted while a Recommendation taken from it is unanswered or a confirmed rule has no backend test. DEV-29: a 'not used' answer is kept as a Decision (Recommendation), needs no test; UTG-7 has that one exception to deleting rejected recommendations. Checklist rows, reviewer summary, discovery skill, modeler agent, TEMUAN and test/readme.test.ts follow. Must not break: checklist headings equal rule headings; the skill shares no 8-word run with rule text.

## Review
- 2026-12-07 standard, round 1, at 3bdc8fc: passed.
  1: DEV-31 body and row state the condition and the 'not used' answer; readme test fails with any of the three doc files reverted to main; explorer check accepts the '=> Tidak dipakai.' Decision, rejects it without '=>'.
  2: by reading: the DEV-29 clause of the reviewer summary matches the checklist row (marker state, test per confirmed built rule, no comparison with the dummy).
  3: 66/66 doc, skill and agent tests; grep and reading of DEV-16..31 and UTG-1..9 found no contradiction; the UTG-7 exception fits UTG-6 (owner's answer, with '=>' and date) and UTG-3/9.
  4: k2 brief records typecheck, test and build passing on the reviewed content (6cf27acb80); not rerun.
