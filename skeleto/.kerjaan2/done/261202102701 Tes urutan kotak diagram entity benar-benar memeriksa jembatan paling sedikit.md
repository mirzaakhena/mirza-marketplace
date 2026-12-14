---
type: task
priority: medium
lane: light
labels: []
blocked_by: []
related: [261201211205]
touches: [explorer/]
created: 2026-12-02 10:27
---

## Background

Reviewer tiket 261201211205 (diagram entity) meloloskannya dengan tiga catatan tentang tes. Urutan kotak di diagram entity dicari dengan jembatan paling sedikit (keputusan pemilik, TEMUAN.md bagian 21 butir 19; pada contoh 7 entity urutan baca berkas butuh 26 jembatan, urutan terbaik 10), tetapi tes urutan hanya memeriksa panjang daftar, jadi pencarian itu tidak diuji. Tes yang memeriksa daftar kartu selalu benar (tautologi). Dan `assertFrame` di tes kerangka kini mengabaikan teks `<script>` saat memeriksa lebar tetap, sedikit melonggarkan aturannya.

## Request

Tes diagram entity benar-benar membuktikan bahwa urutan kotak memiliki jembatan yang lebih sedikit daripada urutan baca berkas, tes daftar kartu memeriksa isi sebenarnya, dan pelonggaran `assertFrame` dibatasi sekecil mungkin.

## Done when

- [x] Ada tes yang menghitung jembatan pada contoh perpustakaan atau satu contoh kecil buatan, dan gagal bila urutan hasil pencarian tidak memiliki jembatan lebih sedikit daripada urutan baca berkas (atau sama bila tidak ada yang lebih baik).
- [x] Tes daftar kartu memeriksa isi yang nyata (nama entity dan jumlahnya) dan bisa gagal.
- [x] `assertFrame` hanya mengabaikan teks skrip yang memang berisi salinan kode SVG, bukan seluruh isi `<script>`, dan tes tetap menolak lebar tetap di tempat lain.
- [x] `npm run typecheck`, `npm test`, dan `npm run build` lulus di akar.

## Out of scope

Mengubah cara urutan kotak dicari atau tampilan diagram.

<!-- k2:record — written by k2 only; do not edit by hand -->

## Handoff
Entity diagram tests now prove the box-order search: the example needs fewer bridges than reading order, and a made-up 6-box model reaches the minimum over all orders. The order test compares names with the real cards. assertFrame no longer skips whole scripts, only the width="${...}" svg templates in them; a test shows a fixed width in a script is refused. Source change: factsOf, bridges and the Facts type in explorer/src/view/entity.ts are exported for the tests; behaviour unchanged.
