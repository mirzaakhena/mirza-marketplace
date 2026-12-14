---
type: task
priority: medium
lane: standard
labels: []
blocked_by: []
related: [261201133005]
touches: [REVIEW_CHECKLIST.md, docs/proses/utang-teknis.md, test/readme.test.ts, explorer/, skills/skeleto/SKILL.md]
created: 2026-12-01 13:30
---

## Background

Tes celah (UTG-3, di `REVIEW_CHECKLIST.md`, disalin ke akar aplikasi) dulu mencocokkan peta skenario JSON dengan penanda di `src/`. Peta itu sudah dihapus; celah dan keputusannya hidup di kode, dan pemeriksaannya (id ganda, rujukan `(:<id>)` menggantung, bentuk penanda, antrean) sudah dikerjakan `check` di explorer (tiket 261201211202 dan 261202092501). Keputusan pemilik 2026-12-02: penegakannya satu tempat, yaitu `check`; tes celah hanya menjalankannya. Kerangka use case yang belum dibangun tidak lagi melempar `Error("not implemented")`, tetapi `throw new BusinessError("tech_debt", ...)` tanpa argumen `gap`, yang sudah dijawab controller sebagai "belum tersedia" (UTG-2, `docs/konsep/controller.md`).

## Request

Tes celah menjalankan `check` pada kode aplikasi dan gagal bila `check` melaporkan error. Aturan "kerangka tanpa penanda `Planned` adalah pelanggaran" (UTG-5) pindah ke `check`, dengan definisi kerangka yang baru. Aturan, contoh, dan teks tes disesuaikan.

## Done when

- [x] `check` melaporkan sebagai error sebuah `@UseCase` yang fungsi hasilnya berisi tepat satu pernyataan `throw new BusinessError("tech_debt", ...)` tanpa argumen `gap` dan tidak bertanda `// TechDebt Planned <layer>`; dideteksi dari nama kelas dan jenis, bukan dari teks pesan. `tech_debt` dengan `gap` adalah penolakan di cabang celah dan bukan kerangka.
- [x] Tes celah (teks di `REVIEW_CHECKLIST.md`, bisa disalin apa adanya ke akar aplikasi) hanya menjalankan `check` pada kode aplikasi, gagal bila ada error, tidak menyalakan aplikasi, dan tidak memuat logika pemeriksaan sendiri.
- [x] UTG-3 dan UTG-5 serta barisnya di `REVIEW_CHECKLIST.md` memakai definisi kerangka yang baru ("melempar `BusinessError` `tech_debt` tanpa `gap`"); tidak ada lagi rumusan "melempar not implemented" di dokumen, skill, atau contoh.
- [x] Kerangka di `explorer/example` (mis. `extend_loan.ts`) diubah ke bentuk baru, dan `check` pada contoh tetap nol error; antrean tetap melaporkan jumlah kerangka `Planned`.
- [x] Ada tes untuk kerangka tanpa `Planned` (error), kerangka dengan `Planned` (lolos, terhitung), `tech_debt` dengan `gap` (bukan kerangka), dan tes celah yang gagal bila `check` melapor error.

## Out of scope

Tes perpindahan keadaan dan tes uang; kelas error baru (tidak ada; `BusinessError` yang sudah ada dipakai).

<!-- k2:record — written by k2 only; do not edit by hand -->

## Questions
- Q1 [answered] The gap test and 'check' (261201133003) would both enforce duplicate ids, dangling references, marker shape and the Planned count. One home or two? Options: (a) standalone copied test with no dependency, duplicating check's logic; (b) UTG-3 becomes 'Mesin: explorer check' and the copied test only runs check, so this ticket shrinks to that plus the 'not implemented without Planned' rule moving into check. Recommended: (b), one enforcement cannot disagree with itself.
  → Option (a) (owner, 2026-12-02): one place. The gap test only runs the explorer 'check' and fails when check reports errors; the 'not implemented without Planned' rule moves into check. No duplicated logic in the test. (owner, 2026-12-02)
- Q2 [answered] Done-when line 1: a Decision replaces its TechDebt in place, so no file can show that its id 'never existed'. Recommended: only free-text references '(<id>)' must point to an existing marker; a Decision id is its own definition.
  → Agreed (owner, 2026-12-02): only references written (:<id>) must point to an existing marker, otherwise an error; a Decision is its own definition and is not checked against other markers; duplicate ids stay an error. Already how 'check' behaves after ticket 261202092501; the gap test only runs check (Q1). (owner, 2026-12-02)
- Q3 [answered] What exactly is 'only throws not implemented'? Recommended: a @UseCase whose returned function body is a single throw whose message contains 'not implemented', any letter case.
  → Agreed (owner, 2026-12-02), replacing the string match: a Planned skeleton is a @UseCase whose returned function body is exactly one statement, throw new BusinessError("tech_debt", ...) WITHOUT a gap argument; it must carry // TechDebt Planned <layer>. tech_debt WITH a gap is a gap refusal in a branch (UTG-2). Detected by class name and kind, not by message text. No new error class; the controller already answers 'not available yet'. UTG-5, the example skeletons and check change with this ticket. (owner, 2026-12-02)

## Decisions
- Lane standard: waits for the debt rules of 261201133002; overlaps the id and marker checks of 261201133003, owner to choose one home
- Runs beside 133005; changes the example skeleton, so expected example output may need regenerating

## Handoff
Added UseCase.skeleton in the explorer reader (returned function holds one statement: throw new BusinessError("tech_debt", ...) with no third argument) and check/skeleton.ts, which errors when a skeleton lacks // TechDebt Planned. The copied gap test (REVIEW_CHECKLIST.md, test/gaps.test.ts) only runs skeleto-explorer check src. Example skeleton now uses a BusinessError class added at explorer/example/entity/error.ts (inline string kind, so no value type is read). Golden JSON regenerated (skeleton field). Must not break: skeleton detection by class name and kind, not message; tech_debt with gap is not a skeleton.

## Review
- 2026-12-02 standard, round 1, at 361548f: passed.
  1: explorer/test/check_skeleton.test.ts ran (5 pass): unmarked skeleton errors naming implGo; detection by class name and kind (new Error, other kinds, two statements, tech_debt with gap are not skeletons); read check/skeleton.ts and isSkeleton
  2: REVIEW_CHECKLIST.md Tes celah text only spawns skeleto-explorer check src; test/readme.test.ts copied-gap-test case ran and passed (clean/Planned/gap pass, unmarked skeleton fails naming implGo); another test asserts no read/regex/Skeleto.start in it
  3: grep for 'not implemented' over repo (excluding node_modules, dist, .kerjaan2) finds only the test that forbids it and a negative fixture; UTG-3/UTG-5 rows and utang-teknis.md reworded
  4: check on explorer/example gives 0 errors and '1 planned skeleton(s)' (check_skeleton test 5); extend_loan.ts uses BusinessError tech_debt; golden JSON regenerated, read.test asserts skeleton list
  5: tests exist for error, Planned counted, gap not a skeleton, and gap test failing on check error; all ran green
  note: a bare 'tsx --test <file>' invocation also printed a spurious 'not ok 1 - test' for the test directory, an artifact of my invocation; the handoff stamp shows the full suite passed
