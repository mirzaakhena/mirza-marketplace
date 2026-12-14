---
type: feature
priority: low
lane: standard
labels: []
blocked_by: [261201211203]
related: []
touches: []
created: 2026-12-01 20:41
---

## Background

Diusulkan sebagai tampilan tambahan untuk viewer baru (2026-12-01), dengan tujuan memperlihatkan kompleksitas backend dalam bentuk yang mudah dipahami, dibaca dari kode saja tanpa dokumen terpisah. Bentuk tampilan di prototipe `~/Workspace/skeleto-lab/viewer` (kabel `wires.mjs`, menu di bilah atas, satu item sekali tampil, geser dan zoom) menjadi acuannya. Pemilik belum memutuskan tiket ini dikerjakan atau dibatalkan; keputusannya belakangan. Peta keadaan menunjukkan perpindahan, tetapi bukan siapa yang melakukannya sepanjang hidup sebuah entity. Swimlane menjawab itu dengan bentuk yang paling mudah dibaca orang bisnis.

## Request

Swimlane per tipe keadaan: aktor sebagai baris, fase atau keadaan sebagai kolom, panah transisi di antaranya, dengan jalur utama ditebalkan. Transisi karena waktu masuk baris "Sistem". Memakai `phases` bila ada.

## Done when

- [ ] Setiap aktor yang melakukan transisi pada tipe keadaan itu mendapat satu baris, ditambah baris Sistem untuk transisi waktu dan jadwal.
- [ ] Kelahiran, jalur utama, transisi turunan, dan transisi yang belum dibangun dibedakan seperti pada peta keadaan.
- [ ] Klik panah membuka sequence use case-nya.
- [ ] Dibaca dari kode saja, tanpa konfigurasi atau dokumen dari aplikasi, dan ditautkan dari bilah navigasi.
- [ ] Dites terhadap data yang dihasilkan pembaca pada contoh perpustakaan dan satu contoh kecil kedua.
- [ ] Mendukung terang dan gelap serta layar sempit.

## Out of scope

Proses yang melintasi beberapa entity dalam satu gambar.
