---
type: feature
priority: low
lane: standard
labels: []
blocked_by: [261201211202, 261201133006]
related: []
touches: []
created: 2026-12-01 20:33
---

## Background

Ide pemilik (2026-12-01): alat khusus untuk agent untuk mengoperasikan kode, bukan hanya membacanya: (1) membaca, mis. mencari entity dan melihat field-nya, siapa yang merujuknya; (2) menulis, mis. menambah atau mengubah field, anggota keadaan, kerangka use case; (3) membaca dan menulis dokumentasi (JSDoc dan penanda) pada entity dan field. Penanda JSON dan id 12 digit sulit ditulis benar dengan tangan, dan alat yang tahu strukturnya menghilangkan kesalahan jenis itu. Bentuknya belum ada; sebaiknya menunggu penanda stabil.

## Request

Tulis rancangan alat untuk agent di paket `explorer/` dan ajukan ke pemilik: perintah baca (cari, daftar field, siapa merujuk, transisi sebuah use case), perintah tulis (tambah field, tambah anggota keadaan, buat kerangka use case dengan penanda yang benar dan id baru), dan perintah dokumentasi (baca dan ubah JSDoc dan penanda). Bangun setelah rancangan disetujui.

## Done when

- [ ] Rancangan tertulis dan disetujui pemilik, termasuk bentuk keluaran (teks atau JSON) dan apakah alat berjalan sebagai perintah biasa atau server MCP.
- [ ] Semua perintah tulis memakai pembaca di `explorer/` dan menghasilkan kode yang lolos `check` (tiket 261201133003).
- [ ] Setiap perintah punya tes, dan perintah tulis memeriksa bahwa hasilnya masih bisa dikompilasi.
- [ ] Perintah tulis menolak mengubah apa pun bila `check` sudah gagal sebelum perubahan.

## Out of scope

Integrasi dengan editor tertentu; alat untuk menjalankan aplikasi.

<!-- k2:record — written by k2 only; do not edit by hand -->

## Questions
- Q1 [answered] Plain command or MCP server, text or JSON output? Recommended: subcommands of the explorer bin with --json, no MCP yet; and write the design only after 261201133003 and 261201203301 have landed, so the marker keys are stable.
  → Deferred (owner, 2026-12-02): skip this ticket for now; agents keep handling entity/field/documentation changes by hand. Do NOT queue it. Revisit later, then the proposed shape (explorer subcommands with --json, no MCP) can be reconsidered. (owner, 2026-12-02)

## Decisions
- Waits for the id tool too: write commands create new ids
