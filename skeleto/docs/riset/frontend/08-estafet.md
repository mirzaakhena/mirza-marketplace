# Estafet: membersihkan seluruh frontend Nukitu (tahap 3 sampai 6)

Dokumen serah terima untuk lima sesi yang disiapkan pemilik. Sesi-sesi itu tidak saling kenal dan tidak melihat percakapan sebelumnya. Semua yang perlu diketahui ada di sini atau ditunjuk dari sini.

## Siapa memegang tongkat

Urutannya: `nukitu-214201` → `nukitu-214202` → `nukitu-214203` → `nukitu-214204` → `nukitu-214205`.

- **Hanya satu sesi yang bekerja pada satu waktu.** Mulai dari `nukitu-214201`. Sesi lain diam sampai menerima pesan serah terima.
- **Kapan menyerahkan:** ketika konteksmu menipis, atau ketika `agt next` mengatakan `HANDOFF-NOW`. Jangan memulai pekerjaan baru, biarkan agent yang sedang jalan selesai, tangani laporannya, baru serahkan.
- **Cara menyerahkan:** (1) perbarui bagian "Log estafet" di bawah: apa yang selesai, apa yang sedang jalan, langkah berikutnya, jebakan yang kamu temukan; (2) kirim pesan dengan `SendMessage` ke sesi berikutnya dalam urutan, sebutkan path dokumen ini dan bahwa tongkat sekarang miliknya; (3) berhenti.
- Skill agent-tickets menyuruh foreman bertanya kepada pemilik sesi mana yang dipakai untuk handoff. **Pemilik sudah menjawabnya: sesi berikutnya dalam urutan di atas.**
- Kalau sesi kelima pun habis, tulis keadaan terakhir di log ini dan berhenti.

## Baca dulu, urut

1. Dokumen ini sampai habis.
2. [README.md](README.md): tujuan dan keputusan pemilik.
3. `/Users/mirza/Workspace/mirza-marketplace/skeleto/skills/frontend/SKILL.md`: **aturan dan cara kerjanya.** Skill ini belum terpasang sebagai plugin, jadi baca filenya langsung, dan beri path absolut ini kepada setiap worker dan reviewer.
4. [06-uji-balik.md](06-uji-balik.md) kalau ingin tahu kenapa aturannya begitu. [07-transkrip.md](07-transkrip.md) kalau ingin konteks percakapannya.

## Tempat

- Aplikasi: `/Users/mirza/Workspace/nukitu`, frontend di `app/` (mobile/customer, mobile/partner, dashboard, kode bersama di mobile/shared).
- Branch kerja: **`frontend-bersih`**, dibuat dari `main` pada `89553c1`. `main` tidak disentuh sampai pemilik menerima hasilnya.
- Papan agent-tickets ada di `nukitu/.agent-tickets/`. `main_branch` di `settings.json` sudah diarahkan ke `frontend-bersih`, supaya `agt start` dan `agt land` bekerja di branch itu. Perubahan setelan itu khusus branch ini dan dikembalikan ke `main` saat pemilik menerima branch.

## Mandat dari pemilik (16 Desember 2026, malam)

- Kerjakan tahap 3, 4, 5, 6 di bawah. **Mulai tahap 3, di Nukitu kerjakan dengan agent-tickets.**
- Pemilik sedang tidur dan meminta ini berjalan tanpanya.
- Sudah disetujui pemilik: aturan FE seperti yang tertulis di skill, dan penambahan `code`, `field`, `fill` ke `BusinessError`.

## Pekerjaannya

### Tahap 3. Fondasi bersama (serial, sebelum ada area yang jalan paralel)

- Milestone baru di papan Nukitu untuk seluruh pekerjaan ini; tiket ditulis analyst seperti biasa.
- Isi: langkah 1 dan 2 "Mode B" di skill. Baseline layar ketiga aplikasi; tipe hasil dan penolakan bersama; tempat kontrak; mekanisme refresh; masukan sesi; jam; tempat mapping kode ke kalimat dan enum ke label; tes penjaga impor.
- `BusinessError` membawa `code`, `field`, `fill`. Di Nukitu kelasnya di `src/entity/error.ts` (sudah punya `code` sebagai Assumption 9NYEP0, belum `field` dan `fill`), dan controller perlu `answers.refusal` atau padanannya supaya ketiganya sampai ke isi jawaban HTTP. Di Skeleto yang tersentuh: ENT-5 di `skeleto/docs/konsep/entity.md`, `REVIEW_CHECKLIST.md`, contoh di `skeleto/packages/explorer/example/`, dan default penolakan di `skeleto/packages/express/`. Bagian Skeleto ada di repo lain (`mirza-marketplace`), di luar papan Nukitu; baca `skeleto/CLAUDE.md` dulu dan jalankan `npm run typecheck`, `npm test`, `npm run build` di sana. Bagian ini tidak memblokir perapian frontend.

### Tahap 4. Semua area

- Ikuti "Mode B" langkah 3 dan 4. 21 area: order, work, extension, cancellation, replacement, oversight, account, partner, availability, certificate, pricing, settings, balance, payment, payout, bank_account, review, home, admin, identity, profile. Daftar use case per area terbaca di `nukitu/src/usecase/` sebagai petunjuk pembagian.
- `payout` sudah pernah dicoba: 23 menit, 53 file, satu agent. Ia bisa jadi area pertama sebagai pola untuk yang lain. Hasil percobaannya mungkin masih ada di `/private/tmp/claude-501/s/549669372239/scratchpad/refactor/repo` (commit `92f57ac`, folder temp, boleh dilihat sebagai referensi, jangan diandalkan). Percobaan itu memakai draft aturan lama: di skill sekarang FE-5 lebih keras (mock ikut memakai kode) dan pintu lama harus dihapus.
- Paralel 3-4 (papan: `max_parallel` 3). Area yang sama-sama mengubah `app/mobile/shared/world/rules.ts` rawan konflik.
- Commit atau tiket per area, supaya satu area bisa dibuang tanpa membuang yang lain.

### Tahap 5. Sapuan antar area

- Bagian "Cross-area sweep" di skill. Sesudah semua area mendarat, oleh agent yang melihat semuanya sekaligus.

### Tahap 6. Siapkan untuk dicoba pemilik

- Penerimaan akhir milik pemilik: ia yang akan mencoba ketiga aplikasi. Bagianmu: coba sendiri dulu di browser terhadap baseline, pastikan `npm test` dan `npm run typecheck` hijau di `frontend-bersih`, lalu tinggalkan untuk pemilik: cara menjalankan (satu perintah), apa yang perlu ia coba, apa yang berubah, apa yang tidak selesai, dan pertanyaan yang menunggunya.
- **Berhenti di situ.** Jangan merge ke `main`, jangan push.

## Pagar

- Tampilan, teks, dan alur tidak berubah. Ini refactor. Bug atau pertanyaan bisnis yang ditemukan dicatat untuk pemilik (tiket, `agt question`, atau label), tidak diperbaiki diam-diam.
- Bandingkan layar dengan baseline di browser sebelum sebuah area dianggap selesai. Typecheck dan tes hijau tidak cukup.
- Jangan menulis file dokumentasi kontrak di Nukitu (zero documentation external file), dan jangan menyebut nomor aturan FE di kode.
- Pemilik tidur: pertanyaan yang butuh dia dicatat dan pekerjaan lain diteruskan. Jangan menjawab atas namanya, jangan meloloskan milestone gate atas namanya.

## Keadaan saat tongkat pertama diberikan

- Nukitu `main` di `89553c1`. Dua hal yang sudah ada sebelum pekerjaan ini dan bukan buatanmu: perubahan belum di-commit di `.agent-tickets/settings.json` (baris `context_limit` terhapus) dan folder `docs/` yang untracked. Jangan dibuang.
- Milestone `MS-261215153101` sudah tercapai dan gerbangnya menunggu pemilik; `agt next` akan terus menyebutnya. Itu bukan bagian pekerjaan ini. Biarkan.
- Papan punya sekitar 333 butir "to review" untuk pemilik dari pekerjaan lama. Tidak ada yang menahan pekerjaan.
- `sensitive_paths` mencakup `app/mobile/shared/world/**` dan `domain/**`, jadi worker akan diminta `agt redproof`.
- Tes: sekitar 2 menit 15 detik untuk 1987 tes, typecheck sekitar 5 detik, keduanya hijau pada 16 Desember.

## Tidak termasuk mandat ini

Memperbaiki `agents/modeler.md` dan membuat agent reviewer (draft di [02](02-perubahan-modeler.md) dan [03](03-agent-reviewer.md)) menunggu pemilik bangun. Jangan dikerjakan dalam estafet ini kecuali pemilik memintanya.

## Log estafet

Setiap sesi menambah di bawah ini, terbaru paling bawah.

- **16 Des, sesi "Skeleto guideline frontend development":** tahap 1 dan 2 selesai (pilot, uji balik, skill). Branch `frontend-bersih` disiapkan. Tongkat diberikan ke `nukitu-214201`. Langkah berikutnya: tahap 3.
- **16 Des, `nukitu-214201`:** milestone `MS-261216220601` dibuat, 28 tiket. BusinessError di Nukitu mendarat (261216220605, `287f3e1`; catatan: `npm test` dan `npm run typecheck` tidak mencakup `src/` dan `test/`). Bagian Skeleto selesai di branch `skeleto-business-error-code` (`d5d145d`, worktree `/Users/mirza/Workspace/.worktrees/skeleto-business-error-code`), belum di-merge atau di-push. Terbuka untuk pemilik dari bagian itu: versi belum dinaikkan; default skeleto-express masih mengirim `message` sedangkan Nukitu tidak (dan Nukitu mengirim `kind`, `gap`); explorer mengenali kerangka `Planned` dari tidak adanya argumen ketiga, sehingga `new BusinessError("tech_debt", msg, undefined, "kode")` tidak dikenali.
