---
type: task
priority: medium
lane: standard
labels: []
blocked_by: [261201133003]
related: [261201211202]
touches: [explorer/]
created: 2026-12-01 21:12
---

## Background

Potongan dari tiket yang tadinya satu (dipecah atas persetujuan pemilik, 2026-12-01): 261201133003 (paket dan pembaca), 261201211201 (check penanda, aktor, keadaan), 261201211202 (check judul, tipe nilai, id, rujukan, Step, antrean). Pertanyaan yang tercatat pada tiket ini berlaku untuk ketiganya. Pemilik (2026-12-01) meninggalkan scenario-explorer: viewer baru dibangun dari awal, memakai prototipe sebagai dasar. Proyek lama tidak dipindahkan, tidak diubah, dan tidak dibaca. Semua yang dibutuhkan viewer dibaca dari kode lewat penanda JSDoc dan komentar, tanpa berkas dokumentasi atau konfigurasi dari aplikasi (TEMUAN.md bagian 21). Tiket pemindahan 261201103901 dibatalkan. Prototipe acuannya ada di repo `~/Workspace/skeleto-lab` (folder `viewer/`: `read.mjs`, `wires.mjs`, `diagram.mjs`, `state-map.mjs`, `entity-view.mjs`, `sequence-view.mjs`, `queue-view.mjs`, `build.mjs`), bersama contoh perpustakaan di `src/`. Dikonfirmasi pemilik (2026-12-01): paket baru ini hidup di folder `explorer/` di repo ini (satu repo, dua paket, inti tidak berubah).

## Request

Perintah `check` memeriksa penanda JSON, aktor, dan `@State`, dengan satu berkas per kelompok pemeriksaan supaya tidak bertabrakan dengan tiket 261201211202, dan melaporkan semua temuan sekaligus.

## Done when

- [x] `check` melaporkan sebagai kesalahan: kunci penanda yang tidak dikenal (termasuk sisa `readTypeArguments`; kunci yang dikenal hanya `UseCase` actor dan transitions[state, from, to, main, when]; `Gateway` system; `Entity` invariants; `State` entity, timed[from, to, when], phases[title, members], derivedFrom{state, map}; `Ref` entity), use case tanpa `actor` atau dengan `actor` bukan satu teks, dan satu nama aktor yang ditulis dengan beberapa ejaan (beda huruf besar-kecil atau spasi).
- [x] `check` melaporkan sebagai kesalahan pada `@State`: entity yang tidak ada, fase tanpa judul atau dengan anggota yang tidak ada atau ganda, `derivedFrom` yang pemetaannya menunjuk anggota yang tidak ada, anggota sumber yang belum dipetakan, atau keadaan sumber yang tidak ada, transisi yang menyebut keadaan yang tidak ada, dan keadaan yang tidak pernah dicapai. Keadaan yang tidak ditinggalkan apa pun tidak dilaporkan (jalan buntu sah).
- [x] `check` melaporkan sebagai peringatan (tiga dari enam peringatan yang ditetapkan pemilik 2026-12-02; tiga lainnya di 261201211202): aktor yang hanya dipakai satu use case (hanya bila ada lebih dari satu aktor), use case yang menulis transisi pada keadaan turunan, dan anggota keadaan yang tidak masuk fase mana pun.
- [x] Setiap pemeriksaan di atas punya tes yang menyebut fungsi, entity, atau tipe yang bermasalah, dan hasil pada contoh perpustakaan adalah nol kesalahan.
- [x] `check` keluar dengan status bukan nol bila ada kesalahan; peringatan tidak mengubah status keluar. Pemeriksaannya ada di berkas sendiri per kelompok, terpisah dari tiket 261201211202, dan kerangka perintah `check` yang dipakai bersama tidak ditulis ulang bila sudah ada.

## Out of scope

Pemeriksaan judul, tipe nilai, id, rujukan, dan `Step` (tiket 261201211202).

<!-- k2:record — written by k2 only; do not edit by hand -->

## Assumptions
- A1 [unseen] The 'member in no phase' warning applies only to states that declare phases; a state with no phases key is not warned per member
  Why: Fine and Book states in the example have no phases and the example should stay quiet
  If wrong: Drop the phases.length > 0 condition in explorer/src/check/state.ts
- A2 [unseen] Invalid marker JSON and non-list transitions/timed/phases are reported as errors by the key group; a member listed in two phases counts as listed twice
  Why: Same class of marker mistake, cheap to report
  If wrong: Remove those lines in check/keys.ts or check/state.ts

## Decisions
- Done-when aligned with the owner's check rules: three of the six warnings here, unreachable-only states, key list; runs beside 133006

## Handoff
Added explorer check command: src/check.ts holds Finding, the CHECKS group list, printFindings; groups live in src/check/keys.ts, actor.ts, state.ts (helpers in util.ts, which imports nothing so groups load alone). Ticket 261201211202 should add its groups to CHECKS in check.ts. check prints 'severity file: message' lines plus a summary; exit 1 only on errors. The example library gives zero findings. The ts-morph import test now walks src recursively.

## Review
- 2026-12-02 standard, round 1, at 38dca7a: passed.
  1: ran check_keys and check_actor tests (21/21 pass with state and command tests); unknown keys incl. readTypeArguments, nested items, derivedFrom, Ref; missing or non-text actor; several spellings, all assert function names
  2: ran check_state tests: each state error case asserted by name; clean-state test shows a dead-end state gives no finding
  3: the three warnings tested (single-use actor only with >1 actor, transition on derived state, member in no phase); asserts count and names
  4: tests assert function/state names; ran 'check example' via cli: 0 error(s), 0 warning(s), exit 0
  5: command tests show exit 1 on error and 0 on warning only; groups in separate files under src/check, shared list in src/check.ts (none existed before)
  note: a few lines in src/check/*.ts exceed the roughly 180-column style; not blocking. Assumption A1 (no phase warning only if state has phases) is reasonable.
- 2026-12-02 conflict resolution, at 6c883cc: passed.
  Merge 6c883cc keeps both: command.ts routes check (runCheck, exit 1 only on errors) and id (runId); build still unavailable; USAGE and README list both; check tests kept, stale id test dropped (id tests in id.test.ts). Judged by reading the merge diff.
