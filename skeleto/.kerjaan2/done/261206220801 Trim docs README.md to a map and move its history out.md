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
`docs/README.md` is the first rule document an agent reads when it applies the skeleto skill. About 85 lines are a useful map (purpose, scope, data principles, layers, how to review, document list, how to read a rule). The other 90 lines are a history of owner decisions and a table that maps old rule numbers (B, T, P) to new ones. That history already lives in git and in `TEMUAN.md`, some of it says it no longer applies, and the section "Lingkup" appears twice. Rule numbers are never reused, and a repository test checks the structure of these documents.

## Request
Make `docs/README.md` only a map: purpose, scope (once), data principles, the two layers, how to review, the document list and how to read a rule. Move the history of decisions and the old-number table out of it, to `TEMUAN.md`, without losing any decision. The owner decided (2026-12-06): the old-number table goes to `TEMUAN.md` as well, and the checklist stops pointing to it, because old numbers are no longer used in applications.

## Done when
- [x] `docs/README.md` is about 85 lines and has each section once.
- [x] Every owner decision that was written in the removed history can still be found in `TEMUAN.md` or in the rule it concerns.
- [x] No rule document points the reader to the old-number table in `docs/README.md`.
- [x] The table of old rule numbers is moved to `TEMUAN.md`, and the sentence in `REVIEW_CHECKLIST.md` that sends a reviewer to that table is removed.
- [x] The repository tests that read the old-number table are changed to follow it, and `npm test` passes.

<!-- k2:record — written by k2 only; do not edit by hand -->

## Handoff
docs/README.md is now a 95-line map (Lingkup merged into one section). Decision history and the B/T/P old-number table moved verbatim to TEMUAN.md section 36. REVIEW_CHECKLIST.md no longer points to the table. test/readme.test.ts reads the table from TEMUAN.md; it needs rows matching '| B1 | ...' there, so keep that format.

## Review
- 2026-12-06 standard, round 1, at 7183179: passed.
  1: wc -l docs/README.md = 95 (ticket says about 85, accepted); grep '^#' shows each section once, Lingkup merged into one
  2: every removed non-blank line of docs/README.md was checked with a line-by-line grep against the lines added to TEMUAN.md section 36; only the intro and Lingkup lines were absent, and those remain in the README
  3: grep for 'pemetaan' and 'README.md#' across md/ts files finds no link to the old table; README Status only names TEMUAN section 36
  4: table with B/T/P rows is in TEMUAN.md section 36; REVIEW_CHECKLIST.md diff removes exactly the sentence pointing to the table
  5: test/readme.test.ts now reads TEMUAN.md; ran it via k2 test: 40 pass, 0 fail; full suite passed per brief
  note: README is 10 lines over the about-85 target; Status still mentions TEMUAN 36 as history, harmless
