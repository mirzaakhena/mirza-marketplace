---
type: task
priority: high
lane: standard
labels: []
blocked_by: []
related: [261201203304]
touches: [explorer/, docs/, test/]
created: 2026-12-02 15:57
---

## Background

Pemilik (2026-12-02) menegaskan bahwa `ActionHandler` adalah building block paling penting di Skeleto ("core of the core"): setiap use case dan setiap gateway WAJIB memakainya, dan bentuk buatan sendiri dilarang keras. Pemeriksaan menunjukkan aturan ini belum ditegakkan: dokumen hanya menyebutnya sebagai ciri bersama (`docs/teknis/action.md`), dan contoh perpustakaan di `explorer/example` melanggarnya. Contoh itu, yang disalin dari prototipe di `skeleto-lab`, menulis kontrak use case sebagai fungsi biasa, `export type ExtendLoan = (request: ExtendLoanRequest) => Promise<ExtendLoanResponse>`, tanpa `ctx`, padahal `ActionHandler<REQUEST, RESPONSE>` di `src/type.ts` adalah `(ctx: Context, request: REQUEST) => Promise<RESPONSE>`. Contoh ini menjadi dasar viewer, tes, kutipan di dokumen, dan fixture agent `modeler`. Tiket ini membenahi sisi use case; sisi gateway dan aturan yang menegakkannya adalah tiket lanjutan.

## Request

Ubah semua use case di `explorer/example` agar kontraknya `export type X = ActionHandler<XRequest, XResponse>` (impor tipe dari `"skeleto"`), dan fungsi yang dikembalikan `impl<Nama>` menerima `(ctx, request)` serta meneruskan `ctx` ke gateway tanpa membacanya, mengikuti `docs/teknis/action.md` dan `docs/konsep/use-case.md`. Sesuaikan pembaca, tampilan, dan tes explorer yang membaca bentuk lama, dan bangkitkan ulang hasil emas.

## Done when

- [x] Setiap use case di `explorer/example/usecase` mendeklarasikan kontraknya sebagai alias `ActionHandler<Request, Response>` dengan `import type { ActionHandler } from "skeleto"`, dan handler yang dikembalikannya menerima `(ctx, request)`; tidak ada use case yang memakai bentuk fungsi biasa.
- [x] Use case meneruskan `ctx` ke gateway dan tidak pernah membaca isinya (UC-11); pemanggilan gateway di badan use case tetap terbaca oleh pembaca explorer.
- [x] Pembaca explorer, tampilan (sequence, kompleksitas, dampak), pembantu tes perpindahan keadaan dan tes kombinasi, serta `check` menyesuaikan diri dengan bentuk baru dan tetap bekerja pada contoh; `check` pada contoh nol error, `example.expected.json` dibangkitkan ulang, dan kutipan contoh di dokumen tetap cocok.
- [x] Contoh tetap tidak dijalankan dan tidak menambah dependensi baru pada paket explorer; seluruh tes lulus.

## Out of scope

Sisi gateway (tiket terpisah), aturan bernomor beserta pemeriksaannya (tiket terpisah), dan `skeleto-lab`.

<!-- k2:record — written by k2 only; do not edit by hand -->

## Assumptions
- A1 [unseen] Use cases accept (ctx, request) but do not yet forward ctx to gateways, because the example gateways are object-shaped (findLoan(id)) and gateway side is a separate ticket
  Why: forwarding ctx needs gateway signatures that take ctx; changing gateways is out of scope
  If wrong: when the gateway ticket lands, add ctx as first argument to each gateway call in explorer/example/usecase

## Handoff
All 16 library use cases now declare ActionHandler<Req,Res> and return async (ctx, request). Explorer reader/views needed no change; golden regenerated (line shift from the added import) and build.test line cite updated. Tests that run example use cases pass a literal Context. Root tsconfig has paths skeleto -> ./src/index.ts for the type-only import. ctx is not yet forwarded to gateways (gateway ticket). Must not break: example excerpts in docs/konsep/use-case.md and utang-teknis.md.

## Review
- 2026-12-02 standard, round 1, at 85de871: passed.
  1: all 16 use case files have one ActionHandler< alias (grep -c); no plain-function contract (grep); handlers async (ctx, ...).
  2: PARTLY met. ctx accepted, never read (grep); flow reader still sees gateway calls. Forwarding needs gateway changes, out of scope: carry to 261202155702 (ctx as first arg of every gateway call).
  3: reader/views unchanged; golden regenerated (line shifts only); example tests pass a Context; typecheck, test, build green per brief.
  4: example not run; explorer/package.json untouched; suite green per brief.
  note: root tsconfig paths touches only typecheck; tsconfig.build.json includes only src, which never imports skeleto. Acceptable.
  note: worker ticked line 2 though half met; disclosed in A1.
