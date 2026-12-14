---
type: feature
priority: low
lane: standard
labels: []
blocked_by: [261204104801]
related: [261204091902]
touches: []
created: 2026-12-04 10:56
---

## Background

Pemilik memutuskan (2026-12-04) bahwa controller REST ditulis di satu berkas per area (`src/controller/<area>.ts`), berisi semua route use case area itu (tiket 261204091902). Pemilik bertanya bagaimana explorer bisa menampilkan atau mendaftar semua controller, lalu memutuskan **menunda** fitur ini sampai bentuk controller nyata dan terlihat di kode aplikasi (Nukitu). Usulan cara paling sederhana: explorer mengenali use case yang dipanggil setiap route dari nama use case yang disebut di berkas controller, mirip cara explorer memasangkan tes dengan use case.

## Request

Viewer menampilkan setiap controller beserta route dan use case yang dipanggilnya, dan setiap use case menampilkan controller yang memanggilnya, dibaca dari kode tanpa konfigurasi.

## Done when

- [ ] Viewer mendaftar controller per area, dengan route (metode dan path) dan use case yang dipanggil setiap route.
- [ ] Halaman use case menampilkan controller yang memanggilnya; use case tanpa controller terlihat.
- [ ] Dibaca dari kode saja, tanpa konfigurasi, dan dites pada contoh aplikasi.

## Out of scope

OpenAPI; controller pendengar event.
