---
type: bug
priority: medium
lane: standard
labels: []
blocked_by: []
related: [261201204101]
touches: [explorer/src/view, explorer/test]
created: 2026-12-02 20:08
---

## Background

Pemilik melihat peta komponen (halaman Components) di browser dan melaporkan dengan dua tangkapan layar (2026-12-02) bahwa garis penghubung antara kolom use case dan kolom gateway **sangat rapat**: puluhan garis vertikal paralel berhimpitan di saluran di antara kedua kolom, sebagian bertumpuk dan sebagian tebal (gateway yang ditulis) bersisian dengan yang tipis, sehingga hampir tidak bisa diikuti satu per satu; titik lompatan di persilangan juga menumpuk. Pemilik mengusulkan memberi jarak antar garis dengan rumus khusus menurut jumlah garis, supaya tiap garis tetap jelas terlihat. Pemuat garis adalah modul bersama `explorer/src/view/wires.ts` (`drawWires`), yang juga dipakai peta keadaan dan diagram entity.

## Request

Beri setiap garis jalurnya sendiri di saluran antar kolom, dengan jarak antar jalur yang dihitung dari jumlah garis di saluran itu: lebar saluran bertambah mengikuti jumlah jalur (jumlah jalur kali jarak jalur, dengan jarak minimum yang menjamin garis tipis dan tebal tetap terpisah jelas), tanpa jalur yang bertumpuk. Urutan jalur dipilih supaya persilangan seminimal mungkin. Berlaku untuk semua tampilan yang memakai modul garis bersama, bukan hanya peta komponen.

## Done when

- [x] Di saluran antar kolom, setiap garis vertikal punya jalur sendiri dan jarak antar dua jalur berdekatan tidak kurang dari jarak minimum yang tertulis di satu tempat dalam kode (mis. sekitar 8 piksel untuk garis tipis, ditambah setengah tebal garis tebal); lebar saluran dihitung dari jumlah jalur, dengan rumus yang tertulis dan diuji.
- [x] Urutan jalur diatur untuk mengurangi persilangan dan titik lompat yang menumpuk; pada contoh perpustakaan jumlah persilangan tidak bertambah dibanding sebelumnya dan jarak paralel terkecil di peta komponen memenuhi minimum; pekerja mencatat angka sebelum dan sesudah.
- [x] Peta keadaan dan diagram entity (pengguna lain modul garis) tetap benar dan tetap lolos tes geometri yang ada; modul garis tetap diuji langsung dengan tes baru untuk jarak minimum dan lebar saluran pada jumlah garis kecil dan besar.
- [x] Tidak ada lebar tetap atau warna baru di luar `dark()`; hasil emas dibangkitkan ulang bila perlu; seluruh tes lulus.
- [ ] (owner) Di browser, peta komponen: garis antara use case dan gateway terlihat jelas dan terpisah, juga di tema gelap dan pada ukuran kecil dengan zoom.

## Out of scope

Menata ulang urutan use case atau gateway di kolom, dan mengatasi daftar use case yang makin panjang (pembahasan terpisah).

<!-- k2:record — written by k2 only; do not edit by hand -->

## Manual checks
- M1 [waiting] (item 5) 1. Build the explorer for the library example and open components.html.
  2. Look at the channel between Use cases and Gateways: each vertical wire is on its own lane, thin and thick ones clearly apart.
  3. Repeat in dark theme and zoomed out; the channel is wider than before but lanes stay distinct.

## Handoff
wires.ts: gutters sized from lane counts (gutterWidth, LANE_MIN = 10); lane order searched by moving a lane to any place; gateway-side pins ordered by the source pin height (outDy). Library: bridges 107 -> 105, smallest parallel gap 6.14 -> 10. u>g bridges equal the forced pin-order inversions, so only reordering gateway/use case columns (out of scope) can lower them. Raise THICK if a thicker wire is added.

## Review
- 2026-12-02 standard, round 1, at 2a14e85: sent back.
  1: met. gutterWidth/LANE_MIN in wires.ts, new tests for 2/5/12/40/80 lanes; real components.html rendered with page CSS: even ~10px spacing vs ~6px before.
  2: NOT met. Line says lane ORDER is arranged to reduce crossings; no ordering code changed (bridges 107 before and after, only spacing grew). Real page (svg + real CSS, headless Chrome, use case->gateway channel) still shows rows of 6-8 hop humps in a line, e.g. wire into Simpan denda (SaveFine) and near Cari peminjaman (FindLoan), plus a looped wire at top-left. Wires are separate but crossings as dense as before, half the owner's complaint. Must do here: improve lane or port order so bridges drop measurably (e.g. order a gateway's pins to match lane order of the feeding verticals, more start orders or stronger search than adjacent swaps), report library bridges before/after (107 must fall), add a test locking the lower count.
  3: met. State (LoanStage) and entity pages rendered in Chrome with real CSS: correct and clean; geometry tests pass per k2 test run.
  4: met per worker k2 test run; only layout constants in wires.ts.
  note: width 1940->2052 (+6%) acceptable; entity width unchanged. Line 5 is (owner), manual steps followable.
- 2026-12-02 standard, round 2, at 1365188: passed.
  1: met (round 1 proof stands); gaps >= 10 in real page render.
  2: met in scope. Own geometric recount: 30 use case->gateway wires, 101 pin-order inversions = 101 real crossings, total 105 (was 107); lane order optimal for the column order. Remaining humps come from column order (F1).
  3: met. State and entity pages render correctly; tests pass per k2 test run.
  4: met per k2 test run; no new colours.
  5: (owner) real page rendered in dark theme, wires visibly separate; manual steps followable.
  note: width 2052 (+6%) OK. Top-left loop also exists on main (merged-bridge artefact), not this ticket.

## Follow-ups
- F1 [ticketed] Component map still has rows of 6-8 bridge humps in a line (e.g. wire into Simpan denda) because 101 of 105 bridges are forced crossings between use case pins and the gateway column order; lane and pin order cannot lower them. Add a column-order search for the gateway column (and use cases) in the component map that minimises crossings, like the box-order search of the entity diagram, and measure library bridges before/after (now 105). Also check the small merged-bridge loops where one wire hops two or three close wires (seen on main too).
  → 261202210801
