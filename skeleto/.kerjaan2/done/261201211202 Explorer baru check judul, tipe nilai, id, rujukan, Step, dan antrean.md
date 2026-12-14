---
type: task
priority: medium
lane: standard
labels: []
blocked_by: [261201133003, 261201133006]
related: [261201211201, 261201133006]
touches: [explorer/]
created: 2026-12-01 21:12
---

## Background

Potongan dari tiket yang tadinya satu (dipecah atas persetujuan pemilik, 2026-12-01): 261201133003 (paket dan pembaca), 261201211201 (check penanda, aktor, keadaan), 261201211202 (check judul, tipe nilai, id, rujukan, Step, antrean). Pertanyaan yang tercatat pada tiket ini berlaku untuk ketiganya. Pemilik (2026-12-01) meninggalkan scenario-explorer: viewer baru dibangun dari awal, memakai prototipe sebagai dasar. Proyek lama tidak dipindahkan, tidak diubah, dan tidak dibaca. Semua yang dibutuhkan viewer dibaca dari kode lewat penanda JSDoc dan komentar, tanpa berkas dokumentasi atau konfigurasi dari aplikasi (TEMUAN.md bagian 21). Tiket pemindahan 261201103901 dibatalkan. Prototipe acuannya ada di repo `~/Workspace/skeleto-lab` (folder `viewer/`: `read.mjs`, `wires.mjs`, `diagram.mjs`, `state-map.mjs`, `entity-view.mjs`, `sequence-view.mjs`, `queue-view.mjs`, `build.mjs`), bersama contoh perpustakaan di `src/`. Dikonfirmasi pemilik (2026-12-01): paket baru ini hidup di folder `explorer/` di repo ini (satu repo, dua paket, inti tidak berubah).

## Request

Perintah `check` memeriksa judul, tipe nilai, id, rujukan, komentar `Step`, dan menghitung antrean menunggu pemilik, di berkasnya sendiri per kelompok pemeriksaan.

## Done when

- [x] `check` melaporkan sebagai kesalahan: judul (baris pertama JSDoc) yang hilang, kosong, berakhir titik, lebih dari satu baris, atau ganda dalam satu tipe keadaan, untuk anggota keadaan, entity, use case, dan gateway; gabungan nilai literal yang ditulis langsung pada field; nama tipe nilai ganda.
- [x] `check` melaporkan sebagai peringatan (tiga dari enam yang ditetapkan pemilik 2026-12-02; tiga lainnya di 261201211201): field tanpa judul; tipe nilai atau nilai tanpa judul; judul lebih dari 40 karakter setelah di-trim (tepat 40 sah), untuk jenis apa pun.
- [x] `check` melaporkan sebagai kesalahan: id yang bukan 6 karakter dari alfabet id atau ganda di kode, rujukan `(<id>)` yang tidak punya `Decision`, `TechDebt`, `Assumption`, atau `Recommendation`, penanda komentar yang bentuknya salah, dan komentar `// Step:` yang tidak melekat pada pernyataan (komentar lain seperti `Decision` boleh berada di antaranya, baris kosong tidak). Alfabet dan panjang id **tidak ditulis ulang di sini**: dipakai dari satu definisi di kode yang sama dengan pembuat id (tiket 261201133006).
- [x] `check` menghitung asumsi, rekomendasi, dan celah yang masih terbuka (antrean menunggu pemilik) dan kerangka `Planned`.
- [x] Setiap pemeriksaan di atas punya tes yang menyebut fungsi, entity, atau tipe yang bermasalah, dan hasil pada contoh perpustakaan adalah nol kesalahan.
- [x] `check` keluar dengan status bukan nol bila ada kesalahan; peringatan tidak mengubah status keluar. Pemeriksaannya ada di berkas sendiri per kelompok, terpisah dari tiket 261201211201.

## Out of scope

Pemeriksaan penanda, aktor, dan `@State` (tiket 261201211201).

<!-- k2:record — written by k2 only; do not edit by hand -->

## Decisions
- Waits for 133006: the id alphabet and length live in one definition in code, written by 133006, which this ticket's id-shape check imports; Done-when changed from 12 digits to 6 random characters (owner 2026-12-02)
- Domain function titles are included in the 40-character warning ('any kind'); a Step outside a use case is an error; a reference is any (<id>) with the id shape not directly after a name

## Handoff
Added check groups title.ts, value.ts, id.ts, step.ts (errors/warnings per ticket) and queue.ts (counts, printed after findings) under explorer/src/check/, registered in CHECKS. Reader: Titled.continued (title spans lines), App.references ((<id>) found in code). Example ids regenerated with the id command (6 chars) in example, golden and read test. Merged branch 261201211201 into this one for the shared check.ts scaffold, resolving command.ts so id and check both exist; whatever lands second may conflict there. Existing 211201 state test entity got a field title to stay warning-free. Must not break: example gives 0 errors.

## Review
- 2026-12-02 standard, round 1, at 2fe1e6b: passed.
  1: ran check_title/check_value/command tests (27 pass): missing, empty, full stop, multi-line, duplicate in state, literal union on field, duplicate value type each reported naming the thing
  2: check_title tests: untitled field, value type, value warn; 41 chars warns for entity/use case/state/value type/function, 40 clean
  3: check_id/check_step tests pass; shape from isId/ID_ALPHABET in explorer/src/id.ts (single definition, imported by check/id.ts and read.ts); Step with blank line, trailing, and outside use case errors
  4: check_queue test plus example run printed 'waiting for the owner: 1 assumption(s), 1 recommendation(s), 2 gap(s); 1 planned skeleton(s)'
  5: ran npx tsx src/cli.ts check example: 0 error(s), 20 warning(s); tests name the offenders
  6: command test exit 1 on error, 0 on warnings; groups are separate files under explorer/src/check/
  note: the field-title and 40-char warnings produce 20 warnings on the example; acceptable
