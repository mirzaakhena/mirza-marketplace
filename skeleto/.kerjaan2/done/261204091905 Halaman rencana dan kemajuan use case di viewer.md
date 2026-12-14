---
type: feature
priority: medium
lane: standard
labels: []
blocked_by: [261204091901, 261204091904, 261204091903, 261204104801]
related: [261204091904, 261201204107, 261204091901]
touches: [packages/explorer/src/view, packages/explorer/src/build.ts, packages/explorer/src/result.ts, packages/explorer/src/check/tests.ts, packages/explorer/test, packages/explorer/README.md]
created: 2026-12-04 09:19
---

## Background

Keputusan pemilik (2026-12-04), disampaikan lewat sesi "Desain aplikasi flash sale" atas nama pemilik. Pemilik menguji proses "dari kode frontend saja, agent membangun backend dengan aturan Skeleto" dengan Nukitu sebagai studi kasus: agent modeler sudah menghasilkan kerangka 32 entity dan 135 use case (semua Planned). Tujuan pemilik: pengembangan yang mudah, cepat, dan nyaman, dengan nol dokumen terpisah; dokumentasi menyatu dengan kode. Semua keputusan ini juga harus diketahui skill `skeleto` (dan skill tahap depan bila menyangkut tahap itu).

Pemilik ingin memantau rencana dan kemajuan dari viewer: halaman baru di viewer statis yang memuat semua use case diurutkan menurut fase pengerjaan (Core query, Core command, Supporting query, Supporting command, Generic; urutan di dalam fase menurut aturan urutan pengerjaan, bukan skor kompleksitas), dengan status Planned, dibangun, dan transisinya terbukti oleh tes. Dihitung dari kode setiap build, tidak ditulis tangan. Tiket 261201204107 (cakupan transisi yang sudah dan belum diuji) membahas sumber status tes yang sama.

## Request

Viewer statis punya halaman rencana dan kemajuan: semua use case menurut urutan fase, dengan status direncanakan, dibangun, dan transisi terbukti tes, dihitung dari kode setiap build.

## Done when

- [x] Halaman menampilkan semua use case dalam urutan fase dan urutan di dalam fase, sesuai aturan urutan pengerjaan.
- [x] Setiap use case menampilkan satu status, dihitung dari kode dan hasil tes tanpa konfigurasi: Planned (kerangka UTG-5), Built, Failing (merah, dengan alasan dari whyUnproven: kasus gagal, penanda berubah sejak tes berjalan, transisi belum tercakup), atau Proven. Use case tanpa `transitions` dihitung selesai bila sudah dibangun dan punya berkas tes pasangannya di folder tes cermin (261204091903), dan tampil sebagai dibangun dan dites tanpa transisi yang perlu dibuktikan.
- [x] Use case yang areanya tanpa berkas area atau tanpa kelas yang sah masuk fase terakhir, Unclassified, setelah Generic, dengan peringatan di atas halaman yang menyebut areanya.
- [x] Ringkasan jumlah per fase dan per status terlihat di atas.
- [x] Ditautkan dari bilah navigasi; mendukung terang dan gelap serta layar sempit.
- [x] Dites pada contoh aplikasi.
- [ ] (owner) Pemilik mencoba halamannya pada kerangka Nukitu dan menyatakan kemajuannya terbaca.

## Out of scope

Viewer tes yang berjalan langsung (tiket terpisah).

<!-- k2:record — written by k2 only; do not edit by hand -->

## Questions
- Q1 [answered] What status does a use case with no transitions in its marker (most queries) reach? whyUnproven would call it 'no transition test has run' forever. Options: (a) three statuses Planned (body is the UTG-5 skeleton), Built, Proven; a use case with no transitions stops at Built and is shown 'nothing to prove' and counted as done; (b) a fourth status 'Built, no transitions'; (c) it counts as Proven once Built. Recommended: (a).
  → saya setuju (use case tanpa transitions dianggap selesai bila sudah dibangun dan punya berkas tes pasangannya di test/; tampil 'Dibangun dan dites, tidak ada transisi yang perlu dibuktikan'; ini menambah ketergantungan pada tiket 03) (owner, 2026-12-04)
- Q2 [answered] Where does a use case go whose area has no area file or no valid class (261204091901)? Recommended: a last phase 'Unclassified' with a warning line at the top of the page naming the areas, so nothing disappears from the plan. Alternative: leave it off the page.
  → saya setuju (fase terakhir 'Belum diklasifikasi' setelah Generic, dengan peringatan di atas halaman yang menyebut areanya) (owner, 2026-12-04)
- Q3 [answered] Is a failing transition test its own status? Recommended: yes, 'Failing' shown in red between Built and Proven, using whyUnproven's reason (failed case, marker changed since the test ran, transition not covered), so the owner sees regressions. Alternative: just 'not proven' with the reason as a tooltip.
  → setuju (status 'Gagal' merah di antara Dibangun dan Terbukti, dengan alasannya) (owner, 2026-12-04)

## Assumptions
- A1 [unseen] Proven is computed exactly as the Queue computes it today: readResults(resultsDir(root)) and whyUnproven in explorer/src/result.ts; no new test-status source. 261201204107 (per-transition coverage on the state map) reads the same files and neither ticket waits for the other.
  Why: The source already exists from 261201203301; reusing it keeps one meaning of 'proven'
  If wrong: Change result.ts in one place
- A2 [unseen] The page is 'plan.html', a top-bar item named 'Plan', built with the shared page and style modules (light and dark, narrow screens), and its phase and ease order calls one function that implements the rule of 261204091904 as written after the owner's answers.
  Why: Existing views follow this pattern (view/page.ts, view/style.ts)
  If wrong: Rename the page
- A3 [unseen] Status labels are in English (Planned, Built, Failing, Proven, Unclassified, 'built and tested, no transitions to prove'); the Indonesian words in the owner's answers give their meaning.
  Why: Explorer messages and viewer labels default to English unless the owner asks otherwise (project convention)
  If wrong: Translate the labels
- A4 [unseen] 'Has its mirrored test file' uses the same convention as packages/explorer/src/check/tests.ts: only a directory named src has a test folder at ../test; for any other directory (e.g. packages/explorer/example) no use case has one, so a no-transition use case there stays Built. The page's tests use a src/test fixture.
  Why: check/tests.ts already fixes the pairing rule from 261204091903
  If wrong: Change the pairing in one function
- A5 [unseen] The phase order follows DEV-22 as written in docs/proses/pengembangan.md; a command whose transitions fall in several groups (birth, main path, branch) is placed in the earliest group, and its place in the main path is the earliest @State member it reaches with main: true.
  Why: DEV-22 orders groups but does not say where a use case in two groups goes
  If wrong: Change the order function

## Decisions
- Lane standard: new static viewer page computed from code and test results
- Waits for 261204091901 (reads area classification from area files) and 261204091904 (the phase order rule it displays). Test status comes from the existing .skeleto/transitions results (explorer/src/result.ts, whyUnproven), the same source 261201204107 and 261204092302 read; no second source
- Also waits for 261204091903 (owner's Q1: a no-transition use case is done when built and has its mirrored test); all three blockers are done
- 2026-12-04 moved to todo: Owner asked to keep going (wave 2, 2026-12-04); all questions answered

## Manual checks
- M1 [waiting] (item 7) 1. In the Nukitu skeleton run skeleto-explorer build src out.
  2. Open out/plan.html.
  3. You should see use cases by phase with counts on top, all Planned, and a warning if an area lacks a class.

## Handoff
Added plan.html: src/plan.ts (pure: planOf order and status, mirroredTests, unclassifiedAreas) and view/plan.ts, registered after Queue in build.ts; Links gained mirrored. Status reuses readResults/whyUnproven; no result means Built, any other reason Failing. Commands are use cases with @Transaction; order is birth, main path by state member index, branch, none, then area, name. Pairing of tests follows check/tests.ts (only dirs named src). Do not change the status rules without updating the Queue's unproven list meaning.

## Review
- 2026-12-04 standard, round 1, at 19567d0: sent back.
  1: Non-transitive sort in planOf (src/plan.ts 93-103): the group/state rule runs only when both are commands; query vs command falls to area/name. Harmless in classified phases (one kind each), but Unclassified holds both, so order depends on file layout. Probe: area without area file with implA (@Transaction, branch), implB (query), implC (@Transaction, birth); planOf gave abc->A,B,C (branch before birth), bac->C,A,B, bca->B,C,A for the same input written in different file orders. Fix: compare command flag first (queries before commands), then group/state; add a mixed-Unclassified test whose order does not depend on file names. No other comparator in the diff has this shape.
  2: pass. plan.test.ts covers Planned, Built, Failing (stale marker, failed case), Proven, and no-transition done only with test/ mirror; ran 6/6; example build shows the reasons.
  3: pass. Test: no-file and Strategic areas go to Unclassified last with a warning naming both; none when classified.
  4: pass. Summary tiles and phase x status table on top; example shows 16 use cases, 1 Planned, 15 Built.
  5: pass. Plan in top bar (build.test.ts nav), plan.html passes assertFrame (light/dark, no fixed width, phone menu); tables in .scroll.
  6: pass. build.test.ts builds the example incl. plan.html frame; I built the example and its Supporting command order matches DEV-22. No assertion of plan content on the example: a note.
  7: owner line; M1 has cold-start steps ending in what to see.
  note: a skeleton body without // TechDebt Planned shows as Built; check already flags it.
- 2026-12-04 standard, round 2, at 50a87da: passed.
  1: re-proven as it failed: my round-1 probe (branch command, query, birth command in an unclassified area) now gives query, birth, branch for all six file orders; new test 7 asserts it over four layouts; comparator is kind, group, state, area, name (transitive); 7/7 pass.
  2: carried; status code untouched since 19567d0 (only the sort changed); plan.test.ts tests 2-3 pass.
  3: carried; untouched; tests 5-6 pass.
  4: carried; view/plan.ts untouched.
  5: carried; view and build untouched.
  6: carried; example order unchanged by the fix (both kinds never share a classified phase).
  7: owner line; M1 steps runnable from a cold start.
  note: no assertion of plan content on the example app; a skeleton body without // TechDebt Planned shows as Built (check flags it).
