---
type: task
priority: high
lane: standard
labels: []
blocked_by: [261202155701]
related: [261201203304]
touches: [explorer/, docs/]
created: 2026-12-02 15:57
---

## Background

Lanjutan dari pembenahan use case pada contoh perpustakaan: gateway di `explorer/example/gateway` juga melanggar aturan `ActionHandler`. Contoh menulis tiap gateway sebagai objek dengan banyak metode (`LoanGateway = { findBook, findLoan, loansOfBook, saveLoan, returnedLateLoans }`), padahal menurut `docs/teknis/action.md` dan `docs/konsep/gateway.md` kontrak gateway adalah alias `ActionHandler<Input, Output>` dan satu komponen `@Gateway` mengembalikan satu handler (contoh di dokumen: `LockWarehouses = ActionHandler<string[], Warehouse[]>`, `Now = ActionHandler<void, Date>`). Pemilik menegaskan (2026-12-02) bahwa bentuk buatan sendiri dilarang keras.

## Request

Pecah setiap gateway objek di contoh menjadi fungsi-fungsi gateway, masing-masing satu komponen `@Gateway` dengan kontrak `ActionHandler<Input, Output>`, dan ubah use case agar bergantung pada fungsi-fungsi itu sebagai dependency terpisah sesuai `docs/konsep/gateway.md`. Sesuaikan pembaca, tampilan, tes, dan hasil emas.

## Done when

- [x] Setiap gateway di `explorer/example/gateway` adalah satu komponen `@Gateway {"system": ...}` per fungsi dengan kontrak `ActionHandler<Input, Output>` dan fungsi `impl<Nama>` yang mengembalikan handler `async (ctx, input) => output`; tidak ada gateway berbentuk objek dengan banyak metode.
- [x] Use case menerima fungsi-fungsi gateway itu sebagai dependency terpisah dan memanggil setiap gateway dengan `ctx` sebagai argumen pertama (`(ctx, input)`), meneruskan `ctx` tanpa pernah membacanya (UC-11); ini melanjutkan bagian yang belum terpenuhi di tiket 261202155701; aturan dependency (use case hanya bergantung pada gateway) tetap terpenuhi.
- [x] Pembaca explorer (termasuk `Gateway.mentions` untuk matriks dampak), tampilan, pembantu tes (gateway di memori), dan `check` menyesuaikan diri dan tetap bekerja; `check` pada contoh nol error, hasil emas dibangkitkan ulang, kutipan di dokumen tetap cocok, dan seluruh tes lulus.
- [x] Diagram sequence menggambar gateway sebagai satu kolom per sistem luar (nilai `system` pada penanda `@Gateway`), dengan pesan diberi nama fungsi gateway (judul dari baris pertama JSDoc); pengelompokan gateway ke kolom ditentukan di satu tempat saja di kode tampilan, supaya bisa diganti menjadi satu kolom per fungsi tanpa mengubah pembaca; ada tes untuk pengelompokan itu.
- [x] Tidak ada dependensi baru pada paket explorer, dan contoh tetap tidak dijalankan.

## Out of scope

Aturan bernomor dan pemeriksaannya (tiket terpisah); `skeleto-lab`.

<!-- k2:record — written by k2 only; do not edit by hand -->

## Decisions
- Sequence display (owner, 2026-12-02): option A, one column per outside system (the system value of the @Gateway marker), messages named after the gateway function. The grouping must live in one place so switching to one column per gateway function (option B) stays easy later.
- Added a @Config LibraryStore for the in-memory gateways so they share state while each gateway stays a single handler depending only on Config (rule: gateway depends on Config only).

## Handoff
Example gateways are now 11 single-function @Gateway components (ActionHandler contracts in example/gateway/*.ts, impls in gateway/memory/*.ts) sharing one @Config LibraryStore. All use cases take them as separate params and call f(ctx, input). Explorer reader: gateway calls are identifier calls on parameters; contract mentions come from ActionHandler type arguments (type names only). Sequence: columnOf in view/sequence.ts is the one grouping place (one column per system; switch to per-function there). Impact matrix is now more precise (only the gateways a use case takes count). Tests use test/memory_library.ts.

## Review
- 2026-12-02 standard, round 1, at 9e3defd: passed.
  1: 11 @Gateway functions in example/gateway/memory, each with system and an ActionHandler type in gateway/*.ts; grep for old *Gateway object types finds none; explorer check: 0 errors
  2: grep shows every await call in example/usecase is f(ctx, ...) and ctx is never read; gateways only depend on @Config LibraryStore, use cases only on gateways, so the dependency rules hold; check 0 errors
  3: explorer npm test 124/124 pass via k2 test; reader (read.ts, flow.ts), contractMentions on ActionHandler type arguments, impact.ts, memory_library helper and golden regenerated
  4: columnOf in view/sequence.ts is the sole grouping place, with a test (build.test.ts) for shared database column, email column, no-system and unknown cases; messages named by gateway title
  5: package.json unchanged; example is only read, never run
  note: the worker said 15 use cases but there are 16 and the file list is identical to main, so none was lost; remaining TypeLiteral use in read.ts and contract.ts is for entity fields and request/response contracts, not gateways
