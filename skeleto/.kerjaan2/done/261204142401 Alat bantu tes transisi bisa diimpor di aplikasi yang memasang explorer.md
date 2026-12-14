---
type: bug
priority: high
lane: standard
labels: []
blocked_by: []
related: [261204091907, 261204092302, 261204092304]
touches: []
created: 2026-12-04 14:24
---

## Background

Reviewer tiket 261204091907 (viewer tes langsung) menemukan cacat yang sudah ada sebelumnya: paket explorer hanya mengemas hasil build, tetapi alat bantu tes transisi (`assertTransition`, `assertCombination`) diekspor dari berkas sumber yang tidak ikut dikemas. Akibatnya, di aplikasi yang memasang Skeleto lewat skrip pemasangan, mengimpor alat bantu itu gagal dan tes transisi tidak bisa jalan sama sekali. Aturan tes perpindahan (UC-22), kerangka tes (UC-23), status "Terbukti" di halaman rencana, dan kalimat bisnis di viewer tes langsung semuanya bergantung padanya. Pemilik memutuskan (2026-12-04): "perbaiki", sebelum rilis 0.3.0.

## How to reproduce

1. Di folder kosong, pasang Skeleto lewat skrip pemasangan skill `skeleto`.
2. Tulis satu tes yang mengimpor alat bantu tes transisi dari paket explorer.
3. Jalankan tes itu: impornya gagal karena berkas yang ditunjuk paket tidak ada.

## Request

Di aplikasi yang memasang Skeleto lewat skrip pemasangan, alat bantu tes transisi bisa diimpor dan dipakai, dan tesnya menulis hasil yang dibaca viewer statis dan viewer tes langsung.

## Done when

- [x] Di aplikasi baru yang dipasang lewat skrip pemasangan, tes yang memakai alat bantu tes transisi dan tes kombinasi berjalan dan lolos.
- [x] Hasil tes itu terbaca di halaman rencana dan muncul sebagai kalimat bisnis di viewer tes langsung.
- [x] Ada tes otomatis yang memasang paket dan benar-benar mengimpor alat bantu itu, sehingga cacat yang sama ketahuan bila muncul lagi.
- [x] Typecheck, tes, dan build lulus.

## Out of scope

Menaikkan versi (tiket rilis); mengubah cara kerja alat bantu itu.

<!-- k2:record — written by k2 only; do not edit by hand -->

## Handoff
skeleto-explorer now exports ./transition from the built dist file (declarations emitted by the build) instead of src/transition.ts, which was not packed. The explorer's own example test imports ../src/transition.js, so it needs no build first. The install test in test/skill.test.ts installs into a fresh app, runs assertTransition and assertCombination under npm test, and builds the viewer from the results. Do not point exports back at src.

## Review
- 2026-12-04 standard, round 1, at 77b7dbf: passed.
  1: install.sh from an archive copy into an empty folder; a test importing assertTransition and assertCombination from skeleto-explorer/transition ran under npm test: exit 0, 1 pass. Packed dist holds transition.js and transition.d.ts.
  2: Headless Chrome on the live viewer during the run: Business events panel showed 'Pay: OrderStage Open -> Paid proven' and the combination sentence. skeleto-explorer build after: plan.html lists Pay the order as Proven; combinations.html has the row.
  3: test/skill.test.ts install test run by name on the copy: pass. With ./transition pointed back to ./src/transition.ts it fails with ERR_MODULE_NOT_FOUND, so it catches the defect.
  4: k2 recorded typecheck, tests and build passing on b9d5178cf3; not rerun per brief.
  note: the install test only asserts the live address is printed, not the business sentences (proven here by browser); it is skipped when the npm registry is unreachable. No checks beyond typecheck/test/build found in the repo.
