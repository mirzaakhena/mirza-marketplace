---
type: task
priority: medium
lane: light
labels: []
blocked_by: [261201133003, 261202082601]
related: [261202082601, 261201211202]
touches: [explorer/]
created: 2026-12-01 13:30
---

## Background

Keputusan pemilik 2026-12-02 mengubah format id (menggantikan TEMUAN.md bagian 21, butir 6): id celah, keputusan, asumsi, dan rekomendasi adalah **6 karakter acak** dari alfabet 32 karakter tanpa karakter yang mudah tertukar, bukan `YYMMDDHHMM` + dua digit urutan. Tidak ada zona waktu, urutan, penghitung, atau berkas status. Alasannya: pemilik tidak mau memelihara mekanisme penghitung, dan 6 karakter cukup pendek untuk ditulis tangan.

## Request

Satu perintah di paket `explorer/` (tiket 261201133003) menghasilkan id baru: 6 karakter acak, memeriksa bahwa id belum ada di kode aplikasi dan mengundi ulang bila sudah ada. Tanpa penghitung dan tanpa berkas status. Opsi `--count <n>` meminta beberapa id sekaligus dalam satu panggilan (semuanya berbeda).

## Done when

- [x] Perintah mencetak id 6 karakter dari alfabet 32 karakter yang tertulis lengkap di dokumen praktik oleh tiket 261202082601 (kode memakai persis alfabet itu; bila dokumen belum memuatnya, berhenti dan lapor, jangan mengarang alfabet) dan tidak dipakai di kode aplikasi yang dipindai.
- [x] Bila id yang diundi sudah ada di kode, perintah mengundi lagi dan tidak pernah mencetak id yang sudah ada.
- [x] `--count <n>` mencetak n id yang semuanya berbeda.
- [x] Alfabet dan panjang id tertulis di satu tempat dalam kode, dan dipakai bersama oleh pembuat id dan oleh pemeriksa bentuk id di `check` (261201211202).
- [x] Ada tes untuk bentuk id, tabrakan dengan id yang sudah ada, dan `--count`.

## Out of scope

Alat untuk agent yang lebih luas (cari entity, ubah field). Mengubah aturan di dokumen (tiket baru untuk itu).

<!-- k2:record — written by k2 only; do not edit by hand -->

## Questions
- Q1 [answered] Which fixed time zone? Options: UTC / Asia/Jakarta (UTC+7, no daylight saving). Recommended: UTC, the framework is public; choose Jakarta if you want ids to read as your local time like the board's ids.
  → UTC (owner, 2026-12-02): ids use the fixed time zone UTC. (owner, 2026-12-02)
- Q2 [answered] Two calls in the same minute before the first id is written into code: how does the tool remember? Options: (a) an untracked state file in the application (e.g. under node_modules/.cache); (b) no memory, the caller asks for several ids at once ('id --count 3'). Either way two worktrees can still collide, caught later by check as a duplicate id. Recommended: (a) plus --count. And past sequence 99: move to the next minute.
  → Decision changed by the owner (2026-12-02): no counter and no state file. Ids are 6 random characters from a 32-character alphabet, the tool checks the code and draws again on a clash, and --count asks for several at once. This replaces the 12-digit format, so the time zone answer of Q1 (UTC) no longer applies. (owner, 2026-12-02)

## Decisions
- Lane light: one command and its tests inside explorer; needs only the package and the comment-marker reader
- Waits for 261202082601 (in progress): the alphabet is written in full in docs by that ticket; this ticket's code must use exactly that alphabet. Lane light kept

## Handoff
Added explorer/src/id.ts (ID_ALPHABET, ID_LENGTH, isId, drawId, newIds) and the 'id <dir> [--count <n>]' command. Ids are drawn with crypto.randomInt, redrawn when the id is already a marker id in the code read by readApp; no counter, no state file. Check (261201211202) must reuse isId/ID_ALPHABET from src/id.ts, not copy them. Alphabet equals docs/proses/utang-teknis.md UTG-8. Usage errors exit 2.
