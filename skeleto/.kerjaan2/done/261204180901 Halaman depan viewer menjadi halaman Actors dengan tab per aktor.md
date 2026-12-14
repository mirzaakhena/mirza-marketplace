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

Halaman depan viewer (index) sekarang memuat dua bagian: kotak-kotak "Views" yang menautkan ke setiap halaman lain, dan "Use cases by actor" yang berupa daftar bertingkat per aktor. Kotak "Views" sudah diwakili oleh bilah navigasi di atas setiap halaman, dan daftar per aktor memaksa pengguna menggulir jauh ke bawah untuk mencapai aktor berikutnya. Pemilik (2026-12-04): "Buang saja section `Views` karena sudah diwakili oleh navigation headers. Kemudian ganti Titlenya menjadi `Actors`. Ini akan menjadi view khusus actor saja"; "section `Usecase by actor` harusnya bisa dibuat tab saja sehingga user tidak perlu scroll ke bawah. dan isinya dibuat dalam bentuk tabel, jangan list. Dan sepertinya judulnya (`Usecase by actor`) juga tidak perlu lagi".

## Request

Halaman depan menjadi halaman khusus aktor bernama "Actors": tanpa kotak-kotak Views, tanpa judul "Use cases by actor", satu tab untuk setiap aktor (dengan jumlah use case-nya), dan isi tiap tab berupa tabel use case, bukan daftar. Tab mengikuti gaya tab yang sudah dipakai halaman Queue.

## Done when

- [x] Halaman depan berjudul "Actors", juga di bilah navigasi dan judul tab peramban.
- [x] Bagian "Views" dan judul "Use cases by actor" tidak ada lagi.
- [x] Setiap aktor punya satu tab berlabel nama aktor dan jumlah use case-nya; memilih tab menampilkan use case aktor itu saja, tanpa menggulir ke bawah.
- [x] Isi tab berupa tabel: setidaknya nama use case (tertaut ke sequence-nya kalau halaman itu ada) dan tanda "belum dibangun" untuk yang belum dibangun; kolom lain yang sudah terbaca dari kode boleh ditambahkan kalau membantu (misalnya area).
- [x] Aplikasi tanpa use case tetap menampilkan pesan "No use case."
- [x] Tes HTML hasil build diperbarui; `npm run typecheck`, `npm test`, `npm run build` lulus.
- [ ] (owner) Pemilik melihat halaman Actors di peramban, tema terang dan gelap.

<!-- k2:record — written by k2 only; do not edit by hand -->

## Manual checks
- M1 [waiting] (item 7) 1. npx skeleto-explorer build on an app, open index.html.
  2. See Actors with tabs per actor; switch tabs.
  3. Toggle light and dark theme; the tabs and tables read well.

## Handoff
Index page of the explorer viewer is now Actors: no Views cards, no 'Use cases by actor' heading, one tab per actor (name plus count, queue tab style and tabScript) with a table of use cases (linked name, code name, not-built mark). The index card stays in the nav as Actors. Card summaries are no longer rendered anywhere, so tests that read card summaries on index.html now check nav links or were dropped (transition, combination, area, build tests).
