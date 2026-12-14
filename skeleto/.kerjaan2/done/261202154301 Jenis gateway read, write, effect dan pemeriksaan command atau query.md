---
type: feature
priority: low
lane: standard
labels: []
blocked_by: [261202155703, 261201204101]
related: [261201204101, 261202074101, 261201211201, 261202155703]
touches: [docs/konsep/gateway.md, docs/konsep/use-case.md, REVIEW_CHECKLIST.md, test/readme.test.ts, explorer/src/check, explorer/src/read.ts, explorer/src/type.ts, explorer/example, explorer/test]
created: 2026-12-02 15:43
---

## Background

Disetujui pemilik sebagai usulan (2026-12-02), `TEMUAN.md` temuan 22. Command dan query sudah ada di aturan (UC-7, UC-16: use case penulis ditandai `@Transaction`, query tidak), tetapi tidak ada yang memeriksanya: UC-16 menyerahkannya ke reviewer karena Skeleto tidak membaca kontrak gateway. Kunci `kind` di data `@Gateway` membuat pemeriksaannya bisa dikerjakan mesin.

## Request

- Kunci `kind` di data `@Gateway` dengan tiga nilai: `read` (tidak mengubah apa pun), `write` (mengubah data di dalam transaksi: Insert, Save, Lock), `effect` (mengubah sesuatu di luar transaksi: kirim email, terbitkan event, tagih pembayaran; setelah commit atau lewat outbox, GW-9). Ke mana gateway pergi tetap `system` (GW-16); cara mencapainya (HTTP, layanan lain) bukan jenis.
- Tulis aturannya di `docs/konsep/gateway.md` (dekat GW-15 dan GW-16) dan `docs/konsep/use-case.md` (UC-7, UC-16), dan baris checklist-nya.
- `check` explorer menolak use case tanpa `@Transaction` yang bergantung pada gateway `write` atau `effect`, nilai `kind` yang tidak dikenal, dan gateway tanpa `kind` (wajib, keputusan pemilik 2026-12-02). Inti `src/` tidak berubah (CLAUDE.md 4.4).

## Done when

- [x] Aturan `kind` tertulis di `docs/konsep/gateway.md` (dekat GW-15 dan GW-16, nomor berikutnya yang bebas, nomor lama tidak dipakai ulang), UC-7 dan UC-16 menyebut pemeriksaan mesinnya, `REVIEW_CHECKLIST.md` diperbarui (tingkat Mesin), dan tes `readme` serta penomoran mengikuti; teksnya mandiri dalam kata biasa.
- [x] Daftar kunci yang dikenal untuk `@Gateway` menjadi `system` dan `kind` (nilai `read`, `write`, `effect`): pembaca explorer memuat `kind` sebagai bidang gateway, dan pemeriksaan kunci (`explorer/src/check/keys.ts`) mengenalnya; inti `src/` tidak berubah.
- [x] `check` melaporkan sebagai error: gateway tanpa `kind` (menyebut gateway-nya), nilai `kind` yang tidak dikenal, dan use case tanpa `@Transaction` yang bergantung pada gateway `write` atau `effect` (menyebut use case dan gateway-nya); pemeriksaannya di berkas sendiri di `explorer/src/check/` dan memakai bidang pembaca yang memuat nama penanda tambahan use case (ditambahkan tiket 261201204101).
- [x] Contoh perpustakaan: setiap dari sebelas gateway satu fungsi di `explorer/example/gateway` mendapat `kind` yang benar (pencarian `read`; menyisipkan, menyimpan, mengunci `write`; hal di luar penyimpanan `effect`), dan setiap use case contoh yang bergantung pada gateway `write` atau `effect` bertanda `@Transaction`; `check` pada contoh tetap nol error, hasil emas dibangkitkan ulang, dan kutipan di dokumen tetap cocok.
- [x] Tes untuk setiap error di atas pada contoh yang sengaja dirusak, dan untuk bentuk yang lolos (use case query tanpa `@Transaction`, use case penulis dengan `@Transaction`).
- [x] `npm run typecheck`, `npm test`, dan `npm run build` lulus.

## Out of scope

Penanda lintas-use-case lain (otorisasi, idempotensi, percobaan ulang, dan seterusnya, temuan 15). Penggambarannya di peta komponen (tiket 261201204101).

<!-- k2:record — written by k2 only; do not edit by hand -->

## Decisions
- 2026-12-02 owner: kind is required on every gateway; a gateway without kind is a check error
- Answers the UC-16 part of 261202074101; the check lands in the explorer check from 261201211201
- Done-when amended to the landed example (eleven single-function gateways need a kind, writing use cases need @Transaction, so check on the example stays at zero errors) and to the key list gaining kind. Waits for 155703 (same REVIEW_CHECKLIST.md and test/readme.test.ts numbering) and for 204101 (adds the reader field for additional decorators this check uses). Does not touch src/, so it does not meet 161801

## Handoff
Adds GW-17: every @Gateway must state kind read|write|effect. New explorer check (explorer/src/check/kind.ts) errors on a missing or unknown kind and on a use case without @Transaction that takes a write or effect gateway (UC-16, now a Mesin row). Gateway reader gains kind; keys.ts knows kind. Example gateways got kinds and the 11 writing use cases @Transaction (shifts line numbers: golden regenerated, build.test approve_loan line now 24). Docs and checklist updated. src/ untouched. Any new fixture gateway in explorer tests needs a kind or it adds a GW-17 error.

## Review
- 2026-12-02 standard, round 1, at 70fb12e: passed.
  1: GW-17 after GW-16 in gateway.md in plain words; UC-7 and UC-16 point at check; checklist GW-17 Mesin, UC-16 Mesin; test/readme.test.ts passes (40 pass with check_kind and example tests)
  2: keys.ts lists system and kind; Gateway.kind read by kindOf in read.ts; git diff main -- src is empty
  3: in a copy, check reported: missing kind (implFindBook), unknown kind delete (implFindFine, implFineOfLoan), write and effect without @Transaction naming use case and gateway (implApproveLoan, implWaiveFine); get_* read-only use cases without @Transaction passed; check is in own file kind.ts
  4: read the 11 gateways: 7 read, 3 Save write, ScheduleReminder effect, all match their bodies; the 11 @Transaction use cases all take a Save or ScheduleReminder gateway, read-only get_* and extend_loan have none; check example = 0 errors via k2 test
  5: check_kind.test.ts covers no-kind, unknown and non-text kind, write and effect without @Transaction, pass forms; asserts are real
  6: k2 test record passed typecheck, test, build on this content
  note: new kind check not listed in explorer/README.md and the need for kind in fixtures is only in the handoff; a follow-up was written

## Follow-ups
- F1 [ticketed] explorer/README.md lists each check group (Titles, Skeletons, Values...) but not the new kind check (explorer/src/check/kind.ts, GW-17/UC-16), and nothing warns that any explorer test fixture adding a @Gateway needs a kind (else an extra GW-17 error). Add a README line and a note in explorer/test/check_fixture.ts.
  → 261202173102
