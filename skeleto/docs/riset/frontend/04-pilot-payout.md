# Pilot payout: cara dijalankan dan hasilnya

Dijalankan 16 Desember 2026 pada area `payout` (Saldo dan penarikan Mitra) milik Nukitu, `/Users/mirza/Workspace/nukitu`.

## Cara dijalankan

1. Dua folder temp terpisah (`a`, `b`), masing-masing berisi:
   - `app/`: salinan `nukitu/app` **tanpa** `node_modules`, `dist`, `.git`, `*.test.ts`, `*.test.tsx`, `*_cases.ts`, `*.baseline.json`, `.env*`. `withdrawal_cases.ts` praktis adalah contekan daftar penolakan.
   - `src/` kosong (hasil modeler lama tidak ikut)
   - `panduan/`: salinan `skeleto/agents`, `skeleto/docs` (**tanpa folder `riset/` ini**, isinya kunci jawaban), `skeleto/packages/explorer/example`
   - `node_modules`, `vendor`, `package.json`, `tsconfig.json` dari Nukitu, lalu `git init`
2. Kunci jawaban ditulis **sebelum** agent jalan: [05-kunci-jawaban-payout.md](05-kunci-jawaban-payout.md).
3. Dua subagent general-purpose paralel sebagai modeler, brief identik.
4. Sesudah masing-masing selesai, satu reviewer dengan context baru per folder. Reviewer tidak melihat laporan modeler. Satu putaran, temuan tidak dikembalikan ke modeler.

## Brief modeler (dipakai apa adanya, hanya path yang berbeda)

```text
You are acting as the Skeleto "modeler" agent in an isolated experiment.

Your entire workspace is <FOLDER> . cd there. Read and write ONLY inside it; do not read, search or list anything outside it (no parent folders, no /Users/mirza/Workspace, no git history elsewhere). The experiment is invalid otherwise. Do not spawn subagents.

Layout:
- `panduan/agents/modeler.md`: your role definition. Read it completely and follow it. Its relative links to docs resolve to `panduan/docs/` and `panduan/packages/explorer/example/`.
- `app/`: the prototype (React + TypeScript; three apps: mobile/partner, mobile/customer, dashboard; shared code in mobile/shared). Do not modify it.
- `src/`: empty; your output location for the skeletons.
- `agt label-id` is on PATH. Run the explorer check as `./node_modules/.bin/skeleto-explorer check src`.
- There is no interview draft. The prototype code is carried on into the application. Write the report and code comments in Indonesian.

Scope: ONE business area only, `payout`: the Partner's (Mitra) Saldo and money withdrawals (penarikan saldo), including what an Admin reads and does about a Partner's Saldo and withdrawals. Do not model other areas (Customer balance/refunds, bank account management, pricing, finance reports, work execution). Produce its entities, use cases, area file and controller.

One addition on top of modeler.md: also collect the REFUSALS (daftar penolakan). For every use case, find every way the frontend's backend calls can refuse or fail for business reasons, and declare them in the use case file as an exported TypeScript union type named `<UseCaseName>Refusal` next to its Request and Response, each member with its `code` and, where they exist, `field` and `fill` (typed values), and prototype evidence (file:line) in a comment. A use case with no refusal gets no such type.

Your final answer (no report file) contains:
1. The report modeler.md asks for, kept compact.
2. A section "Gesekan membaca frontend": concretely, what in the way this frontend is written made your job easy, what made it hard, what you had to hunt for or guess, and what you suspect you may have missed. Give file:line for each. Be specific and honest; this section is a main output of the experiment, it will be used to write a specification for how frontends should be written so a modeler can read them.
3. A section "Gesekan dengan modeler.md": instructions that were unclear, missing, or got in the way.
```

## Brief reviewer (dipakai apa adanya)

```text
You are an independent reviewer in an isolated experiment. Another agent (a "modeler") read a frontend prototype and wrote backend skeletons from it for one business area, `payout`: the Partner's (Mitra) Saldo and money withdrawals, including what an Admin reads and does about them. You review its work against the frontend. You have not seen its report, only its files.

Your entire workspace is <FOLDER> . Read ONLY inside it; do not read, search or list anything outside it (no parent folders, no sibling folders, no /Users/mirza/Workspace). The experiment is invalid otherwise. Change no file. Do not spawn subagents.

Layout:
- `app/`: the frontend prototype (React + TypeScript; mobile/partner, mobile/customer, dashboard; shared code in mobile/shared). It will be carried on as the real frontend, with its dummy backend replaced by an HTTP client that calls this backend.
- `src/`: the modeler's output: entities, use cases with Request, Response and `<UseCase>Refusal` types, an area file, a REST controller. Bodies are intentionally unimplemented (`tech_debt` throws); that is not a finding.
- `panduan/agents/modeler.md` and `panduan/docs/`: the rules the modeler worked under.

The question you answer: if this backend were built exactly to these signatures and the dummy were thrown away, would the existing frontend still work fully? Start from the frontend, not from the modeler's files: find every call the screens make in this scope and what they do with the answer, then check the skeleton. In particular:
1. Is every operation covered, and nothing invented?
2. Can everything the screens display be derived from the Response?
3. Can every refusal the screens can show actually be expressed (code, field, fill), per operation, and is any declared refusal unreachable?
4. Is the Request sufficient and correctly optional/required, and does identity come from the right place?
5. Is anything that happens beyond the direct Response (in other screens, for other people, later) lost?
6. Are questions the prototype cannot answer marked as Gap, and are there Gaps the code already answers?

A finding needs evidence on both sides: frontend file:line and skeleton file:line (or "absent", with where you looked). Verify each before reporting; a false alarm costs the owner's time. No style findings.

Your final answer, in Indonesian, compact:
1. Findings, most severe first. Each: one-sentence problem, concrete consequence on a named screen once the dummy is gone, evidence, severity (rusak / kurang / minor).
2. What you checked and found correct, in a few lines.
3. "Gesekan membaca frontend": what in the way this frontend is written made verification hard or error-prone, with file:line, and for each the rule a frontend specification could state to remove that friction.
4. "Checklist reviewer": the 5 to 10 checks that actually paid off, worded so they can go into a reusable reviewer agent definition for any language or framework.
```

## Hasil baseline (frontend apa adanya)

| | Modeler A | Modeler B |
| --- | --- | --- |
| 10 operasi di interface | 10/10 | 10/10 |
| Use case tanpa method (uang masuk ke Saldo) | ketemu | ketemu |
| Daftar penolakan per operasi | lengkap, sesuai kunci | lengkap, identik dengan A |
| `withdrawal_bank_unknown` (jebakan, tidak terjangkau) | tidak terjebak | tidak terjebak |
| Penolakan yang kodenya harus dipinjam | `partner_not_found` | `partner_not_found` |
| Label yang dibuat | 31 Recommendation aturan dummy, 20 Gap | 39 Recommendation, 5 Assumption, 26 Gap |
| Durasi | 287 detik | 335 detik |
| Token subagent | 299 ribu | 336 ribu |

| | Reviewer A | Reviewer B |
| --- | --- | --- |
| Temuan `rusak` | 1: tidak ada cara layar tahu data berubah, tanpa Gap | 1: entity `Withdrawal` tidak punya field `status` |
| Temuan `kurang` | 2: mode "Tampilan aplikasi" (Admin membaca Saldo sebagai Mitra); "Saldo tersedia" banyak Mitra sekaligus | 1: bacaan Keuangan, Beranda Admin, Daftar Mitra |
| Temuan `minor` | 2: Gap dengan premis salah; Gap yang sudah dijawab kode | 3: Gap penyegaran terlalu sempit; Gap yang sudah dijawab kode; route Sistem tanpa Gap otorisasi |
| Total temuan | 5 | 5 |
| Durasi | 172 detik | 137 detik |
| Token subagent | 262 ribu | 241 ribu |

## Yang dipelajari

1. Perintah "ambil daftar penolakan" langsung bekerja. Modeler lama hampir tidak mengambilnya (dari 206 kode yang punya kalimat di frontend Nukitu, hanya 33 disebut di `src/` hasilnya; 11 kode penarikan: nol).
2. Dua modeler independen tersandung di tempat yang sama. Penyebabnya bentuk frontend, jadi bisa diperbaiki dengan spesifikasi.
3. Kesalahan yang lolos berbeda antar modeler. Reviewer menangkapnya.
4. Reviewer berguna karena arah bacanya berlawanan: dari layar ke interface.
5. FE-5 (nilai enum `"Diajukan"` sekaligus teks layar) dilewatkan keempat agent. Hanya ada di kunci jawaban.
6. Kedua modeler menabrak lubang yang sama di Skeleto: `BusinessError` tidak punya `code`, `field`, `fill`.

## Batas pilot ini

- Satu area, dua sampel per peran. Angkanya petunjuk, bukan bukti statistik.
- Isolasi antar folder lewat instruksi, bukan sandbox.
- Temuan reviewer yang diverifikasi ulang oleh sesi utama: field `status` yang hilang, tombol Batalkan tanpa muat ulang, mode "Tampilan aplikasi", kolom "Saldo tersedia" di Daftar Mitra. Temuan minor tidak diverifikasi satu per satu.

## Catatan samping untuk Nukitu

Parameter Admin "Komisi Nukitu" bisa diedit, tetapi perhitungan payout membaca konstanta (`partner_books.ts:289`); setelannya bertanda `state: "belum"` (`admin_settings.ts:90`). Perlu disambungkan saat area `payout` dibangun.
