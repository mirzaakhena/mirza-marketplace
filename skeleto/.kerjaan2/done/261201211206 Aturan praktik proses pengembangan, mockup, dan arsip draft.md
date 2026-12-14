---
type: task
priority: medium
lane: standard
labels: []
blocked_by: [261201133001]
related: [261201133002, 261201211207]
touches: [docs/proses/pengembangan.md, REVIEW_CHECKLIST.md, docs/README.md, docs/GLOSSARY.md, docs/AREAS.md, docs/arsip, test/readme.test.ts]
created: 2026-12-01 21:12
---

## Background

Potongan dari tiket yang tadinya satu (dipecah atas persetujuan pemilik, 2026-12-01): 261201133002 (celah, keputusan, asumsi, id), 261201211206 (proses pengembangan, mockup, arsip draft), 261201211207 (penanda, konsep, judul). Keputusan pemilik 2026-12-01 (TEMUAN.md bagian 21): kode menjadi satu-satunya sumber kebenaran, dokumen yang mengulang isi kode dibuang, dan proses pengembangan berjalan lewat mockup. Dokumen praktik di `docs/` dan `REVIEW_CHECKLIST.md` masih memuat aturan lama.

## Request

Perbarui aturan proses pengembangan: wawancara dan klasifikasi, draft plaintext, mockup dengan repository dummy (satu metode satu use case, contract type bersama lewat `import type`), titik jenuh, kerangka kode, dan arsip draft; serta DEV-6, DEV-9, dan DEV-14 sesuai keputusan (butir 2, 11, 13, 14 TEMUAN 21). Dokumen hidup adalah `docs/AREAS.md` (klasifikasi semua area, Core, Supporting, dan Generic, seperti DEV-5; bukan `CORE.md`, jawaban pemilik 2026-12-01 mengalahkan butir 13) dan `docs/GLOSSARY.md`, tanpa berkas ketiga; draft diarsipkan di `docs/arsip/`. Tiket ini tidak menulis aturan celah, id, penanda, atau konsep (milik 261201133002); jangan menulis ulang aturan yang sama, cukup rujuk nomornya.

## Done when

- [x] DEV-6 dan DEV-9 tidak lagi mewajibkan daftar nama entity, use case, gateway, stub, atau anggapan; pemeriksaan "ada baris untuk setiap nama" dihapus dari checklist.
- [x] `docs/GLOSSARY.md` didefinisikan hanya memuat arti bisnis istilah yang tidak jelas dari kode; `docs/AREAS.md` memuat klasifikasi semua area beserta alasannya dan keputusan lintas berkas.
- [x] Alur pengembangan tertulis: wawancara dan klasifikasi, draft plaintext, mockup dengan repository dummy, titik jenuh, kerangka kode, arsip draft di `docs/arsip/`.
- [x] Aturan mockup tertulis: repository dummy dan repository API sebagai dua implementasi satu antarmuka, satu metode satu use case, contract type lewat `import type`, mockup tidak diarsipkan.
- [x] Tidak ada aturan yang saling bertentangan; `docs/README.md` (peta aturan), `REVIEW_CHECKLIST.md`, dan penomoran di `test/readme.test.ts` diperbarui; tidak ada blok kode baru di `docs/`.
- [x] `npm run typecheck`, `npm test`, dan `npm run build` lulus.

## Out of scope

Aturan utang, id, penanda, dan konsep (261201133002, dan contoh serta penaikan ke Mesin di 261201211207).

<!-- k2:record — written by k2 only; do not edit by hand -->

## Assumptions
- A1 [unseen] DEV-10 and the gap parts of DEV-14 (scenario maps, gap ids) are left unchanged
  Why: Ticket scope excludes gap and id rules; they belong to 261201133002
  If wrong: Rewrite DEV-10/DEV-14 once 261201133002 lands
- A2 [unseen] New rules are DEV-15 to DEV-20, appended after DEV-14, and DEV-9 is re-titled instead of removed
  Why: Numbers are never reused and the checklist order must match docs order
  If wrong: Renumber or move in docs, checklist and test

## Decisions
- Living docs are docs/AREAS.md and docs/GLOSSARY.md (owner answer overrides TEMUAN item 13 saying CORE.md)

## Handoff
Rewrote docs/proses/pengembangan.md around the 2026-12-01 flow: interview and classification, plaintext draft (DEV-15), mockup with dummy repository (DEV-16), contract types by import type (DEV-17), saturation (DEV-18), skeleton (DEV-19), draft archive in docs/arsip/ (DEV-20). DEV-5, DEV-6, DEV-9, DEV-11 changed; living docs are only AREAS.md and GLOSSARY.md, CORE.md is gone. Checklist, docs/README.md, SKILL.md references and test/readme.test.ts updated. DEV-10 and the gap parts of DEV-14 are untouched and belong to the gap ticket; it must rerun the numbering test.

## Review
- 2026-12-01 standard, round 1, at cb27d84: passed.
  1: read DEV-6/DEV-9 in pengembangan.md and checklist rows; no name lists required; 'ada baris untuk setiap nama' check replaced; grep finds no CORE.md/memuat setiap nama left; readme test passes (37/37, run by name)
  2: DEV-6 defines GLOSSARY.md as business meaning of unclear terms only; DEV-5 defines AREAS.md as all-area classification plus reasons, decisions and cross-file decisions; 'tanpa berkas ketiga' stated
  3: Summary, DEV-1, DEV-15..DEV-20 cover interview/classification, plaintext draft, mockup, saturation, skeleton, archive in docs/arsip/
  4: DEV-16/17 state two implementations of one interface, one method one use case, import type, mockup not archived; test asserts these phrases
  5: docs/README.md map and changelog, REVIEW_CHECKLIST DEV-5..20 rows in order, SKILL.md, entity.md, and new test in test/readme.test.ts updated; git diff shows no added code fence in docs/; no contradiction found in stale-reference grep
  6: handed-over k2 test run (typecheck, test, build) accepted for this exact content; I reran test/readme.test.ts only, 37 pass
  note: docs/arsip/ does not exist yet in the skeleto repo; acceptable since the rule targets application repos
  note: the new test mostly matches phrases, so it is weak evidence; criteria proved by reading the rules
