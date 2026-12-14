---
type: bug
priority: medium
lane: standard
labels: []
blocked_by: []
related: [261201211204, 261201211205, 261201211203]
touches: [explorer/]
created: 2026-12-02 11:07
---

## Background

Pemilik memeriksa viewer di browser (2026-12-02) dan menemukan empat masalah di bar navigasi atas, dengan tangkapan layar:

1. Empat halaman peta keadaan (Ketersediaan buku, Status denda, Tahap peminjaman, Tahap reservasi) berdiri sendiri sebagai empat tautan terpisah di bar, padahal semuanya sejenis dan sudah ada menu Sequence dan Entity yang berupa dropdown. Pemilik mengharapkan satu menu "State" dengan dropdown.
2. Pada menu Sequence dan Entity, tulisan menu dan panah dropdown-nya berdiri sebagai dua hal terpisah (label di satu tempat, panah kecil terpisah di sampingnya).
3. Dropdown muncul di sisi kiri atas halaman, bukan di bawah menu yang diklik, dan dua dropdown yang terbuka saling menumpuk (daftar entity tampil di atas daftar use case).
4. Bar atas menampilkan "Queue" dengan angka oranye "4" tanpa penjelasan. Angka itu hanya jumlah celah terbuka (2), asumsi (1), dan rekomendasi (1) yang menunggu jawaban pemilik, sedangkan halaman Queue punya enam tab dengan angka masing-masing (2, 1, 1, 1, 1, 2; total 8). Pemilik bingung angka 4 itu yang mana.

## Request

Rapikan bar navigasi: empat halaman peta keadaan menjadi satu menu "State" dengan dropdown; tulisan menu dan panahnya satu tombol; dropdown selalu terbuka tepat di bawah tombolnya, tidak menumpuk dengan dropdown lain, dan menutup saat menu lain dibuka atau saat klik di luar atau tombol Escape. Angka di samping Queue dihapus dari bar atas. Di halaman Queue, enam tab dikelompokkan menjadi dua kelompok berlabel: "Needs an answer" (Open gaps, Assumptions, Recommendations) dan "Notes" (Planned skeletons, Shortcuts, Decisions), dan label tiap kelompok memuat jumlahnya sehingga jumlahnya jelas dari mana asalnya.

## Done when

- [x] Bar atas di semua halaman memuat: Viewer, Queue, satu menu State (dropdown berisi halaman peta keadaan), Sequence, Entity, dan tombol tema; tulisan dan panah tiap menu adalah satu tombol yang bisa dipakai dengan keyboard.
- [x] Dropdown muncul tepat di bawah tombolnya dan sejajar dengannya, tidak pernah di sudut kiri atas halaman, tidak menumpuk dengan dropdown lain (membuka satu menutup yang lain), menutup dengan klik di luar atau Escape, dan tetap muat di dalam layar pada lebar ponsel; judul grup di dalam dropdown (mis. "entity") tertulis rapi.
- [x] Bar atas tidak menampilkan angka tanpa label; halaman Queue mengelompokkan enam tab menjadi "Needs an answer · N" dan "Notes · N", dan angka tiap tab tetap ada; teks berbahasa Inggris.
- [x] Tes pada HTML hasil build memeriksa struktur menu (satu menu State, tombol tunggal per menu, tidak ada angka tanpa label di bar) dan pengelompokan tab; tidak ada URL luar dan tidak ada lebar tetap baru.
- [ ] (owner) Di browser, menu terbuka di bawah tombolnya tanpa saling menumpuk, di tema terang dan gelap serta lebar ponsel, dan jelas apa arti angka di halaman Queue.

## Out of scope

Isi halaman peta keadaan, sequence, dan entity; menambah halaman baru.

<!-- k2:record — written by k2 only; do not edit by hand -->

## Decisions
- Menus use details/summary (one focusable element, works without script); a menu with its own page gets 'All of X' as first link; state pages join one menu through Card.under; Card.badge removed.

## Manual checks
- M1 [waiting] (item 5) 1. npx tsx explorer/src/cli.ts build explorer/example out and open out/queue.html.
  2. Click State, then Sequence: only one is open, each right under its button.
  3. Click outside / press Escape: it closes.
  4. Toggle theme and narrow to phone width.
  5. See the two tab groups with counts.

## Handoff
Top bar rebuilt in explorer/src/view/page.ts navBar: Card gained under {menu, group} (state cards share one State menu), badge removed. Menus are details/summary with relative positioning, closing via menuScript in style.ts. Queue page groups tabs into Needs an answer and Notes with counts. Must not break: every page marks itself with class on aria-current once, menu links to all pages, no fixed widths or outside URLs.

## Review
- 2026-12-02 standard, round 1, at f056860: passed.
  1: built example viewer via cli and inspected nav on queue.html: Viewer, Queue, summary-only menus State/Sequence/Entity, theme button; new test loops all pages
  2: read CSS and menuScript (details position:relative, left:0 top:100%, toggle closes others, outside click and Escape close, phone media rule left/right 1em); h4 capitalised confirmed in built HTML (Entity). Placement and phone fit judged by reading CSS only, not rendered
  3: built queue.html has no pill or span in nav; groups 'Needs an answer · 4' and 'Notes · 4' with per-tab counts; English
  4: new tests in explorer/test/build.test.ts check menu structure, single State menu, no span/pill, tab groups and sums; zero 'http' in built queue.html; no fixed widths added in CSS diff. Suite already passed per brief, not re-run
  5: owner line, not blocking; Manual checks M1 has cold-start steps ending in what to see
  note: no ticket-level mismatch; Notes group labelled 4 while queue totals 8 is by design (two groups of 4)
