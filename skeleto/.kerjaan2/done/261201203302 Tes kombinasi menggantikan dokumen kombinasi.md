---
type: task
priority: low
lane: standard
labels: []
blocked_by: [261201203301]
related: [261201203301]
touches: [explorer/src, explorer/example, explorer/test, explorer/README.md]
created: 2026-12-01 20:33
---

## Background

`docs/scenarios/kombinasi-*.md` di nukitu adalah katalog sekitar 60 kombinasi per peran (keadaan, apa yang dilihat, boleh atau ditolak, nasib uang). Pemilik memutuskan (TEMUAN.md bagian 21, butir 10): arah akhirnya tes yang dapat dijalankan, satu kombinasi satu tes, dibangun bertahap dari yang berisiko, sementara markdown menyusut. Belum diputuskan: bagaimana viewer membaca hasil tes (helper yang menegaskan sekaligus merekam, atau pembacaan statis).

## Request

Bangun pola tes kombinasi di atas pembantu tes yang sama dengan tes perpindahan (261201203301): satu kombinasi satu tes, hasilnya berkas terstruktur yang dibaca viewer, dibuktikan pada contoh perpustakaan (keputusan pemilik 2026-12-02).

## Done when

- [x] Pola tes kombinasi (keadaan sebelum, kejadian, yang boleh dan ditolak, akibatnya) memakai pembantu tes yang sama dari 261201203301 (fungsi kedua di modul yang sama, satu mekanisme, berkas hasil yang sama); polanya tertulis di README explorer dan di `docs/` bila menyentuh aturan, dan menyatakan bahwa kolom tampilan layar milik frontend dan di luar cakupan.
- [x] Pola terbukti pada sedikitnya tiga kombinasi di contoh perpustakaan, termasuk satu yang ditolak, dan tesnya gagal bila akibatnya diubah.
- [x] Viewer punya satu `View` baru di `VIEWS` (`explorer/src/build.ts`) yang menampilkan kombinasi per peran atau per keadaan dari berkas hasil, dan pesan yang jelas bila berkas hasil tidak ada (tes belum dijalankan); label berbahasa Inggris; tanpa URL eksternal dan lebar tetap baru.
- [x] Tes pada HTML hasil `build` untuk contoh perpustakaan dan satu contoh kecil kedua; kedua skema warna ada.
- [ ] (owner) Pemilik melihat halaman kombinasi di peramban pada tema terang dan gelap; `npm run typecheck`, `npm test`, dan `npm run build` lulus.

## Out of scope

Memindahkan kombinasi nukitu satu per satu; menghapus berkas markdown di nukitu.

<!-- k2:record — written by k2 only; do not edit by hand -->

## Questions
- Q1 [answered] How does the viewer read combination tests? Options: (a) helper that asserts and writes structured output (tests must run before build); (b) static parsing of test names and bodies. Recommended: (a); parsing test bodies is guessing, which the other views avoid.
  → Option (a) (owner, 2026-12-02): the same test helper as the transition tests (261201203301 Q2) runs the combination tests and writes a structured result file the viewer reads; tests run before build; one mechanism for both. (owner, 2026-12-02)

## Decisions
- Waits for 261201133005 too: its third Done-when line needs a viewer to show the combinations in
- Amended Done-when to the landed explorer (VIEWS list, English labels, linkify, owner look line); owner answers recorded

## Manual checks
- M1 [waiting] (item 5) 1. In the repo run npm test, then node explorer build to an out folder (skeleto-explorer build explorer/example out).
  2. Open out/combinations.html in a browser.
  3. Switch the theme light and dark. You should see tabs By actor and By state with PayFine and CancelReservation rows, refused ones marked.

## Handoff
Added assertCombination beside assertTransition in explorer/src/transition.ts; both write through one record() into .skeleto/transitions/<useCase>.json (new optional key combinations, type CombinationCase in result.ts). Views now get results via Links.results and a third argument of cards. New combinationView (combinations.html, by actor / by state) is last in VIEWS. Must not break: transition and combination tests of one use case stay in one test file (parallel files overwrite the result file); build.test.ts page list and nav labels include Combinations.

## Review
- 2026-12-02 standard, round 1, at 372299b: passed.
  1: assertCombination is 2nd function in transition.ts, shares record() and result file; README and UC-22 state pattern and screen column out of scope (read diff)
  2: ran combination.test.ts + example_transition.test.ts via k2 test: 15/15; PayFine allowed and 2 refused, CancelReservation refused; wrong after/outcome/before test fails
  3: combinationView last in VIEWS; tabs by actor/state, empty-state message, English labels; no-result test passes
  4: combination.test.ts builds library example and small app, both colour schemes asserted; passed
  5: (owner) M1 has cold-start steps with expected result; typecheck/test/build passed per brief
  note: one-file rule is a silent trap (per-process Map, no detection, only README); not blocking; follow-up written

## Follow-ups
- F1 [ticketed] explorer/src/transition.ts: assertTransition/assertCombination keep written cases only in an in-process Map, and node --test uses one process per file. If two test files cover the same use case, the later silently overwrites the earlier result file; nothing detects it, only explorer/README.md warns. Fix: make record() merge with the file on disk by case name, plus a two-process test.
  → 261202154001
