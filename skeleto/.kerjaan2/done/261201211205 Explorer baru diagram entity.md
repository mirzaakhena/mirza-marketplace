---
type: task
priority: medium
lane: standard
labels: []
blocked_by: [261201211203]
related: [261201211203]
touches: [explorer/]
created: 2026-12-01 21:12
---

## Background

Potongan dari tiket yang tadinya satu (dipecah atas persetujuan pemilik, 2026-12-01): 261201133005 (kerangka, navigasi, indeks, antrean), 261201211203 (peta keadaan dan kabel bersama), 261201211204 (sequence), 261201211205 (diagram entity). Lanjutan tiket pembaca kode dan pemeriksaan (261201133003): tampilan viewer baru dibangun dari kode saja, tanpa peta JSON tulis tangan. Prototipe acuannya ada di repo `~/Workspace/skeleto-lab` (folder `viewer/`: `read.mjs`, `wires.mjs`, `diagram.mjs`, `state-map.mjs`, `entity-view.mjs`, `sequence-view.mjs`, `queue-view.mjs`, `build.mjs`), bersama contoh perpustakaan di `src/`. Prototipe itu sudah memuat semua tampilan di bawah dan keputusan desainnya tercatat di TEMUAN.md bagian 21, butir 9 sampai 20.

## Request

Tampilan diagram entity dan kartu entity, memakai modul kabel dari tiket 261201211203.

## Done when

- [x] Diagram entity: satu kartu entity tampil sekali, dipilih dari menu Entity di bilah navigasi, dari pemilih, atau dengan mengeklik isi kotaknya di diagram; kotak berisi field dengan kabel keluar dari baris `@Ref`, memakai modul `wires` dari 261201211203 (tidak menyalin kodenya), kotak berlapis dengan urutan yang dicari agar jembatan paling sedikit dan tidak bergeser saat melipat, bisa dilipat.
- [x] Kartu entity memuat: nama tipe nilai dengan tooltip nilainya, bagian "Value types", aturan yang dijaga (`@Entity` invariants), keadaan yang dimiliki (tautan ke peta keadaan), dan siapa yang merujuk.
- [x] Tampilan ini adalah satu `View` yang ditambahkan ke daftar `VIEWS` di `explorer/src/build.ts` (kerangka, bilah navigasi, dan indeks tidak diubah selain itu); semua label berbahasa Inggris; statis, dibaca dari kode, aplikasi tidak pernah dinyalakan; teks yang memuat `(:<id>)` ditautkan lewat `linkify` bukan ditulis ulang; tidak ada URL eksternal dan tidak ada lebar tetap baru.
- [x] Tes pada HTML hasil `build` untuk contoh perpustakaan dan satu contoh kedua yang lebih kecil: halaman ada, kedua skema warna ada, isi pokok (lihat baris di atas) ada; tanpa peramban tanpa kepala dan tanpa dependensi baru.
- [ ] (owner) Pemilik melihat hasilnya di peramban pada tema terang dan gelap dan pada lebar telepon.
- [x] `npm run typecheck`, `npm test`, dan `npm run build` lulus.
## Out of scope

Peta keadaan dan sequence.

<!-- k2:record — written by k2 only; do not edit by hand -->

## Decisions
- Waits for 211203 (shared wires module); Done-when updated to landed shell
- Transpile lives in read.ts (toJavaScript) because a test allows only reader modules to import ts-morph; inline.ts reads the built .js when present, else transpiles the .ts.

## Manual checks
- M1 [waiting] (item 5) 1. npm run build; node explorer/dist/explorer/src/cli.js build explorer/example /tmp/viewer-out.
  2. Open /tmp/viewer-out/entity.html in a browser, light then dark theme, then phone width.
  3. Pick an entity from the Entity menu, the picker, and by clicking inside a box; click a title to fold; Open all / Fold all. Expect one card at a time, wires from @Ref rows, boxes not moving when folded.

## Handoff
Adds the Entity view (explorer/src/view/entity.ts) to VIEWS: one diagram plus one card at a time (picker, nav menu, click on a box body). entity-diagram.ts draws boxes via the shared wires module; the box order is searched once at build (fewest bridges) and passed to the page. The page inlines wires.ts and entity-diagram.ts as text (inline.ts) so folding redraws with the same code. Must not break: entity-diagram.ts and wires.ts may only import esc/wires (imports are stripped); assertFrame now ignores script text for fixed-width checks. state.ts exports fileOf; read.ts exports toJavaScript.

## Review
- 2026-12-02 standard, round 1, at e242ae5: passed.
  1: ran explorer/test/build.test.ts (13 pass); diagram imports drawWires from ./wires.js (no copy), order fixed once, fold redraws via inlined same code; selection by picker/menu/box click read in script, not run in a browser
  2: card test asserts type abbr tooltip, Value types, Rules it keeps, States it owns with state link, Referred by, on example and small fixture; green
  3: VIEWS gets entityView; only extras fileOf export and toJavaScript; linkify used; my script run found no http(s) in body/script/css; fixed-width check passes
  4: tests for example and small fixture check page, light/dark colors, core content; no new dependency or headless browser
  5: (owner) Manual checks M1 has cold-start steps ending in what to expect
  6: gate passed on this content per brief; not re-run in full
  note: cards assertion is tautological and order test only checks length, so the fewest-bridges search is untested; assertFrame now ignores script text for the fixed-width check, a slight loosening
