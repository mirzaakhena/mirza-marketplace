---
type: bug
priority: high
lane: standard
labels: []
blocked_by: []
related: []
touches: [explorer/src]
created: 2026-12-05 04:42
---

## Background

Pemilik memakai halaman viewer explorer untuk melihat hasil pengembangan aplikasi Nukitu. Dilaporkan sesi Nukitu atas permintaan pemilik (2026-12-05): membuat halaman viewer untuk Nukitu (commit 237a4f9, 288 berkas, sekitar 18.300 baris, 31 entity, 137 use case di 19 area, 49 use case Core sudah dibangun penuh dengan banyak cabang, transisi, gateway, dan Step) butuh sekitar 9 menit dengan CPU 100% di satu thread, tanpa keluaran apa pun sampai akhir. Membaca dan memeriksa kode yang sama (`read`, `check`) selesai sekitar 1 detik. Saat semua use case Nukitu masih kerangka (commit d93009b), membuat halaman selesai dalam beberapa detik, jadi waktunya membengkak seiring isi use case (cabang dan transisi). Dugaan pelapor, belum dibuktikan: halaman yang menghitung kombinasi cabang atau transisi (combinations, complexity, rejections, sequence) menelusuri sesuatu secara eksponensial. Profil belum berhasil diambil.

## How to reproduce

1. Di `/Users/mirza/Workspace/nukitu` (commit 237a4f9), pasang explorer dari `main` repo ini.
2. Jalankan `time npx skeleto-explorer build src /tmp/explorer-out`.
3. Perintah berjalan sekitar 9 menit dengan CPU penuh; folder keluaran kosong sampai menit terakhir, lalu 20 halaman ditulis sekaligus.

## Request

Membuat halaman viewer untuk Nukitu kembali ke hitungan detik, dengan isi halaman yang sama seperti sekarang. Penyebabnya ditemukan dengan mengukur, bukan menebak, dan dicatat di ticket. Selama membuat halaman, pemakai melihat kemajuan (halaman mana yang sedang dibuat), supaya proses yang lama tidak terlihat macet.

## Done when

- [x] Penyebab lambatnya tercatat di ticket, berdasarkan pengukuran waktu per halaman atau profil pada kode Nukitu commit 237a4f9.
- [x] Membuat halaman viewer untuk Nukitu commit 237a4f9 selesai dalam waktu kurang dari 30 detik di mesin pemilik.
- [x] Isi halaman yang dihasilkan sama dengan sebelum perbaikan, kecuali kalau perbedaannya dijelaskan di ticket dan disetujui pemilik.
- [x] Selama membuat halaman, perintah menulis kemajuan (misalnya nama halaman yang sedang atau sudah dibuat) sehingga pemakai tahu prosesnya berjalan.
- [x] Ada tes yang gagal kalau penelusuran yang lambat itu kembali (misalnya contoh kecil dengan banyak cabang yang harus selesai dalam batas waktu wajar).
- [x] `npm run typecheck`, `npm test`, dan `npm run build` lulus.

<!-- k2:record — written by k2 only; do not edit by hand -->

## Decisions
- Cause measured on Nukitu 237a4f9 (per-view timing, then a V8 profile): 92% of the 9m41s build was one function, the lane-order search in packages/explorer/src/view/wires.ts (improve). It re-counted every crossing of the whole gutter for each of n x n lane moves, so a gutter of n lanes cost about n^4 per round; the Components page drew one such gutter per area, and the Entities page took 6.3s the same way. Fix: a table of pair costs, so a move is priced from the lanes it passes (n steps); the same moves are chosen. Also component-order.ts crossings now counts inversions in n log n (it was 1.9s for one area, not the main cause).

## Handoff
Viewer build for Nukitu went from 9m41s to 2.8s. The cost was the lane-order search in packages/explorer/src/view/wires.ts: every candidate move recounted all crossings of the gutter. Moves are now priced from a table of pair costs (same moves chosen, output identical on all 20 Nukitu pages). component-order.ts counts crossings by inversions. build prints progress to stderr via an optional callback (buildViewer, run). Must not break: the lane order result (a test with 180 lanes guards the time), progress staying off stdout.

## Review
- 2026-12-05 standard, round 1, at 380a659: passed.
  1: Decisions name the cause (improve() in view/wires.ts recounting the whole gutter per move). Confirmed: Nukitu 237a4f9 build 652s on main vs 2.4s on branch; the new 180-lane test does not finish in 90s on main's code.
  2: Built Nukitu 237a4f9 (archive copy plus .skeleto results) with the branch CLI: 2.4s wall, exit 0, 20 pages.
  3: cmp of all 20 pages old vs new: 19 identical incl. components.html; entity.html differs only in the inlined layout script source. Pair-cost delta and inversion count checked by reading: same totals and strict tie-break, so same moves.
  4: Nukitu run printed reading, building <view> for all 13 views and wrote <page> for all 20 on stderr; stdout held only paths. command.test.ts progress test passes.
  5: wires.test.ts 180-lane timing test passes on branch; copied onto main's code it was killed by timeout 90 (status 124).
  6: Not re-run per brief (k2 recorded pass on 282fb7564f); wires, command, component test files pass here via k2 test.
  note: progress is per view, so one slow view still shows a single line for its whole duration.
