---
type: feature
priority: medium
lane: standard
labels: []
blocked_by: []
related: [261201133005]
touches: [explorer/]
created: 2026-12-02 10:52
---

## Background

Viewer sekarang mengikuti tema sistem (terang atau gelap) lewat `prefers-color-scheme` dan tidak bisa diubah dari halamannya. Pemilik (2026-12-02), saat memeriksa viewer di browser, mengusulkan tombol untuk berpindah antara tema terang dan gelap, supaya ia bisa memeriksa kedua tema tanpa mengubah pengaturan sistem komputernya.

## Request

Setiap halaman viewer punya tombol di bar atas untuk berpindah antara tema terang dan gelap. Tema awal mengikuti sistem, pilihan pemilik diingat di browser untuk halaman berikutnya, dan viewer tetap berfungsi penuh bila browser tidak boleh menyimpan pilihan.

## Done when

- [x] Bar atas di semua halaman hasil `build` memuat satu tombol yang berpindah antara terang dan gelap, dengan label yang jelas dalam bahasa Inggris dan bisa dipakai dengan keyboard.
- [x] Tanpa pilihan tersimpan, tema mengikuti sistem; setelah tombol ditekan, pilihan berlaku di halaman itu dan di halaman viewer lain tanpa kedip tema yang salah saat dimuat; penyimpanan browser dibungkus penanganan kegagalan sehingga halaman tetap benar bila penyimpanan tidak tersedia.
- [x] Diagram (peta keadaan, sequence, entity) dan tabel ikut berganti warna di kedua tema, dan tidak ada warna yang hanya terbaca di satu tema.
- [x] Tes pada HTML hasil build memeriksa adanya tombol di setiap halaman dan kedua set warna; tidak ada URL luar dan tidak ada lebar tetap baru.
- [ ] (owner) Di browser, tombol mengganti tema di semua halaman dan pilihan bertahan saat berpindah halaman.

## Out of scope

Tema ketiga atau pilihan warna lain; mengubah isi halaman.

<!-- k2:record — written by k2 only; do not edit by hand -->

## Manual checks
- M1 [waiting] (item 5) 1. Run explorer build on the example and open index.html.
  2. Press the button at the right of the top bar (Tab to it and press Enter also works): the page switches theme.
  3. Open the queue, sequence and state pages: they show the chosen theme at once with no flash, diagrams and tables included.
  4. Press again to go back.

## Handoff
Added a theme button to the viewer top bar (explorer/src/view/page.ts navBar) plus themeHead and themeScript in style.ts. Dark colour tokens now come from dark() in style.ts, which emits the prefers-color-scheme rule limited to :root:not([data-theme=light]) and a :root[data-theme=dark] rule; any new dark colour must use dark(), never a bare media query. The choice is stored in localStorage key skeleto-theme inside try/catch. The button is hidden until its script runs.

## Review
- 2026-12-02 standard, round 1, at 3336265: passed.
  1: built example via CLI; all 8 pages have exactly one real button.theme in nav.top, labelled Dark theme/Light theme with title/aria-label, focus-visible style
  2: read themeHead (head, before style, try/catch) and themeScript (setItem guarded, matchMedia fallback); dark() excludes explicit light; browser behaviour by reading plus owner item
  3: grep: no prefers-color-scheme outside dark(); base, wire, sequence --dom tokens use it; only literal is old #fff pill
  4: build.test.ts assertFrame checks button, head script order, guarded setItem, label, both dark rules on every page; URL and width checks kept; suite passed per brief
  5: owner item, manual steps are followable
  note: no CLAUDE.md violation found
