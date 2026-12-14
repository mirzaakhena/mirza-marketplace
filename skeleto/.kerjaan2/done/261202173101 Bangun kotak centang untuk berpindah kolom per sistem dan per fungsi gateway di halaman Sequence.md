---
type: feature
priority: medium
lane: standard
labels: []
blocked_by: []
related: [261202161301]
touches: [explorer/]
created: 2026-12-02 17:31
---

## Background

Penyelidikan tiket 261202161301 (selesai dan dinilai reviewer, 2026-12-02) menunjukkan bahwa tombol di halaman Sequence yang berpindah antara satu kolom per sistem luar dan satu kolom per fungsi gateway mudah dibangun: sekitar 12 baris di `explorer/src/view/sequence.ts`, pembaca tidak disentuh, `columnOf` menerima satu argumen tambahan (kelompokkan menurut sistem atau menurut fungsi), halaman membangun kedua pengelompokan untuk tiap use case dan satu kotak centang mengganti kelas pada badan halaman. Pemilik menyetujui pembangunannya (2026-12-02) sebagai kotak centang yang mati secara bawaan dengan bawaan satu kolom per sistem luar. Yang masih terbuka dari penyelidikan: tidak ada tes untuk tombol, tema gelap, geser dan zoom, filter, tautan hash, dan sorotan penolakan tidak diperiksa, diagram terlebar membesar dari 1340 ke 1860 piksel, dan pada mode per fungsi label pesan mengulang judul kolom. Salinan perubahan prototipe ada di `/private/tmp/claude-501/-Users-mirza-Workspace-skeleto/e29e852a-1014-4fc9-945f-1ad72f958820/scratchpad/prototype.patch` (mungkin sudah terhapus; bila hilang, kerjakan ulang dari penjelasan di atas).

## Request

Bangun tombol itu sebagai fitur: satu kotak centang di halaman Sequence, mati secara bawaan, yang berpindah antara satu kolom per sistem luar dan satu kolom per fungsi gateway tanpa memuat ulang halaman dan tanpa mengubah pembaca. Pada mode per fungsi, label pesan tidak mengulang judul kolom. Pastikan geser, zoom, filter, tautan hash, dan sorotan penolakan tetap bekerja pada kedua mode, dan tema terang dan gelap sama-sama benar.

## Done when

- [x] Halaman Sequence punya satu kotak centang berlabel jelas dalam bahasa Inggris, mati secara bawaan (satu kolom per sistem luar), yang bisa dipakai dengan keyboard; mencentangnya menggambar ulang diagram dengan satu kolom per fungsi gateway dan menyesuaikan ukuran, tanpa memuat ulang; pengelompokan tetap ditentukan di satu tempat (`columnOf`) dan pembaca tidak berubah.
- [x] Pada mode per fungsi label pesan tidak mengulang judul kolom; geser, zoom, filter, tautan hash, dan sorotan penolakan bekerja pada kedua mode; tidak ada warna atau lebar tetap baru, dan tema terang dan gelap benar.
- [x] Ada tes pada HTML hasil build untuk keberadaan dan keadaan bawaan kotak centang, untuk kedua pengelompokan, dan bahwa label tidak berulang; seluruh tes lulus.
- [ ] (owner) Di browser, kotak centang berpindah kedua tampilan pada beberapa use case, di tema terang dan gelap serta lebar ponsel.

## Out of scope

Mengingat pilihan di browser antar halaman; mengubah pembaca atau bentuk contoh.

<!-- k2:record — written by k2 only; do not edit by hand -->

## Manual checks
- M1 [waiting] (item 4) 1. cd explorer && npx tsx src/cli.ts build example /tmp/out; open /tmp/out/sequence.html#implApproveLoan.
  2. Tick 'one column per gateway function': see one column per gateway function, diagram resizes, no reload.
  3. Repeat on other use cases, in light and dark theme and at phone width; also try pan/zoom, a filter, and a rejections link (sequence.html#implOpen/line) in both modes.

## Handoff
Sequence page gets checkbox f-bygw (off by default) that toggles body.bygateway. columnOf got a third argument by (system|function), the only place grouping is decided; sequence() takes by and the page renders both groupings per use case (g-sys/g-fn), skipping g-fn when the use case calls no gateway. In function mode message labels use the call name instead of the gateway title (column already shows it). Arrow marker ids carry the grouping to stay unique. Reader untouched. Do not break: the g-sys/g-fn nesting around v-domain/v-plain, the only-child CSS rule.

## Review
- 2026-12-02 standard, round 1, at 29a9902: passed.
  1: built example in a copy, headless Chrome: box unchecked by default, native input; ticking redraws 5->6 columns, one per gateway function, fit re-run, no reload; grouping only in columnOf; git diff main -- explorer/src/read.ts empty
  2: ticked labels findLoan/saveLoan under titles Cari peminjaman/Simpan peminjaman, no repeat, reads well; hash implApproveLoan/23 gives 1 .hit in both modes (DOM dump); dark and 400px screenshots fine; pan/zoom, filters read only; no new colours or widths
  3: new test in build.test.ts asserts checkbox, default, both groupings, no repeated label; k2 ran full suite green
  4: (owner) M1 steps are followable from cold start
  note: at 400px the page toolbar overflows horizontally; looks pre-existing
