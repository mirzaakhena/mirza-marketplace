---
type: feature
priority: high
lane: strict
labels: []
blocked_by: [261202155703]
related: [261202155703]
touches: [src/, test/, CLAUDE.md, README.md]
created: 2026-12-02 16:18
---

## Background

Pemilik menetapkan (2026-12-02) bahwa `ActionHandler` adalah building block paling penting di Skeleto ("core of the core"): setiap use case dan setiap gateway WAJIB memakainya, bentuk buatan sendiri dilarang keras, dan Skeleto sendiri harus menolaknya saat startup, bukan hanya `check` di explorer. Sekarang inti hanya membaca nama tipe kembalian dan tidak tahu apakah tipe itu `ActionHandler<...>` atau bentuk lain. Pemilik menyetujui batas sempit (2026-12-02): inti boleh membaca satu hal tambahan, yaitu deklarasi alias dari tipe kembalian, hanya untuk memeriksa bahwa ia berbentuk `ActionHandler<...>`, dan tidak lebih (tetap tidak membaca isi Request atau Response, field, atau decorator di field). Ini mengubah prinsip `CLAUDE.md` bagian 2 ("hanya membaca nama, tidak pernah membuka definisi tipe") dengan satu pengecualian sempit, dan menambah satu kesalahan startup di 4.2. Lane strict karena ini inti dan kontrak perilaku yang dipercaya setiap pemakai; tidak ada kompatibilitas mundur untuk bentuk lama (keputusan pemilik: fitur yang dibuang hilang sepenuhnya).

## Request

Tambahkan di inti pemeriksaan: untuk setiap fungsi `@UseCase` dan `@Gateway`, tipe kembaliannya (yang namanya menjadi nama komponen) harus berupa alias yang dideklarasikan sebagai `ActionHandler<Request, Response>` (dengan dua argumen tipe); selain itu adalah kesalahan startup yang menyebut fungsinya, nama tipe kembaliannya, dan apa deklarasinya. Alias yang dideklarasikan di berkas lain ditelusuri lewat impornya. Kesalahan dikumpulkan dan dilaporkan sekaligus bersama kesalahan lain, sebelum berkas aplikasi mana pun diimpor. `@Config` dan `@Wrapper` tidak terpengaruh. Perbarui `CLAUDE.md`, README, dan semua fixture tes inti ke bentuk yang benar.

## Done when

- [x] Fungsi `@UseCase` atau `@Gateway` yang tipe kembaliannya bukan alias `ActionHandler<A, B>` menghentikan startup dengan satu `Error` bersama kesalahan lain, sebelum berkas aplikasi diimpor; pesannya menyebut fungsi, nama tipe kembalian, dan bentuk deklarasinya (mis. fungsi biasa, objek dengan banyak metode, atau alias lain); alias yang diimpor dari berkas lain ditelusuri, dan alias yang tidak bisa ditemukan juga dilaporkan.
- [x] Inti tetap tidak membaca isi Request atau Response, field, atau decorator di field; hanya deklarasi alias dari tipe kembalian yang dibuka, dan satu-satunya yang diperiksa adalah bahwa ia `ActionHandler` dengan dua argumen; tes membuktikan batas ini (mis. isi tipe yang aneh tidak memengaruhi hasil).
- [x] Ada tes untuk setiap bentuk yang ditolak (fungsi biasa, objek berbanyak metode, tipe inline, anotasi langsung `ActionHandler<A, B>` tanpa alias bernama, alias ke tipe lain, alias yang tidak ditemukan), untuk bentuk yang diterima (alias lokal, alias impor), dan tes bahwa kesalahan ini dilaporkan sebelum berkas diimpor dan bersama kesalahan lain; seluruh fixture tes inti dan contoh di README memakai `ActionHandler`.
- [x] `CLAUDE.md` memuat kesalahan baru di 4.2 dengan tesnya, dan prinsip bagian 2 ditulis ulang dengan pengecualian sempit itu secara jelas; jumlah baris `src/` dicatat (patokan sekitar 400 hanyalah pengingat); README mendokumentasikan aturan dan pesan kesalahannya; `npm run typecheck`, `npm test`, dan `npm run build` lulus.
- [x] (owner) Pemilik membaca kata-kata pengecualian di `CLAUDE.md` bagian 2 dan 4.2 dan menyetujuinya.

## Out of scope

Pemeriksaan di `check` explorer (tiket 261202155703); mengubah perilaku `@Config` dan `@Wrapper`; memeriksa isi atau kemurnian Request dan Response (aturan kontrak murni di `check`).

<!-- k2:record — written by k2 only; do not edit by hand -->

## Decisions
- Owner decision (2026-12-02): Skeleto itself must refuse, at startup, any use case or gateway that does not use ActionHandler; the core may read one extra thing, the declaration of the return type alias, only to check it is ActionHandler<...>, and nothing more.
- Stays behind 155703 (blocked_by kept): the core refusal copies the form the numbered rule defines; lane strict, owner line on CLAUDE.md wording
- Red-proof: the action check as a whole, its kind restriction (Config, Wrapper, UseCase-only), the Promise else-branch, inline form, direct ActionHandler, generic reference, local not-found, import not found, package import, import without the type, interface/class, non-reference target, alias of another name, argument count (any, at least one), index.ts fallback, import alias name, relative-only rule; all red
- Alias resolution lives in src/scanner.ts (actionProblem), follows only relative imports to a .ts file (x.js -> x.ts, or index.ts) and one layer; an alias of an alias, a qualified ActionHandler and a type with arguments are refused, as ACT-4 in the explorer does

## Manual checks
- M1 [ok] (item 5) 1. Open CLAUDE.md section 2, the bullet 'Tidak membaca isi tipe'.
  2. Open section 4.2, the new bullet about @UseCase and @Gateway return types.
  3. Confirm the wording of the narrow exception and the list of refused forms is what you approve.
  Checked by owner, 2026-12-02

## Handoff
Skeleto core now refuses, at startup and in the one collected Error, any @UseCase or @Gateway whose return type is not a named alias declared exactly ActionHandler<Request, Response>. Implemented in src/scanner.ts (actionProblem, findType): opens only the alias top, follows relative imports (x.js to x.ts, index.ts), never reads Request/Response. All core test fixtures converted (component() helper in test/skeleto.test.ts adds the alias). Must not break: Config and Wrapper stay unchecked; component name stays the written text (an imported alias renamed with 'as' is named by the local name). src/ is 553 lines.

## Review
- 2026-12-02 strict, round 1, at f9c7bae: passed.
  1: fixture with 5 bad forms plus a missing dependency gave ONE Error listing all, naming function, return type and declaration; module-level throw file not imported (flag undefined); package import and alias of alias refused with clear text
  2: code opens only alias top; mutation reading Request file turned boundary tests (odd contents, unreadable request.ts) red
  3: mutations in a copy (remove check, accept function type, accept direct ActionHandler, accept alias of alias, drop two-arg rule) all red (47, 4, 2, 4, 7 failures); none stayed green
  4: CLAUDE.md 2 and 4.2, README and docs/teknis/action.md updated; typecheck/test/build passed via k2 test on this content (not rerun per brief); src is 553 lines, reminder only
  5: (owner) Manual checks M1 is followable; owner approves the wording. Config returning a plain type unaffected (verified in fixture)
  note: qualified skeleto.ActionHandler written directly is reported as 'a generic type, not a named alias', a slightly misleading wording; refused though, matches ACT-4. My bare mutation runs were not via k2 test (copy only)
