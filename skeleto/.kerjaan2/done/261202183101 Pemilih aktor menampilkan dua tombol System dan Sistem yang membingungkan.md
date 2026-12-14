---
type: bug
priority: low
lane: light
labels: []
blocked_by: []
related: [261201204106]
touches: [explorer/src/view]
created: 2026-12-02 18:31
---

## Background

Pemilik melihat di halaman Actors (2026-12-02, tangkapan layar) deretan tombol pemilih aktor: Everyone, Anggota, Pustakawan, **Sistem**, dan **System**. Dua tombol terakhir tampak sama dan membingungkan. Penyebabnya: aktor **Sistem** berasal dari penanda `@UseCase {"actor": "Sistem", ...}` di contoh perpustakaan (nama aktor yang dibaca manusia, ditulis pemilik aplikasi), sedangkan **System** ditambahkan viewer sendiri secara tetap (`explorer/src/view/state.ts`, `actor: "System"`, `kind: "timed"`) untuk transisi berwaktu, yaitu perpindahan keadaan yang terjadi karena waktu dan tidak dimiliki use case mana pun. Dua hal yang berbeda dinamai hampir sama. Legenda di peta keadaan juga menulis "timed (System)".

## Request

Transisi berwaktu tidak lagi diberi nama aktor "System". Beri nama yang jelas berbeda dari aktor mana pun yang mungkin dipakai aplikasi, misalnya "Time" (berbahasa Inggris, sesuai bawaan teks viewer), di pemilih aktor, legenda, dan setiap tempat lain yang memakainya, sehingga tidak ada lagi dua tombol yang tampak sama. Aktor yang ditulis aplikasi (termasuk "Sistem", "System", atau "Anyone") tetap tampil apa adanya.

## Done when

- [x] Transisi berwaktu memakai nama "Time" (bukan "System") di pemilih aktor, legenda peta keadaan, atribut `data-actors`, dan di mana pun nama itu tampil; aktor yang ditulis aplikasi tidak diubah.
- [x] Bila aplikasi sendiri memakai aktor bernama "Time", tidak ada tabrakan yang membingungkan (pekerja menentukan caranya dan mencatatnya, misalnya dengan menandai aktor bawaan viewer secara berbeda).
- [x] Ada tes pada HTML hasil build pada contoh perpustakaan dan satu contoh kecil: pemilih tidak memuat dua tombol bernama sama atau hanya berbeda huruf besar-kecil dan bahasa; seluruh tes lulus.
- [ ] (owner) Di browser, halaman Actors menampilkan Sistem dan Time sebagai dua hal yang jelas berbeda.

## Out of scope

Menyatukan halaman State dan Actors (pembahasan terpisah); mengubah nama aktor di contoh.

<!-- k2:record — written by k2 only; do not edit by hand -->

## Assumptions
- A1 [unseen] If the application has its own actor named Time, the viewer's clock actor is shown as 'Time (clock)'
  Why: Keeps both buttons distinct and the app's name untouched
  If wrong: Change timedActor in explorer/src/view/state.ts

## Manual checks
- M1 [waiting] (item 4) 1. Build the explorer for the library example and open actors.html.
  2. Look at the picker: Sistem and Time are separate buttons, no System.

## Handoff
Viewer's timed transitions now use actor 'Time' instead of 'System' (state.ts timedActor, actor.ts text, legend 'timed (clock)'). If an app has an actor literally named Time, the clock shows as 'Time (clock)'. Tests updated in explorer/test/build.test.ts plus a new clash test. Must not break: app-written actors shown as written.
