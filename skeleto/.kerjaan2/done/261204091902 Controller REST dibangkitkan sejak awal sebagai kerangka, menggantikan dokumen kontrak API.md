---
type: feature
priority: high
lane: standard
labels: []
blocked_by: [261204104801]
related: [261204091901, 261204091908, 261204092301]
touches: [packages/express, package.json, package-lock.json, docs/konsep/controller.md, docs/README.md, REVIEW_CHECKLIST.md, skills/skeleto/SKILL.md, skills/skeleto/scripts/install.sh, test/plugin.test.ts, TEMUAN.md]
created: 2026-12-04 09:19
---

## Background

Keputusan pemilik (2026-12-04), disampaikan lewat sesi "Desain aplikasi flash sale" atas nama pemilik. Pemilik menguji proses "dari kode frontend saja, agent membangun backend dengan aturan Skeleto" dengan Nukitu sebagai studi kasus: agent modeler sudah menghasilkan kerangka 32 entity dan 135 use case (semua Planned). Tujuan pemilik: pengembangan yang mudah, cepat, dan nyaman, dengan nol dokumen terpisah; dokumentasi menyatu dengan kode. Semua keputusan ini juga harus diketahui skill `skeleto` (dan skill tahap depan bila menyangkut tahap itu).

Sekarang agent modeler menyerahkan draf kontrak API sebagai dokumen teks (DEV-17), dan kontrak API dianggap artefak di luar Skeleto. Pemilik memutuskan:
- Seperti entity dan use case, controller wajib dibangkitkan di awal sebagai kerangka (implementasi boleh masih kosong) dan sudah memanggil use case-nya. Modeler menulis kerangka controller sebagai pengganti dokumen kontrak API.
- Semua controller dianggap REST. Controller berupa pendengar event (consumer) mungkin ada nanti.
- Untuk sementara Express.js. OpenAPI dilewati dulu.
- Controller Express adalah paket tambahan di dalam repo skeleto, bukan bagian inti Skeleto: inti tetap tidak tahu HTTP (CLAUDE.md bagian 2).
- Pertanyaan terbuka yang sekarang ada di dokumen kontrak API Nukitu (kode status dan bentuk error, autentikasi dan kepemilikan, idempotensi aksi uang, unggah berkas, paging, kalimat layar) menjadi TechDebt atau Decision di kode controller supaya masuk antrean (Queue) viewer.
Catatan: generator kode pernah dibatalkan (tiket 261118104605) karena kerangka ditulis LLM; di sini yang menulis kerangka tetap agent modeler, paket tambahan hanya menyediakan cara controller Express memanggil use case.

## Request

Controller REST ditulis sebagai kerangka sejak awal oleh agent modeler, memanggil use case-nya, di atas paket Express tambahan di repo skeleto yang terpisah dari inti; dokumen kontrak API tidak diserahkan lagi; pertanyaan terbuka tentang batas HTTP menjadi penanda utang atau keputusan di controller.

## Done when

- [x] (owner) Kalimat aturan baru tentang controller (letak, nama, hubungannya dengan use case) di docs/konsep/controller.md disetujui pemilik.
- [x] Ada paket controller Express di repo skeleto, terpisah dari inti; inti tetap tanpa pengetahuan HTTP dan tetap hanya bergantung pada ts-morph.
- [x] Sebuah controller kerangka di contoh aplikasi memanggil use case-nya dan menyala di bawah Skeleto, dengan tes.
- [x] Keputusan tercatat di TEMUAN.md; skill `skeleto` mengetahuinya.
- [x] Typecheck, tes, dan build lulus.

## Out of scope

Modeler dan skill tahap depan menulis kerangka controller dan perubahan DEV-17 (dipisah ke 261204092301); OpenAPI; controller pendengar event (consumer); kerangka kerja HTTP selain Express.

<!-- k2:record — written by k2 only; do not edit by hand -->

## Questions
- Q1 [answered] Where and under what name does the Express package live? Recommended: a new npm workspace folder 'express/' in this repo, package 'skeleto-express', private like skeleto-explorer, depending on express 5 (its own dependency, never the root package's), with its typecheck, tests and build wired into the root npm scripts and packed by skills/skeleto/scripts/install.sh like the explorer. Core src/ stays untouched.
  → ok saya setuju packages. (Explorer dan express dimasukkan dalam satu folder akar packages/: packages/explorer dan packages/express, paket skeleto-express; explorer dipindah lebih dulu lewat tiket tersendiri sebelum gelombang pertama.) (owner, 2026-12-04)
- Q2 [answered] What does the package provide? Recommended: one function that turns a use case into an Express handler, given how to build the context and the Request from the HTTP request; it answers the Response as JSON with 200, and translates BusinessError kinds to status codes validation 400, not_found 404, conflict 409, tech_debt 501, anything else 500 (CTL-3: the controller translates). Confirm the mapping or give yours; the rest of the error body shape stays an open question the controllers carry as TechDebt (261204092301).
  → setuju (validation 400, not_found 404, conflict 409, tech_debt 501, selain itu 500; bawaan yang bisa ditimpa per route; bentuk isi error tetap pertanyaan terbuka sebagai tanda utang di controller) (owner, 2026-12-04)
- Q3 [answered] Controller file location and name (docs/konsep/controller.md marks this as an undecided proposal). Recommended: 'src/controller/<area>/<use case snake>.ts', one route per use case, exporting a plain function (no Skeleto marker, not a component) that mounts the route on an Express router given the use case taken from the container once at startup (CTL-5); main.ts mounts them all. Alternative: outside src/ (e.g. 'controller/'), which keeps them out of the Skeleto scan but also out of the explorer Queue.
  → menurut saya begini: src/controller/<area>.ts, semua use case dicampur dalam satu berkas controller berdasarkan area, karena sepertinya kode controller tidak terlalu banyak. (Satu berkas per area berisi satu fungsi biasa tanpa penanda Skeleto yang memasang semua route area itu; main.ts memasang semuanya. Explorer mendaftar controller ditunda: tiket backlog terpisah.) (owner, 2026-12-04)
- Q4 [answered] HTTP method and path of a skeleton route ('all controllers are REST'). Recommended: query use cases GET, commands POST, path '/<area>/<use case kebab>' (e.g. POST /contract/contract-accept) unless the prototype already calls a path, which then wins. Alternative: resource-style paths (e.g. POST /contracts/:id/accept) chosen per use case by the modeler.
  → setuju (GET untuk query, POST untuk command menurut @Transaction; path /<area>/<use case kebab>; path yang sudah dipanggil prototipe yang dipakai; hanya bawaan kerangka) (owner, 2026-12-04)
- Q5 [answered] Which example app holds the runnable skeleton controller with a test? Options: (a) a small example inside the package folder (express/example/), started under Skeleto and called over HTTP on an ephemeral port in its test; (b) the README example (src/usecase/stock/...), which would put Express into the core README; (c) explorer/example (the library), which is read by explorer but not started as an app today. Recommended: (a), keeps the core README HTTP-free (CLAUDE.md section 2); 261204092301 then adds a skeleton to explorer/example for the modeler to copy.
  → ya setuju (opsi a: contoh kecil di dalam folder paket Express, packages/express/example/, dinyalakan Skeleto dan dites lewat HTTP; README inti tetap bebas HTTP) (owner, 2026-12-04)

## Assumptions
- A1 [unseen] The decision goes in a new section appended at the end of TEMUAN.md, numbered with the next free number when the ticket merges (renumbered on rebase if a sibling landed first).
  Why: TEMUAN.md sections are numbered in order (last is 23) and several tickets of this batch append one; the merge queue settles order
  If wrong: Renumber the section
- A2 [unseen] TEMUAN section number 27 and the install.sh packing of skeleto-express
  Why: next free number; Q1 asked for packing like the explorer
  If wrong: renumber the section; drop the express pack lines in install.sh

## Decisions
- Lane standard: new workspace package with an outside dependency (express); core must stay ts-morph-only
- No blocker: new package beside core; may run beside the first wave
- Explorer paths in this ticket's text (explorer/...) mean packages/explorer/... once 261204104801 has landed; this ticket waits for it
- 2026-12-04 moved to todo: Owner approved wave 1 (2026-12-04)

## Manual checks
- M1 [ok] (item 1) 1. Open docs/konsep/controller.md, section 'Nama dan berkas'.
  2. Read the table of rules for location (src/controller/<area>.ts), shape, route, package.
  3. You should see them match your answers to Q3 and Q4, and no code block.
  Checked by owner, 2026-12-04

## Handoff
Added packages/express (skeleto-express, private, own express 5 dependency, wired into root test/build/typecheck and install.sh). mount(router, route) calls a use case and answers JSON 200; statusOf maps error kind (validation 400, not_found 404, conflict 409, tech_debt 501, else 500, per-route override) reading only the kind field. Example app in packages/express/example is started under Skeleto and tested over HTTP. docs/konsep/controller.md now states controller location/route rules; TEMUAN 27. Must not break: core src/ has no HTTP and only ts-morph; docs/ must not name Express (readme test bans framework names).

## Review
- 2026-12-04 standard, round 1, at 3e51036: passed.
  1: (owner) not blocking; M1 steps checked: docs/konsep/controller.md has section 'Nama dan berkas' (line 33) with the location/shape/route/package table matching Q3/Q4 answers, no code block in it
  2: git diff main...HEAD -- src is empty; root package.json dependencies are only ts-morph; packages/express is workspace skeleto-express with its own express ^5 dependency; packed it via install.sh from an archive copy into a fresh app and the tarball loads there
  3: k2 test -- npm test -w skeleto-express: 6/6 pass (HTTP 200/400/404 on an ephemeral port after Skeleto.start, status map). Also ran the example main.ts in a fresh app against the installed packed packages: 200 {shelf:north,books:4}, 400, 404 as expected
  4: TEMUAN.md section 27 records the decision (location, route defaults, package, open questions as TechDebt/Decision); skills/skeleto/SKILL.md controller row names src/controller/<area>.ts and skeleto-express; skill docs/ is a symlink to the rewritten docs (by reading)
  5: recorded k2 test run on c06195b88e passed typecheck, test, build; not rerun per brief
  note: the skeleto-express tarball also ships a compiled copy of core under dist/src (rootDir ../.., same pattern as the explorer); unused at runtime since route.js imports 'skeleto'
  note: skeleto-express imports 'skeleto' without declaring it as a (peer) dependency; works because install.sh installs both
  note: the install test in test/skill.test.ts only checks install.sh text for skeleto-express; it never imports the installed package in the fresh app
- 2026-12-04 conflict resolution, at 377cf30: passed.
  Merge 377cf30 fixed only a TEMUAN.md conflict: main's section 27 (effect-gateway notifications) is kept byte-for-byte; this ticket's section is appended unchanged as 28 (A1). git diff 36530af HEAD shows the same 20 files and 1220 insertions as the reviewed change: nothing else added.
