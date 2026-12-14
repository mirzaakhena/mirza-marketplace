---
type: task
priority: medium
lane: light
labels: []
blocked_by: []
related: []
touches: [explorer/src/view]
created: 2026-12-05 19:48
---

## Background

Halaman Complexity menampilkan tabel use case dengan ukuran kerumitannya, bisa diurutkan per kolom. Pemilik (2026-12-05): "Pada Complexity tolong tambahkan kolom Area. Karena saya ingin tahu area mana yang cukup kompleks." Area adalah folder di bawah `usecase/`, yang juga dipakai halaman Areas dan Plan.

## Request

Tabel di halaman Complexity punya kolom Area (nama area use case itu, dengan kelasnya Core, Supporting, atau Generic), yang bisa diurutkan seperti kolom lain, supaya pemilik bisa melihat area mana yang kompleks.

## Done when

- [x] Tabel Complexity punya kolom Area yang menyebut area setiap use case dan kelasnya; use case tanpa area ditandai jelas.
- [x] Kolom Area bisa diurutkan seperti kolom lain, sehingga use case satu area berkumpul.
- [x] Nama area tertaut ke area itu di halaman Areas.
- [x] Tes HTML hasil build diperbarui; `npm run typecheck`, `npm test`, `npm run build` lulus.
- [ ] (owner) Pemilik melihat halaman Complexity untuk Nukitu di peramban.

<!-- k2:record — written by k2 only; do not edit by hand -->

## Manual checks
- M1 [waiting] (item 5) 1. Build the explorer for Nukitu.
  2. Open complexity.html.
  3. See the Area column with class; click the header to group by area; click a name to land on Areas.

## Handoff
Complexity table gained an Area column after Actor (packages/explorer/src/view/complexity.ts): area name linked to areas.html#name plus class, or a 'no area' flag. Sorting treats columns 0-2 as text, so the sort index shifted. Tests in build.test.ts assert header, link and the no-area case. Don't break: column order vs. the sort key index.
