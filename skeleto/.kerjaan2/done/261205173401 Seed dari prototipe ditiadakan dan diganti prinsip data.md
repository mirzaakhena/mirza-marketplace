---
type: task
priority: high
lane: standard
labels: []
blocked_by: []
related: []
touches: [docs, skills, agents, REVIEW_CHECKLIST.md, TEMUAN.md]
created: 2026-12-05 17:34
---

## Background

DEV-23 (keputusan pemilik 2026-12-04) mewajibkan data contoh prototipe disalin menjadi konstanta seed bernama di gateway memori setiap entity (dan di gateway database, dimasukkan oleh langkah pengisian data khusus pengembangan dan tes), dengan JSDoc yang menyebut berkas dan baris prototipe asalnya. Aturan itu tersebar di dokumen proses pengembangan, ringkasan skill skeleto, daftar periksa reviewer, catatan riwayat di docs/README.md, dan TEMUAN.md.

Pemilik (2026-12-05, diteruskan dari sesi foreman Nukitu): data di prototipe frontend hanya dummy untuk ditunjukkan ke klien, bukan kebenaran; setelah integrasi, frontend tidak tahu apa-apa soal data dan semua data berasal dari backend. Alur, aturan, dan cara layar merangkai kalimat tetap diambil dari prototipe, nilainya tidak. Bagian DEV-23 tentang bentuk implementasi gateway (database atau memori, ditanyakan sekali) tidak diubah.

Prinsip pengganti, kata-kata yang disetujui pemilik:
1. Backend tidak wajib berisi data, dan datanya tidak harus berasal dari prototipe. Database boleh kosong.
2. Yang diuji adalah logic, bukan data. Kalau aplikasi dijalankan, semua aturan yang sudah disepakati harus berjalan dengan benar. Contohnya tahap Kontrak, Offer yang tidak dijawab sampai batas waktu, uang yang ditahan dan dilepas, serta siapa boleh melihat apa.
3. Setiap tes menyiapkan data rekayasanya sendiri. Data itu dibuat hanya untuk membawa sistem ke kondisi tertentu, misalnya "Kontrak sedang Berjalan dan Mitra meminta tambah jam". Setelah itu logic-nya dijalankan dan hasilnya diperiksa. Data rekayasa ini bukan acuan, hanya alat untuk menguji.

## Request

Aturan seed dari prototipe hilang sepenuhnya dari aturan Skeleto, tanpa aturan peralihan untuk aplikasi lama. Ketiga prinsip di atas menjadi prinsip utama Skeleto yang berlaku untuk semua aplikasi, ditulis di tempat yang dibaca setiap sesi yang membangun aplikasi, dengan kata-kata pemilik. DEV-23 tinggal mengatur bentuk implementasi gateway.

## Done when

- [x] Tidak ada lagi aturan, ringkasan, atau butir periksa yang meminta data contoh prototipe dijadikan seed, di dokumen aturan, skill, agent, maupun daftar periksa reviewer (pencarian kata "seed" di dokumen aturan hanya menyisakan catatan riwayat).
- [x] Ketiga prinsip data tertulis sebagai prinsip utama Skeleto dengan kata-kata pemilik, di dokumen aturan yang dibaca lebih dulu, dan diringkas di skill skeleto; termasuk catatan bahwa alur, aturan, dan cara layar merangkai kalimat tetap diambil dari prototipe, nilainya tidak.
- [x] DEV-23 hanya mengatur bentuk implementasi gateway (database atau memori, ditanyakan sekali); judul, isi, dan butir periksanya disesuaikan.
- [x] Catatan riwayat perubahan aturan dan TEMUAN.md mencatat keputusan 2026-12-05 ini dan menandai bagian seed yang lama sebagai ditiadakan.
- [x] Nomor versi plugin skeleto dinaikkan kalau skill atau agent-nya berubah, mengikuti kebiasaan repo.
- [x] `npm run typecheck`, `npm test`, dan `npm run build` lulus.

<!-- k2:record — written by k2 only; do not edit by hand -->

## Handoff
Removed the prototype-seed rule (DEV-23 seed parts) from docs, skill, checklist and TEMUAN, with no transition rule. Added a 'Prinsip data' section (three owner principles verbatim plus the prototype note) to docs/README.md, summarised in the skeleto skill; CLAUDE.md untouched as the owner said. DEV-23 now only covers gateway implementation form. Versions bumped to 0.4.0 in plugin, marketplace and package files (test/plugin.test.ts ties package.json to plugin.json). Seed mentions remaining are history notes only.

## Review
- 2026-12-05 standard, round 1, at 8064faa: passed.
  1: grep -rniI seed over worktree: only history notes (docs/README.md 149-153, TEMUAN 26/34 marked ditiadakan, 35) and explorer fixture name test/seed.ts; grep for other phrasings finds no seed rule in docs, skills, agents/modeler.md, REVIEW_CHECKLIST.md
  2: docs/README.md 'Prinsip data' before the rule layers has the three principles verbatim plus the prototype note; SKILL.md line 62 summarises them; test/readme.test.ts passes
  3: DEV-23 title, body, Why, checklist row, process table row, reviewer paragraph and docs index row now cover only gateway implementation form
  4: docs/README.md 2026-12-05 history note voids the earlier seed notes; TEMUAN.md section 35 added, seed bullets in 26 and 34 marked ditiadakan
  5: plugin, marketplace, package and lock at 0.4.0, minor bump as in 0.2.0/0.3.0; test/plugin.test.ts + readme.test.ts via k2 test: 45 pass
  6: k2 recorded typecheck, test and build passing on bf0ba0724c, the content under review
  note: TEMUAN 35 'Tidak ditaruh di CLAUDE.md' cites no owner words; docs/README.md placement still meets criterion 2
