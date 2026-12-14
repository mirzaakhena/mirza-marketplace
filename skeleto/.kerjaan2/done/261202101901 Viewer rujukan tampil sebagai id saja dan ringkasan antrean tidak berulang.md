---
type: task
priority: medium
lane: light
labels: []
blocked_by: []
related: [261201133005]
touches: [explorer/]
created: 2026-12-02 10:19
---

## Background

Pemilik melihat halaman Queue di browser (2026-12-02) dan menemukan dua hal yang membingungkan. Pertama, rujukan di dalam teks tampil lengkap dengan tandanya, `(:MHE4PG)`, padahal tanda `(:` dan `)` hanya penanda untuk mesin di kode; pembaca cukup melihat `MHE4PG` sebagai tautan. Kedua, deretan kapsul di atas tab ("4 waiting for the owner", "1 skeletons not built yet", "1 shortcuts", "2 decisions recorded") tidak memberi manfaat: "4 waiting for the owner" tidak menjelaskan menunggu apa, di mana, dan apa yang harus dilakukan pemilik, sedangkan angka lainnya mengulang jumlah yang sudah tertera di tab di bawahnya (Planned skeletons 1, Shortcuts 1, Decisions 2).

## Request

Di semua halaman viewer, rujukan `(:<id>)` ditampilkan sebagai `<id>` saja, dan tetap menjadi tautan. Deretan kapsul ringkasan di halaman Queue dihapus, dan setiap angka atau judul yang tersisa di halaman itu menyatakan dengan jelas apa artinya dan di mana barisnya. Judul halaman tidak boleh mengatakan "menunggu pemilik" untuk hal yang tidak menunggu pemilik (kerangka, jalan pintas, dan keputusan tercatat).

## Done when

- [x] Di setiap halaman viewer, teks yang memuat rujukan `(:<id>)` menampilkan hanya `<id>` sebagai tautan, tanpa `(:` dan `)`; id yang tidak dikenal tampil sebagai teks biasa tanpa tanda itu, dan tes pada HTML hasil build memeriksanya.
- [x] Kapsul ringkasan di atas tab pada halaman Queue hilang, dan tidak ada informasi yang tampil dua kali di halaman itu (jumlah hanya di tab).
- [x] Judul dan keterangan halaman Queue menjelaskan dengan kata-kata biasa mana yang menunggu jawaban pemilik (celah, asumsi, rekomendasi) dan mana yang hanya catatan; teksnya berbahasa Inggris dan tidak menyebut sesuatu yang tidak ada di halaman.
- [ ] (owner) Di browser, halaman Queue tidak lagi membingungkan: tidak ada kapsul, rujukan tampil sebagai id, dan jelas apa yang menunggu pemilik.

## Out of scope

Bentuk penanda di kode (tetap `(:<id>)`); isi dan urutan tab.

<!-- k2:record — written by k2 only; do not edit by hand -->

## Manual checks
- M1 [waiting] (item 4) 1. Build the explorer and open queue.html.
  2. See no capsules above the tabs.
  3. See references as bare ids that link.
  4. Read the subtitle on what waits for you.

## Handoff
linkify in explorer/src/view/page.ts renders (:ID) as bare ID (link if known, plain otherwise); marker form in code unchanged. Queue page in explorer/src/view/queue.ts lost the summary chips and its CSS; heading is now Queue with a subtitle separating what waits for the owner (gaps, assumptions, recommendations) from notes. Index card summary left as is.
