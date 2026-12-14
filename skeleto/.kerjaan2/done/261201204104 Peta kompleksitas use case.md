---
type: feature
priority: low
lane: standard
labels: []
blocked_by: []
related: []
touches: [explorer/src/view]
created: 2026-12-01 20:41
---

## Background

Diusulkan sebagai tampilan tambahan untuk viewer baru (2026-12-01), dengan tujuan memperlihatkan kompleksitas backend dalam bentuk yang mudah dipahami, dibaca dari kode saja tanpa dokumen terpisah. Bentuk tampilan di prototipe `~/Workspace/skeleto-lab/viewer` (kabel `wires.mjs`, menu di bilah atas, satu item sekali tampil, geser dan zoom) menjadi acuannya. Pemilik belum memutuskan tiket ini dikerjakan atau dibatalkan; keputusannya belakangan. Pemilik ingin memperlihatkan kompleksitas backend; belum ada tampilan yang membandingkan use case dari sisi kerumitan.

## Request

Halaman berisi satu batang per use case, diurutkan dari yang terumit: jumlah cabang, perulangan, panggilan gateway, panggilan domain, penolakan, `Assumption` dan `TechDebt` yang terbuka. Skor gabungan dan rumusnya ditulis di halaman. Klik batang membuka sequence-nya.

## Done when

- [x] Halaman Complexity: satu batang per use case, diurutkan dari yang terumit; skor adalah jumlah biasa, bobot 1 setiap butir, dari cabang (`if`, `switch`), perulangan, panggilan gateway, panggilan fungsi domain, `throw`, dan `Assumption` serta `TechDebt` yang masih terbuka yang ada di dalam fungsi use case itu (menurut `owner` penanda); angka dihitung dari alur yang dibaca pembaca.
- [x] Rumus dan bobotnya tertulis di halaman dan didefinisikan di satu tempat dalam kode (bobot bisa diubah di sana nanti); ambang bawaan 15 dapat diatur di halaman (bukan berkas konfigurasi) dan use case yang melebihinya ditandai.
- [x] Dapat disaring menurut aktor dan entity dan diurutkan menurut tiap kolom; klik batang membuka sequence use case itu.
- [x] Tampilan ini adalah satu `View` yang ditambahkan ke daftar `VIEWS` di `explorer/src/build.ts` dan ditautkan dari bilah navigasi; label berbahasa Inggris; dibaca dari kode saja (tanpa konfigurasi atau dokumen dari aplikasi), statis, aplikasi tidak pernah dinyalakan; teks yang memuat `(:<id>)` lewat `linkify`; tidak ada URL eksternal dan tidak ada lebar tetap baru.
- [x] Tes pada HTML hasil `build` untuk contoh perpustakaan dan satu contoh kecil kedua (halaman ada, isi pokok ada, kedua skema warna ada); tanpa peramban tanpa kepala dan tanpa dependensi baru.
- [ ] (owner) Pemilik melihat hasilnya di peramban pada tema terang dan gelap dan pada lebar telepon; `npm run typecheck`, `npm test`, dan `npm run build` lulus.
## Out of scope

Riwayat perubahan (git) atau metrik kode di luar alur use case.

<!-- k2:record — written by k2 only; do not edit by hand -->

## Questions
- Q1 [answered] The complexity score needs a formula before work starts. Recommended: plain sum, weight 1 each, of branches, loops, gateway calls, domain calls, throws, open Assumption and TechDebt; default threshold 15. Confirm or give weights.
  → Agreed (owner, 2026-12-02): the complexity score is a plain sum, weight 1 each, of branches (if, switch), loops, gateway calls, domain calls, throws, open Assumption and TechDebt; default threshold 15 marks a use case complex. Start simple; weights can change later in one place. (owner, 2026-12-02)

## Assumptions
- A1 [unseen] Open Assumption and TechDebt count when their marker's owner is the use case function; Decision, Recommendation, Step do not count
  Why: Owner formula names only open Assumption and TechDebt; Decision is the answer, so it is closed
  If wrong: Change the filter in the single scoring function

## Decisions
- Amended Done-when to the landed explorer (VIEWS list, English labels, linkify, owner look line); owner answers recorded

## Manual checks
- M1 [waiting] (item 6) 1. npm run build in explorer, run the viewer build on explorer/example.
  2. Open complexity.html.
  3. Check light/dark/phone width; change threshold, filters, click headers and a bar.

## Handoff
Added explorer/src/complexity.ts (WEIGHTS, KINDS, DEFAULT_THRESHOLD, complexityOf) and view/complexity.ts (table with bars, formula, threshold, actor/entity filters, sortable columns, bar links to Sequence). Registered in VIEWS; factsOf in sequence.ts is now exported. Score counts if/else-if (closing else not counted), switch, loops, gateway and domain calls, throws, and Assumption/Gap/Planned/Shortcut markers owned by the use case. Tests: assertFrame base page list and nav labels now include Complexity.

## Review
- 2026-12-02 standard, round 1, at 3f87b5c: passed.
  1: built the library example: 15 rows sorted descending by score; hand-counted RequestLoan (2 if, 3 gateway, 1 domain, 2 throw, 1 Assumption = 9) matches page; BRANCHY fixture test asserts 6
  2: WEIGHTS/KINDS/DEFAULT_THRESHOLD in explorer/src/complexity.ts only; page formula printed from them; threshold input value=15 and live flagging in script (read, not run in a browser)
  3: actor/entity selects, sortable headers, bar links sequence.html#name matching section ids in sequence.ts; asserted in HTML tests; client script judged by reading only
  4: complexityView in VIEWS, nav test lists Complexity, linkify on titles, English labels, no external URL; assertFrame covers no fixed width
  5: two build tests (library example, BRANCHY) plus assertFrame on both colour schemes; brief records typecheck/test/build passing on this content
  6: (owner) M1 holds cold-start steps; does not block
  note: closing else not counted and try/catch not counted as branch; reasonable reading of 'if, switch'. Gap/Planned/Shortcut counted as TechDebt, all always open (A1). Handoff says 16 rows, example has 15; test compares to useCases.length so harmless.
- 2026-12-02 conflict resolution, at 1b2c6ec: passed.
  Conflicts only in build.ts and build.test.ts: VIEWS and imports hold both impactView and complexityView; assertFrame pages and nav links list both Impact and Complexity. Both intents kept, nothing extra; brief records tests passing on merged content.
