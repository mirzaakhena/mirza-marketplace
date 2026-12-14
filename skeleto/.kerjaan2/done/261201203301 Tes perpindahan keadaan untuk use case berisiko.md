---
type: task
priority: low
lane: standard
labels: []
blocked_by: []
related: [261201203302, 261201204107]
touches: [explorer/src, explorer/example, explorer/test, explorer/README.md, docs/konsep/use-case.md, REVIEW_CHECKLIST.md, docs/README.md, test/readme.test.ts]
created: 2026-12-01 20:33
---

## Background

Penanda transisi (`@UseCase {"transitions": ...}`) hanya klaim: tidak ada penugasan status di kode untuk dicocokkan, sehingga penanda bisa berbohong tanpa ada yang tahu. Pemilik menyetujui penjagaan bertahap (TEMUAN.md bagian 21, butir 7): pemeriksaan statis di explorer dulu, lalu tes perpindahan wajib untuk use case berisiko (uang, saldo, pembayaran, pembatalan), sisanya reviewer. Pemeriksaan statisnya ada di tiket 261201133003; tiket ini mengerjakan bagian tes. Keputusan bentuknya sudah diambil pemilik (2026-12-02).

## Request

Bangun penjagaan tes perpindahan menurut keputusan pemilik (2026-12-02, lihat pertanyaan di bawah): use case berisiko ditandai `"risk": true` di JSON `@UseCase`; explorer mengekspor pembantu tes yang menjalankan use case pada gateway di memori dan menegaskan keadaan sebelum dan sesudah terhadap penanda transisinya; hasilnya ditulis ke berkas terstruktur yang dibaca viewer, dan tes dijalankan sebelum `build`.

## Done when

- [x] Kunci `"risk": true` di JSON `@UseCase` dikenal: ada di daftar kunci yang dikenal di `check` (nilai selain boolean adalah error), dibaca pembaca sebagai bidang use case, dan tertulis sebagai aturan di `docs/` dan `REVIEW_CHECKLIST.md` dengan tingkat yang benar (nomor aturan baru, nomor lama tidak dipakai ulang).
- [x] Explorer mengekspor pembantu tes (subpath paket `skeleto-explorer`, TypeScript) yang menjalankan sebuah use case pada gateway di memori, menegaskan keadaan sebelum dan sesudah terhadap `transitions` penandanya (termasuk keadaan turunan lewat `derivedFrom`), dan menulis berkas hasil terstruktur; letak berkas dan bentuknya ditulis di README explorer, tanpa konfigurasi.
- [x] Contoh perpustakaan di `explorer/example/` dapat dijalankan oleh tes (gateway di memori hanya untuk tes, tidak mengubah bahwa contoh tidak dinyalakan sebagai aplikasi); sedikitnya dua use case (mis. `ReturnBook`, `PayFine`) bertanda `"risk": true` dengan tes perpindahan yang gagal bila perpindahan yang terjadi tidak sama dengan penandanya (dibuktikan dengan mengubah salah satu penanda).
- [x] `build` membaca berkas hasil dan menandai use case berisiko tanpa hasil lolos pada tab di halaman Queue dan di ringkasannya; tes dijalankan sebelum `build` (tertulis di README explorer). `check` tidak membaca berkas hasil, hanya memeriksa kuncinya.
- [x] Pemeriksaan pada contoh yang sengaja dikurangi (satu tes dihapus) menandai use case berisiko itu; semua teks berbahasa Inggris.
- [ ] (owner) Pemilik menjalankan tes contoh, membuka viewer, dan melihat use case berisiko yang diuji dan yang tidak; `npm run typecheck`, `npm test`, dan `npm run build` lulus.

## Out of scope

Penerapan pada nukitu; tes kombinasi (tiket 261201203302).

<!-- k2:record — written by k2 only; do not edit by hand -->

## Questions
- Q1 [answered] How is a use case marked risky? Options: (a) key "risk": true in the @UseCase JSON; (b) inferred from names or entities; (c) a list kept in a test file. Recommended: (a), no new marker and check can count it.
  → Option (a) (owner, 2026-12-02): a risky use case is marked by the key "risk": true in its @UseCase JSON; no new marker, and check can count risky use cases without a transition test. The known-key list for @UseCase gains 'risk'. (owner, 2026-12-02)
- Q2 [answered] Shape of a transition test and how the explorer learns one exists? Options: (a) a helper exported by the explorer that runs the use case on in-memory gateways, asserts before/after against the marker and records a structured result file the viewer reads; (b) static reading of test names. Recommended: (a), and decide it together with 261201203302 Q1 so both use one mechanism.
  → Option (a) (owner, 2026-12-02): the explorer exports a test helper that runs the use case on in-memory gateways, asserts before/after against the marker and writes a structured result file the viewer reads; tests run before build. Decide together with 261201203302 Q1 so both use one mechanism. (owner, 2026-12-02)

## Assumptions
- A1 [unseen] The test helper is a subpath export of the explorer package; where the result file is written and its shape are chosen by the worker and written in explorer/README.md; build reports risky use cases without a passing result, check does not read the result file
  Why: Owner answered: viewer reads a structured result file and tests run before build, so the report belongs to build; check works on code only
  If wrong: Make check read the file or move the report; one function each
- A2 [unseen] Result files live at <root>/../.skeleto/transitions/<UseCase>.json, one file per use case; a use case is proven only if every transition of its marker has a passing case and the marker is unchanged since
  Why: No configuration, deterministic per application, stale results detected
  If wrong: Change resultsDir in explorer/src/result.ts and whyUnproven
- A3 [unseen] WaiveFine is marked risky on purpose and left without a test in the example, so the viewer shows tested and untested
  Why: Done-when asks the owner to see both
  If wrong: Add a WaiveFine test to explorer/test/example_transition.test.ts

## Decisions
- Amended Done-when to the landed explorer (VIEWS list, English labels, linkify, owner look line); owner answers recorded

## Manual checks
- M1 [waiting] (item 6) 1. cd explorer && npm test
  2. npx tsx src/cli.ts build example /tmp/viewer
  3. open /tmp/viewer/queue.html, tab 'Risky, not proven': only WaiveFine is listed; index.html card for Queue mentions it
  4. change a marker in example/usecase/pay_fine.ts to another 'to', run npm test: PayFine test fails.
  5. at the repo root npm run typecheck, npm test, npm run build pass

## Handoff
Added the risk key (UC-22) and transition tests. Reader gives UseCase.risk; check validates the key only. src/transition.ts exports assertTransition (subpath skeleto-explorer/transition): observe, act, observe, assert the move is in the marker transitions, derived states mapped through derivedFrom; it writes <root>/../.skeleto/transitions/<useCase>.json. src/result.ts reads results; build lists risky use cases without a passing, fresh, fully covering result on the Queue tab and index card. Explorer npm test wipes .skeleto first. Must not break: one test file per use case (results are per process), and build tests must not depend on .skeleto content. 261201203302 should reuse assertTransition/results.

## Review
- 2026-12-02 standard, round 1, at a41a1d2: passed.
  1: keys.ts lists risk, non-boolean errors; UseCase.risk read; UC-22 in docs and REVIEW_CHECKLIST (Wajib); explorer npm test 109 pass in copy
  2: assertTransition via subpath ./transition, derivedFrom handled, writes .skeleto/transitions/<uc>.json; README documents it
  3: example tests pass; PayFine marker changed to Waived made npm test fail 'moved Unpaid -> Paid, but the marker writes Unpaid -> Waived'
  4: build after tests lists WaiveFine on Queue Risky tab, index card says 1 risky use case unproven; check ignores results
  5: WaiveFine untested is flagged; with PayFine marker changed build lists PayFine too
  6: owner line; M1 steps followable
  note: .skeleto/ is git-ignored (check-ignore confirmed), explorer is private with files [dist], plugin does not reference it, so no leak. Stale results caught by marker comparison; build alone on a fresh clone shows all unproven, documented. ./transition export points at src .ts: fine while private.
