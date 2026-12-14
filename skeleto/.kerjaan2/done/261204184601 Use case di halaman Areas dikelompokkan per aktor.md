---
type: task
priority: medium
lane: light
labels: []
blocked_by: []
related: []
touches: [explorer/src/view]
created: 2026-12-04 18:46
---

## Background

Halaman Areas sekarang punya tab Core, Supporting, dan Generic; di setiap area ada daftar use case berurutan tanpa pengelompokan. Pemilik (2026-12-04): "Untuk halaman `explorer/areas.html` sudah bagus ditampilkan dalam list, tapi setiap list-nya juga ditampilkan dalam group by actor." Aktor use case sudah dibaca explorer (halaman Actors memakainya).

## Request

Di setiap area pada halaman Areas, daftar use case tetap berupa daftar, tetapi dikelompokkan per aktor: setiap kelompok berjudul nama aktor dengan jumlah use case-nya, lalu daftar use case aktor itu di area tersebut. Label aktor sama dengan yang dipakai halaman Actors.

## Done when

- [x] Di setiap area, use case dikelompokkan per aktor; tiap kelompok diberi judul nama aktor dan jumlah use case-nya.
- [x] Isi tiap kelompok tetap berupa daftar (bukan tabel), dengan tautan ke sequence dan tanda "belum dibangun" seperti sekarang.
- [x] Nama aktor ditulis sama seperti di halaman Actors (termasuk "Anyone" dan "?" untuk aktor yang tidak tertulis); urutan kelompok sama dengan urutan tab di halaman Actors.
- [x] Area tanpa use case tetap menampilkan pesan yang sama seperti sekarang.
- [x] Tab Core, Supporting, Generic dan tautan langsung ke satu area tetap bekerja.
- [x] Tes HTML hasil build diperbarui; `npm run typecheck`, `npm test`, `npm run build` lulus.
- [ ] (owner) Pemilik melihat halaman Areas di peramban, tema terang dan gelap.

<!-- k2:record — written by k2 only; do not edit by hand -->

## Manual checks
- M1 [waiting] (item 7) 1. Build the explorer for an app.
  2. Open areas.html in light and dark theme.
  3. See each area's use cases grouped under actor headings with counts, in Actors-page order.

## Handoff
Areas page now groups each area's use cases under an h4 per actor (label from actorLabel, sorted like the Actors tabs) with the count; items remain a ul.plain list with sequence link and not-built-yet mark. Change is in packages/explorer/src/view/area.ts; tests in packages/explorer/test/area.test.ts. Empty-area message and class tabs unchanged.
