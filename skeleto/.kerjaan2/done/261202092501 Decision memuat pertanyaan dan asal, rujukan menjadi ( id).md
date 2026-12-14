---
type: task
priority: medium
lane: standard
labels: []
blocked_by: []
related: [261201133004, 261201133005, 261201133002, 261201211202]
touches: [docs/proses/utang-teknis.md, docs/konsep/entity.md, REVIEW_CHECKLIST.md, test/readme.test.ts, explorer/, skills/skeleto/SKILL.md, TEMUAN.md]
created: 2026-12-02 09:25
---

## Background

Pemilik memutuskan (2026-12-02) tiga perubahan pada penanda komentar yang baru mendarat (tiket 261201133002 dan 261201211202). Pertama, `Decision` kini hanya menyimpan jawabannya, sehingga pembaca kelak tidak tahu jawaban itu untuk pertanyaan apa. Kedua, sebuah `Decision` bisa berasal dari `TechDebt`, `Assumption`, atau `Recommendation`, dan asalnya tidak terlihat. Ketiga, rujukan `(<id>)` dikenali dari bentuk id dalam kurung dan harus diberi aturan tambahan supaya `f(ABC123)` tidak terhitung; awalan titik dua membuatnya tegas dan bisa dijadikan tautan di viewer.

## Request

Ubah bentuk `Decision` dan bentuk rujukan di aturan, pembaca, `check`, contoh, dan tes. Bentuk baru `Decision`: `// Decision <id> (<asal>): <pertanyaan atau pernyataan asal> => <keputusan>. <siapa dan kapan>`, dengan `<asal>` salah satu dari `TechDebt`, `Assumption`, `Recommendation`; nama penandanya tetap `Decision <id>` supaya satu pola. Bentuk baru rujukan: `(:<id>)` di JSDoc; `(<id>)` tanpa titik dua bukan lagi rujukan.

## Done when

- [x] UTG-1, UTG-6, dan UTG-7 menuliskan bentuk baru `Decision` (asal salah satu dari tiga kata, pertanyaan atau pernyataan asal dipertahankan sebelum `=>`, keputusan sesudahnya), dan UTG-9 serta setiap tempat lain yang menyebut rujukan menuliskan `(:<id>)`; contoh di dokumen memakai bentuk baru.
- [x] Pembaca explorer membaca `Decision` menjadi id, asal, teks asal, dan keputusan, dan membaca rujukan `(:<id>)`; aturan lama "id dalam kurung yang tidak mengikuti sebuah nama" dihapus.
- [x] `check` melaporkan sebagai error: `Decision` tanpa asal yang sah, tanpa `=>`, atau dengan pertanyaan atau keputusan kosong; rujukan `(:<id>)` yang menunjuk id yang tidak ada; id ganda seperti sebelumnya. Id berbentuk id dalam kurung tanpa titik dua yang sama dengan id penanda yang ada dilaporkan sebagai peringatan ("tampak seperti rujukan tanpa titik dua").
- [x] Contoh di `explorer/example` dan `explorer/test/example.expected.json` memakai bentuk baru (termasuk sebutan "atas MHE4PG" di rekomendasi yang menjadi rujukan `(:MHE4PG)`), dan `check` pada contoh memberi nol error.
- [x] Baris `REVIEW_CHECKLIST.md`, tes `readme` dan tes explorer, README explorer, skill `skills/skeleto/SKILL.md`, dan `TEMUAN.md` (catatan koreksi pada butir 5, keputusan pemilik 2026-12-02) sesuai; pencarian atas bentuk lama (`Decision <id>:` tanpa asal, `(<id>)` sebagai rujukan) tidak menemukan sisa selain riwayat yang ditandai.
- [x] Ada tes untuk setiap kegagalan `check` di atas dan untuk pembacaan bentuk baru.

## Out of scope

Tes celah (261201133004) dan tautan di viewer (261201133005); keduanya memakai bentuk baru setelah tiket ini. Mengubah penanda `Planned`, `Shortcut`, atau `Step`.

<!-- k2:record — written by k2 only; do not edit by hand -->

## Handoff
Decision is now '// Decision <id> (<origin>): question => decision' (origin TechDebt|Assumption|Recommendation); explorer marker gains origin and decision, text is the question. References are '(:<id>)'; Reference has colon:boolean, and a bare (<id>) matching a marker id gives a warning, never an error. Malformed Decision (old form) is reported as not a marker. Docs UTG-3/6/7/9, checklist, skill, TEMUAN item 5 and the example/golden were updated together; headings and checklist rows must stay word-for-word equal.

## Review
- 2026-12-02 standard, round 1, at ca291ec: passed.
  1: grep for old forms leaves only TEMUAN item 5 history (marked as corrected) and tests asserting absence; UTG-1/3/6/7/9, checklist, skill, pengembangan.md show the new Decision and (:<id>) forms
  2: read.test 'a Decision is read as id, origin, the question and the decision' and reference colon true/false pass; read.ts old bare-kurung rule replaced by (:?) regex
  3: check_id.test covers bad origin, no =>, empty decision, empty question, old form, dangling (:id), duplicate id, bare (id) warning; explorer suite 61/61 pass
  4: ran explorer cli check on example: 0 error(s), 20 warning(s); golden example.expected.json test passes; approve_loan.ts has (:MHE4PG)
  5: root suite (352 pass incl. readme test) and explorer suite pass; README explorer, SKILL.md, TEMUAN item 5 correction dated 2026-12-02 present
  6: new tests in check_id.test.ts and read.test.ts have real assertions on messages and fields
  note: used only the targeted test runs; did not rerun typecheck/build (recorded as passed on this content)
