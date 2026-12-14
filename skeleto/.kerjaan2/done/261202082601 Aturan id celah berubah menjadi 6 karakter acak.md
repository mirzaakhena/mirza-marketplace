---
type: task
priority: medium
lane: standard
labels: []
blocked_by: []
related: [261201133006, 261201133002]
touches: [docs/proses/utang-teknis.md, docs/proses/pengembangan.md, docs/konsep/entity.md, docs/README.md, REVIEW_CHECKLIST.md, test/readme.test.ts, TEMUAN.md, skills/skeleto/SKILL.md]
created: 2026-12-02 08:26
---

## Background

Keputusan pemilik 2026-12-02: id celah, keputusan, asumsi, dan rekomendasi bukan lagi `YYMMDDHHMM` + dua digit urutan (12 digit), tetapi **6 karakter acak** dari alfabet 32 karakter tanpa karakter yang mudah tertukar. Tidak ada penghitung, zona waktu, atau berkas status; alat memeriksa kode dan mengundi ulang bila bentrok (tiket 261201133006). Aturan di dokumen praktik yang baru mendarat (tiket 261201133002) masih menulis id 12 digit.

## Request

Ubah semua aturan, contoh, tes, dan keputusan tertulis dari id 12 digit menjadi id 6 karakter acak, dengan satu rumusan yang sama: panjang 6, alfabet 32 karakter (tertulis lengkap di satu tempat), dibuat oleh alat dan bukan ditulis tangan, unik di kode aplikasi. Tidak ada kalimat tentang waktu, zona waktu, atau urutan yang tersisa.

## Done when

- [x] UTG-8 diganti rumusannya (id 6 karakter acak dari alfabet yang tertulis, dibuat alat, tidak ditulis tangan), dan setiap tempat lain yang menyebut 12 digit atau `YYMMDDHHMM` (aturan UTG-1 sampai UTG-3, ENT-5 dan aturan entity yang membawa id celah, DEV-14 dan teks proses, `docs/README.md`) diperbarui; contoh id memakai bentuk baru.
- [x] Baris `REVIEW_CHECKLIST.md` untuk UTG-2 dan UTG-8 mengikuti rumusan baru, urutan baris tetap mengikuti urutan aturan di `docs/`.
- [x] Tes di `test/readme.test.ts` yang menegaskan "12 digit" dan `YYMMDDHHMM` diganti dengan tegasan bentuk baru; seluruh tes `readme` lulus.
- [x] `TEMUAN.md` bagian 21 butir 6 dikoreksi dengan keputusan 2026-12-02 (id 6 karakter acak, alasan: tidak mau memelihara penghitung), tanpa menghapus alasan lama; migrasi id lama nukitu tetap tugas sisi nukitu dan tidak dikerjakan di sini.
- [x] `skills/skeleto/SKILL.md` dan berkas lain di repo tidak lagi menyebut id 12 digit (cek dengan pencarian).

## Out of scope

Pembuat id sendiri (261201133006) dan pemeriksa bentuk id di `check` (261201211202). Migrasi id lama di nukitu.

<!-- k2:record — written by k2 only; do not edit by hand -->

## Assumptions
- A1 [unseen] Alphabet is Crockford base32 (digits plus A-Z without I, L, O, U), uppercase
  Why: ticket gave only 32 chars without confusable ones
  If wrong: change the string in UTG-8 and the test assertion

## Handoff
Gap ids are 6 random characters from 0123456789ABCDEFGHJKMNPQRSTVWXYZ (no I, L, O, U), tool-made, unique in app code. Updated UTG-1, UTG-2, UTG-8, entity.md, pengembangan.md, docs/README.md, REVIEW_CHECKLIST.md (incl. UTG-1 row), TEMUAN 21.6 and 21.11, and test/readme.test.ts. The alphabet is written in full only in UTG-8; the id tool and check tickets must reuse it. Explorer example ids (12 digit, explorer/example and expected.json) are explicitly out of scope and untouched.

## Review
- 2026-12-02 standard, round 1, at c24908e: sent back.
  5: stale 12-digit mentions remain outside the kept history. Command: grep -rnE '12 digit|YYMMDDHHMM' --exclude-dir=node_modules --exclude-dir=.git --exclude-dir=.kerjaan2 . . Instances: (a) REVIEW_CHECKLIST.md line 198, UTG-1 row: '(celah memakai id 12 digit)' -> change to 6 random characters; same kind as the UTG-2 row you did fix. (b) TEMUAN.md line 357, section 21 item 11: 'dengan id berformat YYMMDDHHMM+urutan dari alat' is a live statement, not marked as history -> correct it to the 2026-12-02 form (or mark it as superseded, keeping the old text). Worker claim that only kept history remains is false for these two.
  1: UTG-8, UTG-1/2, entity.md, pengembangan.md, docs/README.md all verified in diff; alphabet written in full once in UTG-8. ok
  2: UTG-2 and UTG-8 checklist rows match new wording, order unchanged (read in diff). ok
  3: readme.test.ts assertions replaced and meaningful (positive match on alphabet string, doesNotMatch on old forms); suite pass per board, not rerun
  4: TEMUAN 21.6 corrected with 2026-12-02 decision and reason, old text kept. ok
  note: explorer/example ids (12 digit, e.g. 261201150001 in explorer/example and explorer/test/example.expected.json) were left alone as out of scope; they are sample data, but state this decision explicitly or fix when the id tool lands.
- 2026-12-02 standard, round 2, at 29ce885: passed.
  1: UTG-8, UTG-1/2, entity.md, pengembangan.md, docs/README.md verified in diff; alphabet in full once
  2: checklist UTG-1/2/8 rows updated, order unchanged
  3: readme.test.ts asserts new form and bans old; suite pass per board
  4: TEMUAN 21.6 corrected, old text kept
  5: grep for 12 digit|YYMMDDHHMM|zona waktu: only TEMUAN 21.6 kept history and the test's negative assertion remain; round 1 findings (checklist UTG-1, TEMUAN item 11) fixed
  note: explorer example ids remain 12 digit (sample data, out of scope)
