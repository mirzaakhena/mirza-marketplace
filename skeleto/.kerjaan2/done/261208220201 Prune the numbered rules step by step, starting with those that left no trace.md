---
type: task
priority: medium
lane: standard
blocked_by: []
related: [261208233201, 261206220806, 261206220804]
touches: [docs, README.md, REVIEW_CHECKLIST.md, TEMUAN.md, test/readme.test.ts, skills, agents/modeler.md]
created: 2026-12-08 22:02
---

## Background
The owner, 2026-12-08, asked "dokumen aturan dipangkas atau dibiarkan?" answered "B": prune step by step, starting from the rules with no trace of use (AUDIT_PEMAKAIAN.md). Which rules go is still being decided rule group by rule group (DEFINISI_ULANG.md).

Decided so far: remove the optional rule and example about the wrapper that lets an outside tool observe gateway calls (WRP-6, the observer wrapper). The owner: "Ok saya setuju dengan saranmu sebelumnya." The wrapper feature itself and the transaction wrapper stay.

Then, to the other six candidates, the owner: "setuju". Merge "every use case can run on its own" (UC-15) into the rule that every test stands alone (KOM-15), and "interview results are written as a plaintext draft" (DEV-15) into the rule about archiving the draft (DEV-20). Keep DEV-20, ENT-9 (storage also guards the key invariants), GW-14 (dummy gateways allowed) and DEV-19 (skeleton with inline documentation).

## Request
Apply the three pruning decisions made so far, and nothing else: remove the optional rule WRP-6 with its observer wrapper example; merge UC-15 into KOM-15; merge DEV-15 into DEV-20. DEV-20, ENT-9, GW-14 and DEV-19 stay.

## Done when
- [x] WRP-6 is gone from `docs/` and `REVIEW_CHECKLIST.md`, and the observer wrapper (`GatewayObserver`, `implGatewayWrapper`) is gone from the README example, its printed output, and every document that points to it.
- [x] The `@Wrapper` feature, the transaction wrapper and the audit wrapper are unchanged in the README example.
- [x] UC-15 is gone as a rule, and KOM-15 says that every use case can be run and tested on its own, without another use case run first.
- [x] DEV-15 is gone as a rule, and DEV-20 says that interview and classification results are first written as a plaintext draft, and keeps what it said about archiving it.
- [x] The retired numbers are not reused, nothing in `docs/`, the checklist, the skills or the agents cites them, and the table of old numbers in `TEMUAN.md` maps to rules that exist.
- [x] `npm run typecheck && npm test && npm run build` passes.

## Out of scope
- Removing or merging any other rule.
- Merging the test rules into one document (261206220806).

<!-- k2:record — written by k2 only; do not edit by hand -->

## Assumptions
- A1 [unseen] Retired rule numbers (WRP-6, UC-15, DEV-15) are never reused. The merged draft rule stays DEV-20 in docs/proses/pengembangan.md; if the discovery skill test needs the cited rule in tahap-depan.md, the skill step and the test are adjusted, not the placement.
  Why: DEV-12 and DEV-21 were retired this way; the owner said merge DEV-15 into the archiving rule.
  If wrong: Move the text back under its old number.
- A2 [technical] GatewayWrapper stays as a naming example in WRP-1 and the naming tables (a wrapper that reads the main marker); CLAUDE.md 1.1 item 11 and older TEMUAN.md notes that say observer are left as they are
  Why: The ticket removes the observer wrapper (GatewayObserver, implGatewayWrapper); these are a naming convention, a purpose statement and history, not pointers to the example
  If wrong: Reword the examples in docs/teknis/wrapper.md and komponen.md (and the readme test that asserts the WRP-1 sentence), or CLAUDE.md item 11

## Decisions
- Lane standard: rule text plus the runnable README example and the document tests.

## Handoff
Pruned three numbered rules by owner decision: WRP-6 and the observer wrapper example are gone, UC-15 is folded into KOM-15, DEV-15 into DEV-20 (both titles widened; checklist rows must match them). Numbers WRP-6, UC-15, DEV-15 must not be reused; a test guards this. The discovery skill now cites DEV-20 from pengembangan.md, and its test reads that one section besides tahap-depan.md. AUDIT_PEMAKAIAN.md, audit/ and older TEMUAN.md notes still cite the old numbers as history.

## Review
- 2026-12-09 standard, round 1, at 316cfd7: passed.
  1: git grep: retired number and observer names only in AUDIT_PEMAKAIAN.md, TEMUAN.md history and the retired-number test; README example run from a copy prints exactly the shown output, no GatewayWrapper line
  2: wrappers.ts block main vs HEAD removes only the observer type, alias and function; transaction and audit code identical; src/ unchanged; run shows commit, rollback, audit enter/leave
  3: no UC-15 heading or row; KOM-15 heading equals its checklist title; body says each use case runs and is tested without another run first (wording judged by reading)
  4: no DEV-15 heading or row; DEV-20 heading equals its row title; by reading, it keeps the DEV-15 draft content and the archiving paragraph is unchanged
  5: script: 131 headings match 131 checklist rows; retired numbers neither reused nor cited; 78 rows of the TEMUAN table cite only existing rules, T26 reads 'dihapus' (removed)
  6: typecheck, test and build passed at submit on this exact content (bcdd920ac2), not rerun
  note: TEMUAN.md has two sections numbered 38 (F2); CLAUDE.md item 11 and ACT-4 reason still mention observing (F3); GatewayWrapper naming example (A2) accepted

## Follow-ups
- F1 [open] The skeleto plugin version stays 0.4.0 although rule text changed; earlier rule changes raised it, so installed copies may not pick up the change.
- F2 [open] TEMUAN.md has two sections numbered 38 ('Tes kombinasi dan halamannya dihapus' and 'Pemangkasan pertama aturan bernomor'), so a reference to 'TEMUAN section 38' is ambiguous; renumber the pruning section to 39.
- F3 [open] After the observer wrapper was removed, two sentences still speak of observing as if something provided it: CLAUDE.md section 1.1 item 11 lists 'observer' among the ways other tools read an application (nothing provides one now), and the reason under ACT-4 in docs/teknis/action.md names 'pengamat' among the readers of a handler. Decide whether to drop the word in both.
