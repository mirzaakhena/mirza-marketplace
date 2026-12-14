---
type: bug
priority: medium
lane: light
labels: []
blocked_by: []
related: [261201133007]
touches: [test/skill.test.ts]
created: 2026-12-02 11:25
---

## Background

Saat tiket 261201133007 (skill skeleto) selesai, ditambahkan satu tes di `test/skill.test.ts` yang membuat aplikasi sementara lalu menjalankan skrip pemasangan sungguhan (`scripts/install.sh`) untuk membuktikan bahwa `skeleto-explorer` terpasang di `./vendor` dan perintah `id` serta `check` bisa dijalankan di sana. Skrip itu mengunduh paket dari registry npm (tsx, typescript, @types/node) dan menjalankan `npm install`. Tes ini ikut berjalan di `npm test` biasa. Reviewer mencatat bahwa tes itu rapuh: gagal bila komputer tidak punya internet, bisa memakan beberapa menit (batas waktunya 540 detik), dan tidak stabil bila jaringan buruk. `CLAUDE.md` bagian 9 mewajibkan `npm test` lulus sebelum sesuatu dinyatakan selesai, sehingga tes yang bergantung jaringan membuat syarat itu tidak bisa diandalkan. Pemilik (2026-12-02) menyetujui perbaikannya: tes dilewati otomatis bila tidak ada internet.

## Request

Tes pemasangan tetap ada dan tetap membuktikan pemasangan nyata bila internet tersedia, tetapi dilewati otomatis (ditandai dilewati, bukan gagal) bila registry npm tidak terjangkau, dan tidak membuat `npm test` menunggu lama saat jaringan tidak ada. Pemeriksaan murah yang tidak butuh jaringan (isi `install.sh` memasang kedua paket, tautan skill dan README) tetap selalu berjalan.

## Done when

- [x] Bila registry npm tidak terjangkau (diuji dengan menyimulasikan jaringan yang tidak ada, mis. variabel lingkungan atau pemeriksaan keterjangkauan yang bisa diganti di tes), tes pemasangan dilewati dengan alasan yang tertulis, `npm test` tetap lulus, dan pemeriksaan keterjangkauan itu sendiri cepat (hitungan detik, bukan menit).
- [x] Bila internet tersedia, tes pemasangan tetap berjalan seperti sebelumnya dan membuktikan bahwa `skeleto-explorer id` dan `check` bisa dijalankan di aplikasi sementara.
- [x] Pemeriksaan teks yang tidak butuh jaringan tetap selalu berjalan dan tidak pernah dilewati.
- [x] `npm run typecheck`, `npm test`, dan `npm run build` lulus di akar.

## Out of scope

Mengubah isi `install.sh` atau cara explorer dikemas.

<!-- k2:record — written by k2 only; do not edit by hand -->

## Handoff
In test/skill.test.ts the install.sh text check is now its own always-run test. The real installation test first calls registryReachable (HEAD to registry.npmjs.org, 3s timeout; SKELETO_TEST_OFFLINE=1 forces unreachable) and calls t.skip with a reason when it fails. Online behaviour is unchanged. Do not merge the text check back into the network test.
