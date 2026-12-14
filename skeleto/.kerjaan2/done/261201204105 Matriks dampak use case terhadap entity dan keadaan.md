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

Diusulkan sebagai tampilan tambahan untuk viewer baru (2026-12-01), dengan tujuan memperlihatkan kompleksitas backend dalam bentuk yang mudah dipahami, dibaca dari kode saja tanpa dokumen terpisah. Bentuk tampilan di prototipe `~/Workspace/skeleto-lab/viewer` (kabel `wires.mjs`, menu di bilah atas, satu item sekali tampil, geser dan zoom) menjadi acuannya. Pemilik belum memutuskan tiket ini dikerjakan atau dibatalkan; keputusannya belakangan. Pertanyaan umum untuk perubahan: "kalau saya ubah entity ini, use case mana yang terkena". Datanya sudah ada di penanda transisi dan panggilan fungsi domain.

## Request

Matriks dengan baris use case dan kolom entity (dikelompokkan dengan tipe keadaannya). Sel menunjukkan hubungan: melahirkan, menggerakkan keadaan, memanggil fungsi domain, atau hanya membaca lewat gateway. Menunjuk sel membuka sorotan baris dan kolom.

## Done when

- [x] Halaman Impact: matriks baris use case, kolom entity (dikelompokkan dengan tipe keadaannya); hubungan dibedakan dan dijelaskan dalam legenda: melahirkan dan menggerakkan keadaan (dari `transitions`), memanggil fungsi domain milik entity (dari panggilan yang terbaca), dan hanya membaca lewat gateway, yang dibaca dari nama tipe entity di tipe parameter dan tipe kembalian gateway yang dipakai use case itu; tidak ada tebakan lain dan tidak membaca isi fungsi gateway.
- [x] Entity tanpa use case yang melahirkannya, dan use case tanpa hubungan ke entity mana pun, ditandai; menunjuk sel menyorot baris dan kolomnya; klik sel membuka sequence use case atau kartu entity-nya.
- [x] Tampilan ini adalah satu `View` yang ditambahkan ke daftar `VIEWS` di `explorer/src/build.ts` dan ditautkan dari bilah navigasi; label berbahasa Inggris; dibaca dari kode saja (tanpa konfigurasi atau dokumen dari aplikasi), statis, aplikasi tidak pernah dinyalakan; teks yang memuat `(:<id>)` lewat `linkify`; tidak ada URL eksternal dan tidak ada lebar tetap baru.
- [x] Tes pada HTML hasil `build` untuk contoh perpustakaan dan satu contoh kecil kedua (halaman ada, isi pokok ada, kedua skema warna ada); tanpa peramban tanpa kepala dan tanpa dependensi baru.
- [ ] (owner) Pemilik melihat hasilnya di peramban pada tema terang dan gelap dan pada lebar telepon; `npm run typecheck`, `npm test`, dan `npm run build` lulus.
## Out of scope

Membaca hubungan dari isi fungsi gateway (membaca atau menulis menurut nama metode).

<!-- k2:record — written by k2 only; do not edit by hand -->

## Questions
- Q1 [answered] 'Only reads through a gateway': no marker says which entity a gateway serves, and the ticket forbids guessing. Options: (a) from entity type names in the gateway's parameter and return types; (b) drop that relation. Recommended: (a), it is read, not guessed.
  → Option (a) (owner, 2026-12-02): the relation 'only reads through a gateway' is read from the entity type names in the gateway's parameter and return types (read, not guessed). (owner, 2026-12-02)

## Decisions
- Amended Done-when to the landed explorer (VIEWS list, English labels, linkify, owner look line); owner answers recorded

## Manual checks
- M1 [waiting] (item 5) 1. npm run build -w explorer.
  2. npx tsx explorer/src/cli.ts build explorer/example /tmp/impact and open /tmp/impact/impact.html.
  3. Switch light/dark theme and narrow to phone width.
  4. See the matrix scrolls inside its box, hovering a cell lights its row and column, clicking opens the sequence.

## Handoff
Adds the Impact page (explorer/src/view/impact.ts, appended to VIEWS). Relations per use case and entity: born and moves from transitions via the state type's entity, domain from flow calls of functions in the entity's file, reads from entity names in the parameter and return types of the gateway contract type the use case takes (new Gateway.mentions in read.ts, golden JSON regenerated). Reads is shown only when no stronger relation exists. Page is always built, even with no data. assertFrame now expects impact.html and an Impact bar link. Do not read gateway bodies.

## Review
- 2026-12-02 standard, round 1, at 8da3fe7: passed.
  1: build.test.ts library-example test passes (ran it): cells for + / → / ƒ / ○ asserted per use case, legend words asserted, reads from Gateway.mentions of contract type names in read.ts, gateway bodies not read
  2: library and SMALL_IMPACT tests assert 'no use case creates it', 'touches no entity', cell links to sequence.html#name, column card link; hover/focus highlight asserted only as script presence (read the script, logic sound)
  3: impactView appended to VIEWS, Impact in bar, assertFrame (no external URL, no fixed width, both schemes) passes on all pages; linkify asserted in small fixture
  4: two tests (example + small fixture) pass, no new deps
  5: owner line, not blocking; M1 manual steps are followable and end in what to see
  note: tsc/full suite not rerun, relied on the handed-over pass; browser behaviour judged by reading only
