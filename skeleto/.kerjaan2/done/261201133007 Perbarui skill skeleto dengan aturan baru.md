---
type: task
priority: medium
lane: standard
labels: []
blocked_by: [261201211207]
related: [261201211207]
touches: [skills/skeleto/SKILL.md, skills/skeleto/scripts/install.sh, test/skill.test.ts, README.md]
created: 2026-12-01 13:30
---

## Background

Aturan praktik berubah (tiket 261201133002) dan sebagian ditegakkan mesin di explorer. Pemilik: bagian yang bisa mekanis ditegakkan mekanis, sisanya dalam skill standar Skeleto (TEMUAN.md bagian 21, butir 14).

## Request

Perbarui `skills/skeleto/SKILL.md` yang sudah ada (satu skill, tidak ada skill kedua; baca berkas yang sekarang, pekerja lain sudah menyentuhnya) dan `skills/skeleto/scripts/install.sh`, supaya sesi AI yang membangun aplikasi mengikuti aturan yang sudah mendarat. Skill hanya pengingat dan penunjuk; aturannya tetap di `docs/` dan yang bisa dijaga mesin disebut sebagai perintah `check`, bukan diulang.

## Done when

- [x] `SKILL.md` memuat pengingat ringkas yang menunjuk ke aturan bernomor (tanpa menyalinnya) untuk: urutan wawancara, draft, mockup, titik jenuh, kerangka, arsip; penanda JSON di `@UseCase`/`@Gateway` (satu aktor, `anyone`), `@Entity`, `@State` (fase, waktu, `derivedFrom`), `@Ref`; judul dari baris pertama JSDoc; tipe nilai bernama; `// Step:`; celah `// TechDebt <id>: ...`, keputusan `// Decision <id> (<asal>): <pertanyaan> => <keputusan>`, rujukan `(:<id>)`; kerangka `Planned` = tepat satu `throw new BusinessError("tech_debt", ...)` tanpa `gap` bertanda `// TechDebt Planned <layer>`; id 6 karakter dibuat oleh `skeleto-explorer id`, tidak ditulis tangan (alfabet ada di UTG-8, tidak diulang di skill).
- [x] Skill menyebut kapan menjalankan `skeleto-explorer check <dir>` (sebelum menyatakan selesai; kesalahan diperbaiki, peringatan dilaporkan), `build <dir> <out>` (halaman viewer statis untuk pemilik), dan tes celah di `REVIEW_CHECKLIST.md` (hanya menjalankan `check`); tidak mengulang aturan yang sudah dijaga `check`. Teks keluaran explorer berbahasa Inggris secara bawaan.
- [x] `scripts/install.sh` juga memasang explorer ke aplikasi, dikemas ke `./vendor` seperti inti, supaya `skeleto-explorer check` dan `id` bisa dijalankan di aplikasi; ada tes (di `test/skill.test.ts` atau tes skrip) bahwa skrip menyebut kedua paket, dan install ke aplikasi sementara membuat perintah `skeleto-explorer` bisa dijalankan.
- [x] Teks lama yang sudah basi dibuang dari skill (mis. `peta skenario` di deskripsi front matter, penyebutan yang tidak sesuai `docs/` sekarang); isi skill tidak bertentangan dengan `docs/` dan `REVIEW_CHECKLIST.md`; skill tetap menaut ke setiap dokumen `docs/` (tes yang ada) dan dirujuk dari `README.md`.
- [x] `npm run typecheck`, `npm test`, dan `npm run build` lulus.
- [ ] (owner) Di sesi baru yang hanya diberi skill dan tiga kalimat perintah, AI membangun aplikasi kecil dan `skeleto-explorer check` lulus tanpa satu pun kesalahan. Pemilik menjalankannya dengan membuka sesi baru.

## Out of scope

Skill Scenario Explorer (tidak ada).

<!-- k2:record — written by k2 only; do not edit by hand -->

## Questions
- Q1 [answered] Update the existing skills/skeleto/SKILL.md, or add a second skill beside it? The title says update, Done-when line 3 says 'beside'. Recommended: update the existing one; one skill.
  → Update the existing skill (owner, 2026-12-02): skills/skeleto/SKILL.md is updated, one skill, no second skill beside it. The Done-when line saying 'beside the existing skill' means the skill stays under skills/ where it is. (owner, 2026-12-02)
- Q2 [answered] Done-when line 1 ('an AI session writes the new forms without being told') cannot be checked by a worker. Recommended: replace with an (owner) line: a fresh session given only the skill and a three-sentence brief produces a small app that passes check. Agree?
  → Agreed (owner, 2026-12-02): the line 'an AI session writes the new forms without being told' is replaced by an (owner) line: in a fresh session given only the skill and a three-sentence brief, an AI builds a small app and 'skeleto-explorer check' passes with no error. The owner runs this test by opening a new session. (owner, 2026-12-02)
- Q3 [answered] Should scripts/install.sh also install the explorer into the application, so check and id can run there? Recommended: yes, packed into ./vendor like the core.
  → Yes (owner, 2026-12-02): scripts/install.sh also installs the explorer into the application, packed into ./vendor like the core, so check and id can run there. (owner, 2026-12-02)

## Decisions
- Lane standard: last of the main chain; also waits for the id tool (261201133006) because the skill names its command
- Waits for 211207 only (all earlier blockers landed): the skill must not contradict docs/ and the checklist, which 211207 still changes; skill and 211207 touch different files but the skill points at the final rule levels, so serial. Done-when rewritten to the owner answers and landed forms (6-char ids, Decision form, (:id), Planned skeleton, explorer check/build/id); 6 lines

## Manual checks
- M1 [waiting] (item 6) 1. Open a new session with only the skeleto skill and a three-sentence brief.
  2. Let the AI build a small app and run install.sh.
  3. Run npx skeleto-explorer check src: expect 0 errors.

## Handoff
SKILL.md now holds only reminders pointing to numbered rules (DEV, UC, GW, ENT, KOM, UTG) plus an Explorer section (id, check, build, gap test). install.sh packs and installs skeleto-explorer too; explorer/package.json got files:[dist] so the tarball is small. test/skill.test.ts gained a real install test into a temp app (needs network, slow). README mentions the skill. Do not copy rules into the skill; keep docs-link test passing.

## Review
- 2026-12-02 standard, round 1, at b3b6baa: passed.
  1: all cited rule ids (DEV, UC, GW, ENT, KOM, UTG) exist in docs/; SKILL.md only points, copies no rule, omits the alphabet; Planned, Decision, (:id), id tool covered
  2: Explorer section: check before done (errors fixed, warnings reported), build for owner, gap test runs only check, English output; read
  3: install.sh packs and installs both; test asserts both names and does a real install into a temp app, then npx skeleto-explorer id/check exit 0 (k2 run passed); no other test reads dist
  4: no 'peta skenario' (new test asserts); docs-link tests kept, symlinks resolve; README refers to skill
  5: k2 test run passed on this content; not rerun
  6: (owner) M1 has cold-start steps ending in 0 errors
  note: install test needs network and is slow inside plain npm test; fragile offline, but the ticket asks for it; follow-up F1 written to gate or opt-in it

## Follow-ups
- F1 [ticketed] test/skill.test.ts 'install.sh packs both packages...' runs the real install.sh (npm install in the repo and npm install of tsx/typescript/@types/node from the registry) inside normal npm test; it fails offline and can take minutes (timeout 540s). Decide whether to skip it when the registry is unreachable or move it behind an opt-in script (e.g. npm run test:install), keeping the cheap string assertion always on.
  → 261202112501
