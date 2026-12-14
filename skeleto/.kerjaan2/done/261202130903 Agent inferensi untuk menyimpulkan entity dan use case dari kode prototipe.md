---
type: task
priority: medium
lane: standard
labels: []
blocked_by: [261202130901]
related: [261202125901, 261202130902]
touches: [agents/, test/agent-modeler.test.ts]
created: 2026-12-02 13:09
---

## Background

Pemilik menyetujui rancangan tahap depan (2026-12-02; tiket 261202125901). Penyimpulan entity dan use case dari kode prototipe adalah analisis terbatas yang cocok sebagai agent (konteks segar, hasil satu laporan), bukan percakapan. Keputusan: usulan yang diserahkan berbentuk kerangka kode untuk entity dan use case (penanda JSON, `Planned` pada yang belum dibangun) yang diperiksa pemilik lewat viewer, ditambah satu dokumen teks pendek untuk klasifikasi area beserta alasannya dan draf kontrak API. Metode: berpangkal pada lapis akses data prototipe (repository tiruan, satu metode untuk satu use case) untuk menemukan use case, bentuk Request dan Response, dan entity; untuk hal yang tidak punya pangkal di sana, agent boleh menyimpulkan dari layar; setiap butir usulan wajib menyebut buktinya (berkas dan baris di prototipe) dan ditandai "dari repository" atau "disimpulkan dari layar, mohon dikonfirmasi". Prototipe bebas bahasa dan kerangka kerja (webapp, Flutter, atau lainnya); agent membaca kodenya apa adanya.

## Request

Buat agent inferensi (definisi agent di tempat yang lazim untuk agent proyek ini) yang menerima lokasi prototipe dan draf wawancara, membaca kode prototipe dalam bahasa apa pun, dan menghasilkan usulan: kerangka kode entity dan use case sesuai aturan Skeleto (penanda JSON, judul dari baris pertama JSDoc, `Planned`, celah sebagai `TechDebt` dengan id dari alat), dokumen pendek klasifikasi dan draf kontrak API, serta laporan yang menyebut bukti dan tingkat kepastian tiap butir. Agent mengusulkan; pemilik memutuskan.

## Done when

- [x] Definisi agent `modeler` ada di `agents/modeler.md` di akar repo, di samping `skills/` (lokasi standar plugin; pemasangannya lewat plugin, tiket terpisah 261202132701, bukan salin manual dan bukan langkah README), dengan deskripsi, alat yang dibutuhkan, dan instruksi yang menyatakan metode: berpangkal pada repository tiruan (DEV-16), bukti (berkas dan baris prototipe) pada setiap butir, tanda "dari repository" atau "disimpulkan dari layar, mohon dikonfirmasi"; tidak terikat satu bahasa prototipe; hanya menulis kerangka dan dokumen usulan, tidak mengubah prototipe.
- [x] Instruksi agent memakai bentuk yang sudah berlaku: penanda JSON di `@UseCase`/`@Gateway`, `@Entity`, `@State`, `@Ref`, judul dari baris pertama JSDoc, `Planned` = tepat satu `throw new BusinessError("tech_debt", ...)` tanpa `gap` bertanda `// TechDebt Planned <layer>`, celah `// TechDebt <id>: ...`, `// Decision <id> (<asal>): <pertanyaan> => <keputusan>`, rujukan `(:<id>)`, id dari `skeleto-explorer id`; aturannya dirujuk dengan nomor, tidak disalin.
- [x] Keluarannya: kerangka kode yang lolos `skeleto-explorer check` (nol error) ditambah klasifikasi di `docs/AREAS.md` dan draf kontrak API di `docs/API.md` (berkas baru, disimpan, tidak diarsipkan); setiap use case dan entity di laporan menyebut berkas dan baris prototipe sebagai bukti.
- [x] Pembuktian pada dua prototipe kecil dalam bahasa berbeda (TypeScript dan satu bahasa lain) sebagai fixture di berkas tes baru `test/agent-modeler.test.ts`: usulan yang diharapkan untuk keduanya lolos `check`, dan tes memeriksa bahwa definisi agent memuat metode dan bentuk di atas; pekerja mencatat apa yang bisa dan tidak bisa dibuktikan tanpa menjalankan agent sungguhan. Seluruh tes dan `npm run typecheck`, `npm run build` lulus.
- [ ] (owner) Pemilik menjalankan agent pada sebuah prototipe nyata dan menilai apakah usulannya bisa diperiksa dan dipahami lewat viewer.

## Out of scope

Skill tahap depan dan pemecahan berkas aturan (tiket terpisah); pembangkit spesifikasi API.

<!-- k2:record — written by k2 only; do not edit by hand -->

## Questions
- Q1 [answered] Where does the agent definition live and how is it installed? A skill is a folder under skills/ that the owner copies to ~/.claude/skills. Options: (a) agents/skeleto-inferensi.md at the repository root beside skills/, copied to ~/.claude/agents by hand, documented in the README; (b) .claude/agents/ inside this repository (works only here, not in an application). Recommended: (a), the same way as the skill, so an application can use it.
  → Option (a) (owner, 2026-12-02): the agent file lives at agents/<name>.md at the repository root beside skills/ (the standard plugin location). Distribution is by making this repository a Claude Code plugin (separate ticket), not by hand copying. The agent and skill names are being reconsidered (not skeleto-depan / skeleto-inferensi). (owner, 2026-12-02)
- Q2 [answered] Where do the classification and the API contract draft go in the proposal? Decision 1 says ONE short text document for both; DEV-5 already puts the classification in docs/AREAS.md. Options: (a) classification in docs/AREAS.md and the API contract draft in docs/API.md (two files, no third); (b) both in one new file docs/PROPOSAL.md that is archived after approval. Recommended: (a), because AREAS.md is the living document of DEV-5 and the API contract is kept (DEV-17), not archived.
  → Option (a) (owner, 2026-12-02): classification goes to docs/AREAS.md (the living document, DEV-5) and the API contract draft goes to a new docs/API.md (kept in the repo, not archived). (owner, 2026-12-02)

## Assumptions
- A1 [unseen] The agent is named skeleto-inferensi, same as the front-stage skill calls it
  Why: The two tickets run side by side and need one name
  If wrong: Rename the agent definition file and its mentions

## Decisions
- Naming (owner, 2026-12-02): this agent is named 'modeler' (full name skeleto:modeler), not 'skeleto-inferensi'. The assumption A1 below that names skeleto-inferensi is superseded.
- Runs beside 130902: no shared files; docs/API.md is a new file written only as part of proposals, not by this ticket's repo changes

## Manual checks
- M1 [waiting] (item 5) 1. In an application repo with a prototype, run agent skeleto:modeler with the prototype path and interview draft.
  2. Run skeleto-explorer check src (expect 0 errors) and build to a folder.
  3. Open the viewer and the report; judge whether each item with its evidence and certainty mark is understandable.

## Handoff
Added agents/modeler.md (agent modeler: infers entities and use cases from any-language prototype code, repository first, evidence and certainty per item, writes only skeleton code, docs/AREAS.md, docs/API.md) and test/agent-modeler.test.ts (TypeScript and Dart fixture proposals checked by the real explorer CLI, definition content and cited rule numbers asserted). Must not break: phrases the test asserts in the definition; rule numbers cited must exist in docs/. Finding: a @State needs transitions reaching every member, so the definition says to propose states only with their use cases.

## Review
- 2026-12-02 standard, round 1, at 2377ff5: passed.
  1: agents/modeler.md read: front matter name/description/tools (Read, Grep, Glob, Write, Edit, Bash), method states repository-first DEV-16, evidence file:line, both certainty marks, any language, no prototype change; test 'definition states the method' passed (ran npx tsx --test test/agent-modeler.test.ts, 11/11)
  2: definition contains JSON markers, Planned form, TechDebt/Decision/(:id), skeleto-explorer id, cites rules by number; test checks each cited number exists as a heading in docs/ and passed
  3: definition requires check with zero errors, docs/AREAS.md, docs/API.md and report with evidence per item; fixture proposals run through real explorer CLI check: 0 error(s), 3 planned, 1 gap (passed)
  4: TS and Dart fixtures in test/agent-modeler.test.ts pass check; evidence lines verified against fixture text; the worker states the agent itself cannot be proven without a model; handed-over suite/typecheck/build pass recorded by k2, not rerun
  5: (owner) Manual check M1 has cold-start steps ending in what to see; not blocking
  note: test/skill-discovery.test.ts still skips the agents/modeler.md link; written as follow-up since it touches the other ticket's file
  note: tests prove only the form of proposals, not agent behaviour; read-only judgment of agent prose

## Follow-ups
- F1 [ticketed] test/skill-discovery.test.ts lines 35-36 skip the link check for agents/modeler.md unconditionally ('if (target.endsWith("agents/modeler.md")) continue;'). agents/modeler.md now exists (ticket 261202130903), so remove the skip and the comment above it so the link is verified; run test/skill-discovery.test.ts to confirm it passes.
  → 261202133201
