---
type: task
priority: medium
lane: light
labels: []
blocked_by: []
related: []
touches: [explorer/src/view]
created: 2026-12-04 18:15
---

## Background

Halaman Impact menjawab "kalau saya mengubah entity ini, use case mana yang ikut terkena?" lewat tabel silang: baris use case, kolom entity, sel berisi tanda membuat (+), memindahkan tahap (→), memanggil fungsi domain (ƒ), atau hanya membaca lewat gateway (○). Di aplikasi nyata dengan 30 entity dan 137 use case, judul kolom terjepit sampai pecah per huruf, tabelnya sebagian besar kosong, dan peringatan "no use case creates it" muncul di hampir setiap kolom sehingga tidak berguna. Pemilik (2026-12-04) menyetujui usulan mengganti bentuknya menjadi satu tab per entity: "ikut saran kamu, yang penting rapi".

## Request

Halaman Impact tidak lagi berupa tabel silang. Setiap entity punya satu tab (gaya tab seperti halaman Queue). Isi tab adalah tabel use case yang menyentuh entity itu, dengan kolom yang menyatakan hubungannya: membuat, memindahkan tahap, memanggil fungsi domain, hanya membaca. Bacaan hubungannya tetap sama seperti sekarang (dari transisi, panggilan fungsi domain, dan nama tipe di gateway), tanpa tebakan baru. Peringatan disampaikan dengan rapi: entity yang tidak dibuat use case mana pun ditandai sekali di tab-nya, dan use case yang tidak menyentuh entity mana pun dikumpulkan di satu tempat, bukan ditempel di setiap baris.

## Done when

- [x] Halaman Impact tidak memuat tabel silang lagi; ada satu tab per entity, berlabel nama entity dan jumlah use case yang menyentuhnya, dikelompokkan atau diurutkan sehingga mudah dicari.
- [x] Isi tab: tabel use case yang menyentuh entity itu, dengan hubungannya (membuat / memindahkan tahap / memanggil fungsi domain / hanya membaca) terbaca tanpa harus menghafal simbol; nama use case tertaut ke sequence-nya, dan ada tautan ke kartu entity.
- [x] Entity yang tidak dibuat use case mana pun diberi satu catatan di tab-nya; entity tanpa use case sama sekali tetap punya tab dengan pesan bahwa belum ada use case yang menyentuhnya.
- [x] Use case yang tidak menyentuh entity mana pun dikumpulkan di satu tempat (misalnya tab terpisah atau satu ringkasan), tidak ditempel sebagai peringatan per baris.
- [x] Tidak ada teks yang pecah per huruf pada layar laptop biasa (sekitar 1280 piksel); pada lebar telepon tetap bisa dibaca.
- [x] Tautan langsung ke satu entity (`impact.html#NamaEntity`) membuka tab-nya.
- [x] Tes HTML hasil build diperbarui; `npm run typecheck`, `npm test`, `npm run build` lulus.
- [ ] (owner) Pemilik melihat halaman Impact di peramban, tema terang dan gelap.

<!-- k2:record — written by k2 only; do not edit by hand -->

## Manual checks
- M1 [waiting] (item 8) 1. Run the explorer build on an app and open impact.html in a browser.
  2. Click a few entity tabs and the 'No entity' tab; open impact.html#Loan directly.
  3. Switch to light and dark theme and narrow the window to phone width. Expect readable tabs and tables in both.

## Handoff
Impact page (packages/explorer/src/view/impact.ts) is no longer a cross table. One tab per entity, grouped by state type using the shared tabScript from style.ts; panel id is the entity name so impact.html#Name opens it. Each panel lists touching use cases with words for the relation. Unborn entities get one note; use cases touching nothing sit in one 'No entity' tab. touchesOf is unchanged: do not change how touches are read. Tests in test/build.test.ts use panelOf/relationsOf helpers.

## Review
- 2026-12-04 conflict resolution, at 76e34bf: passed.
  Sole conflict in build.test.ts impact test: main (261204180901) swapped the index card check for a nav link check; this ticket swapped the cross-table checks for per-entity tab checks. Resolution keeps both unchanged and adds nothing; tests passed on the merged content.
