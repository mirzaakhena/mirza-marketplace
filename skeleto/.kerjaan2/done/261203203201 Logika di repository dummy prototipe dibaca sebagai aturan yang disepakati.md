---
type: task
priority: high
lane: standard
labels: []
blocked_by: []
related: [261202125901]
touches: [docs/proses/tahap-depan.md, agents/modeler.md, skills/discovery/SKILL.md, skills/skeleto/SKILL.md, REVIEW_CHECKLIST.md, docs/README.md, TEMUAN.md, .claude-plugin/plugin.json, .claude-plugin/marketplace.json]
created: 2026-12-03 20:32
---

## Background

Aturan prototipe (DEV-16) sekarang menyatakan bahwa repository dummy hanya memutar data contoh per skenario, tanpa logika bisnis, dan bahwa perubahan karena waktu atau cronjob diwakili pemilih skenario. Agent modeler diperintah untuk tidak membaca isi dummy sebagai aturan bisnis: aturan yang tampak di sana dianggap dugaan dan dijadikan celah.

Pemilik memutuskan lain (2026-12-03): logika di dunia contoh prototipe adalah **kesepakatan dengan client**. Client mencoba mockup dan menyetujui perilakunya, termasuk aturan yang dijalankan dunia contohnya. Contoh nyatanya Nukitu: frontend-nya dibekukan sebagai versi yang disepakati, dan dunia contohnya menjalankan logika bisnis sungguhan (batas jawab 10 menit, Mitra pengganti, tarif dan grading, penguncian form pencatatan, uang ditahan dan dilepas). Pemilik justru menemukan celah alur paling banyak karena dunia contohnya berlogika. Kalau aturan sekarang dijalankan, modeler akan mengubah aturan yang sudah disepakati client menjadi celah. Permintaan ini datang lewat sesi "Desain aplikasi flash sale" atas nama pemilik.

## Request

Prototipe boleh menjalankan logika bisnis di repository dummy-nya. Logika yang ada di dummy ketika pemilik menyatakan titik jenuh adalah aturan yang disepakati, bukan dugaan, dan agent modeler membacanya sebagai sumber aturan bisnis dengan bukti berkas dan baris. Yang tidak terbaca dari kode tetap menjadi celah, tidak dikarang. Semua rujukan yang masih menyatakan "tanpa logika di dummy" ikut diselaraskan, dan versi plugin dinaikkan supaya pemilik bisa memperbaruinya.

## Done when

- [x] DEV-16 menyatakan dengan kata-kata yang disetujui pemilik bahwa repository dummy boleh menjalankan logika bisnis, bahwa logika yang ada saat titik jenuh adalah aturan yang disepakati, dan bahwa perubahan karena waktu boleh dijalankan logika itu atau diwakili pemilih skenario.
- [x] Penjelasan DEV-16 tentang apa yang tidak bisa dibaca dari prototipe tidak lagi menyebut aturan secara umum: aturan yang dijalankan dummy terbaca, yang tidak dijalankan dan tidak tampak tetap menjadi celah (DEV-10).
- [x] Agent modeler membaca logika dummy (termasuk modul yang dipanggilnya) sebagai sumber aturan bisnis, setiap aturan yang diambil dari sana menyebut berkas dan barisnya sebagai bukti, dan larangan mengarang aturan untuk yang tidak terbaca tetap tertulis.
- [x] Langkah prototipe dan contoh "bahasa bebas" di skill tahap depan tidak lagi melarang logika di dummy; skill `skeleto` dan daftar periksa reviewer diperiksa dan diselaraskan bila menyebut hal yang sama.
- [x] Keputusan pemilik 2026-12-03 tercatat di `TEMUAN.md` dan di catatan perubahan aturan di `docs/README.md`, dan catatan lama di `TEMUAN.md` yang menyatakan "tanpa logika bisnis" ditandai sudah diubah.
- [x] Versi plugin skeleto dinaikkan dari 0.1.0 menjadi 0.2.0, di kedua tempat versinya ditulis (deskripsi plugin dan daftar marketplace), supaya pembaruan plugin mengambilnya.
- [x] Tes, typecheck, dan build tetap lulus.

## Out of scope

Mengubah kode inti atau explorer; menjalankan modeler terhadap Nukitu; aturan satu metode repository sama dengan satu use case (tetap).

## Wording (approved by owner, 2026-12-03: "saya setuju")

Bullet DEV-16 baru, menggantikan bullet "hanya memutar data contoh":

> - Repository dummy **boleh menjalankan logika bisnis**: batas waktu, perhitungan, perpindahan keadaan, dan penolakan. Logika yang ada di dummy ketika pemilik menyatakan titik jenuh (DEV-18) adalah **aturan yang disepakati**, bukan dugaan: client sudah mencoba prototipe dan menyetujui perilakunya, termasuk aturan yang dijalankan dunia contohnya. Perubahan karena waktu atau cronjob boleh dijalankan logika dummy itu, atau diwakili pemilih skenario.

Paragraf "Prototipe hanya menunjukkan jalur bahagia":

> Prototipe tidak menunjukkan semuanya, jadi hasil penyimpulannya tetap ditinjau dan dilengkapi pemilik. Aturan yang dijalankan repository dummy terbaca dari kodenya; kegagalan, aturan, dan keadaan yang tidak dijalankan prototipe dan tidak tampil di layar tidak bisa dibaca darinya, dan menjadi celah (DEV-2, DEV-10).

Butir di metode modeler, menggantikan "Repository dummy hanya memutar data contoh":

> - **Aturan**: logika yang dijalankan repository dummy, termasuk modul yang dipanggilnya, adalah aturan bisnis yang disepakati pemilik dengan client lewat prototipe (DEV-16). Baca sebagai sumber aturan: batas waktu, perhitungan, perpindahan keadaan, dan penolakan. Setiap aturan yang diambil dari sana menyebut berkas dan barisnya sebagai bukti. Aturan yang tidak terbaca dari kode tetap menjadi celah, tidak dikarang (DEV-10).

<!-- k2:record — written by k2 only; do not edit by hand -->

## Assumptions
- A1 [confirmed] package.json and package-lock.json also went to 0.2.0
  Why: test/plugin.test.ts requires the plugin version to equal package.json's
  If wrong: revert both to 0.1.0 and relax that test
  Confirmed by owner, 2026-12-04

## Handoff
Prototype dummy repositories may now run business logic; logic present at saturation is agreed rules, not guesses. DEV-16 (tahap-depan.md), modeler agent bullet, discovery skill, TEMUAN section 23, docs/README change note updated with the owner-approved wording. Plugin version bumped to 0.2.0 in plugin.json and marketplace.json, and also in package.json and package-lock.json because test/plugin.test.ts ties them. Must not break: one repository method equals one use case; unreadable rules remain gaps (DEV-10).

## Review
- 2026-12-03 standard, round 1, at f88e9e6: passed.
  1: docs/proses/tahap-depan.md:144 DEV-16 bullet is the owner-approved wording verbatim (diff compared to the ticket's Wording block); old 'hanya memutar data contoh' bullet gone
  2: tahap-depan.md:147 paragraph is the approved wording verbatim; rules run by the dummy are readable, unrun and unseen ones are gaps (DEV-2, DEV-10)
  3: agents/modeler.md:39 'Aturan' bullet is the approved wording: dummy logic incl. called modules is a rule source, file and line as evidence, unreadable rules stay gaps and are not invented; modeler.md:89 still lists unseen rules as not inferable, consistent
  4: skills/discovery/SKILL.md step 5 and Dart example comment no longer forbid logic; grep for logika/dummy/tiruan/DEV-16 over skills, agents, docs, REVIEW_CHECKLIST.md, README.md finds no remaining 'no logic in dummy' statement (skeleto SKILL and REVIEW_CHECKLIST DEV-16 row do not mention it)
  5: TEMUAN.md section 23 records the 2026-12-03 decision; section 21 item 11 and front-stage decision 2 marked 'sudah diubah 2026-12-03, lihat bagian 23'; grep finds no other old no-logic note; docs/README.md:153 change note added
  6: version 0.2.0 in .claude-plugin/plugin.json and .claude-plugin/marketplace.json; package.json and package-lock.json also bumped because test/plugin.test.ts:18 ties plugin version to package.json; k2 test tsx --test test/plugin.test.ts: 5 pass, 0 fail
  7: brief records typecheck, test, build passed on b02d95b46d (the content under review); plugin test rerun above passed
  note: docs-only change; criteria 1-5 judged by reading and grep, as there is nothing to run for prose. CLAUDE.md read; no AGENTS.md exists
