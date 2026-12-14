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
The rule documents are shipped with the plugin and read by agents in application repositories. There, the board tickets, `TEMUAN.md` and the Skeleto `CLAUDE.md` do not exist, and `CLAUDE.md` belongs to the application. Yet the documents refer to them: "`CLAUDE.md` section 4" in the base-of-components document, "`CLAUDE.md` section 1.1" and a ticket number in the built-in kinds document, about 19 mentions of `TEMUAN.md` in six documents, and ticket numbers in several status tables. Several documents also keep notes that something is "not yet decided by the owner" or "to be researched" inside a rule document, so a reader cannot tell whether the rule binds.

## Request
Remove from `docs/` every reference to a ticket, to `TEMUAN.md` and to the Skeleto `CLAUDE.md`. Where the reference carried a fact a reader needs, say the fact in the document itself or point to `README.md`. Move the open-question notes out of the rule documents to `TEMUAN.md` or the backlog, so that what remains in `docs/` is binding.

## Done when
- [x] A search of `docs/` finds no ticket number, no `TEMUAN` and no reference to the Skeleto `CLAUDE.md`.
- [x] No rule document keeps a note saying a point is undecided or to be researched; each such note exists in `TEMUAN.md` or the backlog.
- [x] Status tables that were stale (for example the claim in the debt document that a reviewer checks ids "until the explorer exists") are correct or removed.
- [x] `npm test` passes, including the document tests.

## Out of scope
- Rule numbers, titles and meaning do not change.

<!-- k2:record — written by k2 only; do not edit by hand -->

## Handoff
Removed every ticket number, TEMUAN reference and Skeleto CLAUDE.md reference from docs/. Facts they carried now point to README.md or are stated inline. Open-question notes (external-tool contract, ready-made wrappers, controllers, bounded-context language, identity, core size, the 'Usulan' legend row) left docs/ and live in TEMUAN.md section 37. Rule numbers, titles and meaning unchanged. Do not reintroduce TEMUAN or ticket references into docs/; they dangle in application repos.

## Review
- 2026-12-06 standard, round 1, at 598425a: sent back.
  2: undecided notes remain in a rule document, not moved to TEMUAN.md or backlog. docs/proses/tahap-depan.md line 95 says 'bentuk kodenya belum ditetapkan' and line 97 says '(sementara, keputusan pemilik, 2026-12-04; bentuk final belum ditetapkan)' about the @Area marker. Found with: grep -rn 'belum ditetapkan' docs/. TEMUAN.md section 37 lists 6 moved notes, none about @Area. Fix: record the open @Area form in TEMUAN.md (or backlog) and make the docs text state only what binds, or reword. Also check with grep for 'sementara' and 'belum' once more for same kind.
  1: proved by grep -rniE 'TEMUAN|[0-9]{12}|CLAUDE.md|tiket|ticket' docs/: only DEV-24 (application's own CLAUDE.md) and the word 'tiket' in UTG-1/DEV-24 remain; acceptable.
  3: proved by reading diff: utang-teknis 'sampai ada, reviewer' reworded, ticket-numbered rows in use-case.md/entity.md cleaned, wrapper status row removed.
  4: not rerun; the brief states typecheck, test and build passed on this exact content (20aa0e655b).
- 2026-12-06 standard, round 2, at 167a607: passed.
  1: grep -rniE 'TEMUAN|[0-9]{12}|CLAUDE.md' docs/ leaves only DEV-24 (application's own CLAUDE.md); carried from round 1, docs diff since only touches tahap-depan.md.
  2: grep for 'belum ditetapkan|kelak|ditunda|akan diteliti|belum diputuskan pemilik' in docs/ finds no undecided-rule note (kelak hits are plain prose); the @Area notes at tahap-depan.md 95/97 are removed and recorded in TEMUAN.md section 37.
  3: carried from round 1, code untouched.
  4: not rerun; brief states typecheck/test/build passed on 6f87fa3b8c.
