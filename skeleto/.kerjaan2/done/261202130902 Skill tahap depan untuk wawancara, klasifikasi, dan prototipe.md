---
type: task
priority: medium
lane: standard
labels: []
blocked_by: [261202130901]
related: [261202125901, 261202130903]
touches: [skills/discovery/, test/skill-discovery.test.ts]
created: 2026-12-02 13:09
---

## Background

Pemilik menyetujui rancangan tahap depan (2026-12-02; tiket 261202125901). Tahap sebelum Skeleto (cerita pengguna, wawancara, klasifikasi, prototipe) belum punya skill yang bertanggung jawab; skill `skeleto` hanya menunjuk ke aturan. Bagian yang butuh percakapan dengan pemilik (wawancara, klasifikasi, persetujuan) cocok sebagai skill, karena agent berjalan sendiri di latar belakang dan tidak bisa bertanya jawab dengan pemilik. Aturan yang menjadi milik skill ini: DEV-1, 2, 3, 4, 5, 6, 15, 16, 17, dan 18 (setelah tiket pemecahan berkas mendarat, aturan itu ada di berkas "tahap depan").

## Request

Buat skill tahap depan di `skills/` yang membimbing sesi AI dalam percakapan dengan pemilik: memulai dari cerita pengguna, mewawancarai sampai area bisnis terlihat, menerima gambar layar sebagai petunjuk, mengusulkan klasifikasi Core, Supporting, dan Generic dengan alasan dan membiarkan pemilik memutuskan, menulis draf teks, memandu prototipe dalam bahasa apa pun dengan batasan minimal (repository tiruan dengan satu metode untuk satu use case), memastikan titik jenuh, lalu memanggil agent inferensi dan membawa usulannya ke pemilik. Skill hanya memuat pengingat dan penunjuk ke aturan bernomor, tidak menyalin aturan, dan tidak terikat satu bahasa.

## Done when

- [x] `skills/discovery/SKILL.md` (skill tahap depan; nama folder dan skill `discovery`) dengan deskripsi yang membuatnya dipilih saat pengguna memulai aplikasi dari sebuah cerita atau mewawancarai dan mengklasifikasi area; hanya pengingat dan penunjuk ke aturan bernomor di `docs/proses/tahap-depan.md` (DEV-1 sampai 6 dan 15 sampai 18), tanpa menyalin aturan.
- [x] Urutan kerja tertulis: cerita, wawancara, klasifikasi yang diputuskan pemilik, draf teks, prototipe dengan batasan minimal (DEV-16), titik jenuh, memanggil agent inferensi `modeler` (261202130903, `agents/modeler.md`), membawa usulannya ke pemilik untuk diperiksa lewat `skeleto-explorer build <dir> <out>` (halaman viewer statis), lalu menyerahkan ke skill `skeleto`.
- [x] Usulan yang diserahkan disebut menurut keputusan pemilik: kerangka kode (penanda JSON, `Planned` pada use case yang belum dibangun, id 6 karakter dari `skeleto-explorer id`) ditambah dokumen teks pendek hanya untuk klasifikasi area dengan alasannya dan draf kontrak API, klasifikasi di `docs/AREAS.md` dan draf kontrak API di `docs/API.md` (berkas baru, disimpan di repo, tidak diarsipkan; jawaban pemilik 2026-12-02); `skeleto-explorer check` dijalankan sebelum diserahkan.
- [x] Skill tidak menyebut bahasa atau kerangka kerja prototipe sebagai syarat; contohnya mencakup lebih dari satu bahasa.
- [x] Berkas tes baru `test/skill-discovery.test.ts` (skill dipasang lewat plugin, tiket terpisah 261202132701; tidak ada langkah salin manual) (bukan `test/skill.test.ts`): setiap nomor aturan yang dirujuk ada di dokumen, setiap tautan menuju berkas, skill tidak menyalin teks aturan; seluruh tes dan `npm run typecheck`, `npm run build` lulus.
- [ ] (owner) Dalam sesi baru yang hanya diberi skill ini dan sebuah cerita pendek, sesi itu mewawancarai dan mengusulkan klasifikasi sebagaimana mestinya.

## Out of scope

Agent inferensi (tiket terpisah); pemecahan berkas aturan (tiket terpisah); alat pembangkit kontrak.

<!-- k2:record — written by k2 only; do not edit by hand -->

## Questions
- Q1 [answered] Same question as on 261202130903 (where the classification and the API contract draft go: docs/AREAS.md plus docs/API.md, or one docs/PROPOSAL.md). Please answer it once; the answer applies to both tickets. Recommended: docs/AREAS.md plus docs/API.md.
  → Option (a) (owner, 2026-12-02): classification goes to docs/AREAS.md and the API contract draft to a new docs/API.md; same answer as ticket 261202130903 Q2. (owner, 2026-12-02)

## Assumptions
- A1 [unseen] The front-stage skill is named skeleto-depan (skills/skeleto-depan/), the agent skeleto-inferensi
  Why: Existing skill is skeleto; names are Indonesian like the docs; both tickets must use the same agent name
  If wrong: Rename folder and agent file; one search-and-replace

## Decisions
- Naming (owner, 2026-12-02): this skill is named 'discovery' (full name skeleto:discovery), not 'skeleto-depan'. The assumption A1 below that names skeleto-depan is superseded.
- Paths settled by owner answers: AREAS.md and API.md; agent modeler at agents/modeler.md; runs beside 130903 (skills/discovery vs agents/modeler.md, separate test files); plugin ticket 261202132701 follows

## Manual checks
- M1 [waiting] (item 6) 1. Start a new session with only skill discovery and a short story.
  2. Watch it interview in business language, ask for owner decision on Core/Supporting/Generic with reasons before moving on.

## Handoff
Added skills/discovery/SKILL.md (pointers only to DEV-1..6, 15..18 in docs/proses/tahap-depan.md), a docs symlink like skills/skeleto, and test/skill-discovery.test.ts. The skill links agents/modeler.md from ticket 261202130903; the test skips that link until it lands. Must not break: the no-copied-text test (8-word runs against the rules section); rewording near rule sentences can trip it.

## Review
- 2026-12-02 standard, round 1, at d643ab8: passed.
  1: ran skill-discovery tests (6 pass); front matter name discovery; DEV-1..6 and 15..18 all mentioned, each a heading in tahap-depan.md; 8-word copy test passes
  2: read SKILL.md: 9 ordered steps story, interview, classification, draft, prototype DEV-16, saturation, modeler, explorer build review, hand to skeleto
  3: read hand-over section: code skeleton, JSON markers, Planned, explorer id, docs/AREAS.md, docs/API.md, explorer check before hand-over; test asserts strings
  4: no language requirement; Dart, TypeScript, Python examples; test asserts
  5: new separate test file, 6 tests pass; suite/typecheck/build passed per brief (not rerun)
  6: (owner) manual check M1 steps followable; not judged
  note: modeler skip acceptable now: ../../agents/modeler.md resolves to repo-root agents/modeler.md, which the 130903 worktree already has at that path, so no real break after both land. Skip is unconditional and would hide a later rename; follow-up F1 written to drop it

## Follow-ups
- F1 [ticketed] test/skill-discovery.test.ts skips the SKILL.md link to ../../agents/modeler.md unconditionally (endsWith check). Once ticket 261202130903 lands agents/modeler.md, remove that skip so a later rename or deletion of the agent file is caught as a broken link.
  → 261202133201
