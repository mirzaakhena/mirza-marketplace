---
type: task
priority: medium
lane: light
labels: []
blocked_by: []
related: []
touches: [explorer/src/view]
created: 2026-12-04 18:09
---

## Background

Halaman Areas menampilkan semua area berurutan ke bawah, masing-masing dengan kelasnya (Core, Supporting, Generic), alasan, keputusan, dan daftar use case. Untuk melihat area Generic, pengguna harus menggulir melewati semua area lain. Pemilik (2026-12-04): "Seharusnya bisa ditampilkan juga sebagai masing-masing tab "Core", "Supporting", "Generic".

## Request

Halaman Areas punya tab Core, Supporting, dan Generic (dengan jumlah area di labelnya); tiap tab hanya menampilkan area berkelas itu. Area yang kelasnya belum ditulis atau tidak dikenal tetap terlihat di tab tersendiri, supaya tidak hilang dari pandangan. Gaya tab mengikuti halaman Queue.

## Done when

- [x] Halaman Areas punya tab "Core", "Supporting", "Generic", masing-masing dengan jumlah area.
- [x] Memilih tab hanya menampilkan area berkelas itu, dengan isi yang sama seperti sekarang (alasan, keputusan, use case).
- [x] Area tanpa kelas atau dengan kelas tak dikenal tampil di tab tambahan (misalnya "No class"), yang hanya muncul kalau ada isinya.
- [x] Tab kosong menyatakan bahwa belum ada area berkelas itu.
- [x] Tautan langsung ke satu area (alamat halaman dengan `#nama-area`) membuka tab yang memuat area itu.
- [x] Tes HTML hasil build diperbarui; `npm run typecheck`, `npm test`, `npm run build` lulus.
- [ ] (owner) Pemilik melihat halaman Areas di peramban, tema terang dan gelap.

<!-- k2:record — written by k2 only; do not edit by hand -->

## Manual checks
- M1 [waiting] (item 7) 1. npm run build in packages/explorer against the example app.
  2. Open areas.html in a browser, light then dark theme.
  3. See tabs Core/Supporting/Generic with counts, styled like Queue; open areas.html#<area-name> and see its tab selected.

## Handoff
Areas page (packages/explorer/src/view/area.ts) now renders Queue-style tabs via the shared tabScript: Core, Supporting, Generic with counts, plus a No class tab (data-tab=none) only when an area has a missing or unknown class. Each panel is a section[data-tab] wrapping the unchanged area sections, so #area-name links open the right tab. Empty tab shows a muted 'No X area yet.' Tests in test/area.test.ts updated and extended. Keep area section ids and h2 markup unchanged: other pages link to areas.html#name.
