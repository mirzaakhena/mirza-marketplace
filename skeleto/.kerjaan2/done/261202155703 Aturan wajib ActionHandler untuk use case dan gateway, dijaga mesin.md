---
type: task
priority: high
lane: standard
labels: []
blocked_by: []
related: [261201203304]
touches: [docs/, REVIEW_CHECKLIST.md, explorer/src/check, explorer/src/contract.ts, explorer/test, agents/modeler.md, skills/skeleto/SKILL.md, test/readme.test.ts]
created: 2026-12-02 15:57
---

## Background

`ActionHandler` adalah building block paling penting di Skeleto, dan pemilik menetapkan (2026-12-02) bahwa setiap use case dan gateway WAJIB memakainya dan bentuk buatan sendiri dilarang keras. Saat ini aturan itu hanya tersirat di `docs/teknis/action.md` (sebagai ciri bersama), tidak punya nomor atau baris di `REVIEW_CHECKLIST.md`, tidak disebut di skill `skeleto` atau agent `modeler`, dan tidak dijaga mesin (inti hanya membaca nama tipe kembalian; `check` tidak menyebut `ActionHandler`). Aturan kontrak murni (UC-21) juga hanya membaca tipe bernama `<UseCase>Request` dan `<UseCase>Response`, sehingga payload bernama lain lolos tanpa pesan. Contoh perpustakaan dibenahi lebih dulu oleh dua tiket sebelumnya, agar `check` tidak menolak contohnya sendiri.

## Request

Tuliskan aturan bernomor yang tegas dan tingkat Mesin: setiap fungsi `@UseCase` dan `@Gateway` mengembalikan tipe yang merupakan alias `ActionHandler<Request, Response>`, dan bentuk lain dilarang. Buat `check` melaporkan setiap pelanggaran sebagai error, dan jadikan aturan kontrak murni membaca dua isian `ActionHandler` itu sehingga tidak ada payload yang terlewat karena namanya. Cantumkan aturan itu di skill `skeleto` dan agent `modeler`.

## Done when

- [x] Aturan bernomor baru (Wajib, Mesin; nomor berikutnya yang bebas, nomor lama tidak dipakai ulang) tertulis di `docs/` dan `REVIEW_CHECKLIST.md`: fungsi `@UseCase` dan `@Gateway` mengembalikan tipe yang alias `ActionHandler<Request, Response>`, dan bentuk lain (fungsi biasa, objek dengan banyak metode, tipe inline, alias ke tipe lain) dilarang, dengan alasan dalam kata biasa. Kalimat serupa yang sudah ada (mis. "tipe kontraknya alias dari `ActionHandler`" di `docs/teknis/action.md`) digabungkan dan menunjuk aturan baru, tidak ditulis dua kali; tes `readme` dan penomoran mengikuti.
- [x] `check` melaporkan sebagai error setiap `@UseCase` dan `@Gateway` yang tipe kembaliannya bukan alias `ActionHandler<Request, Response>` dengan dua argumen, menyebut komponen, tipe yang dipakai, berkas, dan baris, di berkas pemeriksaan sendiri di `explorer/src/check/`; contoh perpustakaan (semua use case `ActionHandler` dengan `(ctx, request)`, sebelas gateway satu fungsi) lolos dengan nol error.
- [x] Aturan kontrak murni (UC-21) dan pembaca kontrak (`explorer/src/contract.ts`) membaca Request dan Response dari dua argumen `ActionHandler` pada deklarasi use case, bukan dari nama `<UseCase>Request` dan `<UseCase>Response`, sehingga payload bernama lain (mis. `FooInput`) tetap diperiksa; teks UC-21 (kalimat tentang nama tipe) disesuaikan; ada tes untuk use case dengan tipe bernama bebas yang melanggar dan yang lolos.
- [x] Ada tes untuk setiap pelanggaran (use case berbentuk fungsi biasa, gateway berbentuk objek dengan banyak metode, alias bukan `ActionHandler`, tipe inline) pada contoh yang sengaja dirusak; fixture tes `check` yang sudah ada yang memakai bentuk lama diubah ke `ActionHandler` supaya tidak gagal karena aturan baru.
- [x] Skill `skeleto` dan agent `modeler` menyebut aturan ini (pengingat dengan nomor aturan, tanpa menyalin isinya); `npm run typecheck`, `npm test`, dan `npm run build` lulus.

## Out of scope

Menegakkan aturan ini di inti Skeleto saat startup (perubahan inti butuh keputusan pemilik tersendiri); `skeleto-lab`.

<!-- k2:record — written by k2 only; do not edit by hand -->

## Decisions
- Owner decision (2026-12-02): the core Skeleto also refuses non-ActionHandler at startup (ticket 261202161801); this explorer 'check' rule stays as the second layer and as the machine-checked rule in docs.
- Blockers landed (155701, 155702). Done-when amended to landed shapes: gateways are single-function ActionHandler, contracts read from the two ActionHandler arguments in explorer/src/contract.ts, existing duplicate sentence in action.md merged; goes first in the queue

## Handoff
Added ACT-4 (Wajib, Mesin): every @UseCase and @Gateway returns a named alias of ActionHandler<Request, Response>. Docs in docs/teknis/action.md, REVIEW_CHECKLIST.md, docs/README.md; skill and modeler cite it. Explorer: new check/action.ts (reader sets returnProblem on UseCase and Gateway), contract reader now takes Request/Response from the two ActionHandler arguments instead of <UseCase>Request names. Old fixtures changed to ActionHandler aliases. Must not break: example library has 0 check errors; core src/ untouched (startup refusal is ticket 261202161801).

## Review
- 2026-12-02 standard, round 1, at a008623: passed.
  1: ACT-4 (next free; ACT-1 stays retired) in action.md, REVIEW_CHECKLIST.md, README.md; plain reasons; duplicate bullet now points to ACT-4; readme/modeler tests pass (51)
  2: copy with 7 broken actions: plain fn, multi-method object gw, alias of alias, inline fn gw, direct ActionHandler<A,B>, inline fn with Date all reported as ACT-4 errors (name, type, file, line); check exit 1; example library 0 errors, exit 0
  3: contract reader takes the two ActionHandler args; FooInput/FooOutput tests (violating and passing) pass; in my copy UC-21 caught Date in an ActionHandler<{at:Date},..> use case
  4: check_action.test.ts covers every form, 15 check tests pass; old fixtures moved to ActionHandler
  5: SKILL.md and modeler.md cite ACT-4; typecheck/test/build run per brief on same content; git diff main -- src is empty
  note on skipped contract: a use case breaking ACT-4 is skipped by the contract reader, so a Date inside an inline function type is not reported as UC-21 until ACT-4 is fixed; ACT-4 error still stops the run (exit 1), so nothing is hidden
  note: ACT-4 matches the name ActionHandler as text and aliases by name across files; a local type named ActionHandler or two same-name aliases are not distinguished
