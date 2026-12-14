---
type: task
priority: medium
lane: light
labels: []
blocked_by: []
related: []
touches: [explorer/src/view]
created: 2026-12-05 19:48
---

## Background

Di beberapa tabel viewer explorer, kolom yang isinya pendek menyempit sampai isinya pecah per huruf. Pemilik (2026-12-05): di halaman Plan (misalnya tab Supporting query) "value kolom nomor index `#` hanya muat satu karakter akibatnya nomor 2 digit malah wrapped" (10 tampil sebagai 1 di atas 0); dan di halaman Entity "ada tabel yang value dari field nya wrap": kolom Type menampilkan "strin/g", "numbe/r", dan nama field panjang seperti deadlineRecordedAt? terpatah. Perbaikan serupa sebelumnya hanya dilakukan khusus di halaman Queue. Dugaan penyebab bersama: aturan tampilan dasar mengizinkan teks dipatah di mana saja, sehingga tabel menganggap kolom boleh sesempit satu huruf.

## Request

Di semua halaman viewer, isi sel tabel yang pendek (nomor, nama tipe, nama field, id, status, nama area atau aktor) tidak pernah pecah per huruf; kolom teks panjang (deskripsi, arti, alasan) yang mengambil sisa lebar dan dipatah di antara kata. Diperbaiki sekali di gaya bersama, bukan halaman per halaman.

## Done when

- [x] Di halaman Plan, nomor dua dan tiga digit di kolom `#` tampil dalam satu baris.
- [x] Di halaman Entity, tipe (`string`, `number`, `Date`, dan tipe yang lebih panjang) dan nama field tampil utuh tanpa pecah per huruf.
- [x] Semua tabel lain di viewer (Actors, Areas, Queue, Impact, Complexity, Combinations, Rejections, State, dan seterusnya) diperiksa: tidak ada kata pendek yang pecah per huruf pada lebar laptop sekitar 1280 piksel.
- [x] Teks yang sangat panjang tanpa spasi (misalnya path berkas) tetap tidak membuat halaman melebar keluar layar; tabel boleh digulir ke samping pada lebar telepon.
- [x] Perbaikan khusus halaman Queue yang sudah ada tetap berlaku atau digantikan oleh aturan bersama tanpa kemunduran.
- [x] Tes HTML hasil build diperbarui; `npm run typecheck`, `npm test`, `npm run build` lulus.
- [ ] (owner) Pemilik melihat halaman Plan dan Entity untuk Nukitu di peramban.

<!-- k2:record — written by k2 only; do not edit by hand -->

## Manual checks
- M1 [waiting] (item 7) 1. Build and open the Nukitu explorer.
  2. Open Plan, tab Supporting query: # shows 10 on one line.
  3. Open Entity: Type shows string/number whole, long field names not split.

## Handoff
Changed the shared base CSS in packages/explorer/src/view/style.ts: body overflow-wrap anywhere -> break-word. Anywhere let table columns shrink to one letter; break-word keeps cells as wide as their longest word, long text still wraps between words, and an unbroken string widens the table inside its .scroll container. Queue-specific rules remain. Build test asserts the new rule.
