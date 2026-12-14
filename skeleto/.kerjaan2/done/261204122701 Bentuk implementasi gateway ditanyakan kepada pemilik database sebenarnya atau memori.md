---
type: task
priority: medium
lane: standard
labels: []
blocked_by: []
related: [261204091904, 261204091908]
touches: [docs/proses/pengembangan.md, docs/konsep/gateway.md, docs/README.md, REVIEW_CHECKLIST.md, skills/skeleto/SKILL.md, TEMUAN.md]
created: 2026-12-04 12:27
---

## Background

Aturan DEV-23 (keputusan pemilik, 2026-12-04, tiket 261204091904) menyalin data contoh prototipe menjadi seed **gateway memori**, dan GW-14 membolehkan gateway dummy di memori selama pengembangan. Saat menyetujui kalimat DEV-22 dan DEV-23, pemilik menambahkan (2026-12-04): "Saya juga ingin, bentuk implementasi pada gateway bisa ditanyakan kepada user. Bisa jadi user langsung ingin implementasi dengan database sebenarnya atau bisa juga memory database." Sekarang aturan dan skill menganggap gateway memori sebagai satu-satunya jalan awal.

Keputusan pemilik (2026-12-04), kapan ditanyakan: "saya setuju (a)": **sekali per aplikasi**, sebelum gateway pertama dibangun; jawabannya berlaku untuk semua entity, dan pemilik boleh menyebut pengecualian untuk entity tertentu, yang dicatat agent.

Keputusan pemilik (2026-12-04), seed bila jawabannya database sungguhan: "Saya setuju.": konstanta seed (bentuk dan aturan asal-usul sama dengan DEV-23) ditulis di berkas gateway teknologi itu sendiri, dan dimasukkan ke database oleh satu langkah pengisian data yang hanya dijalankan untuk pengembangan dan tes, tidak pernah di produksi.

## Request

Sebelum gateway sebuah entity dibangun, agent menanyakan kepada pemilik bentuk implementasinya: database sebenarnya atau memori. Jawabannya menentukan apa yang dibangun, dan seed dari prototipe tetap dipakai pada bentuk apa pun.

## Done when

- [x] (owner) Kalimat aturan baru disetujui pemilik: pertanyaan diajukan sekali per aplikasi dengan pengecualian per entity, dan apa yang dibangun untuk setiap jawaban.
- [x] Aturan tertulis di dokumen praktik bersama DEV-23 dan GW-14, termasuk bagaimana seed dari prototipe dipakai bila jawabannya database sebenarnya.
- [x] Skill `skeleto` menanyakan bentuk itu kepada pemilik sebelum membangun gateway, dan tidak menganggap memori sebagai satu-satunya pilihan.
- [x] Keputusan tercatat di TEMUAN.md.
- [x] Pertanyaan bentuk gateway ditulis dulu sebagai celah `// TechDebt <id>: ...` (masuk antrean viewer), dan setelah pemilik menjawab menjadi `// Decision <id> (TechDebt): <pertanyaan> => <jawaban>`, sesuai bentuk keputusan UTG-6; tidak ada asal keputusan di luar yang dikenal UTG-6.
- [x] Catatan perubahan aturan di `docs/README.md` mencatat perubahan DEV-23 ini.

## Out of scope

Memilih teknologi database tertentu; membangun gateway database.

<!-- k2:record — written by k2 only; do not edit by hand -->

## Questions
- Q1 [answered] When does the agent ask the owner 'real database or memory'? Options: (a) once per application, before the first gateway is built, with the answer applying to every entity; (b) once per area; (c) once per entity. Recommended: (a), with a later per-entity exception allowed as a new decision, so the owner is asked once and the answer is easy to find.
  ~~→ saya setuju (a): sekali per aplikasi, sebelum gateway pertama dibangun; pengecualian per entity boleh disebut dan dicatat agent. (owner, 2026-12-04)~~ changed below
  → changed: saya setuju (a): sekali per aplikasi, sebelum gateway pertama dibangun; jawabannya berlaku untuk semua entity, dan pemilik boleh menyebut pengecualian untuk entity tertentu, yang dicatat agent (owner, 2026-12-04) (owner, 2026-12-04)
- Q2 [answered] What is built for each answer? Recommended: the memory implementation (src/gateway/memory/<entity snake>.ts, seeded per DEV-23) is always built, because unit tests run on it; when the answer is 'real database' a second implementation in src/gateway/<technology>/<entity snake>.ts is built behind the same contract (GW-14) and main.ts wires that one. Alternative: build only the one implementation the owner names.
  → Saya setuju dengan saranmu (gateway memori selalu dibuat untuk tes use case; bila jawabannya database, dibuat juga gateway di src/gateway/<teknologi>/<entity snake>.ts dengan kontrak yang sama, dan main.ts memakainya) (owner, 2026-12-04)
- Q3 [answered] With a real database, how is the prototype seed used? Recommended: the same named seed constant of DEV-23 is loaded into the database by an explicit seed step the developer runs (never automatically at startup, never in production). Alternatives: loaded at startup when the database is empty; not used with a real database.
  ~~→ Saya setuju: konstanta seed di berkas gateway teknologi itu sendiri, dimasukkan oleh langkah pengisian data khusus pengembangan dan tes, tidak pernah di produksi. (owner, 2026-12-04)~~ changed below
  → changed: Saya setuju.: konstanta seed (bentuk dan aturan asal-usul sama dengan DEV-23) ditulis di berkas gateway teknologi itu sendiri, dan dimasukkan ke database oleh satu langkah pengisian data yang hanya dijalankan untuk pengembangan dan tes, tidak pernah di produksi (owner, 2026-12-04) (owner, 2026-12-04)
- Q4 [answered] Where is the owner's answer recorded in code so the next agent does not ask again? Recommended: a '// Decision <id> (owner): Gateway implementation: real database or memory? => <answer>' (UTG-6) in src/config.ts, where the connection lives. Alternative: in each area file (261204091901).
  → setuju (satu baris // Decision <id> di src/config.ts; agent membacanya sebelum membangun gateway dan hanya bertanya bila belum ada) (owner, 2026-12-04)

## Decisions
- Lane standard: rule text and skill; overlaps DEV-23/GW-14 text with 125801 and the skill with 06, 092303, 125801; merge queue settles it, no blocker
- 2026-12-04 moved to todo: Owner answered all questions; wave 2 (2026-12-04)
- 2026-12-04 the owner changed what this ticket asks for: Pemilik menyetujui kalimat DEV-23 dengan perbaikan bentuk Decision ('1 dan 2 setuju'): pertanyaan ditulis sebagai celah TechDebt lalu menjadi Decision (TechDebt) sesuai UTG-6; catatan perubahan di docs/README.md ditambahkan.

## Manual checks
- M1 [ok] (item 1) Read DEV-23 in docs/proses/pengembangan.md and GW-14 in docs/konsep/gateway.md; confirm the one-time question, per-entity exception, what is built per answer, and the seed rule match your decision.
  Checked by owner, 2026-12-04

## Handoff
DEV-23 retitled and extended: owner asked once per application before the first gateway, real database or memory, per-entity exceptions allowed. The question is first a '// TechDebt <id>' gap in src/config.ts, then '// Decision <id> (TechDebt): ... => <answer>' (UTG-6). Memory gateway always built; with a database a technology gateway too, main.ts uses it, seed loaded by a dev/test-only step. Docs, checklist row (title must match heading), skill, docs/README.md change log and TEMUAN section 34 updated.

## Review
- 2026-12-04 standard, round 1, at 9d03f1f: passed.
  1: (owner) line, not blocking; M1 gives cold-start steps (read DEV-23 and GW-14, compare with the decision) ending in a confirmation
  2: DEV-23 and GW-14 read against Q1-Q4: once-per-app question, per-entity exceptions, memory always plus technology gateway in main.ts, seed in technology file via dev/test-only step; checklist row matches heading (readme+skill tests via k2 test: 47 pass)
  3: skills/skeleto/SKILL.md lines 61-62 ask before the first gateway, read the Decision in src/config.ts, build memory plus technology gateway; grep of skills/ finds no memory-only wording; by reading
  4: TEMUAN.md section 32 holds decision, what is built, seed rule, where the answer lives; by reading
  note: Decision origin '(owner)' is not among UTG-6's allowed origins; no docs/README.md change-log entry for DEV-23 change; followup F1
- 2026-12-04 standard, round 1, at 5b51a27: passed.
  1: (owner) ticked; M1 ok, checked by owner 2026-12-04
  2: DEV-23 and GW-14 read against Q1-Q4 incl. seed on a real database; checklist row matches heading (readme+skill tests via k2 test at 5b51a27: 47 pass)
  3: skills/skeleto/SKILL.md 61-62: ask once before first gateway, TechDebt then Decision in src/config.ts, memory plus technology gateway; no memory-only wording in skills/; by reading
  4: TEMUAN.md section 33 holds decision, build, seed, where the answer lives, approval; by reading
  5: no '(owner)' Decision left (grep docs, skills, checklist, TEMUAN); explorer check on example copy: gap in config counted in queue (6 vs 5 gaps), Decision (TechDebt) parsed, 0 errors
  6: docs/README.md line 141 records the DEV-23 change, citing TEMUAN 33; by reading
  note: UTG-1 says a gap sits in its use case; src/config.ts placement rests on owner Q4. F1 is resolved by items 5-6. TEMUAN 33 clashes with main; merge queue renumbers
- 2026-12-04 conflict resolution, at d25b4ae: passed.
  Merge d25b4ae keeps main's TEMUAN 33 (affected tests, 261204091906) unchanged (diff main TEMUAN vs HEAD only adds section 34) and renumbers this ticket's section to 34; docs/README.md change log now cites bagian 34, no stale 33 reference left; SKILL.md holds both sides' bullets

## Follow-ups
- F1 [open] DEV-23, TEMUAN 32 and skills/skeleto/SKILL.md record the owner's gateway-implementation answer as '// Decision <id> (owner): ...' in src/config.ts, but UTG-6 (docs/proses/utang-teknis.md) allows only TechDebt, Assumption or Recommendation as the origin (the marker answered); the explorer parser accepts any origin, so nothing catches it. Either UTG-6 allows a Decision for a question asked directly (naming that origin) or DEV-23 uses an allowed one. Also docs/README.md has a change-log paragraph per rule change and none for this DEV-23 change.
