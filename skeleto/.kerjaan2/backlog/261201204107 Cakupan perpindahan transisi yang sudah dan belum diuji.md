---
type: feature
priority: low
lane: standard
labels: []
blocked_by: [261201211203, 261201203301, 261201203302]
related: []
touches: []
created: 2026-12-01 20:41
---

## Background

Diusulkan sebagai tampilan tambahan untuk viewer baru (2026-12-01), dengan tujuan memperlihatkan kompleksitas backend dalam bentuk yang mudah dipahami, dibaca dari kode saja tanpa dokumen terpisah. Bentuk tampilan di prototipe `~/Workspace/skeleto-lab/viewer` (kabel `wires.mjs`, menu di bilah atas, satu item sekali tampil, geser dan zoom) menjadi acuannya. Pemilik belum memutuskan tiket ini dikerjakan atau dibatalkan; keputusannya belakangan. Penanda transisi hanya klaim sampai ada tes yang membuktikannya (tiket tes perpindahan dan tes kombinasi). Tampilan ini mengubah klaim itu menjadi angka yang terlihat.

## Request

Pada peta keadaan, tiap transisi ditandai sudah atau belum punya tes (menurut hasil tes perpindahan atau tes kombinasi), dengan ringkasan persentase per tipe keadaan dan daftar transisi berisiko yang belum diuji.

## Done when

- [ ] Sumber status tes (keluaran terstruktur dari tes) tertulis dan dibaca tanpa konfigurasi.
- [ ] Transisi yang diuji, tidak diuji, dan diuji tetapi gagal dibedakan di peta dan di tabel.
- [ ] Use case berisiko tanpa tes menonjol di ringkasan.
- [ ] Dibaca dari kode saja, tanpa konfigurasi atau dokumen dari aplikasi, dan ditautkan dari bilah navigasi.
- [ ] Dites terhadap data yang dihasilkan pembaca pada contoh perpustakaan dan satu contoh kecil kedua.
- [ ] Mendukung terang dan gelap serta layar sempit.

## Out of scope

Cakupan baris atau cabang kode.
