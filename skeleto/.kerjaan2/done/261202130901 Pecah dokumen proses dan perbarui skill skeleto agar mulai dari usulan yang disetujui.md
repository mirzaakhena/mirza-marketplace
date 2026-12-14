---
type: task
priority: medium
lane: standard
labels: []
blocked_by: []
related: [261202125901, 261202130902, 261202130903]
touches: [docs/, REVIEW_CHECKLIST.md, test/readme.test.ts, skills/skeleto/SKILL.md, TEMUAN.md]
created: 2026-12-02 13:09
---

## Background

Pemilik menyetujui rancangan tahap depan (2026-12-02; keputusan tercatat di tiket 261202125901): cerita pengguna, klasifikasi, dan prototipe berada di luar Skeleto; skill tahap depan memegang DEV-1, 2, 3, 4, 5, 6, 15, 16, 17, dan 18; skill `skeleto` memegang DEV-7 sampai 14, 19, dan 20 dan mulai dari usulan yang disetujui pemilik. Berkas `docs/proses/pengembangan.md` sekarang memuat semuanya dalam satu tempat, sehingga batas "di luar Skeleto" tidak terlihat di struktur dokumen. Usulan yang diserahkan berbentuk kerangka kode untuk entity dan use case (penanda JSON, `Planned` pada use case yang belum dibangun) yang diperiksa pemilik lewat viewer, ditambah satu dokumen teks pendek hanya untuk klasifikasi area beserta alasannya dan draf kontrak API.

## Request

Pecah `docs/proses/pengembangan.md` menjadi dua berkas: tahap depan (aturan DEV-1, 2, 3, 4, 5, 6, 15, 16, 17, 18) dan dari entity dan use case (DEV-7 sampai 14, 19, 20), dengan nomor aturan tidak berubah dan tidak dipakai ulang. Perbarui skill `skeleto` agar menyatakan bahwa ia mulai dari usulan yang disetujui pemilik (kerangka kode yang diperiksa lewat viewer ditambah dokumen klasifikasi dan draf kontrak API), menunjuk ke berkas yang tepat, dan menyebut bahwa tahap sebelumnya ditangani skill tahap depan. Tuliskan ringkasan tiga keputusan rancangan di `TEMUAN.md`.

## Done when

- [x] Ada dua berkas proses: `docs/proses/tahap-depan.md` (tahap depan, di luar Skeleto: DEV-1, 2, 3, 4, 5, 6, 15, 16, 17, 18) dan `docs/proses/pengembangan.md` yang tetap (dari entity dan use case: DEV-7 sampai 14, 19, 20), masing-masing dengan judul dan pembukaan yang jelas; nomor aturan tidak berubah, DEV-21 tetap tidak dipakai, tidak ada aturan yang hilang atau ganda, dan isi aturan tidak diubah selain letaknya.
- [x] `docs/README.md` (peta aturan), `REVIEW_CHECKLIST.md` (urutan baris mengikuti urutan aturan di `docs/`), dan tes penomoran serta rujukan di `test/readme.test.ts` mengikuti pemecahan itu; semua tautan antardokumen yang menunjuk `pengembangan.md` tetap benar; seluruh tes lulus.
- [x] `skills/skeleto/SKILL.md` menyatakan titik mulainya (usulan yang disetujui pemilik: kerangka kode yang diperiksa lewat `skeleto-explorer build`, ditambah dokumen klasifikasi dan draf kontrak API), menunjuk ke berkas "dari entity dan use case", dan menyebut skill tahap depan sebagai tahap sebelumnya; tidak ada aturan yang disalin ke skill; tes `test/skill.test.ts` tetap lulus (setiap berkas `docs/proses` ditunjuk).
- [x] `TEMUAN.md` memuat ringkasan tiga keputusan rancangan (bentuk usulan: kerangka kode ditambah dokumen pendek; metode inferensi: berpangkal pada repository tiruan dengan bukti pada setiap butir; pembagian aturan dan pemecahan berkas) dengan kata-kata mandiri.
- [x] Teks ditulis mandiri dalam kata biasa; tidak ada pertentangan antar aturan; `npm run typecheck`, `npm test`, dan `npm run build` lulus.

## Out of scope

Menulis skill tahap depan dan agent inferensi (tiket terpisah); mengubah isi aturan selain memindahkannya.

<!-- k2:record — written by k2 only; do not edit by hand -->

## Assumptions
- A1 [unseen] The front-stage rules go to the new file docs/proses/tahap-depan.md; docs/proses/pengembangan.md stays for DEV-7 to 14, 19, 20
  Why: Many links and the checklist already point to pengembangan.md; keeping it for the later rules breaks fewer links, and rule numbers stay unchanged
  If wrong: Rename the files in one commit and fix links; the tests catch dead links

## Handoff
Split docs/proses/pengembangan.md: tahap-depan.md now holds DEV-1-6 and 15-18 (outside Skeleto, scope boundary, handoff of the approved proposal); pengembangan.md keeps DEV-7-14, 19, 20 plus the Core-first sections. Rule text moved verbatim, numbers unchanged, DEV-21 unused. README map, checklist (separate Tahap depan table), test RULE_FILES and SKILL.md follow. Must not break: checklist row order must follow file order (tahap-depan before pengembangan); the DEV-21 ban applies to both files; SKILL.md must link every docs/proses file.

## Review
- 2026-12-02 standard, round 1, at cc2bd0d: passed.
  1: Per-rule section bodies of DEV-1..20 compared old vs new with cmp: all 20 identical; new test asserts number lists [1-6,15-18] and [7-14,19,20]; DEV-21 absent; both files have title and opening
  2: README map, checklist (new Tahap depan table, order follows files), RULE_FILES and moved assertions updated; ran readme.test.ts and skill.test.ts via k2 test: 47 pass; gateway.md link to pengembangan.md still valid
  3: SKILL.md read: new start-point section (approved proposal, skeleto-explorer build, classification and API draft doc), points to pengembangan.md, names front-stage skill; no rules copied; skill.test.ts passes
  4: TEMUAN.md read: three decisions in standalone wording, appended to item 21
  5: Text consistent on reading; typecheck/build not rerun per brief (passed on identical content), docs tests rerun and pass
  note: DEV-2 and DEV-11 are referenced across files without links; harmless
