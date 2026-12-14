---
type: task
priority: low
lane: light
labels: []
blocked_by: []
related: [261202154301]
touches: [explorer/README.md, explorer/test/check_fixture.ts]
created: 2026-12-02 17:31
---

## Background

Tiket 261202154301 (jenis gateway `kind`) membuat `check` menolak setiap `@Gateway` tanpa `kind` (aturan GW-17). Akibatnya setiap fixture tes di explorer yang menambahkan sebuah `@Gateway` harus memberinya `kind`, kalau tidak ia menambah kesalahan GW-17 dan tes gagal dengan cara yang membingungkan. Hal itu hanya tertulis di laporan pekerja, tidak di tempat yang dilihat penulis fixture; reviewer menulis tindak lanjut F1.

## Request

Dokumentasikan kewajiban `kind` pada fixture di tempat yang akan dilihat penulis fixture berikutnya: satu baris di `explorer/README.md` yang mendaftar pemeriksaan GW-17 dan kewajibannya pada fixture, dan satu catatan di `explorer/test/check_fixture.ts`.

## Done when

- [x] `explorer/README.md` menyebut pemeriksaan GW-17 (`kind` wajib pada setiap gateway) dan bahwa fixture tes yang menambahkan `@Gateway` harus memberinya `kind`.
- [x] `explorer/test/check_fixture.ts` memuat catatan singkat dengan alasan yang sama di tempat fixture dibuat.
- [x] Seluruh tes lulus.

## Out of scope

Mengubah pemeriksaan GW-17 atau isi fixture yang ada.

<!-- k2:record — written by k2 only; do not edit by hand -->

## Handoff
Docs only: one GW-17 line in explorer/README.md rules list and one comment in explorer/test/check_fixture.ts saying fixtures adding a @Gateway must give it a kind. No check or fixture changed.
