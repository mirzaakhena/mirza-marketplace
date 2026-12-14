---
type: feature
priority: medium
lane: standard
labels: []
blocked_by: [261204091903, 261204104801]
related: [261204091903, 261204092303]
touches: [packages/explorer/src/command.ts, packages/explorer/src, packages/explorer/test, packages/explorer/README.md, skills/skeleto/SKILL.md, docs/proses/pengembangan.md, REVIEW_CHECKLIST.md, TEMUAN.md]
created: 2026-12-04 09:19
---

## Background

Keputusan pemilik (2026-12-04), disampaikan lewat sesi "Desain aplikasi flash sale" atas nama pemilik. Pemilik menguji proses "dari kode frontend saja, agent membangun backend dengan aturan Skeleto" dengan Nukitu sebagai studi kasus: agent modeler sudah menghasilkan kerangka 32 entity dan 135 use case (semua Planned). Tujuan pemilik: pengembangan yang mudah, cepat, dan nyaman, dengan nol dokumen terpisah; dokumentasi menyatu dengan kode. Semua keputusan ini juga harus diketahui skill `skeleto` (dan skill tahap depan bila menyangkut tahap itu).

Pemilik terganggu oleh lamanya pengembangan: menunggu tes, memperbaiki tes, dan seluruh tes dijalankan, bukan hanya yang terdampak. Usulan yang disepakati:
- Perintah explorer (misalnya `skeleto-explorer affected <berkas yang berubah>`) yang mencetak berkas tes terdampak dari grafik ketergantungan (dasar halaman Impact).
- Lapis tes: entity dan use case dengan gateway memori selama mengerjakan; seluruh suite dan tes integrasi hanya di gerbang akhir (review atau merge).
- Usulan tambahan: kerangka tes dibangkitkan dari `transitions` di penanda `@UseCase` sebelum kodenya ditulis. (Catatan: generator kode pernah dibatalkan, tiket 261118104605, karena kerangka ditulis LLM; siapa yang menulis kerangka tes ini perlu dipastikan.)

## Request

Selama mengerjakan, agent hanya menjalankan tes yang terdampak perubahan, yang ditentukan mesin dari grafik ketergantungan; seluruh suite dan integrasi hanya di gerbang akhir.

## Done when

- [x] Explorer punya perintah yang, dari daftar berkas yang berubah, mencetak berkas tes yang terdampak: gabungan (a) semua tes di area yang sama dengan berkas yang berubah dan (b) semua tes yang terhubung lewat jejak import; dihitung dari kode setiap kali, tanpa disimpan; dengan tes pada contoh aplikasi.
- [x] Berkas di luar grafik (bukan `.ts`, berkas konfigurasi) dan berkas terhapus mencetak semua tes dengan satu baris alasan di stderr; berkas tes yang berubah mencetak dirinya; tanpa tes terdampak tidak mencetak apa pun dan keluar 0; `main.test.ts` tidak pernah dicetak.
- [x] (owner) Kalimat aturan lapis tes (apa yang dijalankan selama mengerjakan dan apa di gerbang akhir) disetujui pemilik.
- [x] Skill `skeleto` memandu agent memakai perintah itu selama mengerjakan.
- [x] Keputusan tercatat di TEMUAN.md; typecheck, tes, dan build lulus.

## Out of scope

Viewer tes yang berjalan langsung; kerangka tes dari transitions (dipisah ke 261204092303, menunggu keputusan pemilik).

<!-- k2:record — written by k2 only; do not edit by hand -->

## Questions
- Q1 [answered] How are affected tests found? Recommended: the file import graph of src/ and test/ (read with ts-morph, as explorer already does), walked backwards from each changed file to every *.test.ts that imports it directly or through other files. Note: Skeleto binds by type name, not import, but unit tests import the use case and the in-memory gateways they run with, so the import graph reaches them. Alternative: the use case / gateway / entity graph of the Impact page, which misses plain helper files.
  → Menurut saya kode yang terdampak adalah 1. kode yang masih dalam satu area baik use case maupun entity, 2. berdasarkan jejak import. Setuju dengan rumusan: tes terdampak = gabungan (a) semua tes di area yang sama dengan berkas yang berubah dan (b) semua tes yang terhubung lewat jejak import (menangkap entity dan gateway lintas area); dihitung mesin setiap kali dari kode, tanpa agent, tanpa disimpan. (owner, 2026-12-04)
- Q2 [answered] What does the command print for a changed file outside the graph (package.json, tsconfig.json, a non-.ts file, src/config.ts that no unit test imports) and for a deleted file? Recommended: a changed non-.ts file or config file prints every test (safe side) with one line on stderr saying why; a deleted file prints the tests that imported it as last seen in git HEAD is too heavy, so it prints every test too; a changed test file prints itself; nothing affected prints nothing and exits 0.
  → setuju (berkas di luar grafik dan berkas terhapus menjalankan semua tes dengan satu baris alasan; berkas tes yang berubah menjalankan dirinya; tidak ada yang terdampak berarti tidak ada tes) (owner, 2026-12-04)
- Q3 [answered] Does the integration test main.test.ts (KOM-11) ever appear in the affected list? Recommended: no; by the test-layer rule it runs only at the final gate with the whole suite. Alternative: yes when main.ts or src/config.ts changes.
  → Saya setuju saranmu (main.test.ts tidak pernah muncul di daftar tes terdampak; hanya di gerbang akhir bersama seluruh suite) (owner, 2026-12-04)

## Assumptions
- A1 [unseen] The decision goes in a new section appended at the end of TEMUAN.md, numbered with the next free number when the ticket merges (renumbered on rebase if a sibling landed first).
  Why: TEMUAN.md sections are numbered in order (last is 23) and several tickets of this batch append one; the merge queue settles order
  If wrong: Renumber the section
- A2 [unseen] The command is 'skeleto-explorer affected <dir> <changed file>...', paths given relative to the current directory, printing one test path per line, sorted, relative to the current directory, like the other explorer commands that take <dir> first.
  Why: explorer/src/command.ts takes the application directory first for id, check and build
  If wrong: Rename the command
- A3 [unseen] An area is a folder under src/usecase/ (KOM-8); a changed file inside one (use case or the area file) brings in every test under test/usecase/<area>/. Files outside area folders (entity, gateway, config) have no area and reach tests through the import graph only. The test folder is <dir>/../test only when <dir> is named src, as in check/tests.ts.
  Why: Entities are in src/entity/ without area folders (KOM-8); check/tests.ts already fixes where tests are
  If wrong: Add an entity-to-area mapping
- A4 [overturned] src/config.ts and other .ts files inside src/ or test/ count as in the graph: with no importing test they print nothing, not every test
  Why: Done-when says outside the graph means non-.ts or config files; a new use case without a test must not trigger the full suite
  If wrong: Treat files with no importers as outside the graph in affected.ts
  Overturned by owner, 2026-12-04

## Decisions
- Lane standard: new explorer command reading the import graph, plus a rule on test layers
- Waits for 261204091903: affected tests are found through the mirrored test folder it defines
- Q1 answer written into Done when (area tests union import-graph tests); blocker 261204091903 done
- 2026-12-04 moved to todo: Owner asked to keep going (wave 2, 2026-12-04); all questions answered

## Manual checks
- M1 [ok] (item 3) 1. Read the test-layer sentence in skills/skeleto/SKILL.md (Explorer section) and TEMUAN.md section
  30.
  2. Approve or reword it.
  Checked by owner, 2026-12-04

## Handoff
Adds 'skeleto-explorer affected <dir> <file>...' (src/affected.ts). Affected = area tests plus tests reaching the file via reverse imports. Deleted, non-.ts, .ts outside src/test, and src files no test reaches that sit in no area (config, wrappers, main) print every test plus one stderr reason (Q2). Area file with no area tests prints nothing. main.test.ts never listed. Skill, explorer README and TEMUAN 30 match.

## Review
- 2026-12-04 standard, round 1, at 28b0159: sent back.
  2 (blocking, contradicts owner's Q2 answer, which names 'src/config.ts that no unit test imports' as outside the graph -> every test + stderr reason): affected.ts counts every .ts under src/ as in the graph (assumption A4, unconfirmed), so on a copy (example app as proj/src, two tests) run(['affected','src',F]) gave {code:0,out:'',err:''} for F = src/config.ts (doc location of configs, docs/teknis/komponen.md:111), src/config/library_store.ts, src/wrappers.ts and src/main.ts (same class: bound by type name, not imported by unit tests). Fix in affected.ts and add a test asserting the full list and reason for src/config.ts; today's test only checks main.test.ts is absent. Rest of line 2 holds.
  5 (blocking, same kind): TEMUAN.md section 30 and skills/skeleto/SKILL.md line 98 record 'outside the graph = not .ts, or .ts outside src/ and test/', narrower than the owner's Q2 answer. Update both with the code fix.
  1: affected.test.ts 7 pass; probe: src/entity/book.ts reached test/entity/book.test.ts and request_loan.test.ts via imports; area rule covered by its own test.
  4: by reading skills/skeleto/SKILL.md Explorer section.
  note: entity test's '|| found.length > 1' is weak; the main.test.ts filter only drops test/main.test.ts while the real one is at the project root, so the test never exercises it. Item 3 is owner; M1 is followable.
- 2026-12-04 standard, round 2, at fb5ad4a: sent back.
  2 (blocking, real bug in the round-2 fix): affected.ts decides 'not reached by any test' by found.size === before, the growth of the result shared by every changed file. A file whose tests an earlier file already found is wrongly called unreachable, and every test is printed. On a copy (example app as proj/src; tests: entity/book, usecase/loan/request_loan, usecase/fine/pay_fine): 'affected src src/entity/loan.ts' -> book + request_loan, no reason; 'affected src src/entity/book.ts src/entity/loan.ts' -> also pay_fine.test.ts, stderr 'src/entity/loan.ts is not reached by any test through imports...'; reversed order flags book.ts. This hits the usual case. Fix: track each file's own reached tests; add a two-file test.
  1, 5: round-1 cases fixed: src/config.ts, src/config/library_store.ts (not imported), src/wrappers.ts, src/main.ts print all tests + stderr reason; TEMUAN 30 and SKILL.md now match Q2. package.json, deleted file, changed test, empty area (identity.ts / pay_fine with no area tests) behave as required.
  4: by reading SKILL.md Explorer section.
  note: no test runs src/config.ts itself (proved by my run only); library_store case only asserts '< 5'.
- 2026-12-04 standard, round 3, at 4458a2a: passed.
  1: affected.test.ts 10 pass; probe on example app copy: entity/loan.ts and entity/book.ts reach book + request_loan tests via imports; area rule has its own test.
  2: probes: book.ts+loan.ts either order -> same two tests, no reason; src/config.ts, wrappers.ts, main.ts, package.json, deleted file -> all tests + one reason; changed test -> itself; empty area -> nothing, exit 0; main.test.ts never listed.
  3: owner item; M1 is followable.
  4: by reading skills/skeleto/SKILL.md Explorer section.
  5: TEMUAN section 30 matches Q2; k2 test passed on d11465da7e.
- 2026-12-04 conflict resolution, at 7f921c1: passed.
  Only TEMUAN.md conflicted: main's section 32 (modeler controller skeletons) is kept word for word and this ticket's section is appended as 33 with its text unchanged (A1 renumbering); headings 28-33 are unique and in order, and main...HEAD touches no other file of the landed tickets.

## Follow-ups
- F1 [declined] Overturned A4: src/config.ts and other .ts files inside src/ or test/ count as in the graph: with no importing test they print nothing, not every test
