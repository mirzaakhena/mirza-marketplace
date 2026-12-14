---
type: task
priority: medium
lane: light
labels: []
blocked_by: []
related: [261202101901]
touches: [explorer/]
created: 2026-12-02 10:21
---

## Background

Tiket 261202101901 menghapus kapsul ringkasan di halaman Queue karena membingungkan pemilik ("4 waiting for the owner" tidak menjelaskan menunggu apa, di mana, dan apa yang harus dilakukan; angka lain mengulang tab). Kartu Queue di halaman indeks viewer masih berbunyi "N waiting for the owner · planned · decisions", yang punya masalah yang sama dan tidak tercakup tiket itu.

## Request

Kartu Queue di halaman indeks memakai kata yang jelas dan tidak mengulang: ia menyebut jumlah hal yang menunggu jawaban pemilik (celah, asumsi, rekomendasi) dengan kata biasa dan menautkan ke halaman Queue, tanpa deretan angka lain yang sudah ada di tab halaman Queue.

## Done when

- [x] Kartu Queue di `index.html` menjelaskan dengan kata biasa apa yang menunggu pemilik dan menautkan ke halaman Queue; tidak ada deretan angka "planned" atau "decisions" yang mengulang tab; teks berbahasa Inggris.
- [x] Ada tes pada HTML hasil build untuk teks kartu itu.
- [ ] (owner) Di browser, kartu di indeks jelas artinya tanpa perlu membuka halaman Queue.

## Out of scope

Halaman Queue itu sendiri dan kartu lain di indeks.

<!-- k2:record — written by k2 only; do not edit by hand -->

## Manual checks
- M1 [waiting] (item 3) 1. Build the viewer for the example.
  2. Open index.html.
  3. The Queue card should say how many items wait for the owner's answer and what kinds, and link to the queue.

## Handoff
Queue card summary in explorer/src/view/queue.ts now reads 'N open item(s) wait(s) for the owner's answer (gaps, assumptions and recommendations). Open the queue to answer.', or 'Nothing waits for the owner's answer.' for zero. Removed planned and decisions counts. Card still hot with badge when waiting > 0. Tests in explorer/test/build.test.ts match the card text.
