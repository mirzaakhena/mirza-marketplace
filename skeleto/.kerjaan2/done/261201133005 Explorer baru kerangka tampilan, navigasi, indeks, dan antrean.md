---
type: feature
priority: medium
lane: standard
labels: []
blocked_by: []
related: [261201133004]
touches: [explorer/]
created: 2026-12-01 13:30
---

## Background

Potongan dari tiket yang tadinya satu (dipecah atas persetujuan pemilik, 2026-12-01): 261201133005 (kerangka, navigasi, indeks, antrean), 261201211203 (peta keadaan dan kabel bersama), 261201211204 (sequence), 261201211205 (diagram entity). Lanjutan tiket pembaca kode dan pemeriksaan (261201133003): tampilan viewer baru dibangun dari kode saja, tanpa peta JSON tulis tangan. Prototipe acuannya ada di repo `~/Workspace/skeleto-lab` (folder `viewer/`: `read.mjs`, `wires.mjs`, `diagram.mjs`, `state-map.mjs`, `entity-view.mjs`, `sequence-view.mjs`, `queue-view.mjs`, `build.mjs`), bersama contoh perpustakaan di `src/`. Prototipe itu sudah memuat semua tampilan di bawah dan keputusan desainnya tercatat di TEMUAN.md bagian 21, butir 9 sampai 20.

## Request

Perintah `build` di `explorer/` yang menghasilkan halaman-halaman viewer: kerangka bersama (bilah navigasi, tema, bingkai geser dan zoom), indeks, dan antrean menunggu pemilik. Tampilan lain ditambahkan oleh tiket 261201211203, 261201211204, dan 261201211205.

## Done when

- [x] `build <dir> <out>` menulis halaman statis HTML dari kode ke folder keluaran (`index.html`, `queue.html`, dan halaman tampilan lain ditambahkan tiket turunan), tanpa pernah menyalakan aplikasi; label berbahasa Inggris; tidak ada dukungan untuk peta skenario JSON atau format lama.
- [x] Antrean menunggu pemilik (halaman `queue.html`, memakai pola bagian bertab atau menu seperti halaman lain, bukan satu halaman panjang berisi banyak tabel): celah terbuka, asumsi, rekomendasi, kerangka `Planned`, jalan pintas, dan keputusan, dengan tempat yang merujuknya.
- [x] `Decision` ditampilkan dengan pertanyaannya, asalnya (`<origin>`), dan keputusannya (bentuk `// Decision <id> (<origin>): <question> => <decision>`); rujukan `(:<id>)` di kode dan komentar dirender sebagai tautan ke penanda yang dituju (id tak dikenal tidak menjadi tautan).
- [x] Indeks: kartu setiap tampilan dan daftar use case per aktor; navigasi: bilah tetap di atas yang menaut ke semua tampilan dan menandai halaman yang dibuka, tanpa bergantung pada tombol Back; tautan antartampilan (indeks ke use case, entity ke keadaannya) tetap ada.
- [x] Hasil diperiksa dengan tes terhadap HTML yang dihasilkan, pada contoh perpustakaan dan satu contoh kedua yang lebih kecil: kedua skema warna (terang dan gelap) ada, tidak ada URL eksternal, tidak ada lebar tetap yang memotong layar sempit; tanpa peramban tanpa kepala dan tanpa dependensi baru.
- [ ] (owner) Pemilik melihat hasilnya di peramban pada tema terang dan gelap dan pada lebar telepon: bilah navigasi dan panel membungkus tanpa memotong.
- [x] `npm run typecheck`, `npm test`, dan `npm run build` lulus.

## Out of scope

Peta keadaan, sequence, dan diagram entity; alat untuk agent; penerapan pada nukitu.

<!-- k2:record — written by k2 only; do not edit by hand -->

## Questions
- Q1 [answered] 'Checked in both themes and at phone width': by whom? A real check needs a browser. Options: (a) tests on the generated HTML (both colour schemes present, no external URL, no fixed widths) plus an (owner) line for looking at it; (b) a headless browser dependency in explorer. Recommended: (a).
  → Option (a) (owner, 2026-12-02): tests on the generated HTML (both colour schemes present, no external URL, no fixed widths) plus an (owner) line for looking at it in a browser. No headless browser dependency in the explorer. (owner, 2026-12-02)
- Q2 [answered] Output shape of 'build': several pages in the out folder as in the prototype (index.html, queue.html, entities.html, sequence.html, one per state type), or one file? Recommended: several pages, as the prototype.
  → Option (a) (owner, 2026-12-02): several pages in the out folder as in the prototype (index.html, queue.html, entities.html, sequence.html, one per state type). The output is static HTML read from the code; the app is never started. (owner, 2026-12-02)

## Decisions
- Lane standard: ten Done-when lines, proposed split into shell+index+queue, state map, sequence, entity diagram
- Done-when reworked to match owner answers: static HTML, tests on HTML plus an (owner) look line, Decision shows question/origin/decision, (:id) rendered as links, English labels; 7 lines
- Runs beside 133004: 133005 adds build/HTML files in explorer/src, 133004 changes explorer/src/check, example and docs; overlap only in the example golden files, settled by the merge queue
- Queue ids link to queue.html#<id> (rows have the id as anchor); tab script opens the tab holding the hash target. Views are a list in build.ts rather than separate scripts, so sibling tickets add one entry.

## Manual checks
- M1 [failed] (item 6) 1. In explorer run: npx tsx src/cli.ts build example /tmp/viewer-out.
  2. Open /tmp/viewer-out/index.html in a browser.
  3. Switch the system theme between light and dark, and narrow the window to phone width.
  4. Expected: the top bar and cards wrap without cutting, tables scroll inside their box, the Queue tabs switch sections, and a (:id) link opens its row in the right tab.
  Failed by owner, 2026-12-02

## Handoff
Added 'build <dir> <out>' to the explorer: src/build.ts holds VIEWS (index, queue); src/view/ has page.ts (shell, top bar, linkify), style.ts (theme, tabs, pan/zoom css and script, unused until derived tickets), index.ts, queue.ts. A view is {key, cards, pages}; sibling tickets append to VIEWS and the top bar and index cards follow. Index links to sequence.html only when a view with key 'sequence' exists. Must not break: no fixed widths, no external URLs, light/dark by prefers-color-scheme (tested in test/build.test.ts).

## Review
- 2026-12-02 standard, round 1, at 648578f: passed.
  1: ran build on explorer/example: wrote index.html and queue.html, static, no app started, English labels, no JSON map code (grep of build.ts and view/)
  2: queue.html has six tabs (gaps, assumptions, recommendations, planned, shortcuts, decisions) with sections, where and referrers; build.test.ts passes 5/5
  3: output shows origin muted above the question, decision column, (:MHE4PG) linked to its row, unknown (:CCCCCC) plain (small fixture test)
  4: nav bar sticky, links all built pages, marks the open one via aria-current; index has cards and use cases by actor. Links to use case or entity-to-state views exist only once sibling tickets add those views (by design)
  5: assertFrame runs on example and a small fixture: both colour schemes, no http/link/src, no fixed width; grep of output found 0 http; no package.json change
  6: (owner) M1 steps are followable from a cold start and end in what to see
  7: relied on the handed-over k2 test pass at 01ea027a46 (not rerun); build.test.ts rerun 5/5
  note: tab panels depend on script, without it all sections show (documented)

## Follow-ups
- F1 [ticketed] Manual check M1 failed: (item 6) 1. In explorer run: npx tsx src/cli.ts build example /tmp/viewer-out.
  → 261202101001
