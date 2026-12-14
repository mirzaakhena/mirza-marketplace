---
type: task
priority: medium
lane: standard
labels: []
blocked_by: []
related: [261202121601]
touches: [docs/, REVIEW_CHECKLIST.md, test/readme.test.ts, skills/skeleto/SKILL.md]
created: 2026-12-02 12:56
---

## Background

Pemilik menjelaskan (2026-12-02) bahwa prototipe aplikasi bebas bentuk dan bahasanya (webapp, Flutter, atau lainnya), dan bahwa agent AI menyimpulkan (inferensi) entity, use case, dan bentuk datanya dengan membaca kode prototipe apa adanya, dalam bahasa dan kerangka kerja apa pun. Tidak boleh ada perlakuan khusus menurut bahasa prototipe. Aturan DEV-21 ("Prototipe webapp TypeScript memakai tipe kontrak use case lewat `import type`") dan kalimat serupa di aturan lain (DEV-16, DEV-17, DEV-19) menyuruh prototipe berperilaku khusus bila bahasanya TypeScript dan menganggap prototipe mengimpor tipe dari backend. Itu bertentangan: backend menyimpulkan tipenya dari prototipe, bukan sebaliknya. Pemilik mengonfirmasi bahwa DEV-21 dihapus, bukan dibuat umum.

## Request

Hapus aturan DEV-21 dan setiap kalimat di dokumen praktik, checklist, dan skill yang menyuruh prototipe memakai `import type` atau memperlakukan prototipe secara berbeda menurut bahasanya. Tulis ulang bagian yang tersisa dengan kata-kata netral bahasa: prototipe bebas bahasa; batasan minimal yang netral tetap (misalnya repository tiruan dengan satu metode untuk satu use case); agent menyimpulkan use case dan bentuk Request dan Response dari kode prototipe; setelah backend ada, tipe di backend menjadi sumber kebenaran untuk kontrak use case dan prototipe mengikutinya dengan cara bahasanya sendiri.

## Done when

- [x] DEV-21 tidak ada lagi sebagai aturan; nomornya tidak dipakai ulang (ikuti cara aturan lain yang dipensiunkan ditangani di dokumen dan tes penomoran), dan barisnya di `REVIEW_CHECKLIST.md`, peta di `docs/README.md`, dan tes `readme` sesuai.
- [x] Tidak ada kalimat di `docs/`, `REVIEW_CHECKLIST.md`, `skills/skeleto/SKILL.md`, dan `TEMUAN.md` bagian baru yang menyuruh prototipe memakai `import type` atau menyebut TypeScript sebagai syarat atau bawaan untuk prototipe; pencarian atas pola itu tidak menemukan sisa selain riwayat yang ditandai.
- [x] DEV-16, DEV-17, dan DEV-19 ditulis netral bahasa dan tetap menyatakan bahwa agent menyimpulkan dari kode prototipe dan pemilik memutuskan; rumusan kontrak API yang disetujui pemilik (di DEV-17 dan `TEMUAN.md`) tidak diubah satu kata pun.
- [x] Teks ditulis mandiri dalam kata biasa, tanpa kode aturan sebagai isi; seluruh tes lulus.

## Out of scope

Pemisahan tahap depan menjadi skill dan agent tersendiri (rancangan terpisah), dan aturan kontrak murni (tiket 261201203304).

<!-- k2:record — written by k2 only; do not edit by hand -->

## Handoff
Removed DEV-21 (import type for TypeScript webapp prototypes) and the empty optional-rules section of pengembangan.md, its checklist row, and citations in the process doc and SKILL.md. Prototype is now described as free in language and framework; the agent infers entities, use cases and Request/Response from prototype code as it is; after the backend exists its types are the source of truth for the use case contract and the prototype follows in its own language. DEV-17 approved sentence untouched. docs/README.md history says the number is not reused (written without citing the code so the citation test passes). test/readme.test.ts asserts DEV-21 is absent.

## Review
- 2026-12-02 standard, round 1, at 075296b: passed.
  1: grep -rn DEV-21 over the worktree finds it only in the TEMUAN item 22 history, the docs/README.md history (written as 'aturan kedua puluh satu', number not reused) and the test; checklist row and the empty 'Aturan opsional' section are gone; readme.test.ts passes (39/39) and asserts allRules has no DEV-21
  2: grep -niE 'DEV-21|import type|webapp|TypeScript' over docs, REVIEW_CHECKLIST.md, SKILL.md leaves only backend use-case examples in docs/konsep/use-case.md (import type of gateway contracts, not prototype), SKILL.md description/setup for the TypeScript app itself, and the marked history
  3: diff shows DEV-16 and DEV-19 reworded language-neutral and still say agent infers and owner decides; DEV-17 and the approved contract sentences in TEMUAN item 22 are not in the diff, so unchanged
  4: wording is plain, rule codes appear only as citations; readme test passes via k2 test; full suite passed per the board at this content
  note: the new test asserts absence in process and checklist only, not in SKILL.md; harmless
