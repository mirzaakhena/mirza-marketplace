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

Diusulkan sebagai tampilan tambahan untuk viewer baru (2026-12-01), dengan tujuan memperlihatkan kompleksitas backend dalam bentuk yang mudah dipahami, dibaca dari kode saja tanpa dokumen terpisah. Bentuk tampilan di prototipe `~/Workspace/skeleto-lab/viewer` (kabel `wires.mjs`, menu di bilah atas, satu item sekali tampil, geser dan zoom) menjadi acuannya. Pemilik belum memutuskan tiket ini dikerjakan atau dibatalkan; keputusannya belakangan. Saat peta skenario JSON dibuang, label penolakan bersyarat (di nukitu 116 buah) kehilangan rumahnya; sekarang penolakan ada di kode sebagai `throw`, dengan kata-kata dari `// Step:`.

## Request

Halaman daftar semua aturan yang menolak: tiap `throw` dengan kondisinya (judul dari `Step`, atau teks kodenya), use case dan entity yang bersangkutan, dan jenis galatnya bila ada. Dapat disaring menurut entity, aktor, dan teks, dan dapat dikelompokkan per entity atau per use case.

## Done when

- [x] Setiap `throw` yang dapat dijangkau dari sebuah use case tampil sekali dengan kondisinya, tempatnya (`berkas:baris`), dan use case-nya.
- [x] Kondisi tanpa `Step` ditandai sebagai peringatan "belum ada kata-kata bisnis" dengan jumlahnya.
- [x] Klik sebuah aturan membuka sequence use case-nya pada cabang itu.
- [x] Tampilan ini adalah satu `View` yang ditambahkan ke daftar `VIEWS` di `explorer/src/build.ts` dan ditautkan dari bilah navigasi; label berbahasa Inggris; dibaca dari kode saja, statis, aplikasi tidak pernah dinyalakan; teks yang memuat `(:<id>)` lewat `linkify`; tidak ada URL eksternal dan tidak ada lebar tetap baru.
- [x] Tes pada HTML hasil `build` untuk contoh perpustakaan dan satu contoh kecil kedua, kedua skema warna ada; tanpa peramban tanpa kepala dan tanpa dependensi baru.
- [ ] (owner) Pemilik melihat hasilnya di peramban pada tema terang dan gelap dan pada lebar telepon; `npm run typecheck`, `npm test`, dan `npm run build` lulus.

## Out of scope

Menelusuri `throw` di dalam fungsi domain (entity) yang dipanggil use case; boleh menjadi lanjutan.

<!-- k2:record — written by k2 only; do not edit by hand -->

## Assumptions
- A1 [unseen] Use cases not built yet (planned/skeleton) are left out of the rules page
  Why: their only throw is the 'not built yet' gap, not a business rule; the Sequence page draws no flow for them either
  If wrong: drop the filter in rulesOf in rejection.ts

## Decisions
- Amended Done-when to the landed explorer (VIEWS list, English labels, linkify, owner look line); owner answers recorded
- 2026-12-02 moved to backlog: Not chosen by the owner yet; the owner decides which extra diagrams are built (asked next).
- Not blocked by 155702: it reads throws in use case flows only, which 155701 already shaped; runs beside 155703 (explorer/src/check, docs) since this touches explorer/src/view and build.ts only

## Manual checks
- M1 [waiting] (item 6) 1. cd to the repo, run: npx tsx explorer/src/cli.ts build explorer/example /tmp/viewer-out
  2. Open /tmp/viewer-out/rejections.html in a browser, light then dark theme, then phone width.
  3. See 17 rules, a warning '11 of 17 ... no business wording yet', filters and grouping working.
  4. Click a rule: the sequence opens with that throw arrow thicker.

## Handoff
Adds the Rejections view (explorer/src/view/rejection.ts, in VIEWS). FlowNode throw now carries line, worded and error; alt branches carry worded; a BusinessError throw's text is now its message, not its code (golden file regenerated). Skeleton/planned use cases are skipped. Sequence page accepts #useCase/line and marks the throw arrow with that data-line. Must not break: the example golden file, the assertFrame page list and nav list in build.test.ts.

## Review
- 2026-12-02 standard, round 1, at 88e1e57: passed.
  1: rejection tests pass; library example builds 17 rules with file:line and use case
  2: built page shows '11 of 17 rules have no business wording yet'; small example asserts 1 of 4
  3: href sequence.html#uc/line and data-line asserted in test; mark() script read only, no browser
  4: rejectionView in VIEWS and nav; assertFrame on both examples; linkify; static
  5: two tests run by name and pass; no new dependency
  6: owner line, not blocking; M1 steps followable from cold start
  note: label change hits only BusinessError(code,msg); in golden only the skeleton, not drawn by Sequence: no regression
  note: A1 hides only not-built-yet gaps, no business rule; fine
- 2026-12-02 conflict resolution, at 5e5de42: passed.
  1: explorer build.test.ts all 28 pass after merge, rejections tests included
  2: rejections warning asserted in those tests
  3: data-line and sequence link asserted; unchanged by merge
  4: VIEWS holds actorView and rejectionView; assertFrame passes on both examples
  5: tests pass, no new dependency
  6: owner line, not blocking; M1 still followable
  note: rejections.html twice in assertFrame target list (line 58) is a harmless duplicate, just a redundant assert; could drop one
