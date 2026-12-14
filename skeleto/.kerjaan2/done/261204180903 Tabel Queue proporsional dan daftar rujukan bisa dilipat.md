---
type: task
priority: medium
lane: light
labels: []
blocked_by: []
related: []
touches: [explorer/src/view]
created: 2026-12-04 18:09
---

## Background

Di halaman Queue, tabel (terutama tab Recommendations) tampil tidak proporsional: kolom "Where" menyempit sampai judulnya terpotong jadi "Whe/re" dan lokasi berkas pecah per beberapa huruf ke bawah, sementara kolom teks mengambil hampir seluruh lebar. Selain itu baris yang dirujuk banyak tempat menampilkan seluruh daftar rujukannya ("referred to 68×: ..." dengan puluhan lokasi berkas), sehingga satu baris memenuhi layar. Pemilik (2026-12-04): "Tabel bagian "Recommendation"-nya tampil secara sangat tidak proporsional ukuran kolomya ... Selain itu pada bagian lokasi kodenya sebaiknya dibuat bisa di collapse saja." Kesalahan yang sama terjadi di tab lain yang memakai kolom Id dan Where.

## Request

Semua tabel di halaman Queue berukuran kolom wajar: kolom Id dan Where cukup lebar untuk dibaca utuh (lokasi berkas tidak pecah per huruf; kalau harus dipatah, dipatah di garis miring), kolom teks mengambil sisanya. Daftar rujukan ("referred to N×") dilipat secara bawaan: yang terlihat hanya jumlahnya, dan daftar lokasinya terbuka saat diklik.

## Done when

- [x] Di setiap tab Queue, judul kolom tidak terpotong dan lokasi berkas tidak pecah per huruf pada layar laptop biasa (sekitar 1280 piksel).
- [x] Kolom teks (Question, Assumption, Recommendation, Decision, Reason) mengambil sisa lebar.
- [x] "referred to N×" tampil terlipat secara bawaan, menyebut jumlahnya; daftar lokasinya terbuka dengan satu klik dan bisa ditutup lagi.
- [x] "not referred to" tetap tampil seperti sekarang.
- [x] Pada lebar telepon tabel tetap bisa dibaca (menggulir ke samping boleh).
- [x] Tes HTML hasil build diperbarui; `npm run typecheck`, `npm test`, `npm run build` lulus.
- [ ] (owner) Pemilik melihat tab Recommendations di peramban, tema terang dan gelap.

<!-- k2:record — written by k2 only; do not edit by hand -->

## Manual checks
- M1 [waiting] (item 7) 1. Run the explorer build and open queue.html.
  2. Open Recommendations in light then dark theme at about 1280px.
  3. Check Where is readable, text column wide, and click 'referred to N×' to open and close the list.

## Handoff
Queue page tables in packages/explorer/src/view/queue.ts now carry column classes: c-id (Id, Layer, Use case) nowrap, c-where min 15em, c-text takes the rest. File paths get <wbr> after slashes. 'referred to N×' is a closed details.refs with the count as summary and one location per line. Page-specific css (queueCss) is passed through Page.css. Must not break: the c-* classes asserted in packages/explorer/test/build.test.ts, and 'not referred to' markup.
