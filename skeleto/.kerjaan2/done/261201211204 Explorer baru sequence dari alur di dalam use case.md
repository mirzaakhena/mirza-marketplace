---
type: task
priority: medium
lane: standard
labels: []
blocked_by: []
related: [261201211203]
touches: [explorer/]
created: 2026-12-01 21:12
---

## Background

Potongan dari tiket yang tadinya satu (dipecah atas persetujuan pemilik, 2026-12-01): 261201133005 (kerangka, navigasi, indeks, antrean), 261201211203 (peta keadaan dan kabel bersama), 261201211204 (sequence), 261201211205 (diagram entity). Lanjutan tiket pembaca kode dan pemeriksaan (261201133003): tampilan viewer baru dibangun dari kode saja, tanpa peta JSON tulis tangan. Prototipe acuannya ada di repo `~/Workspace/skeleto-lab` (folder `viewer/`: `read.mjs`, `wires.mjs`, `diagram.mjs`, `state-map.mjs`, `entity-view.mjs`, `sequence-view.mjs`, `queue-view.mjs`, `build.mjs`), bersama contoh perpustakaan di `src/`. Prototipe itu sudah memuat semua tampilan di bawah dan keputusan desainnya tercatat di TEMUAN.md bagian 21, butir 9 sampai 20.

## Request

Tampilan sequence per use case, dengan alur di dalam use case dan menu di bilah navigasi.

## Done when

- [x] Sequence per use case: alur di dalam use case mengikuti `if`/`else`, `for`/`while`, `try`/`catch`, `switch`, `throw`, `continue`/`break`, panggilan gateway dan fungsi domain (dapat disembunyikan), dengan kata-kata dari komentar `// Step:`; use case kerangka (`UseCase.skeleton` atau `planned`) tampil dengan tanda belum dibangun, bukan sebagai alur kosong yang menyesatkan.
- [x] Satu use case tampil sekali, dipilih dari menu Sequence di bilah navigasi yang dikelompokkan per aktor (juga lewat tombol sebelumnya dan berikutnya serta pemilih), sehingga tidak perlu menggulir panjang; geser dan zoom.
- [x] Penyaring menurut aktor, entity, keadaan, sistem luar, status (termasuk belum dibangun), dan teks ada di panel lipat "Saring" yang menampilkan jumlah penyaring aktif dan menentukan yang bisa dipilih (label bahasa Inggris, mis. "Filter").
- [x] Tampilan ini adalah satu `View` yang ditambahkan ke daftar `VIEWS` di `explorer/src/build.ts` (kerangka, bilah navigasi, dan indeks tidak diubah selain itu); semua label berbahasa Inggris; statis, dibaca dari kode, aplikasi tidak pernah dinyalakan; teks yang memuat `(:<id>)` ditautkan lewat `linkify` bukan ditulis ulang; tidak ada URL eksternal dan tidak ada lebar tetap baru.
- [x] Tes pada HTML hasil `build` untuk contoh perpustakaan dan satu contoh kedua yang lebih kecil: halaman ada, kedua skema warna ada, isi pokok (lihat baris di atas) ada; tanpa peramban tanpa kepala dan tanpa dependensi baru.
- [ ] (owner) Pemilik melihat hasilnya di peramban pada tema terang dan gelap dan pada lebar telepon.
- [x] `npm run typecheck`, `npm test`, dan `npm run build` lulus.
## Out of scope

Peta keadaan dan diagram entity.

<!-- k2:record — written by k2 only; do not edit by hand -->

## Assumptions
- A1 [unseen] The nav-bar menu is a small optional 'menu' on Card, rendered by navBar as a drop-down next to the Sequence link
  Why: the shell had no way to show grouped entries; the Done-when asks for a menu in the nav bar
  If wrong: drop Card.menu and the dropdown in navBar; the in-page picker still reaches every use case
- A2 [unseen] Diagram shapes are paths and svg size is set by script from data-w/data-h, so the HTML has no width attribute
  Why: the shared frame test forbids width=""
  If wrong: use rect/width attributes and relax the test

## Decisions
- Done-when updated (skeleton use cases marked, English labels, shared tail lines); independent of the wires; runs beside 211203

## Manual checks
- M1 [waiting] (item 6) 1. npx tsx explorer/src/cli.ts build explorer/example out; open out/sequence.html.
  2. Check light and dark themes, and a phone-width window.
  3. Open the arrow menu next to Sequence, pick a use case; use prev/next, Filter panel, domain logic checkbox, drag and zoom. Expect one diagram at a time; Reserve/skeleton ones show a dashed not-built box.

## Handoff
Adds explorer/src/view/sequence.ts (SequenceView, one section per use case, one shown at a time, filters, pan/zoom) and appends it to VIEWS. Shell touched minimally: Card gets optional menu, navBar renders it as a drop-down, style.ts has its css. SVG shapes are paths, sized by script from data-w/data-h, so no width attributes exist in HTML (the frame test forbids them). Skeleton use cases (planned or skeleton) render a not-built box. Must not break: build.test.ts frame assertions list all three pages.

## Review
- 2026-12-02 standard, round 1, at cb8d493: passed.
  1: build.test.ts sequence tests pass (8/8 rerun); example approve_loan has try frame, throw err msg, Step wording, domain calls; BRANCHY fixture has loop/switch/jump/throw; skeleton sections have not-built box and no svg
  2: read sequence.ts: one section per use case (16 asserted), hidden except picked, picker/prev/next, nav dropdown grouped by actor on every page, shared pan/zoom script; browser behaviour by reading only
  3: collapsed details.filterbox with active count label and actor/entity/state/system/status/text selects; asserted in tests
  4: diff touches build.ts VIEWS (+1 line), a small optional Card.menu in page.ts and css; labels English; linkify used; no external URL in built html (grep); no width attrs; no package.json change
  5: example and small BRANCHY fixture both tested, assertFrame covers both colour schemes; no headless browser
  6: (owner) Manual checks M1 has cold-start steps ending in what to see
  7: k2-recorded pass of typecheck/test/build on this content; not rerun
  note: pan/zoom with hidden sections relies on _fit at render; unverifiable without a browser
