---
type: task
priority: high
lane: standard
labels: []
blocked_by: []
related: []
touches: []
created: 2026-12-01 10:39
---

## Background

Scenario-explorer adalah proyek terpisah di `/Users/mirza/Workspace/scenario-explorer` (cabang `main`, HEAD `2696226`, 16 tes lulus, tanpa remote). Pemilik memutuskan (2026-12-01, dikonfirmasi di sesi ini) bahwa Skeleto bukan hanya framework tetapi juga viewernya, dan semuanya hidup di satu repo. Nama folder `explorer`, karena isinya nanti bukan hanya skenario tetapi juga entity, use case, dan state. Inti Skeleto tidak boleh terganggu.

## Request

Proyek scenario-explorer masuk ke repo ini sebagai paket kedua di folder `explorer/`, dengan sejarah git-nya terbawa. Repo ini menjadi satu repo dengan dua paket: inti Skeleto tetap seperti sekarang, explorer berdiri sendiri. Repo lama dibekukan dengan petunjuk ke lokasi baru.

## Done when

- [ ] Folder `explorer/` berisi seluruh isi proyek lama (termasuk `mockup/` dan `schema/`), dan sejarah git proyek lama terbaca di repo ini.
- [ ] Explorer punya `package.json` sendiri bernama `skeleto-explorer`, tanpa dependensi, dengan perintah `scenario-explorer` tetap tersedia sebagai nama lain.
- [ ] Inti tidak berubah: path `src/`, `test/`, `package.json` akar, dan dua `tsconfig` tidak bergeser, dan `npm test` inti tetap hanya menjalankan tes inti.
- [ ] `npm run typecheck`, `npm test`, `npm run build` lulus, dan ada skrip akar `test:explorer` yang menjalankan tes explorer dan lulus (16 tes).
- [ ] `npm pack` inti tidak memuat apa pun dari `explorer/`.
- [ ] `node explorer/bin/scenario-explorer.js check /Users/mirza/Workspace/nukitu` menjawab 8 peta, 0 galat, sama dengan alat lama.
- [ ] README akar menyebut kedua paket dalam beberapa baris, dan bagian struktur repo di CLAUDE.md tidak menyesatkan soal `explorer/` (hanya penambahan keterangan, tanpa mengubah aturan inti).
- [ ] README repo lama diberi satu baris bahwa proyek pindah ke `skeleto/explorer`; repo lama tidak diubah lagi.
- [ ] Setelah masuk `main`, path dan perintah final dikabarkan ke sesi nukitu-a2.

## Out of scope

- Fitur viewer baru (sequence, entity, state) dan penanda `@Entity`: tiket terpisah, menunggu keputusan pemilik.
- Perubahan UTG-5, DEV-6, DEV-9.
- Push ke remote: harus bertanya dulu.

<!-- k2:record — written by k2 only; do not edit by hand -->

## Decisions
- 2026-12-01 moved to cancel: Pemilik meninggalkan scenario-explorer (2026-12-01); viewer baru dibangun dari prototipe skeleto-lab, bukan dipindahkan dari proyek lama
