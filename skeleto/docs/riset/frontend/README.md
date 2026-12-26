# Riset: frontend yang siap dimodelkan

**Baca ini dulu kalau kamu sesi baru yang melanjutkan pekerjaan ini.**

Folder ini catatan kerja yang sedang berjalan, **bukan aturan Skeleto**. Aturan Skeleto tetap hanya `docs/konsep/`, `docs/proses/`, `docs/teknis/`. Isi folder ini pindah ke aturan, skill, dan agent setelah terbukti dan disetujui pemilik; sesudah semuanya pindah, folder ini dihapus.

Dimulai 16 Desember 2026. Bicara dengan pemilik dalam bahasa Indonesia, sapaan "kamu".

## Tujuan pemilik

Tujuan besar: **satu workflow utuh untuk membangun aplikasi dengan AI agent**, dari frontend sampai backend. Bagian backend sudah lama diriset dan menjadi Skeleto. Bagian frontend belum pernah diriset; itulah yang dikerjakan di sini.

Inti pekerjaan ini, dengan kata-kata pemilik: *"saya ingin mendapatkan bentuk frontend yang mudah dibaca oleh modeler. sehingga ada spesifikasi khusus pada frontend. Selain itu, kita juga bisa membuat modeler yang lebih baik dan membuat agent review khusus untuk masalah ini."*

Jadi tiga hasil, urut prioritas:

1. Spesifikasi frontend yang membuat frontend mudah dibaca modeler
2. Agent `modeler` yang lebih baik
3. Agent reviewer khusus untuk hasil modeler

Studi kasus: Nukitu, `/Users/mirza/Workspace/nukitu`, frontend di `app/`.

## Alur percakapan sampai ke sini

1. **Pertanyaan awal.** Pemilik punya alur development (`agent-tickets/docs/alur-development.html`) dengan dua jalur di langkah 5: frontend + controller, dan use case + gateway + entity. Ia ingin keduanya paralel, tetapi mendapati Request dan Response (termasuk bentuk error) harus stabil dulu. Bukankah kalau frontend sudah memisahkan tampilan, logic, dan data, bentuk itu seharusnya sudah jelas?
2. **Jawaban.** Pemisahan memberi tahu *data apa*, belum *bentuk persisnya*. Yang harus selesai sebelum paralel hanya kontraknya, bukan seluruh jalur frontend. Model mental: View, screen logic, port (interface backend = kontrak), adapter (mock atau HTTP).
3. **Modeler ternyata belum memenuhi itu.** Response error hasil modeler sebagian besar hilang, dan modeler tidak punya reviewer. Pemilik: entity, use case, dan controller hasil modeler idealnya sudah cocok dengan frontend, termasuk semua response sukses dan error.
4. **Satuan kerja.** Bukan per screen, form, submit, atau button. Satuannya satu method di interface backend = satu use case (sejalan dengan DEV-16).
5. **Label di frontend?** Dugaan awal pemilik: mungkin perlu komentar penanda ("ini form", "ini tabel") atau agent khusus pelabel. Kesimpulan: tidak perlu. Yang dibutuhkan adalah interface backend yang rapi.
6. **Pilot.** Atas usul pemilik: dua subagent menyamar sebagai modeler (plus tugas mengambil daftar penolakan) dan reviewer, di folder temp, satu area (`payout`). Hasilnya di [04-pilot-payout.md](04-pilot-payout.md).
7. **Sesudah pilot.** Pemilik meminta semuanya dicatat di folder ini, lalu **langsung mulai merapikan frontend payout** mengikuti draft spesifikasi (uji balik).

## Yang sudah diputuskan pemilik

- **Zero documentation external file** untuk aplikasi: di backend sudah tercapai, dan untuk frontend juga tidak boleh ada file dokumentasi khusus. Spesifikasi harus terpenuhi di kode. (Folder riset ini adalah catatan kerja di repo Skeleto, bukan dokumentasi aplikasi.)
- **Skeleto idealnya tidak terikat bahasa pemrograman**, dan spesifikasi frontend tidak terikat framework atau bahasa frontend.
- **Semua wording milik frontend.** Backend hanya mengirim data dan kode; ada satu mapping kode ke kalimat di frontend.
- **Percobaan dikerjakan di folder temp**, tidak merusak repo Nukitu.

- **Seluruh frontend Nukitu dirapikan lebih dulu, sekaligus** (16 Desember 2026, "Saya ingin totalitas"). Claude sempat menyarankan per area menjelang backend area itu; pemilik memilih semuanya di depan. Rencana urutannya: selesaikan payout dan uji balik, perbaiki aturan FE, jadikan skill, lalu rapikan semua area dengan skill itu (fondasi bersama serial, area-area paralel, ditutup sapuan antar area), di branch terpisah sampai pemilik menerimanya.

- **Aturan FE disetujui** dengan revisi dari uji balik: FE-1 sampai FE-8, dan FE-9 menjadi langkah sapuan antar area. Bentuk finalnya adalah skill `skeleto/skills/frontend/SKILL.md`; `01-spesifikasi-frontend.md` tinggal sebagai draft historis. FE-9 (aturan bisnis di berkas sendiri) dan FE-10 (titik perakitan) di skill ditambahkan 26 Desember 2026; FE-9 di folder riset ini adalah aturan lain, sapuan antar area.
- **`BusinessError` boleh ditambah `code`, `field`, `fill`.** Dikerjakan di estafet, tahap 3.

## Yang belum diputuskan

- Perubahan modeler dan agent reviewer masih draft. Belum ada yang diterapkan.
- Lima benturan di aturan Skeleto yang ditemukan agent pilot, di akhir [02-perubahan-modeler.md](02-perubahan-modeler.md).

## Isi folder

| File | Isi |
| --- | --- |
| [01-spesifikasi-frontend.md](01-spesifikasi-frontend.md) | draft sembilan aturan FE-1 sampai FE-9, masing-masing dengan bukti |
| [02-perubahan-modeler.md](02-perubahan-modeler.md) | draft perubahan `agents/modeler.md`, dan benturan aturan yang butuh pemilik |
| [03-agent-reviewer.md](03-agent-reviewer.md) | draft definisi agent reviewer |
| [04-pilot-payout.md](04-pilot-payout.md) | cara pilot dijalankan, brief agent kata per kata, hasil baseline |
| [05-kunci-jawaban-payout.md](05-kunci-jawaban-payout.md) | kunci penilaian area payout. **Jangan sampai terbaca oleh agent yang diuji.** |
| [06-uji-balik.md](06-uji-balik.md) | hasil sesudah frontend payout dirapikan, dan revisi usulan untuk aturan FE |
| [07-transkrip.md](07-transkrip.md) | ringkasan percakapan 16 Desember: pertanyaan, temuan, angka, keputusan |
| [08-estafet.md](08-estafet.md) | serah terima pekerjaan tahap 3-6 di Nukitu, dengan log antar sesi |

## Status dan langkah berikutnya

- [x] Pilot baseline: 2 modeler + 2 reviewer pada frontend apa adanya
- [x] Draft spesifikasi, perubahan modeler, agent reviewer
- [x] **Uji balik.** Rapikan frontend `payout` mengikuti FE-1 sampai FE-9 di folder temp, pastikan typecheck dan tes tetap hijau, lalu jalankan 2 modeler + 2 reviewer dengan **brief yang sama persis** dengan baseline. Hanya frontendnya yang berubah, supaya selisih hasilnya bisa diatribusikan ke spesifikasi. `modeler.md` yang baru **jangan** dipakai dulu di uji ini.
  - Perapian selesai: 23 menit, 53 file (+1308/−553), typecheck lulus, 1992/1992 tes. Hasilnya commit `92f57ac` di `/private/tmp/claude-501/s/549669372239/scratchpad/refactor/repo` (folder temp, bisa hilang saat restart).
  - Masukan untuk spesifikasi dari agent yang merapikan: FE-6 perlu berlaku per data, bukan per area (bacaan area lain masih bisa mengkredit Saldo); FE-7 perlu membedakan basi karena command sendiri vs aktor lain; FE-3 perlu menyebut kegagalan transport; FE-5 perlu mencakup status di `fill` dan di riwayat (satu regresi teks lolos typecheck dan semua tes, ketahuan hanya dengan membandingkan layar di browser); FE-9 perlu tegas apakah bacaan area lain cukup dinyatakan; FE-1/FE-8 perlu menyebut aktor System.
  - Modeler C, D dan dua reviewernya selesai. Hasil dan revisi usulan aturan FE di [06-uji-balik.md](06-uji-balik.md). Kesimpulan: spesifikasi bekerja; FE-9 tidak terbukti.
- [x] Bandingkan dengan baseline, laporkan ke pemilik
- [x] Aturan FE disetujui pemilik dan dijadikan skill: `skeleto/skills/frontend/SKILL.md`
- [ ] **Sedang berjalan: tahap 3 sampai 6 di Nukitu**, branch `frontend-bersih`, dengan agent-tickets, estafet lima sesi. Keadaan, mandat, dan log ada di [08-estafet.md](08-estafet.md). **Kalau kamu sesi baru, baca file itu.**

Kalau uji balik berhasil, pembahasan berikutnya bersama pemilik (urutan dari pemilik):

- [ ] Buat skill dari aturan FE: panduan untuk agent yang membangun frontend, dan bisa juga dipakai memperbaiki frontend yang sudah ada
- [ ] Refactor seluruh frontend Nukitu dengan skill itu
- [ ] Perbaiki agent modeler
- [ ] Buat agent reviewer

Tambahan yang diusulkan Claude, belum dibahas pemilik:

- [ ] `BusinessError` + `skeleto-express` membawa `code`, `field`, `fill` (prasyarat integrasi)
- [ ] Cek mesin untuk aturan FE yang bisa dihitung (misalnya setiap kode penolakan punya kalimat, layar tidak mengimpor mock), supaya tidak bergantung pada reviewer LLM
- [ ] Loop modeler dan reviewer: siapa menerima temuan, berapa putaran, kapan naik ke pemilik
- [ ] Adapter HTTP dan tes kontrak: tes yang sama dijalankan terhadap mock dan backend asli
- [ ] Pola refresh (FE-7) di produksi: baca ulang sesudah command, polling, atau SSE
- [ ] Data lintas area (FE-9): pilot per area tidak melihatnya utuh; perlu satu langkah sapuan antar area
- [ ] Masukkan semuanya ke `agent-tickets/docs/alur-development.html` sebagai langkah resmi ("bekukan kontrak" sebelum dua jalur paralel)
