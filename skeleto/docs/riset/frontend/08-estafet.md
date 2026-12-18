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
- **17 Des 05:34, `nukitu-214201`:** 4 dari 28 tiket selesai (605, 601, 602, 603). **Papan di-pause atas perintah pemilik** ("kalau tiket 261216220603 selesai stop dulu ya. kita lakukan evaluasi dulu."): jangan `agt resume` sebelum pemilik bilang lanjut. Berikutnya kalau dilanjutkan: 261216220604 (tes penjaga impor), lalu payout 261216220701. Usulan yang belum dijawab pemilik: `caffeinate` selama estafet, dan banding layar per aplikasi yang disentuh. Jebakan: Mac tertidur menghentikan agent berjam-jam; satu banding layar penuh ±13 menit.
- **17 Des, `nukitu-214201`, serah terima ke `nukitu-214202`:** pemilik bilang "Tolong lanjutkan", pause sudah dicabut (`agt resume`). Tidak ada agent atau tiket yang sedang jalan. Konteks 214201 lewat `foreman_context_soft`, jadi tidak ada dispatch baru dari sana. Langkah pertama: skill agent-tickets, `agt status`, `agt next`, lalu loop seperti biasa (berikutnya 261216220604, lalu payout 261216220701).
  Yang tidak ada di papan: (1) pemilik suka bisa melihat hasil dan prosesnya, bicara Indonesia, sapaan "kamu"; saran 214201 yang belum ditanggapi: hasil payout dilihat pemilik dulu sebelum 20 area lain. (2) `caffeinate` selama estafet dan banding layar per aplikasi yang disentuh: diusulkan, **belum disetujui pemilik**. Agent boleh menjalankan tes panjangnya sendiri di bawah `caffeinate -is`. (3) Skill frontend kini terpasang sebagai `skeleto:frontend` (0.6.0); tiket menunjuk path `SKILL.md`, biarkan begitu. (4) Worker sering melapor auto mode tidak bisa memeriksa Bash karena hook mengubah input; mereka jalan terus dengan perintah biasa, jangan mengakali guard. (5) Analyst menyarankan worker Opus untuk 716 identity, 701 payout, 703 payment, 709 balance (sejalan dengan preferensi pemilik: tiket login/uang pakai Opus). (6) Cabang Skeleto `skeleto-business-error-code` belum di-merge, menunggu pemilik.
- **17 Des, `nukitu-214202`:** pemilik: "kalau satu tiket ini selesai, kita stop dulu ya" (tiket 261216220701 payout). Selesaikan sampai mendarat (review, land), lalu `agt pause`. Jangan dispatch tiket lain, termasuk 261217055001, sebelum pemilik bilang lanjut.
- **17 Des, `nukitu-214202`:** payout 261216220701 mendarat (`da69764`, 78 file) dan **papan di-pause** sesuai perintah pemilik. Jangan `agt resume` sebelum pemilik bilang lanjut. Berikutnya kalau dilanjutkan: banding penuh milestone 1 (261217055001); milestone sudah dipecah lima. Catatan: worker payout membengkak sampai 796k konteks dalam satu tahap kerja (±1 jam), pertimbangkan memecah tiket area yang besar. Gap DDCBRA (pembayaran saat pekerjaan selesai tanpa use case payout) untuk pemilik, belum dibuatkan pertanyaan.
- **17 Des, `nukitu-214202`:** pemilik minta 261217054201 dikerjakan lalu stop. Kalau reviewer meloloskan: land lalu `agt pause`. Kalau reviewer menolak: jangan perbaiki, langsung `agt pause` dan biarkan tiketnya di in_progress (kata pemilik: "kalau reviewer menolak, biarkan tetap pause di in_progress"). Tidak ada tiket lain yang dimulai.
- **17 Des, `nukitu-214202`:** 261217054201 mendarat (`37ef793`), full tests hijau, **papan di-pause** (board commit `3347026`). Jangan `agt resume` sebelum pemilik bilang lanjut. Gerbang MS-261215153101 siap diajukan ke pemilik (jangan diloloskan sendiri). Baseline banding layar sudah diperbarui untuk alamat Mitra Jakarta, salinan lama di baseline-89553c1.
- **17 Des, `nukitu-214202`, serah terima ke `nukitu-214203`:** pemilik bilang "lanjut dong", papan TIDAK di-pause. Tidak ada agent yang jalan (konteks 214202 lewat batas lunak). Area order, availability, dan identity sudah dipecah jadi tiket kecil dan milestone ikut dipecah (lihat `agt status` dan `.agent-tickets/notes/frontend-bersih.md`). Langkah pertama: `agt start 261217055001` (DoD banding penuh milestone 1 sudah disetujui), lalu loop seperti biasa.
  Yang tidak ada di papan: (1) dispatch worker area dengan cek ukuran: "kalau tidak muat di 150k, minta split" (payout membengkak ke 796k). (2) Tiket identity/login dan uang pakai worker Opus. (3) Pemilik sering bilang "kalau ini selesai, stop dulu ya": artinya selesaikan tiket itu sampai mendarat lalu `agt pause`; dan sering memakai /senyap. (4) Gerbang MS-261215153101 siap (utang Jakarta sudah dibayar), belum dibahas dengan pemilik; jangan diloloskan sendiri. (5) Gap DDCBRA (pembayaran saat pekerjaan selesai tanpa use case payout) sudah disebut ke pemilik, belum dijawab. (6) Worker berulang melapor auto mode tidak bisa memeriksa Bash karena hook agt menyisipkan `export AGT_ROLE`; sudah disebut ke pemilik, jangan mengakali guard. (7) agt tidak bisa ganti nama milestone; judul MS-261217054901 basi.
- **17 Des 10:30, `nukitu-214203`:** milestone 1 tercapai (full tests hijau, gerbang MS-261216220601 menunggu pemilik); availability bagian 1 (261216220712) mendarat. **Papan di-pause atas perintah pemilik** ("tolong pause dulu ya semuanya."): jangan `agt resume` sebelum pemilik bilang lanjut. Konteks 214203 lewat batas lunak, lanjutannya di `nukitu-214204`. Tidak ada agent yang jalan. Saat lanjut: (1) 261216220702 form pesanan: lolos ronde 1, konflik land sudah digabung (f34f971) dan di-submit, tinggal review `land-back` lalu land. (2) 261216220716 identity: di review ronde 1, belum ada verdict; reviewer sudah menemukan calon penolakan (cast `as "not_signed_in"` di `world/identity.ts`), tinggal banding teks lalu verdict. (3) 261217083001 tambah libur: di review ronde 1, belum ada verdict, tinggal banding Mitra penuh. Agent sesi lama tidak bisa di-resume dari sesi lain: dispatch yang baru. Jebakan: folder hasil banding `hasil-terakhir` dipakai bersama, suruh agent yang membanding bersamaan memakai folder sendiri; banding Mitra dengan paralel bawaan memberi beda palsu, pakai `--paralel 2`. Worker login memakai Opus walau `agt next` menyarankan sonnet. Pemilik (soal skill frontend): cara membelah area itu level konseptual, keputusan agent; bentuk request/response dan penyeragaman itu level teknis, tempatnya di skill.
- **17 Des, `nukitu-214203`, koreksi catatan di atas:** pemilik: "Nanti mungkin masih akan lanjut dulu di kamu sampai 3 reviewer itu selesai bekerja. baru handoff. sekarnag kita pause dulu aja". Jadi saat lanjut, 214203 yang menyelesaikan tiga review (702, 716, 083001) dulu; serah terima ke 214204 sesudahnya.
- **17 Des ~11:30, `nukitu-214203`, serah terima ke `nukitu-214204`:** pemilik: "Meanwhile worker disini sedang bekerja, Menurutku tiket-tiket berikutnya sudah bisa dimulai. kamu sudah bisa mulai handoff". Papan tidak di-pause. Sudah mendarat: 261216220702 form pesanan (`0b92dba`), 261217083001 tambah libur (`2733988`). **Satu tiket masih dipegang 214203 sampai mendarat: 261216220716 identity bagian 1** (ditolak ronde 1 hanya karena satu cast, worker sedang memperbaiki; agent-agentnya hanya bisa di-resume dari 214203). 214204 jangan dispatch, resume, atau review apa pun untuk 716; 214203 mengabari sesudah ia mendarat. Semua tiket lain milik 214204: mulai dari skill agent-tickets, `agt status`, `agt next`. Agent idle yang disarankan `agt next` untuk reuse berasal dari sesi lama: dispatch yang baru. Jebakan: (1) hampir tiap land area bentrok di blok impor `app/mobile/shared/world/whole.ts` bila dua tiket area jalan bersamaan; konfliknya sepele tapi memakan satu putaran worker + review. (2) worker area masih sering tembus 230-260k konteks. (3) banding layar: folder hasil sendiri per agent, Mitra `--paralel 2`. (4) hook agt yang menyisipkan `export AGT_*` terus membuat auto mode tidak memberi putusan; jangan mengakali guard. (5) Gerbang MS-261215153101 dan MS-261216220601 menunggu pemilik, jangan diloloskan sendiri.
- **17 Des, `nukitu-214204`, serah terima ke `nukitu-214205`:** konteks 214204 lewat batas lunak. Papan tidak di-pause, tidak ada agent yang jalan. Sudah mendarat di sesi ini: 261217082901 pilihan jadwal (`0281873`), 261217083002 Mitra membaca jadwal (`7aa488c`), 261217082902 ubah pesanan (`2fdc2ef`); identity bagian 1 sudah mendarat lewat 214203 (`a5c505f`). Langkah pertama: (1) 261217083003 Admin membaca jadwal Mitra sudah di-submit, tinggal review ronde 1 (reviewer baru, Opus); catatan worker: teks sama, tetapi 14 tangkapan layar di luar baseline beda byte dan hanya satu pasang yang ia lihat dengan mata, minta reviewer melihat yang lain. (2) 261217083101 ganti kata sandi: DoD disegel dan tiket sudah di-`agt start`, worker tahap kerja belum diutus (login: Opus). (3) sesudah itu `agt next`: DoD 261217082903. Agent sesi ini tidak bisa di-resume dari sesimu: dispatch yang baru. Jebakan: rekaman banding Customer bisa beda satu keadaan karena mesin sibuk (rekam ulang sendirian sebelum dianggap regresi); penolakan auto mode karena hook `export AGT_*` masih berulang, biasanya lolos dengan resume sekali dan panggilan biasa, jangan mengakali guard. 6 tiket mendarat sejak full test hijau terakhir. Gerbang MS-261215153101 dan MS-261216220601 tetap menunggu pemilik.
- **17 Des, `nukitu-214205`:** pemilik: "Saya ingin, kalau tiket 261217083003, 261217082903, 261217083101 selesai, kita stop dulu saja." Selesaikan ketiganya sampai mendarat, lalu `agt pause`. Jangan DoD, start, atau dispatch tiket lain sebelum pemilik bilang lanjut.
- **17 Des, `nukitu-214205`, menggantikan catatan di atas:** pemilik: "Bisakah kita pause dulu SEMUA sekarang? biarkan saja di in_progress. tapi harus gracefully stop ya." **Papan di-pause.** Jangan `agt resume` sebelum pemilik bilang lanjut. Keadaan saat pause: 261217083003 ditolak ronde 1 (tes tidak menguji field khusus Admin), worker perbaikan baru diutus; 261217082903 di tahap kerja; 261217083101 (kata sandi) di tahap kerja. Belum ada yang mendarat di sesi ini.
- **17 Des, `nukitu-214205`, ketiga worker sudah berhenti (tidak ada agent yang jalan).** Sisa saat pemilik bilang lanjut (agent baru boleh dipakai, Handoff/log tiket di papan): 261217083003 perbaikan tes di `5c55247`, tinggal jalankan tiga sabotase reviewer, `agt redproof`, submit; 261217082903 kode di `0c983e5`, tinggal ulangi banding teks Customer (rekaman pertama beda satu blok, belum dipastikan flaky), 4 screenshot, Handoff, submit; 261217083101 kode di `7e9d1d4`, tinggal banding teks tiga aplikasi (alat di `/private/tmp/claude-501/s/069322166216/scratchpad/banding-261217083101`), submit.
