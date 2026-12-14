---
type: feature
priority: low
lane: standard
labels: []
blocked_by: []
related: [261202155702, 261202155703]
touches: [explorer/src/view, explorer/src/build.ts, explorer/src/read.ts, explorer/src/type.ts]
created: 2026-12-01 20:41
---

## Background

Diusulkan sebagai tampilan tambahan untuk viewer baru (2026-12-01), dengan tujuan memperlihatkan kompleksitas backend dalam bentuk yang mudah dipahami, dibaca dari kode saja tanpa dokumen terpisah. Bentuk tampilan di prototipe `~/Workspace/skeleto-lab/viewer` (kabel `wires.mjs`, menu di bilah atas, satu item sekali tampil, geser dan zoom) menjadi acuannya. Pemilik belum memutuskan tiket ini dikerjakan atau dibatalkan; keputusannya belakangan. Struktur satu garis lurus (controller, use case, gateway, config) adalah inti tujuan Skeleto, tetapi belum ada gambarnya.

## Request

Diagram komponen: aktor, use case, gateway, dan sistem luar sebagai empat kolom, dengan kabel ketergantungan sebenarnya (dari tipe parameter) dan kabel dari gateway ke sistem luar (`@Gateway {"system"}`). Gateway yang dipakai banyak use case dan gateway yang tidak dipakai siapa pun terlihat jelas; sorotan saat kursor di atas simpul.

Bentuknya (pemilik, 2026-12-02, dari dua sketsa): setiap komponen sebuah kotak seperti chip di papan PCB, dihubungkan garis polos tanpa panah. Garis berarti "memakai"; tidak ada panah pergi dan pulang, karena Skeleto tidak membaca isi request atau response.

- Kotak use case punya satu kaki di kanan untuk setiap gateway yang dipakainya, sesuai urutan parameter; kotaknya makin tinggi kalau kakinya makin banyak. Kaki kiri adalah pintu masuk dari aktor.
- Kabel yang masuk ke sisi kiri gateway adalah use case yang memakainya.
- Ukurannya **"digunakan oleh"** (berapa use case yang bergantung pada gateway itu), bukan "dipanggil": satu use case bisa memanggil gateway yang sama berulang kali, dan jumlah panggilan tidak terbaca dari kode.
- Kabel kusut sudah diselesaikan diagram entity: pakai `explorer/src/view/wires.ts` yang sama (kolom, jalur lurus bersudut bulat, satu lajur per kabel, jembatan di persilangan). Kaki use case adalah baris di dalam kotak, seperti baris field `@Ref` di diagram entity (`outDy`).
- Panel peringkat di samping papan: gateway yang paling banyak digunakan, gateway yang tidak digunakan, use case dengan gateway terbanyak dan tersedikit. Klik satu baris menyorot kotaknya di papan.
- Command dan query (`TEMUAN.md` temuan 22): use case ber-`@Transaction` digambar dengan pelindung di sekeliling kotaknya; query tanpa pelindung. Kabel menurut `kind` gateway kalau sudah ada: `read` tipis, `write` tebal, `effect` putus-putus dan keluar menembus pelindung. Penanda tambahan lain tampil sebagai label kecil di badan kotak.

## Done when

- [x] Setiap use case, gateway (satu kotak per fungsi `@Gateway` dengan kontrak `ActionHandler`, setelah 261202155702), dan sistem luar (nilai `system`) tampil sebagai kotak dengan garis polos tanpa panah; use case punya satu kaki per parameter gateway sesuai urutan parameter (parameter yang bukan gateway tidak menjadi kaki); setiap gateway menampilkan "used by N" (jumlah use case yang bergantung padanya); gateway dikelompokkan ke sistem luar dengan fungsi `columnOf` yang sama dengan diagram sequence, bukan pengelompokan kedua.
- [x] Kabel digambar dengan `wires.ts` yang sama dengan diagram entity (kaki use case memakai `outDy`); panel peringkat di samping papan (gateway paling banyak digunakan, tidak digunakan, use case dengan gateway terbanyak dan tersedikit) dan klik barisnya menyorot kotaknya; klik use case membuka sequence-nya, klik gateway atau sistem luar menyorot semua yang bergantung padanya (tidak ada halaman gateway).
- [x] Gateway yang tidak dipakai use case mana pun ditandai, dan ketergantungan yang melanggar aturan jenis (use case ke use case, gateway ke gateway) ditandai merah.
- [x] Use case ber-`@Transaction` tampil dengan pelindung, query tanpa; pembaca explorer diperluas membaca nama penanda tambahan setiap use case (dari `../src/decorator.ts`) dan penanda tambahan lain tampil sebagai label kecil di kotak; kabel dibedakan menurut `kind` gateway hanya bila kunci itu sudah ada, dan tetap tergambar tanpa pembeda bila belum.
- [x] Tampilan ini adalah satu `View` yang ditambahkan ke daftar `VIEWS` di `explorer/src/build.ts` dan ditautkan dari bilah navigasi; label berbahasa Inggris; dibaca dari kode saja, statis, aplikasi tidak pernah dinyalakan; tidak ada URL eksternal dan tidak ada lebar tetap baru.
- [x] Tes pada HTML hasil `build` untuk contoh perpustakaan (sebelas gateway satu fungsi) dan satu contoh kecil kedua, kedua skema warna ada; tanpa peramban tanpa kepala dan tanpa dependensi baru.
- [ ] (owner) Pemilik melihat hasilnya di peramban pada tema terang dan gelap dan pada lebar telepon; `npm run typecheck`, `npm test`, dan `npm run build` lulus.

## Out of scope

Config dan wrapper (bukan aktor, use case, atau gateway) kecuali bila mudah ditambahkan sebagai kolom.

<!-- k2:record — written by k2 only; do not edit by hand -->

## Assumptions
- A1 [unseen] Clicking a gateway or external system highlights its dependents instead of opening a page
  Why: No gateway page exists in the viewer
  If wrong: Add a gateway page later

## Decisions
- Amended Done-when to the landed explorer (VIEWS list, English labels, linkify, owner look line); owner answers recorded
- 2026-12-02 moved to backlog: Not chosen by the owner yet; the owner decides which extra diagrams are built (asked next).
- 2026-12-02 owner: shape is PCB-like chip boxes with plain lines (no arrows), one pin per gateway parameter; measure is 'used by' (number of dependent use cases), not call count; wiring reuses wires.ts from the entity diagram; ranking panel beside the board
- 2026-12-02 owner: @Transaction use cases drawn with a shield (query without); wires by gateway kind read/write/effect (TEMUAN 22); other additional markers as labels on the box
- Waits for 261202155702 (in review): the boxes are the single-function gateways and the grouping uses its columnOf. Done-when rewritten to the new shapes (7 lines); reader reads additional decorators for the Transaction shield, a small addition to read.ts
- 155702 landed (main 044eb21): blocker cleared, Done-when already written to the single-function gateway shape

## Manual checks
- M1 [waiting] (item 7) 1. cd explorer; build the viewer for example/ into a folder.
  2. Open components.html in a browser, light then dark theme, then a phone width.
  3. Hover and click a gateway, a system, a ranking row; click a use case. You should see four columns of chips, plain red-free wires, no arrows.

## Handoff
Adds the Components view (explorer/src/view/component.ts) listed in VIEWS: four columns (actors, use cases, gateways, outside systems) wired by wires.ts; use case chips have one pin row per gateway param (outDy). Reader now fills UseCase.returns/additional and Gateway.params (golden JSON updated); WireEdge gained optional cls. Gateway systems come from sequence.ts columnOf. Must not break: assertFrame page list and nav order in build.test.ts, no fixed widths. Wire kind styling relies on gateway data.kind (read/write/effect), absent today.

## Review
- 2026-12-02 standard, round 1, at c31fed7: passed.
  1: component.test.ts library example run: 11 g: nodes, 2 s: nodes, one u: per use case, used by N; SMALL fixture: pin order, non-gateway param not a leg; columnOf imported from sequence.ts, no second grouping
  2: drawWires with outDy per pin (read in component.ts); ranking has 4 lists with data-key rows; click script read only, not run in a browser
  3: fixture asserts 2 bad wires (use case->use case, gateway->gateway); not used badge and ranking by code reading
  4: fixture asserts 1 shield, @Logging label, g-write/g-read; kind classes only added when data.kind is a string, absent kind gives plain wire (read code; example has none); effect wire not drawn through the shield (note)
  5: componentView appended to VIEWS, nav link checked in assertFrame (build.test.ts passes, 31 tests ok), no external URL, no fixed width
  6: test/component.test.ts covers library example and small fixture, both colour schemes asserted, no new dependency
  7: (owner) Manual checks M1 has cold-start steps ending in what to see; typecheck/test/build passed per brief on this content
  note: merge c31fed7 clean, no conflict markers; no CLAUDE.md rule broken found
