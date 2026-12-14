---
type: feature
priority: medium
lane: standard
labels: []
blocked_by: []
related: [261202200801]
touches: [explorer/src/view, explorer/test]
created: 2026-12-02 21:08
---

## Background

Reviewer tiket 261202200801 (jarak garis di peta komponen) membuktikan secara geometri pada contoh perpustakaan: dari 105 titik lompat, 101 adalah persilangan terpaksa antara garis use case dan gateway, yaitu pasangan garis yang urutan pinnya berlawanan di kedua ujung; selama urutan kolom gateway terhadap urutan pin use case seperti sekarang, tidak ada urutan jalur yang bisa menguranginya. Deret 6 sampai 8 bonggol berturutan (mis. pada garis ke "Simpan denda" dan dekat "Cari peminjaman") berasal dari urutan kolom, bukan dari jalur. Diagram entity sudah memakai pencarian urutan kotak dengan jembatan paling sedikit (keputusan pemilik, TEMUAN 21 butir 19). Pemilik menyetujui tindak lanjut ini (2026-12-02). Garis berlingkar di kiri atas yang dilaporkan pemilik muncul juga pada build `main` sebagai artefak jembatan yang menyatu (satu garis melompati dua atau tiga garis berdekatan).

## Request

Urutkan kolom gateway (dan, bila perlu, use case di dalam kelompoknya) pada peta komponen dengan pencarian yang meminimalkan persilangan antara garis use case dan gateway, seperti pencarian urutan kotak pada diagram entity: semua urutan bila kumpulannya kecil, dan penukaran dari rata-rata posisi tetangga bila besar. Urutan dihitung sekali per build dan dipakai di satu tempat.

## Done when

- [x] Peta komponen mengurutkan kolom gateway (dan use case bila perlu) dengan pencarian yang meminimalkan persilangan; pada contoh perpustakaan jumlah persilangan antara use case dan gateway turun secara terukur dari 101 yang terpaksa pada urutan sekarang; pekerja mencatat angka sebelum dan sesudah, dan jumlah titik lompat total.
- [x] Urutan tetap terbaca manusia: pengelompokan per aktor atau per sistem tidak rusak, dan bila hasil pencarian membuat urutan terasa acak, pekerja menyebutnya dengan contoh; urutan deterministik (sama pada build berulang).
- [x] Garis berlingkar di kiri atas diselidiki: bila ia cacat yang bisa dihilangkan murah (mis. penggabungan jembatan yang tidak perlu), diperbaiki; bila tidak, penyebabnya ditulis.
- [x] Ada tes yang mengunci jumlah persilangan yang lebih rendah pada contoh perpustakaan dan tes determinisme; peta keadaan dan diagram entity tetap benar; seluruh tes lulus.
- [ ] (owner) Di browser, peta komponen terlihat jauh lebih longgar: deret bonggol berturutan berkurang.

## Out of scope

Daftar use case yang makin panjang ke bawah (tiket pengingat terpisah); mengubah rumus jarak jalur.

<!-- k2:record — written by k2 only; do not edit by hand -->

## Decisions
- Actors keep alphabetical order and are not searched, for readability; moving them gave no gain (70 either way).

## Manual checks
- M1 [waiting] (item 5) 1. cd explorer; npx tsx src/cli.ts build example /tmp/o.
  2. Open /tmp/o/components.html in a browser.
  3. Compare with main: fewer consecutive bump runs on the wires between use cases and gateways.

## Handoff
Component map column order now comes from explorer/src/view/component-order.ts: orderColumns searches use-case order inside each actor and gateway order inside each system (groups kept whole; gateway groups also movable), minimising wire crossing pairs of use case to gateway plus gateway to system. Called once in drawBoard. Library example: 105 bridges to 70. Must not break: determinism, actor alphabetical order, system grouping, wires.test.ts forced-crossing floor.

## Review
- 2026-12-02 standard, round 1, at e105f31: passed.
  1: own drawBoard count on main vs branch builds of example: forced 101->70, use case-gateway bridges 101->70, gateway-system 4->0, total 105->70; matches claim
  2: two builds of components.html are byte-identical; actors alphabetical and contiguous, systems contiguous; use cases inside an actor now grouped by shared gateway (not alphabetical) - acceptable, a wider actor search was reported no gain (70 either way)
  3: loop not fixed, cause written (adjacent lanes hopped by one wire merge arcs); Done-when allows cause when not cheap; bridges fell 105->70 so fewer occurrences
  4: new tests assert bridges<=70, forced<=70, same svg on rebuild, grouping; entity, state, sequence pages byte-identical old vs new; checks passed per brief
  5: (owner) Manual checks has steps ending in what to see; headless renders old vs new show fewer bump runs
  note: loop at top-left at 32% zoom not inspectable in my render
