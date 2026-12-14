---
type: feature
priority: high
lane: standard
labels: []
blocked_by: [261204104801]
related: [261204091902]
touches: [docs/proses/tahap-depan.md, docs/proses/pengembangan.md, docs/README.md, docs/teknis/komponen.md, docs/konsep/use-case.md, README.md, REVIEW_CHECKLIST.md, agents/modeler.md, skills/skeleto/SKILL.md, skills/discovery/SKILL.md, packages/explorer/src/read.ts, packages/explorer/src/type.ts, packages/explorer/src/check, packages/explorer/src/view, packages/explorer/example, packages/explorer/test, test/readme.test.ts, test/agent-modeler.test.ts, TEMUAN.md]
created: 2026-12-04 09:19
---

## Background

Keputusan pemilik (2026-12-04), disampaikan lewat sesi "Desain aplikasi flash sale" atas nama pemilik. Pemilik menguji proses "dari kode frontend saja, agent membangun backend dengan aturan Skeleto" dengan Nukitu sebagai studi kasus: agent modeler sudah menghasilkan kerangka 32 entity dan 135 use case (semua Planned). Tujuan pemilik: pengembangan yang mudah, cepat, dan nyaman, dengan nol dokumen terpisah; dokumentasi menyatu dengan kode. Semua keputusan ini juga harus diketahui skill `skeleto` (dan skill tahap depan bila menyangkut tahap itu).

Sekarang klasifikasi area (Core, Supporting, Generic) beserta alasannya disimpan di dokumen terpisah di repo aplikasi (DEV-5), dan agent modeler menyerahkannya sebagai dokumen. Pemilik memutuskan area hidup di kode:
- Setiap folder area di bawah folder use case punya satu berkas bernama sama dengan foldernya, meminjam cara Java (nama konstruktor sama dengan nama kelas): area `contract` punya berkas `contract.ts` di foldernya. Bukan `area.ts` dan bukan `README.md`.
- Untuk sekarang isinya komentar saja: klasifikasi, alasannya, dan keputusan pemilik. Bentuk kodenya belum dibayangkan pemilik.
- Area ditampilkan di viewer.
- Kasus tepi: area tanpa use case (misalnya Identity, Generic, dianggap sudah ada) menjadi folder yang hanya berisi berkas area itu.

## Request

Klasifikasi area dan alasannya ditulis di kode, satu berkas per folder area, menggantikan dokumen klasifikasi area; viewer menampilkannya; aturan, skill, dan agent modeler mengikutinya.

## Done when

- [x] (owner) Kalimat aturan baru tentang berkas area (nama, letak, isi komentar, kasus area tanpa use case) disetujui pemilik.
- [x] Aturan klasifikasi area di dokumen praktik menunjuk berkas area di kode, bukan dokumen terpisah; rujukan ke dokumen klasifikasi lama diselaraskan.
- [x] Agent modeler dan skill tahap depan menyerahkan klasifikasi sebagai berkas area, bukan dokumen.
- [x] Viewer menampilkan setiap area dengan klasifikasi dan alasannya, termasuk area tanpa use case.
- [x] Explorer memeriksa bentuk berkas area bila aturannya bisa dijaga mesin (misalnya folder area tanpa berkas area), dengan tes.
- [x] Keputusan tercatat di TEMUAN.md; skill `skeleto` mengetahuinya.
- [x] Aturan menyebut tempat isi draf yang tidak milik satu area: visi aplikasi ditulis di berkas area Core yang utama, dan alternatif yang ditolak ditulis di dalam `// Decision` yang bersangkutan sebagai bagian alasannya.
- [x] Tidak ada aturan yang masih menyebut dokumen klasifikasi area lama sebagai sumber kelas area, termasuk aturan urutan pengerjaan yang masuk ke main setelah tiket ini lolos (DEV-22).

## Out of scope

Bentuk kode area selain komentar (belum dibayangkan pemilik).

<!-- k2:record — written by k2 only; do not edit by hand -->

## Questions
- Q1 [answered] How does the viewer read the class from an area file that holds 'comments only'? Options: (a) one JSDoc block at the top of the file: first line the area title, then the reason in prose, then a marker line '@Area {"class": "Core"}' (the same marker-with-JSON form as KOM-13/KOM-14), owner decisions written as the existing '// Decision <id> (...)' form (UTG-6); (b) plain line comments with fixed prefixes ('// Class: Core', '// Why: ...'). Recommended: (a), it reuses the marker reading explorer already has, and stays comments only (no code).
  → Saya tidak setuju penggunaan @Area. Saya tidak mau introduce decorator baru apalagi ini bukan kode. Pakai komentar biasa saja. Tapi saya juga mempertimbangkan yang kamu bilang 'explorer bisa menemukannya dengan lebih mudah', sehingga untuk sementara ini, OK lah. (Dicatat: opsi (a) @Area dipakai sementara, atas keberatan pemilik; aturan harus menyebutnya sementara dan tidak menjadikannya penanda Skeleto.) (owner, 2026-12-04)
- Q2 [answered] docs/AREAS.md today also holds owner decisions that span several files (DEV-5). With the document gone, where do those go? Options: (a) in the area file of the area they concern, and a decision touching several areas is written once in one area file and cited elsewhere by its id '(:<id>)' (UTG-9); (b) keep a small root document only for cross-area decisions. Recommended: (a), it meets 'zero separate documents'.
  → setuju (opsi a: ditulis sekali di berkas area yang paling berkaitan sebagai // Decision <id>, tempat lain merujuk (:<id>); tidak ada dokumen terpisah) (owner, 2026-12-04)
- Q3 [answered] Which mistakes does check report, and as error or warning? Recommended errors: a folder under src/usecase/ without a file named like the folder; an area file whose class is missing or not exactly Core, Supporting or Generic. Recommended warning: a use case file directly in src/usecase/ (not inside an area folder), because KOM-8 already asks for src/usecase/<area>/. Confirm, or say which should be errors or left alone.
  → setuju (error: folder area tanpa berkas area, klasifikasi hilang atau bukan tepat Core/Supporting/Generic; peringatan: use case langsung di src/usecase/) (owner, 2026-12-04)
- Q4 [answered] explorer/example (the library example the modeler copies from) keeps its use cases flat in usecase/ without area folders. Options: (a) move them into area folders (e.g. loan, fine, reservation) with an area file each, and update the explorer tests that cite the old paths; (b) leave the library flat and test area files on a small new fixture only. Recommended: (a), so the example the modeler copies shows the rule and the viewer demo shows areas, including one area without use cases.
  → setuju dengan saranmu (opsi a: contoh perpustakaan dipindah ke folder area dengan berkas area masing-masing, termasuk satu area tanpa use case; kutipan dokumen diperbarui di tiket yang sama) (owner, 2026-12-04)
- Q5 [answered] How is the area shown in the viewer? Recommended: a new top-bar page 'Areas' listing each area with its class, reason, decisions and its use cases (an area without use cases shows 'no use cases, assumed to exist'), plus the area's class shown on each use case page. Alternative: only a column on existing pages.
  → setuju (halaman Areas baru di bilah atas: klasifikasi, alasan, keputusan, use case; area tanpa use case tampil 'belum ada use case, dianggap sudah ada'; klasifikasi area juga di halaman use case) (owner, 2026-12-04)

## Assumptions
- A1 [unseen] The decision goes in a new section appended at the end of TEMUAN.md, numbered with the next free number when the ticket merges (renumbered on rebase if a sibling landed first).
  Why: TEMUAN.md sections are numbered in order (last is 23) and several tickets of this batch append one; the merge queue settles order
  If wrong: Renumber the section
- A2 [unseen] The area name is the folder name under src/usecase/ and the area file is src/usecase/<area>/<area>.ts; a comment-only area file is a valid module for Skeleto (no components, nothing to bind).
  Why: The ticket fixes the name; KOM-8 fixes src/usecase/<area>/; Skeleto ignores files without components
  If wrong: Rename the files
- A3 [unseen] If the library example moves into area folders, every docs/ excerpt that cites explorer/example/usecase/<file>.ts (e.g. utang-teknis.md UTG-1 cites approve_loan.ts) and agents/modeler.md are updated to the new paths in the same ticket.
  Why: test/readme.test.ts requires excerpts to match a real file at the cited path
  If wrong: Revert the move

## Decisions
- Lane standard: explorer reads a new file kind and gains a check and a viewer page; rules and agent text change too
- Not solo, no blocker: runs beside 261204091903, 261204091904 and 261204091908; shared files (komponen.md table, README example, TEMUAN, skill, modeler) are settled by the merge queue
- Explorer paths in this ticket's text (explorer/...) mean packages/explorer/... once 261204104801 has landed; this ticket waits for it
- 2026-12-04 moved to todo: Owner approved wave 1 (2026-12-04)
- 2026-12-04 the owner changed what this ticket asks for: Pemilik menyetujui kalimat DEV-5 dan usulan tambahan: 'setuju semua' (visi aplikasi di berkas area Core utama, alternatif yang ditolak di dalam // Decision). DEV-22 yang sudah masuk main masih menyebut docs/AREAS.md dan harus diselaraskan.

## Manual checks
- M1 [ok] (item 1) 1. Open docs/proses/tahap-depan.md, rule DEV-5 ('Tulis klasifikasi area di berkas area, di kode').
  2. Read the name, place, comment content and the area-without-use-cases sentences.
  3. Note that @Area is written as temporary (Q1). You should be able to approve or reword the sentences.
  Checked by owner, 2026-12-04

## Handoff
Area classification lives in code: src/usecase/<area>/<area>.ts, comments only, first JSDoc block with title, reason and a temporary @Area {"class": ...} marker (explorer reads it; not a core marker); decisions as // Decision there. App vision goes in the main Core area file, rejected alternatives inside the matching // Decision. Explorer: src/area.ts, check/area.ts (errors: folder without area file, class missing or not Core/Supporting/Generic; warning: loose use case), view/area.ts (Areas page). Library example moved into area folders. No rule names docs/AREAS.md any more (DEV-22 included). Must not break: area folder name equals area file name; usecase/ at the root of the folder explorer reads.

## Review
- 2026-12-04 standard, round 1, at f621900: passed.
  1: (owner) not blocking; M1 gives cold-start steps (open tahap-depan.md DEV-5, read name/place/content/no-use-case sentences, see @Area marked temporary) ending in approve or reword.
  2: grep AREAS (excl. .kerjaan2) finds only history lines (docs/README.md, TEMUAN) and a test asserting absence; DEV-5/6/20, pengembangan.md, REVIEW_CHECKLIST, komponen.md point at the area file; readme.test.ts passes.
  3: modeler.md part B and discovery SKILL.md hand over area files with // Recommendation; agent-modeler + skill-discovery tests pass. Agent behaviour judged by reading only.
  4: build on the example: areas.html lists fine/reservation (Supporting), loan (Core, decision 5BATGJ), identity (Generic, 'No use cases yet, assumed to exist.') with reasons and use cases; sequence.html names the area on 16 use cases.
  5: check on a mutated example copy: missing area file, class 'generic', '@Area Supporting' (non-object) are errors; loose use case is a warning only; clean example 0 errors. area.test.ts 10/10 pass.
  6: TEMUAN.md section 25 records the decision, @Area as temporary over the owner's objection, and cross-area decisions; skills/skeleto/SKILL.md names the area file.
  note: areas are found only when explorer is pointed at the folder whose root holds usecase/; on the repo root it silently finds none. In the handoff, not in docs.
  note: pengembangan.md sends app vision and rejected alternatives into area files, a poor fit for content of no single area; for the owner in M1.
  note: area.test.ts cross-area decision test only asserts no errors; criterion proven by the example build.
- 2026-12-04 standard, round 1, at 032cb5a: passed.
  1: (owner) M1 checked by owner 2026-12-04; steps run from a cold start and end in approve or reword.
  2: grep AREAS over the worktree finds only history lines (docs/README.md, TEMUAN) and a test asserting absence; readme.test.ts passes (57/57 with modeler and discovery tests).
  3: modeler.md part B and discovery SKILL.md hand over area files with // Recommendation; agent-modeler and skill-discovery tests pass. Agent behaviour judged by reading only.
  4: build on the merged example: areas.html shows all four areas with class and reason, decision 5BATGJ, and 'No use cases yet, assumed to exist.' for identity.
  5: area.test.ts 10/10 pass; round-1 mutated-copy run showed each error and the loose-use-case warning; merged example checks 0 errors.
  6: TEMUAN.md section 27 records the decision, @Area as temporary, owner approval of DEV-5; skills/skeleto/SKILL.md names the area file.
  7: tahap-depan.md DEV-5 line 101, pengembangan.md DEV-20 line 137 and modeler.md line 75 say vision goes in the main Core area file and rejected alternatives in the matching // Decision.
  8: DEV-22 (pengembangan.md 147) now reads the class from the area file; main has no commits past the merge, and git grep AREAS on main's 21 rule hits are all replaced on the branch.
  note: areas are found only when explorer reads the folder whose root holds usecase/; on the repo root it silently finds none.
- 2026-12-04 conflict resolution, at 5162990: passed.
  Main brought GW-18 (gateway.md excerpt of approve_loan.ts, modeler notification line, TEMUAN 27), the express package and controller TEMUAN 28. Diff vs main parent 98f725d adds only this ticket's work: TEMUAN renumbered to 29 intact, modeler keeps both lines, GW-18 excerpt path moved to usecase/loan/. Nothing dropped.
