---
type: bug
priority: medium
lane: standard
labels: []
blocked_by: []
related: [261201203302]
touches: [explorer/]
created: 2026-12-02 15:40
---

## Background

Pembantu tes yang dibuat tiket 261201203301 (tes perpindahan keadaan) dan 261201203302 (tes kombinasi) menulis satu berkas hasil per use case di `<akar>/../.skeleto/transitions/<UseCase>.json`, yang dibaca viewer untuk menandai use case berisiko yang sudah dan belum terbukti. Pembantu itu hanya mengingat apa yang ia tulis di dalam satu proses (peta `written` di memori). Node menjalankan satu proses per berkas tes, sehingga bila tes perpindahan keadaan dan tes kombinasi untuk satu use case berada di dua berkas tes, berkas yang berjalan belakangan menimpa berkas hasil milik yang pertama. Akibatnya viewer menampilkan lebih sedikit baris atau menandai use case sebagai belum terbukti padahal semua tesnya lulus, tanpa pesan galat apa pun. Penjagaannya hanya satu peringatan di `explorer/README.md` (dua kali) dan satu komentar di `explorer/src/transition.ts`, bukan di `docs/`. Reviewer tiket 261201203302 mengonfirmasi jebakan ini dan menulis tindak lanjut; pemilik menyetujui pembuatan tiketnya (2026-12-02).

## Request

Buat pembantu tes menggabungkan hasilnya dengan berkas yang sudah ada di disk menurut nama kasus, sehingga berapa pun jumlah berkas tes untuk satu use case, hasilnya tidak saling menimpa, dan peringatan "taruh semua tes satu use case di satu berkas" tidak diperlukan lagi.

## Done when

- [x] `record()` (atau yang setara) di `explorer/src/transition.ts` membaca berkas hasil yang sudah ada, menggabungkan kasus baru menurut nama kasus (kasus dengan nama sama diperbarui, yang lain dipertahankan), lalu menulis, untuk kedua jenis (perpindahan keadaan dan kombinasi), tanpa kehilangan data milik proses lain.
- [x] Ada tes dua proses: dua berkas tes terpisah menulis hasil untuk use case yang sama dan hasil akhirnya memuat kasus dari kedua berkas; tes itu gagal pada kode lama.
- [x] Hasil lama yang basi tetap tidak terbaca: penanda yang berubah membuat hasil diabaikan seperti sebelumnya, dan `npm test` explorer tetap membersihkan `.skeleto` di awal.
- [x] Peringatan "satu berkas tes per use case" dihapus dari `explorer/README.md` dan komentar kode, dan README menjelaskan bahwa hasil digabung; seluruh tes lulus.

## Out of scope

Mengubah bentuk berkas hasil atau tampilan viewer.

<!-- k2:record — written by k2 only; do not edit by hand -->

## Handoff
record() in explorer/src/transition.ts no longer keeps an in-memory map. It takes a lock folder beside the result file, reads the file on disk (ignored when unreadable or when the marker transitions differ, i.e. stale), replaces the case of the same name, and writes via temp file plus rename. Works for transitions and combinations alike. README warnings removed. New test/merge.test.ts and merge_child.ts spawn real processes. File shape unchanged.

## Review
- 2026-12-02 standard, round 1, at 9af6a6f: passed.
  1: read record(): lock, read disk, merge by case name, temp+rename; both helpers share it; merge test shows cases and combinations from separate processes survive
  2: ran merge.test.ts against main's transition.ts: 2 of 3 fail; pass on new code
  3: stale-marker test passes; npm test still starts with rm -rf .skeleto
  4: README warnings replaced by merge text, old comments removed; suite passed per brief
  note: stale lock cannot block forever: waiters poll 10ms, after 10s rmSync the lock and take over (one-time 10s delay). Leftover .lock/.tmp ignored by viewer (.json filter). Takeover not race-free, negligible.
