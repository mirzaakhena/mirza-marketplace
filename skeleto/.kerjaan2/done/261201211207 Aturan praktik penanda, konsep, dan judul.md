---
type: task
priority: medium
lane: standard
labels: []
blocked_by: [261201133002, 261201133003, 261201211201, 261201211202]
related: [261201133002, 261201211206]
touches: [docs/, REVIEW_CHECKLIST.md, test/readme.test.ts]
created: 2026-12-01 21:12
---

## Background

Potongan dari tiket yang tadinya satu (dipecah atas persetujuan pemilik, 2026-12-01): 261201133002 (celah, keputusan, asumsi, id), 261201211206 (proses pengembangan, mockup, arsip draft), 261201211207 (penanda, konsep, judul). Keputusan pemilik 2026-12-01 (TEMUAN.md bagian 21): kode menjadi satu-satunya sumber kebenaran, dokumen yang mengulang isi kode dibuang, dan proses pengembangan berjalan lewat mockup. Dokumen praktik di `docs/` dan `REVIEW_CHECKLIST.md` masih memuat aturan lama.

## Request

Setelah 261201133002 menulis teks aturan penanda dan konsep (satu use case satu aktor, use case tidak memanggil use case, penanda JSON, `@Entity`, `@State`, `@Ref`, judul, tipe nilai bernama, aktor, `derivedFrom`, `// Step:`), tiket ini melengkapinya: menambah contoh kutipan dari contoh perpustakaan di `explorer/example/` (menunggu tiket 261201133003) dan menaikkan setiap baris yang bisa dijaga mesin dari Reviewer ke Mesin dengan menunjuk pemeriksaan `check` (261201211201 dan 261201211202). Jangan menulis ulang teks aturan; ubah yang sudah ditulis.

## Done when

- [x] Contoh `@Entity`, `@State`, `@Ref`, `Step`, dan penanda komentar di dokumen praktik berupa kutipan dari `explorer/example/` yang dicek tes `test/readme.test.ts` (sumbernya dikenalkan ke tes).
- [x] Setiap aturan penanda dan konsep yang bisa dijaga mesin menunjuk pemeriksaan di tiket explorer dan bertingkat Mesin; yang tidak bisa dijaga mesin tetap aturan reviewer.
- [x] Aturan gabungan nilai literal pada field harus diberi nama, `Step` harus tepat di atas pernyataannya, dan keadaan turunan tidak ditulis ulang oleh use case ada di checklist dan menunjuk pemeriksaannya.
- [x] `npm run typecheck`, `npm test`, dan `npm run build` lulus.

## Out of scope

Teks aturan utang, id, penanda, dan konsep (261201133002); aturan proses pengembangan (261201211206).

<!-- k2:record — written by k2 only; do not edit by hand -->

## Assumptions
- A1 [unseen] ENT-10, ENT-14, GW-16 stay Reviewer; UTG-1/6/7 too
  Why: check only reads their keys or shape, not whether the content is right
  If wrong: change the row cell to Mesin and add the number to the list in test/readme.test.ts

## Decisions
- Narrowed to examples + Mesin pointers; waits for 133002 (rule text), 133003 (example) and the check tickets
- All blockers landed (133002, 133003, 211201, 211202): ready, goes first; examples must be excerpts of explorer/example, as the owner answered on 133002 Q2

## Handoff
Docs now show marker and comment examples as excerpts of explorer/example (entity.md, use-case.md, utang-teknis.md); test/readme.test.ts reads explorer/example as an excerpt source and requires each concept to show one. REVIEW_CHECKLIST moves rows the explorer check guards to Mesin (ENT-11/12/13/15, UC-17/18/20, KOM-13/14, UTG-3/5/8/9); ENT-10, ENT-14, GW-16 stay Reviewer because check reads only their keys. A test pins the Mesin list: changing a row means editing it. Editing explorer/example files can break an excerpt.

## Review
- 2026-12-02 standard, round 1, at 1a6fe7a: passed.
  1: Ran test/readme.test.ts via k2 test (38 pass); readExample now includes explorer/example as excerpt source (verbatim check), and the concept test asserts each doc shows Entity/State/Ref/derivedFrom/Step/TechDebt/Recommendation/Decision excerpts; diff shows the excerpts in entity.md, use-case.md, utang-teknis.md
  2: Compared each Mesin row's cell with the explorer check messages in explorer/src/check/*.ts (state, title, actor, keys, id, step, value, skeleton): every claimed error/warning exists; ENT-10/14, GW-16 kept Reviewer because check only validates keys; test pins the Mesin list and requires a named checker
  3: ENT-15 matches check/value.ts error, UC-20 matches check/step.ts error, ENT-13 matches the derivedFrom errors and the warning on writing transitions of a derived state in state.ts; all three rows are Mesin and name the report
  4: Full suite not rerun, as the brief states; typecheck/test/build passed at b6670155fc per the board; readme tests rerun here pass
  note: the equivalent of UC-18 and ENT-13 write-on-derived is only a warning, and the rows say so
