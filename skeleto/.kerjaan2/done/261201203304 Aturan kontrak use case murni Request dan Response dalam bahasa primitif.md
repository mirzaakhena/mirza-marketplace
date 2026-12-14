---
type: task
priority: medium
lane: standard
labels: []
blocked_by: [261201211201, 261201211206]
related: []
touches: [explorer/, docs/, REVIEW_CHECKLIST.md, test/readme.test.ts]
created: 2026-12-01 20:33
---

## Background

Keputusan pemilik (2026-12-01 dan 2026-12-02): backend dan frontend berbagi kontrak use case, yaitu bentuk Request dan Response; kontrak itu harus murni, ditulis dalam bahasa primitif dan tidak pernah membawa entity atau gateway, supaya mudah dikenali dan dipahami kedua belah pihak, apa pun bahasanya (TypeScript, Flutter, dan lainnya). Belum ada yang menjaganya. Tiket ini awalnya juga meminta menemukan kode frontend tanpa konfigurasi dan memeriksa `import type`; itu dibatalkan dan ditunda (khusus TypeScript, dan prototipe bebas bahasa), sehingga yang dikerjakan hanya aturan kontrak murni yang bisa diperiksa dari berkas use case saja. Pemilik menyetujui himpunan yang sah (2026-12-02): sah teks, angka, boolean, daftar, objek sederhana bersarang dari yang sah, dan nilai bernama berupa gabungan teks tertentu; tidak sah entity, gateway, objek bawaan seperti `Date`, `Map`, dan `Set`, kelas apa pun, dan fungsi. Tanggal ditulis sebagai teks berformat ISO. Contoh perpustakaan memakai `Date` di sedikitnya tujuh tipe Request dan Response (mis. `now: Date`, `dueAt: Date`).

## Request

Buat pemeriksaan `check` untuk kontrak murni: tipe Request dan Response sebuah use case hanya memakai bentuk yang sah di atas; yang menarik entity, gateway, `Date`, `Map`, `Set`, kelas, atau fungsi dilaporkan sebagai error dengan menyebut use case, tipe, dan baris. Ubah contoh perpustakaan agar mematuhinya (tanggal menjadi teks ISO, dan use case yang memakainya mengubah teks itu di dalamnya), dan tuliskan aturannya.

## Done when

- [x] `check` melaporkan sebagai error setiap tipe Request atau Response yang memuat entity, gateway, `Date`, `Map`, `Set`, kelas, atau fungsi, dengan menyebut use case, tipe yang dilanggar, berkas, dan barisnya; himpunan yang sah (teks, angka, boolean, daftar, objek sederhana bersarang, nilai bernama berupa gabungan teks tertentu) tidak dilaporkan.
- [x] Contoh perpustakaan dipatuhi: semua `Date` di Request dan Response menjadi teks berformat ISO, use case yang memakainya mengubah teks itu menjadi tanggal di dalamnya, `example.expected.json` dibangkitkan ulang, kutipan di dokumen tetap cocok, dan `check` pada contoh tetap nol error.
- [x] Ada tes untuk tiap pelanggaran (entity, gateway, `Date`, `Map`, `Set`, kelas, fungsi) pada contoh yang sengaja dirusak, dan tes bahwa bentuk yang sah lolos.
- [x] Aturan tertulis di `docs/` dan `REVIEW_CHECKLIST.md` dengan tingkat Mesin dan menunjuk temuan `check`, dalam kata-kata mandiri (kenapa kontrak harus murni, apa yang sah, bagaimana menulis tanggal), tanpa menyebut `import type` atau TypeScript sebagai syarat; tes `readme` dan nomor aturan mengikuti.
- [x] `npm run typecheck`, `npm test`, dan `npm run build` lulus di akar.

## Out of scope

Menemukan kode frontend dan memeriksa impor frontend (ditunda); pembangkit kontrak atau spesifikasi API untuk bahasa lain.

<!-- k2:record — written by k2 only; do not edit by hand -->

## Questions
- Q1 [answered] How is the frontend found without configuration? Options: (a) every .ts/.tsx file under the nearest package.json root, outside the scanned directory, that imports a use case file; (b) one allowed configuration key. Recommended: (a); the half that needs no frontend (Request/Response types must not pull in entity or gateway) is checked on the use case files alone.
  → Narrowed (owner, 2026-12-02): only the pure-contract rule is built; finding the frontend without configuration is dropped (deferred). In the owner's words: 'kontrak murni. Idealnya semua payload harus dalam bahasa primitive bukan membawa entity sehingga bisa mudah dikenali dan dipahami oleh kedua belah pihak, backend dan frontend.' So Request and Response payloads are expressed in primitive terms and never carry an entity (or a gateway). What exactly counts as primitive (for example Date) is being settled with the owner. (owner, 2026-12-02)

## Decisions
- Allowed set approved (owner, 2026-12-02): text, number, boolean, lists, nested plain objects of allowed values, and named value types (unions of certain strings); not allowed: entity, gateway, Date, Map, Set, any class, function. Dates are written as ISO text.

## Handoff
Added UC-21 (pure contract): explorer reads <UseCase>Request/<UseCase>Response aliases next to each use case into a Shape tree (src/contract.ts, App.contracts) and src/check/contract.ts reports entity, gateway, Date/Map/Set/other built-ins, class, function, undeclared names, with use case, type.field path, file and line. Library example now uses ISO strings in payloads; use cases convert inside (line numbers in golden and build.test.ts shifted by one). Must not break: only plain, named values (state/value types) and declared plain aliases pass; contract.ts is a ts-morph reader module (listed in read.test.ts).

## Review
- 2026-12-02 standard, round 1, at df3b0e3: passed.
  1: ran explorer/test/check_contract.test.ts (all pass, 25 with build.test): each of entity, gateway, Date, Map, Set, class, function, method gives one error with use case, type.field path, line; plain set passes; read src/check/contract.ts, file is reported
  2: no Date left in any Request/Response under explorer/example/usecase (grep; remaining Date are entity internals and gateway); use cases convert via new Date/toISOString; ran 'tsx explorer/src/cli.ts check explorer/example': 0 error(s); build.test (golden) passes
  3: tests cover the seven violations, method, Request, nesting paths, multiple violations, and the plain set; assertions check message prefixes so they can fail
  4: UC-21 in docs/konsep/use-case.md and REVIEW_CHECKLIST.md (Wajib, Mesin: explorer check, ticket cited), no import type or TypeScript mention as requirement; readme.test numbering lists updated; full suite passed per k2 test record
  5: k2 recorded pass of typecheck, test, build on this content; not rerun
  note: gap on non-conforming names (use case with payload types not named <UseCase>Request/Response is unchecked): acceptable for this ticket since the naming is the documented convention (komponen.md) and UC-21 text states the names, but a silent escape; follow-up written

## Follow-ups
- F1 [open] UC-21 pure-contract check (explorer/src/contract.ts readContracts) only finds payload types named exactly <UseCase>Request and <UseCase>Response in the use case file. A use case whose payload types are named otherwise, or declared in another file, or written inline in the returned handler type, is silently not checked, so a Date or entity can pass. Decide: either make the naming a Mesin-checked rule (error when the use case lacks them) or read the payload from the use case's declared handler type (the return type of implX) instead of by name; add tests for the renamed case.
