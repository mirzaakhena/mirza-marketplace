---
type: task
priority: low
lane: light
labels: [owner]
blocked_by: []
related: []
touches: []
created: 2026-12-01 20:33
---

## Background

Tiket ini bukan untuk pekerja atau reviewer: ia mencatat keputusan dan tindakan yang menunggu pemilik per 2026-12-01 supaya tidak hilang bila sesi baru dibuka. Jangan dimasukkan ke antrean otomatis. Konteks lengkapnya di TEMUAN.md bagian 21.

## Request

Pemilik memutuskan atau menjalankan hal-hal berikut. Foreman menanyakannya satu per satu saat pemilik membuka sesi.

## Done when

- [ ] **Mengabari dua sesi lain** (satu kalimat): sesi scenario-explorer-54 (menunggu tiga permintaan nukitu: sequence statis, tampilan entity, semua viewer di explorer; ketiganya sudah tercakup di tiket 261201133005) dan sesi nukitu-a2 (menunggu path dan perintah final pemindahan). Isi kabar: pemindahan scenario-explorer dibatalkan, viewer baru dibangun di `explorer/` dari prototipe `skeleto-lab`, tidak ada tindakan yang diminta dari mereka. Pemilik minta nukitu tidak dilibatkan dulu, jadi tunggu izin.
- [ ] **Push ke remote.** Repo `skeleto` punya sekitar 26 commit lokal yang belum di-push (selalu bertanya dulu sebelum push).
- [ ] **Cadangkan `~/Workspace/skeleto-lab`.** Repo itu hanya ada di satu mesin, tanpa remote, dan berisi prototipe viewer (sekitar 24 commit). Putuskan repo remote atau cara pencadangan lain.
- [ ] **Menjalankan planner** atas backlog untuk menyusun antrean tiket 261201133001 sampai 133007 dan menyetujuinya sebelum pekerjaan dimulai.
- [ ] **Memilah tiket diagram tambahan** (261201204101 sampai 204107): putuskan mana yang dikerjakan dan mana yang dibatalkan. Usul foreman: peta komponen (204101), katalog penolakan (204102), dan peta kompleksitas (204104) lebih dulu; peta keadaan per aktor (204106) hampir gratis; cakupan perpindahan (204107) menunggu tiket tesnya.
- [ ] **Pengingat jumlah baris inti** (TEMUAN.md #1): `src/` sekarang 503 baris, patokan sekitar 400; tiket 261201133001 akan menambahnya. Putuskan setelah tiket itu selesai.
- [ ] **Server prototipe** di port 4399 masih menyala dari sesi lama; matikan dengan `pkill -f "http.server 4399"` bila tidak dipakai.

## Out of scope

Pekerjaan teknisnya sendiri.
