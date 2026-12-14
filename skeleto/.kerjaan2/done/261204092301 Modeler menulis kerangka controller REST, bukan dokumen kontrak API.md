---
type: feature
priority: high
lane: standard
labels: []
blocked_by: [261204091902, 261204104801]
related: [261204091902, 261204091901]
touches: [agents/modeler.md, skills/discovery/SKILL.md, skills/skeleto/SKILL.md, docs/proses/tahap-depan.md, docs/proses/pengembangan.md, docs/README.md, packages/explorer/example, packages/explorer/test, test/agent-modeler.test.ts, test/skill-discovery.test.ts, TEMUAN.md]
created: 2026-12-04 09:23
---

## Background

Split from 261204091902 (owner decision 2026-12-04, via the session "Desain aplikasi flash sale"). 261204091902 delivers the Express controller package and one runnable skeleton controller; this ticket changes the front stage so the modeler agent writes controller skeletons instead of the API contract document (DEV-17, `docs/API.md`). Open questions now kept in the Nukitu API contract document (status codes and error shape, authentication and ownership, idempotency of money actions, file upload, paging, screen wording) become `TechDebt` or `Decision` notes in controller code so they reach the viewer Queue. The cancelled code generator (261118104605) is not revived: the modeler writes the skeletons.

## Request

The modeler agent and the front-stage skill write REST controller skeletons, one file per area holding a route for each of its use cases, on the Express package of 261204091902, instead of `docs/API.md`; open HTTP-boundary questions are written as TechDebt or Decision in the controller and counted in the viewer Queue.

## Done when

- [x] (owner) The new wording of DEV-17 (controller skeletons replace the API contract document) and of the related lines in tahap-depan.md is approved by the owner.
- [x] `agents/modeler.md` and `skills/discovery/SKILL.md` tell the agent to write controller skeletons that call their use case, and no longer write `docs/API.md`; every mention of `docs/API.md` in docs/, skills and agents is removed or aligned, and no rule, skill or agent text mentions an older `docs/API.md` or how to migrate an existing application (owner, Q2: application-specific adjustment is done in that application's repo, not here).
- [x] The example the modeler copies from (`packages/explorer/example/`) holds at least one controller skeleton file per area (`src/controller/<area>.ts` form, one plain function holding all the area's routes, as decided on 261204091902 Q3) with an open HTTP question written as TechDebt, and `skeleto-explorer build` counts it in the Queue, with a test.
- [x] `skills/skeleto/SKILL.md` names controller skeletons as part of the approved proposal.
- [x] The decision is recorded in TEMUAN.md.
- [x] Typecheck, tests, and build pass.
- [x] Tidak ada tes atau pemeriksaan khusus yang menjaga agar sebutan lama yang sudah dihapus (seperti draf kontrak API) tidak muncul lagi; yang dihapus cukup tidak ada.

## Out of scope

The Express package itself (261204091902); OpenAPI; event-listener controllers.

<!-- k2:record — written by k2 only; do not edit by hand -->

## Questions
- Q1 [answered] What is inside a controller skeleton before the use case is built? Recommended: it already does everything a finished controller does (takes the use case, maps body/params to the Request with a shape check, calls the use case); where the shape is not known yet it passes the body as is with '// TechDebt Planned Controller: request shape not checked yet', and since a Planned use case throws tech_debt the route answers 501 until it is built. Alternative: an empty route that answers 501 without calling the use case (contradicts 'already calls its use case').
  → Saya setuju saran kamu (kerangka controller sudah lengkap: ambil use case, susun Request, panggil use case; bentuk request yang belum pasti diteruskan apa adanya dengan // TechDebt Planned Controller; route menjawab 501 selama use case masih kerangka) (owner, 2026-12-04)
- Q2 [answered] What happens to an existing docs/API.md in an application (e.g. Nukitu's)? Options: (a) the modeler moves each open question from it into the matching controller as a TechDebt gap (with a new id) and the file is then archived with the draft (DEV-20, docs/arsip/); (b) it is left as is and only new apps stop producing it. Recommended: (a), so the open questions reach the Queue and no living document remains.
  → Aplikasi Nukitu saat ini adalah bentuk tidak ideal dari aturan baru Skeleto. Perubahan yang diterapkan KHUSUS pada kode Nukitu jangan sampai jadi aturan umum; Nukitu perlu adjustment khusus supaya sesuai aturan. TIDAK BOLEH ADA file docs/API.md: buat controllernya, hapus filenya. Begitu juga dengan hal lain. (Artinya: aturan, skill, dan modeler tidak menyebut docs/API.md lama atau cara migrasi aplikasi lama; penyesuaian Nukitu dikerjakan di repo Nukitu, bukan di sini.) (owner, 2026-12-04)

## Assumptions
- A1 [unseen] The decision goes in a new section appended at the end of TEMUAN.md, numbered with the next free number when the ticket merges (renumbered on rebase if a sibling landed first).
  Why: TEMUAN.md sections are numbered in order (last is 23) and several tickets of this batch append one; the merge queue settles order
  If wrong: Renumber the section
- A2 [unseen] The HTTP open questions the ticket lists (status codes and error shape, authentication and ownership, idempotency of money actions, file upload, paging, screen wording) are written as gaps '// TechDebt <id>: <question>' with ids from 'skeleto-explorer id' (UTG-1, UTG-8), and as '// Decision <id> (...)' once answered (UTG-6); the Queue already counts markers in every file under the scanned directory.
  Why: explorer/src/read.ts reads markers from every source file under the root
  If wrong: Change the marker form
- A3 [unseen] The controller skeleton in packages/explorer/example imports from 'skeleto-express' the way packages/express/example/src/controller/shelf.ts does; explorer reads the code and never runs it.
  Why: The landed express example sets the form
  If wrong: Change the import

## Decisions
- Lane standard: agent and skill text plus a controller skeleton in explorer/example counted by the Queue, with a test
- Waits for 261204091902: the skeletons the modeler writes stand on the Express package and the controller location rule that ticket settles
- All blockers done (261204091902, 261204104801); Q2 answer written into Done when: no mention of legacy docs/API.md or migration
- 2026-12-04 moved to todo: Owner asked to keep going (wave 2, 2026-12-04); all questions answered
- 2026-12-04 the owner changed what this ticket asks for: Pemilik: '2. hapus' (tes penjaga kata 'draf kontrak API' dihapus; yang dihapus cukup tidak ada). Kalimat DEV-17: '3. setuju'.

## Manual checks
- M1 [ok] (item 1) 1. Read DEV-17 in docs/proses/tahap-depan.md and its row in REVIEW_CHECKLIST.md.
  2. Read the delivered-items paragraph and the summary table in the same file.
  3. Approve the wording or say what to change.
  Checked by owner, 2026-12-04

## Handoff
Modeler and discovery skill write REST controller skeletons (src/controller/<area>.ts, one plain function per area, a route per use case via skeleto-express, TechDebt for open HTTP questions, Planned Controller where request shape is unknown) instead of an API document. DEV-17 reworded and approved by the owner; every phrase that named a draft API contract now names controller skeletons. Explorer example has three controller files counted in the Queue; count tests updated. Decision is TEMUAN section 31 (30 went to a sibling). No test watches for removed wording.

## Review
- 2026-12-04 standard, round 1, at 1391c0c: sent back.
  Stale handover text (blocking): docs/API.md lives on as 'draf kontrak API' (the modeler's old section title). Found with grep -rni 'kontrak API' docs skills agents. (a) skills/skeleto/SKILL.md:30 defines the approved proposal as '...berkas area di kode (...DEV-5) dan draf kontrak API' -- must name controller skeletons (src/controller/<area>.ts); contradicts line 56 of the same file (criteria 4 and 2). (b) docs/proses/pengembangan.md:7 '...berkas area di kode ... (DEV-5) dan draf kontrak API' -- same fix (criterion 2).
  Same class, align in the same pass: topic lists naming 'kontrak API' as a front-stage product: docs/README.md:74, docs/proses/pengembangan.md:3, skills/skeleto/SKILL.md:38 (each 'prototipe, kontrak API, titik jenuh'), e.g. 'kerangka controller'. Consider a test asserting no 'draf kontrak API' remains in docs/ and skills/.
  1: (owner) not blocking; M1 steps followable cold, end in approve/change.
  3: met. controller/{loan,fine,reservation}.ts each one plain mount<Area> function with a TechDebt id; loan.ts has Planned Controller. skeleto-explorer build on a copy: queue.html lists 3Q3BFE, 19GEX1, QY9YCD; check: 0 errors, 5 gaps, 2 planned. check_queue test passes and diffs with/without controllers, so it can fail.
  5: TEMUAN.md section 30 present after 29.
  6: k2 recorded pass on cd8b84841b; reran check_queue, skill-discovery, agent-modeler tests by name: pass. No CI or other scripts; no AGENTS.md.
- 2026-12-04 standard, round 2, at e8071a5: passed.
  1: (owner) not blocking; M1 steps followable cold, end in approve/change.
  2: round-1 finding fixed (f8bea97). grep 'kontrak API|API.md' in docs, skills, agents, checklist: only negations remain; pengembangan.md:3,7, docs/README.md:74, SKILL.md:38 now say kerangka controller; no migration text. Guard test in skill-discovery passes.
  3: carried (example and check_queue test untouched); re-proven after main merge: build on a copy, queue.html lists 3Q3BFE, 19GEX1, QY9YCD; check_queue test passes.
  4: skills/skeleto/SKILL.md:30 now defines the approved proposal with controller skeletons (src/controller/<area>.ts, DEV-17), matching line 56.
  5: carried; TEMUAN.md section 30 untouched.
  6: k2 recorded typecheck/test/build pass on a98422ac91; reran skill-discovery and check_queue by name: pass. No CI or other scripts; no AGENTS.md.
- 2026-12-04 standard, round 2, at 6785b72: passed.
  1: (owner) M1 checked by owner 2026-12-04; DEV-17 wording approved ('3. setuju').
  2: grep 'draf kontrak API|API.md|prototipe, kontrak API' in docs, skills, agents, checklist: no hits; remaining 'kontrak API' only in negations. Docs text untouched by 4c17131 except TEMUAN ref 30->31 in docs/README.md.
  3: carried (example, check_queue test untouched); check_queue rerun on a copy: pass.
  4: carried; SKILL.md:30 still names controller skeletons in the approved proposal.
  5: TEMUAN.md now section 31 after main's 30; docs/README.md and readme.test.ts point to 31.
  6: k2 recorded pass on 635280d238; reran skill-discovery, agent-modeler, readme, check_queue: pass.
  7: 4c17131 removed the guard test and three absence asserts; grep of the ticket diff finds no added doesNotMatch/!includes guard, and no test mentions API.md or kontrak API.
  note: Handoff still says a test guards the wording; stale claim. Pre-existing DEV-21 absence assert in readme.test.ts is not this ticket's.
- 2026-12-04 conflict resolution, at eeaeb86: passed.
  Merge eeaeb86: main added TEMUAN 30 (261204125801) and 31 (261204092303, UC-23); the ticket's section moves to 32, docs/README.md ref and readme.test.ts follow it. Both sides kept: sections 30-32 in order, UC-23 present, no conflict markers, diff vs main touches only ticket files; k2 recorded pass on 434d9854f4.
