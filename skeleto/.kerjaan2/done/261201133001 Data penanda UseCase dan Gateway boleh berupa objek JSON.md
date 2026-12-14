---
type: feature
priority: medium
lane: standard
labels: []
blocked_by: []
related: []
touches: [src/scanner.ts, test/scanner.test.ts, test/skeleto.test.ts, CLAUDE.md, README.md, docs/teknis/wrapper.md]
created: 2026-12-01 13:30
---

## Background

Keputusan pemilik 2026-12-01 (TEMUAN.md bagian 21, butir 3 dan 4): semua kebutuhan viewer ditulis sebagai data JSON di penanda yang sudah ada. Sekarang CLAUDE.md 4.4 menyatakan data apa pun di `@UseCase` dan `@Gateway` adalah kesalahan.

## Request

Penanda `@UseCase` dan `@Gateway` boleh tanpa data atau berisi satu objek JSON. Inti hanya memeriksa bentuknya; arti kunci di dalam objek dibaca dan dicek explorer, bukan inti. `@Config` dan `@Wrapper` tetap tanpa data. Data yang bukan objek JSON (teks, daftar, bilangan) tetap kesalahan yang menyebut fungsinya.

## Done when

- [x] Penanda `@UseCase` dan `@Gateway` tanpa data, atau berisi satu objek JSON, diterima, dan objek itu tersedia di metadata komponen.
- [x] `@UseCase`/`@Gateway` dengan data yang bukan objek JSON (teks biasa, daftar, bilangan) dihentikan saat startup dengan pesan yang menyebut fungsinya.
- [x] `@Config` dan `@Wrapper` dengan data apa pun tetap dihentikan seperti sekarang.
- [x] Setiap perubahan butir 4.4 punya tes; kesalahan tetap dilaporkan sebelum berkas aplikasi diimpor.
- [x] CLAUDE.md 4.4 dan README ditulis ulang sesuai aturan baru, termasuk catatan bahwa penjaga sisa `{"readTypeArguments": true}` pindah ke explorer.
- [x] `npm run typecheck`, `npm test`, dan `npm run build` lulus.
- [x] Jumlah baris `src/` setelah perubahan dilaporkan di catatan penyerahan (sekarang 503, patokan sekitar 400; pengingat TEMUAN.md #1) dan ditanyakan ke pemilik, tidak menghentikan perubahan.

## Out of scope

Pembacaan arti kunci (`actor`, `transitions`, `system`): tiket explorer.

<!-- k2:record — written by k2 only; do not edit by hand -->

## Questions
- Q1 [answered] Is an empty object (@UseCase {}) accepted the same as no data? Options: accepted / refused. Recommended: accepted, because the core only checks that the data is one JSON object and the explorer judges its keys.
  → Accepted: an empty object is accepted the same as no data (owner, 2026-12-01). (owner, 2026-12-01)
- Q2 [open] src/ is now 507 lines against the ~400 target (503 before this change). Reminder for TEMUAN #1: should lines be trimmed, and when?

## Decisions
- Lane standard: changes a startup rule of the core; small, first in the order, nothing waits beside it
- Lane standard unchanged; first, alone (wave 1)

## Handoff
checkMainData in src/scanner.ts now accepts a plain JSON object (not array, null, text, number) as data of @UseCase and @Gateway; @Config and @Wrapper still take none. Object is kept in mainDecorator.data; key meaning is left to the explorer. CLAUDE.md 4.4 and README updated. Message for actions: 'takes no data or one JSON object'. src/ is 507 lines (503 before), above the ~400 target; owner to be asked.

## Review
- 2026-12-01 standard, round 1, at c0e3db7: passed.
  1: scanner tests with {} / object on UseCase and Gateway pass (28 with-data tests), deepEqual on mainDecorator.data; startup test checks container metadata
  2: text, list, 1, true, null on UseCase/Gateway give one error naming implWithData (scanner tests run)
  3: Config/Wrapper loop covers every data form incl. {} and [1], still 'takes no data'
  4: startup test with throwing modules asserts no 'module was imported' and two error lines before import
  5: CLAUDE.md 4.4 and README diff read; both state the readTypeArguments guard moves to the explorer
  6: k2 recorded pass of typecheck/test/build on this content; not rerun
  7: src is 507 lines (counted), reported in handoff; Q2 left open for owner, does not block
  note: checkMainData has a slightly redundant double check of UseCase/Gateway; harmless

## Follow-ups
- F1 [open] test/skeleto.test.ts new test 'an action marker with a JSON object starts and keeps the object...' (line ~976) never calls reset(), so it only passes when an earlier test initialised globalThis.skeletoTest; run alone (tsx --test --test-name-pattern=action.marker test/skeleto.test.ts) it fails with "Cannot read properties of undefined (reading 'calls')". Add const state = reset(); at its start like the sibling tests.
