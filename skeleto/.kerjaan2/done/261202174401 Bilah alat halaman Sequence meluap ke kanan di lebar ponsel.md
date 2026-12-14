---
type: bug
priority: low
lane: light
labels: []
blocked_by: []
related: [261202173101]
touches: [explorer/src/view]
created: 2026-12-02 17:44
---

## Background

Reviewer tiket 261202173101 (kotak centang di halaman Sequence) menangkap layar halaman Sequence di Chrome tanpa layar pada lebar 400 piksel dan melihat bahwa **bilah alat halaman meluap ke kanan**, melewati tepi layar, sehingga sebagian kontrolnya terpotong atau butuh geser mendatar. Reviewer menilainya sudah ada sebelum tiket itu (bukan akibat kotak centang). Pemilik meminta tiket perbaikannya (2026-12-02). Penyebab belum dibuktikan; bilah alat berisi kontrol zoom, menu filter, dan kotak centang baru.

## How to reproduce

1. Di folder `explorer`, jalankan `npx tsx src/cli.ts build example <folder keluaran>`.
2. Buka `sequence.html` pada lebar jendela sekitar 400 piksel (atau mode perangkat ponsel di browser).
3. Lihat bilah alat di atas diagram: kontrolnya melebar melewati tepi kanan layar.

## Request

Di lebar ponsel, bilah alat halaman Sequence tetap berada di dalam layar: kontrolnya terlipat ke baris berikutnya atau bergulir di dalam kotaknya sendiri, tanpa memunculkan gulir mendatar pada halaman. Periksa juga halaman viewer lain yang punya bilah alat serupa.

## Done when

- [x] Pada lebar 400 piksel (dan 360), bilah alat halaman Sequence tidak melewati tepi kanan layar dan semua kontrolnya bisa dijangkau; pekerja membuktikannya dengan tangkapan layar atau pengukuran hasil render pada sedikitnya dua lebar.
- [x] Halaman viewer lain yang memuat bilah alat serupa diperiksa dan diperbaiki dengan cara yang sama, atau pekerja menyebut bahwa tidak ada yang meluap.
- [x] Tidak ada lebar tetap baru dan tema terang dan gelap tetap benar; ada tes pada HTML hasil build yang mencegah lebar tetap pada bilah alat; seluruh tes lulus.
- [ ] (owner) Di browser pada lebar ponsel, bilah alat tidak meluap.

## Out of scope

Mengubah isi atau susunan kontrol di bilah alat.

<!-- k2:record — written by k2 only; do not edit by hand -->

## Manual checks
- M1 [waiting] (item 4) 1. cd explorer; npx tsx src/cli.ts build example /tmp/site.
  2. Open sequence.html in a browser at 400px width.
  3. Tap the State, Sequence or Entity menu in the top bar.
  4. The dropdown sits 1em from both edges and the page does not scroll sideways.

## Handoff
The overflow at phone width came from the shared top bar, not the Sequence toolbar: an open menu dropdown kept its desktop min-width:100% while pinned left:1em/right:1em, ending 14px past the right edge on every page. The phone media rule in explorer/src/view/style.ts now sets min-width:0. The width guard in test/build.test.ts allows zero and asserts the rule on every page. Closed bar, Sequence filter row and zoom toolbar already fit at 400 and 360. Do not reintroduce a nonzero min-width on the dropdown in the phone rule.
