---
type: bug
priority: medium
lane: light
labels: []
blocked_by: []
related: [261201211204]
touches: [explorer/]
created: 2026-12-02 11:20
---

## Background

Pemilik memeriksa halaman Sequence di browser (2026-12-02) dan melihat bahwa sebagian besar diagram sequence tidak memiliki kepala panah: garis pesan tampil tanpa ujung, sehingga arah pesan tidak terbaca (contoh: "Sistem menagih denda keterlambatan", `implAssessFine`). Hanya satu contoh lain yang kepala panahnya tampil (contoh: "Pustakawan menyetujui peminjaman", `implApproveLoan`).

Penyelidikan awal pada HTML hasil `build` untuk contoh perpustakaan: halaman sequence memuat 29 elemen `<marker id="arrow">` dengan id yang sama (satu di tiap diagram), dan 171 garis memakai `marker-end="url(#arrow)"`. Id ganda di satu halaman tidak sah. Browser memakai elemen pertama dengan id itu untuk semua rujukan; bila diagram yang memuat penanda pertama itu sedang tersembunyi (hanya satu use case yang tampil sekaligus), kepala panah di diagram lain tidak digambar. Ini dugaan yang cocok dengan gejalanya tetapi belum dibuktikan di browser.

## How to reproduce

1. Di folder `explorer`, jalankan `npx tsx src/cli.ts build example <folder keluaran>`.
2. Buka `sequence.html` di browser, lalu pilih beberapa use case berbeda dari menu.
3. Lihat bahwa sebagian besar diagram tanpa kepala panah, dan satu atau dua diagram memilikinya.

## Request

Setiap diagram sequence menampilkan kepala panah pada semua pesan, apa pun use case yang sedang tampil dan urutan tampilnya. Perbaiki penyebabnya, bukan gejalanya, dan periksa apakah halaman lain (peta keadaan, diagram entity) punya id ganda yang sama.

## Done when

- [x] Tidak ada id ganda di halaman mana pun hasil `build` (sequence, peta keadaan, entity, queue, indeks), dan setiap `marker-end` merujuk id yang ada di diagram yang sama; tes pada HTML hasil build memeriksanya dan gagal bila ada id ganda.
- [x] Pada contoh perpustakaan, kepala panah tampil di semua diagram sequence, bukan hanya yang pertama; pekerja membuktikannya (mis. dengan tangkapan layar atau pemeriksaan hasil render) pada sedikitnya tiga use case yang berbeda.
- [ ] (owner) Di browser, beberapa use case dipilih berganti-ganti dan semuanya menampilkan kepala panah.

## Out of scope

Bentuk atau warna panah; isi diagram.

<!-- k2:record — written by k2 only; do not edit by hand -->

## Manual checks
- M1 [waiting] (item 3) 1. In explorer run npx tsx src/cli.ts build example <out>.
  2. Open <out>/sequence.html.
  3. Switch between several use cases, also toggling domain logic. Every message line should end in an arrow head.

## Handoff
Cause: every sequence svg defined <marker id=arrow>; duplicate ids made browsers use the first one, which is in a hidden diagram, so heads vanished. Each diagram has two variants (domain and plain), so the marker id is now arrow-<useCase>-<variant>. Test in explorer/test/build.test.ts checks all built pages for duplicate ids and marker-end resolution. Keep marker ids unique per diagram if adding variants.
