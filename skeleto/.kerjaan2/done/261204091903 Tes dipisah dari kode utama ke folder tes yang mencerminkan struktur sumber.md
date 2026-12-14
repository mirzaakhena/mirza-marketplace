---
type: feature
priority: high
lane: standard
labels: []
blocked_by: [261204104801]
related: [261204091906]
touches: [docs/teknis/komponen.md, docs/konsep/use-case.md, docs/README.md, README.md, REVIEW_CHECKLIST.md, test/readme.test.ts, agents/modeler.md, skills/skeleto/SKILL.md, packages/explorer/src/check.ts, packages/explorer/src/check, packages/explorer/test, packages/explorer/README.md, TEMUAN.md]
created: 2026-12-04 09:19
---

## Background

Keputusan pemilik (2026-12-04), disampaikan lewat sesi "Desain aplikasi flash sale" atas nama pemilik. Pemilik menguji proses "dari kode frontend saja, agent membangun backend dengan aturan Skeleto" dengan Nukitu sebagai studi kasus: agent modeler sudah menghasilkan kerangka 32 entity dan 135 use case (semua Planned). Tujuan pemilik: pengembangan yang mudah, cepat, dan nyaman, dengan nol dokumen terpisah; dokumentasi menyatu dengan kode. Semua keputusan ini juga harus diketahui skill `skeleto` (dan skill tahap depan bila menyangkut tahap itu).

Aturan sekarang menaruh tes use case di sebelah berkasnya (`<use case snake>.test.ts`, KOM-8 di dokumen teknis komponen dan aturan berkas tes di konsep use case). Pemilik terganggu oleh "ledakan" jumlah berkas di folder sumber karena tes berdampingan dengan kode. Keputusan: tes dipisah dari kode utama. Usulan bentuk yang disepakati: folder tes yang mencerminkan folder sumber persis, misalnya `src/usecase/contract/contract_accept.ts` dan `test/usecase/contract/contract_accept.test.ts`, supaya hubungan kode dan tes tetap bisa ditebak mesin tanpa konfigurasi. `check` bisa menolak tes yatim (tes tanpa berkas sumber pasangannya).

## Request

Tes aplikasi berada di folder tes terpisah yang mencerminkan folder sumber, hubungan tes dan kodenya bisa ditebak tanpa konfigurasi, dan tes yang tidak punya pasangan ditolak pemeriksaan.

## Done when

- [x] (owner) Kalimat aturan baru tentang letak tes disetujui pemilik, menggantikan aturan "di sebelahnya".
- [x] Semua dokumen praktik, skill, dan agent yang menyebut letak tes diselaraskan, termasuk tabel letak berkas dan tabel nama use case.
- [x] `check` explorer menolak tes yatim dan menyebut berkasnya, dengan tes.
- [x] Fitur explorer yang memasangkan tes dengan use case (bila ada) membaca letak baru.
- [x] Contoh aplikasi di repo mengikuti letak baru dan tetap lulus.
- [x] Keputusan tercatat di TEMUAN.md; typecheck, tes, dan build lulus.

## Out of scope

Letak tes inti Skeleto sendiri (sudah di folder tes).

<!-- k2:record — written by k2 only; do not edit by hand -->

## Questions
- Q1 [answered] Where is the test folder, and how does check find it? Recommended: 'test/' at the application root beside 'src/', mirroring the path below src/ (src/usecase/contract/contract_accept.ts <-> test/usecase/contract/contract_accept.test.ts); 'skeleto-explorer check <dir>' looks in <dir>/../test, the same way the transition results already live in <dir>/../.skeleto. No option or config.
  → setuju (test/ di akar aplikasi bersebelahan dengan src/, mencerminkan path di bawah src/; check mencari di <dir>/../test; tanpa opsi atau konfigurasi) (owner, 2026-12-04)
- Q2 [answered] Which tests does the rule cover? Recommended: every *.test.ts in test/ must mirror an existing source file under src/ (use case, entity, memory gateway alike); the one integration test main.test.ts stays at the project root as KOM-11 says and is exempt; non-test helper files in test/ (seeds, shared fixtures) are allowed anywhere and not checked. Alternative: move the integration test to test/main.test.ts.
  → setuju (setiap *.test.ts di test/ wajib punya pasangan di src/; main.test.ts tetap di akar proyek dan dikecualikan; berkas pembantu bukan tes bebas dan tidak diperiksa) (owner, 2026-12-04)
- Q3 [answered] What does check say about a *.test.ts still inside src/ (the old 'next to it' place)? Options: (a) error naming the file and its new place under test/; (b) warning; (c) nothing. Recommended: (a), the rule then has one form only, as the owner prefers for exports (CLAUDE.md 4.2).
  → setuju saranmu (opsi a: error yang menyebut berkas dan letak barunya di test/) (owner, 2026-12-04)

## Assumptions
- A1 [unseen] The decision goes in a new section appended at the end of TEMUAN.md, numbered with the next free number when the ticket merges (renumbered on rebase if a sibling landed first).
  Why: TEMUAN.md sections are numbered in order (last is 23) and several tickets of this batch append one; the merge queue settles order
  If wrong: Renumber the section
- A2 [unseen] A source file without a test is not reported; only orphan tests (no source file at the mirrored path) are errors, and an application without a test/ folder has nothing to check.
  Why: The ticket asks only to refuse orphans; coverage of transitions is 261201204107's
  If wrong: Add a warning for untested files in a follow-up
- A3 [unseen] The README example (docs/ tests such as src/usecase/stock/stock_transfer.test.ts and test/readme.test.ts, which runs *.test.ts files docs/ adds) moves to test/usecase/stock/stock_transfer.test.ts; REVIEW_CHECKLIST and every docs/ code block path are updated with it.
  Why: The ticket says the example application follows the new place; lessons say docs code blocks are excerpts or whole files at new paths
  If wrong: Move the file back
- A4 [unseen] Explorer pairs tests with use cases only through the result files keyed by use case name (.skeleto/transitions/<useCase>.json), not by test path, so that Done when line is met by checking and stating it, with no code change unless the worker finds a path-based pairing.
  Why: explorer/src/result.ts keys results by use case name
  If wrong: Change the pairing in a follow-up
- A5 [confirmed] The orphan lookup applies only when the directory checked is named src; any other directory (such as the explorer example) has no test folder beside it
  Why: The explorer example's ../test is the explorer's own test folder, which mirrors nothing and would all be orphans
  If wrong: Drop the basename check in packages/explorer/src/check/tests.ts
  Confirmed by owner, 2026-12-04
- A6 [confirmed] The gap test moves from test/gaps.test.ts to gaps.test.ts at the project root beside main.test.ts
  Why: Q2 exempts only the root main.test.ts; a gaps test in test/ would itself be an orphan
  If wrong: Move it back and exempt it in check/tests.ts
  Confirmed by owner, 2026-12-04

## Decisions
- Lane standard: rule change plus a new check error in explorer and moved example tests; cheap to undo but not text only
- Not solo, no blocker: runs beside 261204091901; 261204091906 and 261204092303 wait for it because they read the test-to-source mapping it defines
- Explorer paths in this ticket's text (explorer/...) mean packages/explorer/... once 261204104801 has landed; this ticket waits for it
- 2026-12-04 moved to todo: Owner approved wave 1 (2026-12-04)

## Manual checks
- M1 [ok] (item 1) 1. Read KOM-8 in docs/teknis/komponen.md (table rows for tests and the sentence below it) and TEMUAN.md section
  25.
  2. You should see tests at test/<path under src/>/<snake>.test.ts, main.test.ts and gaps.test.ts at the project root, and no 'next to it' rule.
  Checked by owner, 2026-12-04

## Handoff
Tests now live in test/ beside src/, mirroring the path (src/usecase/a/b.ts -> test/usecase/a/b.test.ts). New explorer check group packages/explorer/src/check/tests.ts (called from command.ts runCheck, not through checkApp): errors for a *.test.ts left in src/ and for orphan tests under test/; only when the dir is named src. Gap test moved to root gaps.test.ts. KOM-8, use-case.md, REVIEW_CHECKLIST, SKILL.md, explorer README, TEMUAN 25 and test/readme.test.ts updated. Must not break: readme.test.ts excerpts (source imports unchanged, test imports go ../../../src/).

## Review
- 2026-12-04 standard, round 1, at afdf50e: passed.
  1: owner line, not blocking; M1 gives cold-start steps (read KOM-8 and TEMUAN 25) ending in what to see
  2: grep of docs/, skills/, agents/, README, REVIEW_CHECKLIST, explorer README finds no leftover 'next to it' rule; KOM-8, use-case.md table and UC-13, root gaps.test.ts, SKILL.md updated; readme.test.ts docs-code-block and gap-test tests pass
  3: check_tests.test.ts 6/6 pass; CLI on a crafted project gave exactly two errors (src/usecase/a/old.test.ts with its new place, ../test/entity/ghost.test.ts orphan), exit 1; mirrored test, helper, root main.test.ts silent
  4: by reading plus grep of packages/explorer/src: results keyed by use case name, assertTransition takes root explicitly; no path-based pairing exists
  5: docs example test at test/usecase/stock/stock_transfer.test.ts mirrors its source and passes (readme tests); check packages/explorer/example still 0 errors
  6: TEMUAN.md section 25 present; typecheck/test/build passed per k2 on 8f9d6801d7 (not rerun)
  note: old-place test asserts includes('usecase/a.test.ts') && includes('test/usecase/a.test.ts'); first is implied by second. CLI run proved it
  note: checkTests runs only in 'check', not via checkApp, so build never shows these errors
