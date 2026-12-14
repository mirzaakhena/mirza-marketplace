---
type: task
priority: low
lane: standard
labels: []
blocked_by: []
related: [261201204101]
touches: []
created: 2026-12-02 21:08
---

## Background

Pemilik (2026-12-02) khawatir bahwa bila jumlah use case bertambah banyak, kolom use case di peta komponen akan memanjang ke bawah tanpa batas (sekarang 16 use case sudah membuat halaman sangat panjang pada zoom kecil). Pemilik belum memutuskan cara menanganinya dan meminta tiket ini sebagai pengingat; untuk sementara dibiarkan seperti sekarang. Pilihan yang diajukan pialang:

- **A. Kelompok per aktor yang bisa dilipat:** use case dikelompokkan di bawah aktornya dan kelompok bisa dilipat atau dibuka; kelompok yang dilipat hanya satu kotak berisi jumlah use case, dengan garis ke gateway digabung dan diberi angka. Panjang daftar bergantung pada jumlah aktor, bukan jumlah use case.
- **B. Mode fokus:** klik gateway, sistem luar, atau aktor, lalu hanya yang terhubung ditampilkan dan sisanya disembunyikan (bukan hanya diredupkan seperti sekarang). Cocok untuk menjawab "siapa yang memakai gateway ini".
- **C. Pecah per area bisnis:** satu halaman per area (Core, Supporting, Generic dari `docs/AREAS.md`), bukan satu peta untuk semuanya.
- **D. Kotak pencarian** untuk meloncat ke use case tertentu.

Rekomendasi pialang: A dan B bersama (A menjaga ukuran peta terkendali secara bawaan, B menjawab penelusuran tanpa gulir panjang); C layak nanti bila aplikasi benar-benar besar; D murah dan bisa menyusul.

## Request

Pengingat saja: saat pemilik siap, putuskan pilihan di atas bersama pemilik (satu per satu), lalu ubah tiket ini menjadi tiket pembangunan atau pecah menjadi beberapa. Jangan dikerjakan sebelum pemilik memutuskan.

## Done when

- [ ] Pemilik memutuskan pilihan mana yang dibangun (A, B, C, D, atau gabungannya) dan keputusannya tercatat di tiket ini.
- [ ] Tiket pembangunan untuk pilihan yang diputuskan dibuat dengan syarat selesai yang jelas, dan tiket ini ditutup merujuknya.

## Out of scope

Membangun salah satu pilihan sebelum ada keputusan pemilik.
