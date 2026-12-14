---
type: task
priority: high
lane: standard
labels: []
blocked_by: []
related: []
touches: []
created: 2026-12-06 22:08
---

## Background
Two parts of the process documents disagree. DEV-7 and DEV-12 say Supporting and Generic areas are not started before they are needed, and are built only as far as the recorded debt of Core needs. But UTG-5 (owner, 2026-12-01) allows a skeleton in any area, DEV-19 asks for skeletons of all candidate use cases, and DEV-22 schedules all six phases, down to Generic commands, without the condition "needed by Core". DEV-13 also makes one area one session, while DEV-22 orders queries across areas by area and name. An agent that follows all of them cannot tell which one wins.

## Request
Make the process documents say one thing, following the owner's two decisions (see Owner decisions): Supporting and Generic are built in full after Core, in the order of DEV-22; DEV-12 is rewritten or retired (its number is never reused) and DEV-7 and DEV-11 keep Core first and finished before Supporting starts; DEV-13 says one area is worked by one session at a time, a later session may continue it, the per-use-case loop is unchanged, and parallel sessions stay for different Supporting and Generic areas.

## Owner decisions
- Part 1 (2026-12-07): DEV-22 wins. Supporting and Generic are built in full after Core, in the order of DEV-22. DEV-12 ("only as far as Core needs") is rewritten or retired; DEV-7 and DEV-11 keep Core first and finished before Supporting starts. Owner's words: "Saya setuju usulmu soal aturan DEV-22 yang menang."
- Part 2 (2026-12-07): the order of work is DEV-22's. One area is worked by one session at a time; a later session may continue it, because earlier decisions are in the code. The per-use-case loop of DEV-13 is unchanged; parallel sessions stay for different Supporting and Generic areas once the main entities exist. Owner's words: "Saya menyetujui usulmu." The owner added a wish that things shared by many parts (entities, fields) are decided by one session only; that is a separate question, not part of this ticket.

## Done when
- [x] The owner's two answers are recorded in their own words in `docs/proses/pengembangan.md`, where the rules they change are.
- [x] DEV-7, DEV-11, DEV-12, DEV-13, DEV-19 and DEV-22 no longer contradict each other; a reader following all of them gets one process.
- [x] The review checklist rows for these rules match the new text.
- [x] The one-line mentions in the skeleto skill and in the modeler agent of these rules are corrected where they said otherwise; the larger cutting of the skill is another ticket.
- [x] `npm test` passes, including the document tests.

## Out of scope
- Rules for things shared between areas (ticket 261207045701).

<!-- k2:record — written by k2 only; do not edit by hand -->

## Handoff
DEV-22 now wins: Supporting and Generic are built in full after Core (DEV-7/11 keep Core first and finished, DEV-14). DEV-12 is retired and removed (number not reused, like DEV-21); TEMUAN old P11 remapped to DEV-11, DEV-22; numbering list in test/readme.test.ts lost 12. DEV-13: one area one session at a time, later session may continue, parallel only for different Supporting/Generic areas; owner quotes recorded there. Do not reintroduce a DEV-12 citation: a test rejects it.

## Review
- 2026-12-07 standard, round 1, at d289b36: passed.
  1: DEV-13 in docs/proses/pengembangan.md quotes both owner answers verbatim with 2026-12-07; DEV-22 cites it (read in diff)
  2: read DEV-7, 11, 13, 14, 19, 22 and the summary; all say Core first and finished, then Supporting/Generic in full in DEV-22 order; grep for DEV-12, sejauh, dibutuhkan utang finds no stale text (only the new 'not only as far as' sentences)
  3: checklist DEV-12 row removed, DEV-13 row retitled; test/readme.test.ts numbering list updated; npx tsx --test test/readme.test.ts: 40 pass
  4: SKILL.md and agents/modeler.md one-liners corrected, no DEV-12 left
  5: brief records the full suite passing on this content; I re-ran the document tests, 40/40 pass
  note: DEV-7 'not designed' for Supporting/Generic vs DEV-19 skeletons of all candidates is reconciled by an explicit sentence in DEV-7
