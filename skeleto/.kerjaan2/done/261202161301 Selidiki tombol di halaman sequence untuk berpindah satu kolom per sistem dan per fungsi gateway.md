---
type: task
priority: low
lane: standard
labels: []
blocked_by: [261201204101]
related: [261202155702]
touches: [explorer/]
created: 2026-12-02 16:13
---

## Background

Pemilik memilih (2026-12-02) agar diagram sequence menggambar gateway sebagai satu kolom per sistem luar (database, email), dengan pesan bernama fungsi gateway (pilihan A), dan bertanya apakah kelak bisa berpindah ke satu kolom per fungsi gateway (pilihan B) dan seberapa mudah. Tiket 261202155702 membuat pengelompokan gateway ke kolom ditentukan di satu tempat di kode tampilan supaya peralihan itu mudah. Pemilik meminta tiket penyelidikan untuk tombol di halaman yang berpindah di antara kedua tampilan tanpa mengubah kode.

## Request

Selidiki dan buktikan dengan prototipe kecil: tombol atau pilihan di halaman Sequence yang berpindah antara satu kolom per sistem luar dan satu kolom per fungsi gateway, tanpa memuat ulang berkas dan tanpa mengubah pembaca. Jawab dengan fakta dari kode: seberapa mudah (apa yang harus berubah, berapa besar), apa yang rusak (lebar diagram, pan dan zoom, filter, tautan dalam halaman, tes), dan apa rekomendasinya (dibangun atau tidak, bawaan mana). Tulis temuan, lalu bila disetujui pemilik, buat tiket pembangunan.

## Done when

- [x] Ada prototipe yang berjalan pada contoh perpustakaan: satu kontrol di halaman Sequence berpindah antara dua pengelompokan (per sistem luar dan per fungsi gateway) dan diagram digambar ulang dengan benar pada keduanya.
- [x] Temuan tertulis di tiket (Handoff) dalam kata biasa: apa yang harus diubah, berapa besar, apa yang bekerja dan apa yang rusak (lebar, pan dan zoom, filter, tautan, tema, tes), dan rekomendasi (dibangun atau tidak, dan bawaan mana).
- [x] Prototipe tidak digabung ke `main` sebagai fitur: yang digabung hanya temuan dan, bila kecil dan bersih, perubahan yang membuat peralihan mudah; keputusan membangunnya sepenuhnya menunggu pemilik.

## Out of scope

Membangun tombol itu sebagai fitur final; mengubah pembaca atau bentuk contoh.

<!-- k2:record — written by k2 only; do not edit by hand -->

## Decisions
- Blocker landed; investigation only, runs after the three diagrams in order; touches explorer/src/view/sequence.ts which 204101 also uses columnOf from, so it waits for 204101 to avoid reworking the grouping function twice

## Handoff
FINDINGS (prototype reverted, not merged). Easy: about 12 changed lines in explorer/src/view/sequence.ts, reader untouched, no reload. columnOf takes a third argument (system or function); the per-function case is one line. The page renders both groupings per use case (HTML doubles) and one checkbox toggles a body class, like the domain-logic toggle; arrow marker ids need the grouping in them. Works: pan/zoom (re-fit on toggle), filters, hash links, rejection highlight, dark theme, Components page, all 31 build/component tests. Changes: widest diagram grows from 1340 to 1860 px (fit zooms to about 58%); in per-function mode the message label repeats the column title. Not done: toggle test, remembered choice. Recommendation: build it, default per outside system, checkbox off; small cost, low risk.

## Review
- 2026-12-02 standard, round 1, at 8e09610: passed.
  1: patch applied on a copy, built the example: checkbox toggles body class in headless Chrome, diagram redrawn per function and re-fitted (ReturnBook 1340px/scale 0.52 -> 1600px/0.44, 5 -> 6 columns)
  2: Handoff matches facts: patch is 12+/7- in explorer/src/view/sequence.ts only (reader untouched); widest 1340 -> 1860 (ReserveBook); label 'Cari buku' repeats as column title and message; explorer build/component tests 31/31 pass on the patched copy; recommendation follows
  3: branch has no commits ahead of main, prototype not merged
  note: filters, hash links, rejection highlight, dark theme not exercised by me (by reading: fit() reused, markup is hidden/shown by class only); 58% zoom not measured exactly; no toggle test, as the worker admitted
