---
type: bug
priority: low
lane: light
labels: []
blocked_by: []
related: [261201133003]
touches: [explorer/, docs/]
created: 2026-12-02 11:34
---

## Background

Pemilik melihat halaman Queue di viewer (2026-12-02) dan tidak paham sebuah asumsi di contoh perpustakaan: "Waktu datang dari Request, bukan dari konteks, karena use case tidak membaca konteks (UC-11). Menunggu konfirmasi pemilik." (`explorer/example/usecase/request_loan.ts`, baris sekitar 24). "UC-11" adalah nomor aturan di dokumen praktik (`docs/konsep/use-case.md`: "Use case meneruskan context tanpa pernah membacanya"), yang tidak berarti apa pun bagi pembaca viewer. Viewer menampilkan persis apa yang tertulis di kode, jadi ini kesalahan isi contoh, bukan kesalahan viewer. Contoh ini juga menjadi bahan kutipan di dokumen, sehingga ia harus memberi contoh asumsi yang baik.

## Request

Tulis ulang asumsi itu agar bisa dipahami tanpa membuka dokumen aturan: apa yang diasumsikan dalam kata biasa, kenapa, dan apa yang diminta dari pemilik. Nomor aturan boleh ada hanya sebagai rujukan kedua. Periksa seluruh komentar penanda lain di contoh perpustakaan (`TechDebt`, `Decision`, `Assumption`, `Recommendation`, `Step`) untuk kode aturan atau istilah internal yang tidak dijelaskan, dan perbaiki dengan cara yang sama.

## Done when

- [x] Asumsi `6DFXYT` ditulis ulang mandiri (apa, kenapa, apa yang diminta dari pemilik) tanpa kode aturan sebagai isi; id-nya tetap, dan bila baris itu dikutip di dokumen, kutipan dan tes kutipan tetap cocok.
- [x] Tidak ada komentar penanda lain di `explorer/example` yang memuat kode aturan (pola seperti `UC-11`, `UTG-8`) atau istilah internal tanpa penjelasan; pencarian atas pola kode aturan di contoh tidak menemukan sisa selain rujukan kedua yang jelas.
- [x] `check` pada contoh tetap nol error, `example.expected.json` dan semua tes lulus.

## Out of scope

Menambah pemeriksaan `check` untuk kode aturan di komentar.

<!-- k2:record — written by k2 only; do not edit by hand -->

## Handoff
Rewrote Assumption 6DFXYT in explorer/example/usecase/request_loan.ts as a self-contained sentence (what is assumed, why, what the owner is asked to confirm), keeping the rule code UC-11 only as a parenthetical second reference. Updated explorer/test/example.expected.json to match. Id and line unchanged. Other markers in the example were checked and hold no rule codes.
