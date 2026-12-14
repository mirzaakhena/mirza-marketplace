---
type: task
priority: medium
lane: standard
labels: []
blocked_by: []
related: [261201211204, 261202101001]
touches: [explorer/]
created: 2026-12-01 21:12
---

## Background

Potongan dari tiket yang tadinya satu (dipecah atas persetujuan pemilik, 2026-12-01): 261201133005 (kerangka, navigasi, indeks, antrean), 261201211203 (peta keadaan dan kabel bersama), 261201211204 (sequence), 261201211205 (diagram entity). Lanjutan tiket pembaca kode dan pemeriksaan (261201133003): tampilan viewer baru dibangun dari kode saja, tanpa peta JSON tulis tangan. Prototipe acuannya ada di repo `~/Workspace/skeleto-lab` (folder `viewer/`: `read.mjs`, `wires.mjs`, `diagram.mjs`, `state-map.mjs`, `entity-view.mjs`, `sequence-view.mjs`, `queue-view.mjs`, `build.mjs`), bersama contoh perpustakaan di `src/`. Prototipe itu sudah memuat semua tampilan di bawah dan keputusan desainnya tercatat di TEMUAN.md bagian 21, butir 9 sampai 20.

## Request

Tampilan peta keadaan per tipe keadaan beserta modul kabel bersama (`wires`) yang juga dipakai diagram entity.

## Done when

- [x] Peta keadaan satu halaman per tipe keadaan: kolom dari `phases` (atau dari jarak keadaan awal), kabel tegak lurus bersudut membulat dengan jembatan di persilangan, nomor pada garis dengan tabel di bawahnya (kelahiran bernomor 0 dan di urutan pertama), jalur utama (`main`), transisi waktu (`timed`) dibedakan dari transisi use case, transisi dari use case yang masih kerangka (`UseCase.planned` atau `skeleton`) dibedakan sebagai belum dibangun, transisi turunan dihitung dari `derivedFrom` dan ditandai, sorotan jalur saat kursor di atas keadaan, geser dan zoom dengan ukuran pas saat dibuka; judul keadaan dari baris pertama JSDoc ditampilkan apa adanya (judul lebih dari 40 karakter hanya peringatan `check`, tidak dipotong).
- [x] Modul kabel (`wires`) dapat dipakai tampilan lain tanpa menyalin kode (diagram entity memakainya), dan dites langsung: tidak ada persilangan tanpa jembatan, kabel tidak menembus kotak pada contoh yang diuji.
- [x] Tampilan ini adalah satu `View` yang ditambahkan ke daftar `VIEWS` di `explorer/src/build.ts` (kerangka, bilah navigasi, dan indeks tidak diubah selain itu); semua label berbahasa Inggris; statis, dibaca dari kode, aplikasi tidak pernah dinyalakan; teks yang memuat `(:<id>)` ditautkan lewat `linkify` bukan ditulis ulang; tidak ada URL eksternal dan tidak ada lebar tetap baru.
- [x] Tes pada HTML hasil `build` untuk contoh perpustakaan dan satu contoh kedua yang lebih kecil: halaman ada, kedua skema warna ada, isi pokok (lihat baris di atas) ada; tanpa peramban tanpa kepala dan tanpa dependensi baru.
- [ ] (owner) Pemilik melihat hasilnya di peramban pada tema terang dan gelap dan pada lebar telepon.
- [x] `npm run typecheck`, `npm test`, dan `npm run build` lulus.
## Out of scope

Sequence dan diagram entity.

<!-- k2:record — written by k2 only; do not edit by hand -->

## Assumptions
- A1 [unseen] One page per state type is file state-<Type>.html with one nav card per state (label = state title), so the shell and nav stay unchanged
  Why: VIEWS cards drive nav and index; no change to page.ts
  If wrong: Replace the per-state cards with one States card and a picker
- A2 [unseen] assertFrame in build.test.ts ignores the inside of <svg> for the fixed-width rule and takes the expected page list as a parameter
  Why: diagram geometry needs width attributes; panZoom reads them
  If wrong: Revert those two lines of the test

## Decisions
- Done-when updated to the landed shell (VIEWS list, skeleton/planned, linkify, English labels, tests on HTML plus an (owner) look); runs beside 211204; both append to VIEWS in build.ts (one-line conflict, merge queue)
- Overlap with bug 261202101001 (id cell css in view/style.ts): no dependency, both add css, merge queue settles it

## Manual checks
- M1 [waiting] (item 5) 1. Run: npx tsx explorer/src/cli.ts build explorer/example /tmp/viewer-out.
  2. Open /tmp/viewer-out/state-LoanStage.html in a browser.
  3. See columns Pengajuan / Masa pinjam / Selesai, numbered wires with bridges where they cross, dashed timed wire, table below with row 0 first.
  4. Hover a state: its wires light up; drag and zoom work; the diagram fits on open.
  5. Repeat in dark mode and at phone width (narrow window); also open state-BookAvailability.html (derived).

## Handoff
Adds the state map view (explorer/src/view/state.ts, one page per @State type, state-<Type>.html, one nav card each) and the shared wiring module explorer/src/view/wires.ts (drawWires: pure, returns svg plus geometry; wrap). Entity diagram can reuse drawWires with nodes carrying body/h and edges with outDy. wireCss and focusScript live in view/style.ts. Known limit: two wires leaving side-by-side boxes at the same height can share a short stretch (only asserted absent on the example). Do not drop the svg exemption in assertFrame; sequence ticket also appends to VIEWS and may need to adjust the pages list in assertFrame.

## Review
- 2026-12-02 standard, round 1, at caea22d: passed.
  1: built example; LoanStage has phase columns, main+timed wires, bridge arcs, 'not built yet' row, birth row 0 first; BookAvailability shows derived-from; build tests pass (long title kept whole, no ellipsis); 40-char limit is a check warning in check/title.ts
  2: wires.ts standalone, used by state.ts; wires.test.ts passes: every crossing bridged, no run through a box on example states and a dense model
  3: only the VIEWS line changed in build.ts; no http URLs in built pages; no fixed widths outside svg; small-fixture test asserts (:id) linked
  4: ran build.test.ts and wires.test.ts (13 pass); assertFrame covers both colour schemes; no new dependency
  5: (owner) M1 has cold-start steps with expected result; not judged
  6: k2 test record on this content; not rerun
  note: pan/zoom, hover focus and phone width judged by reading only (no browser); known limit: side-by-side boxes may share a short stretch, asserted absent only on examples
