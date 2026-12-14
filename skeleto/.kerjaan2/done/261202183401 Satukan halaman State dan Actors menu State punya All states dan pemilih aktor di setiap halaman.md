---
type: feature
priority: medium
lane: standard
labels: []
blocked_by: [261202183101]
related: [261201204106]
touches: [explorer/src/view, explorer/test]
created: 2026-12-02 18:34
---

## Background

Halaman Actors (tiket 261201204106) berisi semua peta keadaan sekaligus ditambah satu pemilih aktor yang menyorot aksi milik aktor itu dan meredupkan sisanya; pilihan disimpan di alamat halaman (`#actor=Nama`). Halaman State sudah ada satu per tipe keadaan tanpa filter aktor, sehingga halaman Actors adalah superset halaman State. Pemilik menyetujui penyatuannya (2026-12-02): menu State punya tautan pertama "All states" (isi halaman Actors yang sekarang, dengan pemilih aktor), lalu tiap tipe keadaan; pemilih aktor juga ada di setiap halaman keadaan; item "Actors" hilang dari bar atas. Polanya sama dengan menu Sequence dan Entity, yang punya halaman sendiri sebagai tautan pertama ("All of X"). Pemilih aktor dan nama transisi berwaktu sedang diperbaiki tiket 261202183101 ("System" menjadi "Time"), sehingga tiket ini menunggunya.

## Request

Satukan kedua halaman: menu State berisi "All states" (halaman lintas semua keadaan dengan pemilih aktor) dan satu tautan per tipe keadaan, setiap halaman keadaan memiliki pemilih aktor yang sama (perilaku, penyimpanan di `#actor=Nama`, dan keadaan tanpa skrip sama dengan sekarang), dan item "Actors" dihapus dari bar atas. Tautan lama ke `actors.html` tidak boleh menjadi tautan mati di dalam viewer sendiri.

## Done when

- [x] Menu State berisi "All states" sebagai tautan pertama (halaman lintas semua keadaan dengan pemilih aktor) diikuti satu tautan per tipe keadaan; bar atas tidak lagi memuat item "Actors"; indeks dan semua tautan dalam viewer menunjuk ke tujuan yang benar, tanpa tautan mati.
- [x] Setiap halaman keadaan memiliki pemilih aktor yang berperilaku sama dengan yang sekarang (menyorot aksi aktor dan meredupkan sisanya, `#actor=Nama` disimpan dan dibaca ulang, "Everyone" membersihkan pilihan, dan tanpa skrip pemilih tidak tampil atau tidak menipu); pemilih tidak menampilkan dua tombol bernama sama.
- [x] Bila nama berkas halaman lintas keadaan berubah, tidak ada tautan lama di dalam viewer yang tertinggal; pekerja menyebut apa yang terjadi pada `actors.html`.
- [x] Tes pada HTML hasil build pada contoh perpustakaan dan satu contoh kecil: struktur menu State, tidak ada item Actors di bar atas, pemilih ada di setiap halaman keadaan dan di "All states", dan tidak ada tautan mati; tidak ada URL luar atau lebar tetap baru, dan tema terang dan gelap tetap benar; seluruh tes lulus.
- [ ] (owner) Di browser, memilih aktor di sebuah halaman keadaan dan di "All states" menyorot aksi yang benar, dan tautan `#actor=Nama` bertahan saat dimuat ulang.

## Out of scope

Mengubah isi peta keadaan; mengubah nama aktor atau transisi berwaktu (tiket 261202183101).

<!-- k2:record — written by k2 only; do not edit by hand -->

## Manual checks
- M1 [waiting] (item 5) 1. Build the library example and open index.html.
  2. Open State menu: first link All states, then each state.
  3. On All states and on one state page pick an actor: its moves light, others fade.
  4. Reload: address keeps #actor=Name and the choice persists.
  5. Everyone clears it.

## Handoff
Merged the Actors page into the State family: states.html (All states, view key allstates in view/actor.ts) is the first link of the State menu via Card.under.first in page.ts; the Actors bar item and actors.html are gone. Picker script, css and html live in view/picker.ts and are used by All states and every state page (state pages list only their own state's actors; rows carry data-actor). Pages are only built when some state has members. Must not break: #actor=Name behaviour, no duplicate picker buttons, Time (clock) naming.

## Review
- 2026-12-02 standard, round 1, at 4043853: passed.
  1: built library example via explorer CLI; State menu = All states (states.html) then 4 state links; no Actors in bar; every href in all pages resolves to a built file (shell loop, no DEAD)
  2: headless Chrome: picker visible on states.html and state page; #actor=Anggota/Time sets aria-pressed, lights .mine, fades rows; bogus or no hash gives Everyone; no duplicate buttons on any page; own-actors-only picker on state pages is sound
  3: no actors.html built, no reference in output; states.html built only when a state has members: acceptable
  4: new build test covers picker per page, duplicates, dead links; frame asserts cover external URL, fixed width, themes; run by brief, not rerun
  5: owner line, not blocking; Manual checks are followable from cold start. I loaded pages with a hash only, no click or reload; click uses the same unchanged script
  note: states.html still shows Sistem next to Time; that is ticket 261202183101's scope
