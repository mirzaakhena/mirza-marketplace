# agent-tickets rules v1.0

**Status: aturan final, disetujui owner 2026-12-30.** Belum berlaku: sampai
`komponen.md`, kode, dan tes disesuaikan, yang berjalan adalah `komponen.md`.

Kurung di akhir aturan menunjuk asalnya di lampiran.

Diagram: https://claude.ai/artifact/7pbVsF3mVqtCfNvbsxkuEL

## 1. Dua mode

- `fast` membangun. `safe` memeriksa keamanan yang sudah ada dan tidak
  membangun fitur baru. Tidak ada mode lain.
- Urutan yang dianjurkan: `fast` membangun semua jalur utama; klien peminta
  aplikasi mencoba; sementara itu jalur tepi dikerjakan (bab 6) dan `safe`
  memeriksa bagian kritis dulu (bab 5).
- Bagian yang belum diperiksa `safe` tidak dipakai dengan uang atau data orang
  sungguhan. Alat hanya memperingatkan; keputusan rilis di owner.

## 2. Pelaku dan fase

| Agent | Tugas |
|---|---|
| foreman | Satu-satunya yang berbicara dengan owner; membagikan tiket, memicu tes penuh, melapor |
| analyst | Menulis tiket, mengisi wave, menyisir fungsi yang maknanya sama, mencatat keputusan |
| worker | Mengerjakan tiket. Satu worker baru per tiket |
| reviewer | Hanya di `safe`. Satu per tiket |

| Fase | `fast` | `safe` |
|---|---|---|
| `backlog` | Tiket ditulis, belum masuk wave | sama |
| `todo` | Masuk wave, menunggu giliran | Reviewer menyusun daftar, owner menyetujui |
| `in_progress` | Worker membangun jalur utama | Worker menulis tes tiap butir dan menutup celah |
| `review` | Sudah di main, menunggu pemeriksaan wave | Reviewer memeriksa, lalu pemeriksaan wave |
| `done` | Selesai. Tidak ada tes apa pun lagi | sama, bagiannya ditandai sudah diperiksa |
| `cancel` | Owner tidak menginginkannya lagi | sama |

## 3. Aturan `fast`

### Sebelum dikerjakan

1. Semua pekerjaan lewat tiket, kecuali **minor change**, yang dikerjakan
   foreman. Syaratnya keempatnya: sudah jelas tanpa menyelidiki; paling banyak
   2 berkas dan sekitar 20 baris (dokumen tidak dibatasi); tidak menyentuh
   uang, login, hak akses, data tersimpan, atau aturan bisnis; tidak mengubah
   logika. Sebelum commit `minor:` cukup pemeriksaan tipe, dokumen tanpa
   pemeriksaan. Merah: dibatalkan dan dijadikan tiket. (F-01)
2. Kata-kata owner diteruskan utuh ke analyst, terpisah dari temuan foreman.
   Analyst menulis semua tiket. (F-02)
3. Analyst lebih dulu mencari tiket yang hasilnya sama (diperluas, tidak
   digandakan) atau bertentangan. (F-03)
4. Isi tiket pendek: judul, latar 1–2 baris, permintaan 1–3 kalimat; untuk bug,
   langkah memunculkannya. Tiket penggabungan fungsi boleh panjang. Tiket tidak
   punya `Done when` dan `Out of scope`. (F-04, F-08)
5. Tiket tinggal di `backlog` hanya bila owner bilang nanti, atau tidak bisa
   dimulai tanpa keputusan owner. (F-05)
6. Sekelompok tiket disebut **wave**, paling banyak 10; tiket penggabungan di
   luar hitungan. Analyst memilih, yang disebut owner didahulukan. Istilah
   milestone dan group tidak ada. (F-06, F-07)
7. Isi tiket dikunci saat `in_progress`. Sesudahnya, perubahan menjadi tiket
   baru. (F-09)
8. Tiket dimulai menurut urutan wave, `blocked_by` (termasuk tiket yang
   mengubah berkas sama), dan paling banyak 3 bersamaan. (F-07, F-10)

### Dikerjakan

9. Setiap tiket punya worktree sendiri. Worker tidak menyentuh main, tidak
   push, tidak berbicara dengan owner atau agent lain. (F-11)
10. Worker membangun jalur utama, menjalankannya sekali, menulis satu tes, lalu
    berhenti. Pengaman dasar tetap wajib: cek pemilik data, cek status, dan
    penolakan yang sudah disebut rancangannya, tanpa tes tambahan. Kasus tepi
    lain dan perapian tidak dikerjakan. (F-08, F-12)
11. Yang belum diputuskan bisnis, juga tentang uang dan akses, dipilih worker
    dan ditandai `Assumption`. Yang dibutuhkan tetapi belum ada dibuat
    secukupnya. Masalah di luar tiket ditandai `TechDebt Shortcut release`.
    (F-13, F-14, F-15)

### Diserahkan

12. Alat menggabungkan main ke tiket, menjalankan tes tiket itu dan pemeriksaan
    statis sekali, lalu land ke main, satu tiket per satu waktu. Konflik atau
    merah: tetap `in_progress` pada worker yang sama. (F-18, F-19, F-20)
    Pemeriksaan statis berarti pemeriksaan tipe dan pemeriksaan
    proyek yang bukan tes.

### Menutup wave

13. Sesudah semua tiket wave di `review`, analyst menyisir fungsi yang maknanya
    sama; bila ada, satu tiket penggabungan di wave itu. (F-22)
14. Wave berikutnya dimulai begitu penggabungan masuk main. `blocked_by` dan
    wave berikutnya menunggu "sudah di main", bukan `done`. (F-24)
15. Tes penuh sekali, dan alur utama dicoba lewat jalan penggunanya (layar,
    API, atau perintah; dilewati bila tidak ada). (F-23, F-24)
16. Yang rusak menjadi tiket bug. Yang mematikan alur utama masuk wave yang
    sedang berjalan; bug lain masuk wave sesudahnya dan tidak menahan. (F-25)
17. Seluruh wave menunggu di `review` sampai tes penuh hijau dan bug yang
    mematikan alur utama beres, lalu `done` bersama. (F-23)
18. Laporan wave: yang bisa dicoba; yang rusak atau belum selesai dan kapan
    dikerjakan; asumsi dan utang tentang uang, hak akses, data pribadi, atau
    penghapusan data; bagian kritis yang belum diperiksa `safe`. Tidak menahan
    apa pun. (F-26)

## 4. Gagal dan batal

1. Kegagalan yang sama tiga kali, di tahap mana pun, termasuk tes yang melewati
   batas waktu, atau enam penyerahan gagal berturut-turut apa pun sebabnya:
   berhenti dan lapor. Tidak ada worker pengganti kecuali owner meminta.
   (F-16, F-21, U-13)
2. Tiket yang berhenti, beserta yang bergantung padanya, keluar dari wave dan
   menunggu owner. Kecuali tiket bug yang mematikan alur utama: wave tertahan.
3. Hanya owner yang membatalkan, sebelum tiket masuk main. Bila ada yang
   menunggunya, foreman menanyakan ikut dibatalkan atau tetap; bila tetap,
   analyst menyesuaikan isinya. Yang sudah di main dihapus lewat tiket baru.
   (F-27)

## 5. `safe`

1. Satu tiket untuk satu bagian. Urutan bagian: uang, login, izin, data
   pribadi, penghapusan. (K-06)
2. `safe` punya wave sendiri, batas 10 tiket, tidak dicampur dengan `fast`, dan
   dijalankan di waktu yang owner pilih. Wave `safe` dimulai
   hanya bila owner memintanya, dan batas 3 bersamaan dipakai berdua.
3. Reviewer menyusun daftar "yang tidak boleh terjadi", termasuk sambungan ke
   bagian lain; hak akses ditulis "hanya ... yang boleh ...". Owner mencoret,
   menambah, dan menyetujui sebelum dikerjakan. (K-04, K-15)
4. Worker menulis tes tiap butir. Celah dibuktikan dengan tes merah lebih dulu,
   lalu kodenya diperbaiki, bukan tesnya. Butir yang keliru dilaporkan.
   Worker membuktikan tes di berkas sensitif bisa merah. (K-07, K-13)
5. Penyerahan sama seperti `fast` (aturan 12). Kode yang berubah sesudah
   diserahkan diserahkan ulang. (K-21)
6. Di `review`, reviewer yang sama membaca kelengkapan tes tanpa menjalankan;
   bila kurang, dikembalikan. Lalu mencoba membobol, dan merusak pengaman di
   salinan untuk melihat tesnya merah. (K-16)
7. Temuan diukur dari daftar yang disetujui. Di luar itu ditulis sebagai
   `TechDebt`. (K-17, K-20)
8. Wave ditutup seperti `fast` (tes penuh, lalu `done` bersama).
9. Alat mencatat berkas yang diperiksa. Bila berubah, statusnya "berubah sejak
   diperiksa" dan hanya yang berubah diperiksa ulang. Status tampil di viewer
   dan bisa ditanyakan ke agent; bertanya tidak menjalankan pemeriksaan.

## 6. Jalur tepi: revisit

1. Setiap tiket punya penanda `pass`, diisi alat: `1` jalur utama saja, `2` dan
   seterusnya sudah dipertajam. Viewer menampilkannya.
2. Saat tidak ada lagi tiket jalur utama yang bisa dikerjakan, analyst mengurutkan
   bagian yang jalur tepinya belum disentuh; foreman menawarkannya sekali.
3. Yang dipilih owner menjadi tiket baru yang menunjuk tiket asal, di wave
   berikutnya, dan boleh berulang. `Assumption` tentang uang dan akses
   didahulukan.
4. Sesudah tiket revisit selesai, alat memperbarui `pass` tiket asalnya.
   Dihitung saat `done`, bukan saat masuk main. (R-01)
5. Owner bisa menanyakan status jalur tepi kapan saja, juga sesudah tawaran
   itu dijawab "nanti". Jawabannya per bagian; bertanya tidak memulai pekerjaan
   apa pun. (R-01)

## 7. Berlaku di kedua mode

1. Hanya foreman yang berbicara dengan owner. (U-01)
2. Satu pertanyaan per pesan, dengan contoh, pilihan, dan saran; pilihan teknis
   tidak ditanyakan. Bila owner meminta, boleh sampai tiga yang tidak saling
   bergantung, untuk saat itu saja. (U-02)
3. Setiap pertanyaan disimpan di `questions/` sampai dijawab. Selama ada,
   pesan foreman ditutup satu baris pengingat yang hanya menghitung yang
   menunggu jawaban. (U-03, U-04)
4. Label di kode: `Assumption`, `Decision`, `TechDebt`. (U-05)
5. Alat menulis log kejadian tiap tiket. Pelajaran umum di `lessons.md`,
   berbatas, dirapikan analyst. Keputusan owner lintas tiket dicatat di
   `notes/`. (U-06, U-07, U-08)
6. Laporan worker dan reviewer: satu baris status, paling banyak tiga baris
   catatan. (U-09)
7. Agent yang konteksnya terlalu besar diganti; reviewer pengganti melanjutkan
   dari daftar yang disetujui. (U-10)
8. Di atas batas lunak, foreman tidak mengambil tiket baru lalu menyerahkan ke
   sesi baru; bila `todo` tinggal satu, diselesaikan dulu. Tidak
   di atas batas keras. (U-11)
9. Owner boleh menjeda seluruh papan; agent menuntaskan langkahnya dulu. (U-12)
10. Model foreman, worker, analyst, dan reviewer diatur per proyek. (U-14)

---

# Lampiran: riwayat wawancara

Catatan apa adanya. Bila berbeda dengan bab 1 sampai 7, yang di atas berlaku.

### Daftar F: yang dilakukan mode `fast`

#### backlog

| Id | Aturan sekarang | Pelaku | Asal | Putusan |
|---|---|---|---|---|
| F-01 | Semua pekerjaan lewat tiket, sekecil apa pun. Foreman tidak menulis kode atau tiket | foreman | TKT-2, TKT-6 | ubah |
| F-02 | Permintaan owner diteruskan apa adanya ke analyst, yang menulis semua tiket | foreman, analyst | AGT-19, OWN-16 | pakai |
| F-03 | Sebelum menulis, analyst mencari tiket yang hasilnya sama (diperluas, tidak digandakan) dan yang bertentangan | analyst | AGT-20, AGT-21 | pakai |
| F-04 | Isi tiket pendek: judul, latar 1–2 baris, permintaan 1–3 kalimat; untuk bug, langkah memunculkannya | analyst | TKT-5 | pakai |
| F-05 | Yang bisa nanti tinggal di `backlog`: menurut kata owner, atau menurut kalimat tahap proyek (`current_stage`) | analyst | MIL-19 | ubah |
| F-06 | Analyst memilih isi wave, bukan owner: paling banyak 5 tiket di wave pertama, lalu 10 | analyst | MODE-11 | ubah |
| F-07 | Tiket tentang bagian yang sama dikelompokkan, paling banyak 3, untuk satu worker | analyst | MODE-15 | anulir |

#### todo

| Id | Aturan sekarang | Pelaku | Asal | Putusan |
|---|---|---|---|---|
| F-08 | Alat menulis syarat selesai yang sama di setiap tiket: alur utamanya jalan dengan satu tes hijau, dan pemeriksaan proyek lolos | alat | MODE-2 | ubah |
| F-09 | Isi tiket dikunci begitu masuk `todo`. Sesudah itu hanya owner yang mengubahnya | alat, owner | DOD-23, MODE-2 | ubah |
| F-10 | Tiket dimulai menurut urutan wave, ketergantungan, dan batas pekerjaan bersamaan (`max_parallel`) | foreman | AGT-10, AGT-11, MODE-10 | pakai |

#### in_progress

| Id | Aturan sekarang | Pelaku | Asal | Putusan |
|---|---|---|---|---|
| F-11 | Setiap tiket dikerjakan di worktree sendiri. Worker tidak menyentuh main, tidak push, dan tidak berbicara dengan owner atau agent lain | worker | AGT-27 sampai AGT-31 | pakai |
| F-12 | Worker membangun alur utama, menjalankannya sekali, menulis satu tes, lalu berhenti. Kasus tepi dan perapian tidak dikerjakan | worker | MODE-8 | pakai |
| F-13 | Yang belum diputuskan bisnis, juga tentang uang dan akses, dipilih worker dan ditandai `Assumption`. Tidak ada yang menunggu | worker | MODE-8 | pakai |
| F-14 | Yang dibutuhkan tetapi belum ada dibuat secukupnya di tiket itu juga | worker | MODE-8 | pakai |
| F-15 | Masalah di luar tiket ditandai `TechDebt Shortcut release`, tidak diperbaiki | worker | LBL-26, MODE-8 | pakai |
| F-16 | Kegagalan yang sama tiga kali, atau enam penyerahan gagal berturut-turut: berhenti dan lapor `NOT-DONE`. Tidak ada worker pengganti kecuali owner memintanya | worker, foreman | MODE-8, MODE-13 | ubah |
| F-17 | Satu worker mengerjakan tiket sekelompok satu per satu. Ia diganti sesudah tiga tiket, atau bila konteksnya melewati 90 ribu token | foreman | MODE-15 | anulir |

#### review

| Id | Aturan sekarang | Pelaku | Asal | Putusan |
|---|---|---|---|---|
| F-18 | Saat diserahkan, alat menjalankan tes tiket itu dan tes cepat proyek. Hijau berarti lolos, tanpa reviewer | alat | MODE-4, TEST-3 | ubah |
| F-19 | Penggabungan ke main (land) dijalankan alat satu per satu, dengan tes yang sama pada hasil gabungannya | foreman, alat | LIFE-5, LIFE-8, LIFE-9 | pakai |
| F-20 | Bentrok atau tes merah: kembali ke worker yang sama | worker | LIFE-T20 | ubah |
| F-21 | Tiga kali merah atau enam kali dikembalikan saat land: tiket dihentikan dan menunggu owner | foreman | MODE-8 | ubah |

#### done

| Id | Aturan sekarang | Pelaku | Asal | Putusan |
|---|---|---|---|---|
| F-22 | Sesudah semua tiket wave masuk main, analyst menyisir fungsi yang maknanya sama. Bila ada, satu tiket penggabungan | analyst | MODE-12a | pakai |
| F-23 | Tes penuh dijalankan sekali per wave | foreman | MODE-12b | pakai |
| F-24 | Satu agent mencoba alur utama wave itu dari layar | analyst baru | MODE-12c | ubah |
| F-25 | Yang rusak menjadi tiket bug di wave berikutnya | analyst | MODE-12 | ubah |
| F-26 | Laporan singkat ke owner: yang jalan, yang gagal, asumsi, dan utang rilis. Tidak menahan apa pun | foreman | MODE-14 | ubah |

#### cancel

| Id | Aturan sekarang | Pelaku | Asal | Putusan |
|---|---|---|---|---|
| F-27 | Hanya owner yang membatalkan, sebelum tiketnya masuk main. Tiket yang menunggunya dikaji ulang analyst | owner, analyst | LIFE-T27, AGT-50, AGT-51 | ubah |

### Daftar K: yang hanya ada di `balanced` dan `safe`

Kolom "Mode": B untuk `balanced`, S untuk `safe`.

#### backlog

| Id | Aturan sekarang | Mode | Asal | Putusan |
|---|---|---|---|---|
| K-01 | Owner memilih milestone setiap tiket; foreman menawarkannya sekali per permintaan | B, S | MIL-8 | anulir |
| K-02 | Permintaan besar dipecah menjadi beberapa milestone berurutan, masing-masing sekitar 10 tiket | B, S | MIL-17 | anulir |
| K-03 | Tiket yang hanya menyangkut kata, warna, atau tata letak ditandai ringan: tanpa reviewer | B, S | DOD-26 sampai DOD-28 | anulir |

#### todo

| Id | Aturan sekarang | Mode | Asal | Putusan |
|---|---|---|---|---|
| K-04 | Worker membaca kode, lalu menulis syarat selesai (Done when), batasnya (Out of scope), dan sedalam apa dibuktikan | B, S | DOD-12, DOD-15 | ubah |
| K-05 | Reviewer menyepakati DoD sebelum koding; paling banyak dua kali bolak-balik, lalu owner | B (berisiko), S | DOD-13, DOD-32 | anulir |
| K-06 | Worker menyebut risiko tiket: uang, login, izin, data pribadi, penghapusan. Tanpa risiko: DoD pendek dan langsung sah | B | MODE-2, MODE-4 | ubah |
| K-07 | Untuk bug, worker membuktikan dulu bahwa bugnya muncul | B, S | DOD-8 | pakai |
| K-08 | Pertanyaan bisnis menahan tiket sampai owner menjawab | B, S | DOD-10, LIFE-T4 | anulir |
| K-09 | Ada yang harus masuk main lebih dulu: tiket berhenti dan menunggu tiket prerequisite | B, S | DOD-19, DOD-20 | anulir |
| K-10 | Tiket yang terlalu besar dipecah analyst | B, S | DOD-11, AGT-22 | anulir |
| K-11 | Worker dipakai lagi untuk tiket lain yang berhubungan, juga lintas milestone | B, S | AGT-40, AGT-42 | anulir |

#### in_progress

| Id | Aturan sekarang | Mode | Asal | Putusan |
|---|---|---|---|---|
| K-12 | Celah tentang uang, data, atau akses menghentikan tiket sampai owner menjawab | B, S | DOD-18 | anulir |
| K-13 | Bila tiket menyentuh berkas sensitif, worker membuktikan tesnya bisa gagal sebelum menyerahkan (red-proof) | B, S | REV-17, REV-18 | pakai |
| K-14 | Worker yang gagal dua atau tiga kali di tempat yang sama diganti worker baru | B, S | AGT-44 | anulir |

#### review

| Id | Aturan sekarang | Mode | Asal | Putusan |
|---|---|---|---|---|
| K-15 | Satu reviewer per tiket memeriksa hasil terhadap setiap butir DoD | B, S | AGT-38, REV-7 sampai REV-9 | ubah |
| K-16 | Reviewer sengaja merusak kode di salinan untuk melihat apakah tesnya ikut merah (sabotage check) | B (berisiko), S | REV-16, REV-19 | pakai |
| K-17 | Reviewer hanya boleh menolak dengan menunjuk DoD | B, S | REV-1 | ubah |
| K-18 | Tiket tanpa risiko direview sekali, dan ditolak hanya bila hal utamanya tidak jalan atau ada yang rusak | B | MODE-4 | anulir |
| K-19 | Sesudah dua penolakan, owner memilih: diperbaiki lagi, worker baru, atau diterima apa adanya | B, S | REV-4, REV-21 | anulir |
| K-20 | Kekurangan di luar DoD ditulis reviewer sebagai label, bukan alasan menolak | B, S | REV-3, REV-13 | pakai |
| K-21 | Perubahan sesudah penyerahan harus diserahkan ulang | B, S | REV-22 | pakai |
| K-22 | Tiket tanpa reviewer yang ternyata menyentuh berkas sensitif, atau tiket ringan yang mengubah terlalu banyak berkas, mendapat reviewer saat land | B, S | DOD-29, MODE-5 | anulir |
| K-23 | Selama backend masih mock (`prototype`), yang dihitung risiko lebih sedikit | B | MODE-9 | anulir |

#### done

| Id | Aturan sekarang | Mode | Asal | Putusan |
|---|---|---|---|---|
| K-24 | Tes penuh dijalankan saat tiket terakhir milestone digabung | B, S | TEST-8 | anulir |
| K-25 | Milestone ditutup owner: tes penuh lolos, utang lunas atau diterima, dan pemeriksaan manual sudah dilihat | B, S | MIL-12 sampai MIL-14 | anulir |
| K-26 | Bug dari tes penuh masuk milestone yang sama, sehingga milestone itu terbuka lagi | B, S | MIL-10 | anulir |
| K-27 | Di antara milestone, foreman menawarkan tes penuh kepada owner | B, S | TEST-9 | anulir |

`cancel` tidak punya aturan khusus di `balanced` dan `safe`; lihat F-27.

### Daftar U: yang sama di semua mode

| Id | Aturan sekarang | Asal | Putusan |
|---|---|---|---|
| U-01 | Hanya foreman yang berbicara dengan owner | OWN-1 sampai OWN-3 | pakai |
| U-02 | Foreman bertanya satu hal per pesan, dengan contoh, pilihan, dan saran. Pilihan teknis tidak ditanyakan | OWN-5, OWN-12 | ubah |
| U-03 | Setiap pertanyaan ke owner disimpan sebagai satu berkas di `questions/` sampai dijawab | OWN-21 sampai OWN-27 | pakai |
| U-04 | Selama ada pertanyaan terbuka, setiap pesan foreman ditutup satu baris pengingat | OWN-14 | ubah |
| U-05 | Penjelasan tinggal di kode sebagai label: `Assumption`, `Decision`, `TechDebt`, `Gap`, `Recommendation` | LBL-1 sampai LBL-14 | ubah |
| U-06 | Setiap tiket punya log kejadian yang ditulis alat, bukan agent | REC-1 sampai REC-4 | pakai |
| U-07 | Pelajaran umum dari worker disimpan di `lessons.md`, dengan batas jumlah; analyst merapikannya | REC-5 sampai REC-8 | pakai |
| U-08 | Analyst mencatat percakapan dan keputusan owner di `notes/` bila diminta foreman | AGT-16 sampai AGT-18 | pakai |
| U-09 | Laporan worker ke foreman paling banyak satu baris status dan tiga baris catatan | REC-9 | pakai |
| U-10 | Agent yang konteksnya terlalu besar tidak dipakai lagi, dan diganti yang baru | AGT-45, AGT-45b | pakai |
| U-11 | Foreman yang konteksnya penuh berhenti mengambil pekerjaan baru, lalu menyerahkan ke sesi baru | AGT-45a sampai AGT-45g | ubah |
| U-12 | Owner boleh menjeda seluruh papan. Agent menuntaskan langkahnya dulu, tidak dihentikan paksa | AGT-53 sampai AGT-57 | pakai |
| U-13 | Tes yang dua kali melewati batas waktu menghentikan tiketnya sampai owner memutuskan | TEST-15 | ubah |
| U-14 | Model tiap peran diatur per proyek (`models`) | AGT-48a | ubah |

### Putusan owner

Setiap jawaban dicatat di sini dengan tanggal dan kata-kata owner.

#### F-01: ubah (2026-12-29)

Hal sepele (minor change) dikerjakan foreman langsung, tanpa tiket. Pekerjaan
lain tetap lewat tiket.

> "Menurut saya untuk "hal sepele" foreman bisa langsung turun tangan untuk
> membereskan, tidak perlu tiket. tidak ada masalah dengan konteks foreman yang
> lebih cepat penuh karena kita sudah punya `agt foreman` yang akan mendaur
> ulang siklus foreman. Namun disini yang perlu diperhatikan adalah definisi
> dari "hal sepele" itu sendiri perlu dipertegas."

**Definisi, disetujui owner 2026-12-29.** Istilahnya **minor change**. Sebuah
perubahan disebut minor change bila ketiganya terpenuhi; satu saja tidak,
berarti tiket:

1. Sudah jelas: foreman sudah tahu penyebabnya, tempatnya, dan perbaikannya,
   tanpa menyelidiki atau memilih.
2. Kecil: paling banyak 2 berkas dan sekitar 20 baris. Tes dan berkas yang
   dihasilkan alat tidak dihitung.
3. Tidak berisiko: tidak menyentuh uang, login, hak akses, data tersimpan,
   atau aturan bisnis.

Perubahan dokumen (`README.md`, `CLAUDE.md`, dan dokumen pendukung lain) juga
minor change. Tafsiran penyusun: batas berkas dan baris tidak berlaku untuk
dokumen.

Foreman menjalankan tes cepat, lalu membuat commit dengan awalan `minor:`. Bila
tesnya merah, perubahannya dibatalkan dan dijadikan tiket.

> "saya setuju dengan definisi itu. ditambahn lagi dengan perubahan pada
> dokumen misal README.md atau CLAUDE.md atau dokumen pendukung lainnya. Tapi
> penandanya jangan `sepele:` lah berikan nama yang lebih proper dalam bahasa
> inggris."

Nama `minor:` dipilih penyusun atas permintaan itu.

#### F-02: pakai (2026-12-29)

Dengan praktik yang sudah berjalan ditulis resmi: kata-kata owner dikutip utuh,
dan fakta yang ditemukan foreman ditulis terpisah dari kutipan itu. Analyst
tetap menulis semua tiket. Minor change (F-01) tidak lewat analyst.

> "a"

#### F-03: pakai (2026-12-29)

> "a"

#### F-04: pakai (2026-12-29)

Dengan pengecualian: tiket penggabungan fungsi (F-22) boleh panjang, karena
isinya daftar fungsi yang harus digabung.

> "a"

#### F-05: ubah (2026-12-29)

`current_stage` dihapus. Tiket tinggal di `backlog` hanya bila owner bilang
nanti, atau bila pekerjaannya tidak bisa dimulai tanpa keputusan owner.

> "b. saya justru ingin mereduksi aturan."

Arahan ini berlaku untuk seluruh wawancara: bila sebuah aturan tidak terbukti
dipakai, saran bawaannya adalah menghapusnya.

#### F-06: ubah (2026-12-29)

Satu batas saja: paling banyak 10 tiket per wave, juga di wave
pertama. Tiket penggabungan fungsi (F-22) di luar hitungan itu. Analyst tetap
memilih, dan tiket yang disebut owner didahulukan.

> "b"

#### F-07 dan F-17: anulir (2026-12-29)

Tidak ada lagi kelompok. Satu tiket dikerjakan satu worker baru. Tiket yang
bergantung pada tiket lain, atau mengubah berkas yang sama, menunggu lewat
`blocked_by`.

Dasarnya, di Nukitu dari 75 kali giliran tiket berikutnya di sebuah kelompok,
hanya 8 yang dilanjutkan worker yang sama.

> "saya pilih b."

#### Istilah: hanya `wave` (2026-12-29)

`wave` adalah paling banyak 10 tiket yang dikerjakan bersamaan, lalu dites dan
dilaporkan sekali. Istilah `milestone` dan `group` dihapus, juga dari kode,
tes, dan papan yang sudah ada. Daftar K masih menyebut milestone, karena baris
di sana menggambarkan aturan yang berlaku sekarang.

> "Kita harus menempatkan istilah sesuai dengan cara kerjanya. saya setuju
> pakai `wave`. meskipun kita harus mengganti kata milestone di banyak tempat.
> ini artinya kita hanya mengenal satu istilah saya : `wave`. Tidak ada
> milestone dan tidak ada group."

#### F-08: ubah (2026-12-29)

Syarat selesai tetap berlaku untuk setiap tiket, tetapi ditulis sekali di
petunjuk worker dan tidak disalin ke tiket: alur utamanya jalan dengan satu tes
hijau, dan pemeriksaan proyek lolos. Kasus tepi dan perapian di luar lingkup.

> "b. Tapi apakah ini artinya `done when` dihapus, atau jadi opsional?"

Bagian `Done when` dan `Out of scope` dihapus dari tiket, bukan opsional. Yang
khas dari sebuah tiket, termasuk batasnya, ditulis di Request. Syarat rinci
untuk use case yang sangat kritis diputuskan di K-04.

> "Ok hapus saja."

#### F-09: ubah (2026-12-29)

Isi tiket dikunci saat masuk `in_progress`, bukan `todo`. Selama `backlog` atau
`todo`, analyst boleh memperbaiki dan memperluasnya (juga untuk F-03). Sesudah
`in_progress` isinya tidak berubah: bila owner berubah pikiran, tiketnya
dibatalkan dan ditulis yang baru, atau perubahannya menjadi tiket lanjutan.
Amend dihapus.

> "b"

#### F-10: pakai (2026-12-29)

Batas bawaan tetap 3 tiket bersamaan. Usul owner untuk menambah worker dengan
antrean tes dibahas bersama F-18.

> "saya pilih a."

#### F-18: ubah, dan F-23: pakai (2026-12-29)

Setiap tiket hanya menjalankan tes bagian yang sedang dibuat, ditambah
pemeriksaan tipe. Tes cepat proyek yang menjalankan hampir semua tes di setiap
tiket dihapus. Tes penuh dijalankan sekali, saat wave selesai. Kerusakan di
bagian lain baru ketahuan di sana dan menjadi tiket bug.

Dasarnya, di Nukitu tes cepat proyek rata-rata 95 detik dan jalan hampir 3 kali
per tiket, sedangkan tes tiketnya sendiri 19 detik.

> "saya ingin test yang dilakukan bukan test penuh, melainkan test bagian yang
> memang sedang didevelop saja. test penuh akan dilakukan saat satu wave
> selesai."
>
> "saya setuju b."

Sesudah ini diterapkan, lama tes diukur lagi sebelum memutuskan apakah batas
worker (F-10) dinaikkan.

#### F-11: pakai (2026-12-29)

> "a"

#### F-12: pakai (2026-12-29)

Ditulis sebagai satu aturan dengan F-08, karena isinya sama.

> "a. saya memang menghendaki cepat. Tapi apakah semua yang sudah selesai ini
> bisa ditandai bahwasanya kasus tepinya belum di test supaya nanti ada
> "revisit" ke kode yang bersangkutan. Nantinya kasus tepi untuk bagian kode
> yang sama, bisa jadi tiket baru yang dikerjakan di wave yang paling terakhir.
> Sebagaimana ide awal saya soal teknik development seperti melakukan rendering
> gambar, ada proses revisit ke titik sebelumnya untuk mempertajamnya. tapi
> untuk proses rendering pertama, abaikan saja kasus tepi"

Kasus tepi dikerjakan lewat revisit; lihat R-01.

#### R-01 (aturan baru): revisit (2026-12-29)

1. Setiap tiket punya penanda `pass`, diisi alat. `1`: jalur utama saja, jalur
   tepi belum disentuh. `2` dan seterusnya: sudah dipertajam.
2. Saat wave selesai dan tidak ada lagi tiket jalur utama yang bisa dikerjakan,
   analyst mencari tiket yang jalur tepinya belum disentuh, membaca kode bagian
   itu, dan mengurutkan yang paling perlu.
3. Foreman menawarkan daftarnya ke owner, sekali setiap kali pekerjaan habis.
   Bila owner bilang nanti, tidak diulang sampai ada wave baru yang selesai.
4. Yang dipilih owner menjadi tiket baru yang menunjuk tiket asalnya, dan masuk
   wave berikutnya. Tiket lama tidak dibuka lagi. Revisit boleh beberapa kali.
5. Begitu tiket revisit masuk main, alat memperbarui `pass` di semua tiket asal
   yang ditunjuknya, supaya bagian itu tidak ditawarkan lagi seolah belum
   disentuh.
6. Viewer menampilkan `pass` di setiap tiket.

> "bagaimana kalau penandanya ada di tiket itu sendiri? [...] Dan jalur tepipun
> sebenarnya bisa beberapa kali revisit juga kan ya?"
>
> "saya tidak akan ingat bagian ini kecuali ditampilkan di viewer atau yang
> paling bagus adalah ditawarkan oleh foreman dari hasil analisa analyst"

> "Ya. tapi setiap "tiket pertama" yang sudah diselesaikan bagian yang mengurus
> jalur tepi, perlu di update lagi supaya alat tidak salah paham."

#### F-13: pakai (2026-12-29)

Berlaku juga untuk uang dan hak akses. Ini mencabut kesepakatan lama di
`proses-development.md` §3 butir 5, yang melarang bentuk data tersimpan, hak
akses, transaksi, dan perhitungan uang dibuat asal di putaran pertama. Saat
revisit (R-01), `Assumption` tentang uang dan akses didahulukan.

> "a."

#### F-14: pakai (2026-12-29)

> "a"

#### F-15: pakai (2026-12-29)

> "a"

#### F-16 dan F-21: ubah, dilebur (2026-12-29)

Satu hitungan untuk semua tahap: kegagalan yang sama tiga kali, saat
mengerjakan, menyerahkan, atau land, berarti berhenti dan lapor. Tiket lain
tetap jalan, dan foreman menyebutkannya di laporan wave. Tidak ada worker
pengganti kecuali owner memintanya.

> "b"

#### F-19: pakai (2026-12-29)

Tesnya mengikuti F-18: tes tiket itu dan pemeriksaan tipe. Minor change (F-01)
dikecualikan: foreman boleh commit langsung ke main.

> "a"

#### F-20: ubah (2026-12-29)

Tiket yang kembali saat land selalu dibereskan worker baru, yang menerima
tiketnya, kode di branch-nya, dan pesan gagalnya. Di Nukitu itu sudah terjadi
di 10 dari 10 tiket yang kembali.

> "b"

#### F-22: pakai (2026-12-29)

Setiap wave, sebelum tes penuh.

> "a"

#### F-24: ubah (2026-12-29)

Alur utama wave dicoba lewat jalan yang dipakai penggunanya: lewat layar bila
ada layarnya; lewat API atau perintahnya bila tidak ada layar tetapi bisa
dipakai dari luar; dilewati bila tidak ada yang bisa dipakai dari luar. Agent
yang mencoba menentukannya sendiri dari isi tiket.

Wave berikutnya tidak menunggu. Begitu tiket penggabungan (F-22) masuk main,
atau tidak ada yang perlu digabung, wave baru dimulai. Tes penuh (F-23) dan
percobaan ini berjalan di sampingnya. Ini mengubah syarat di F-10: yang
ditunggu wave baru hanya penyisiran dan penggabungan wave sebelumnya.

> "tapi tidak semua case ada layarnya kan ya?"
>
> "saya setuju : b"

#### F-25: ubah (2026-12-29)

Bug yang mematikan alur utama masuk ke wave yang sedang berjalan. Bug lain masuk
wave sesudahnya. Ukurannya: apakah alur utamanya masih bisa diselesaikan. Bug
yang memenuhi syarat minor change (F-01) dibereskan foreman tanpa tiket.

> "b"

#### F-26: ubah (2026-12-29)

Laporan wave berisi tiga bagian: yang sekarang bisa dicoba owner; yang rusak
atau belum selesai, dan kapan dikerjakan; asumsi dan utang tentang uang, hak
akses, data pribadi, atau penghapusan data (bagian ini dihilangkan bila tidak
ada). Asumsi lain tetap di kode dan ditunjukkan bila owner bertanya. Laporan
keluar sesudah tes penuh dan percobaan selesai, dan tidak menahan apa pun.

> "b"

#### F-27: ubah (2026-12-29)

Hanya owner yang membatalkan, sebelum tiketnya masuk main. Bila ada tiket lain
yang menunggunya, foreman menyebutkannya sebelum membatalkan dan menanyakan
apakah ikut dibatalkan atau tetap dikerjakan; bila tetap, analyst menyesuaikan
isinya (F-09). Yang sudah masuk main tidak dibatalkan: dibuat tiket untuk
menghapusnya. Prosedur kajian ulang (AGT-50, AGT-51) dihapus.

> "b"

#### Dua mode: `fast` dan `safe` (2026-12-30)

Hanya ada dua mode; `balanced` tidak ada. `fast` membangun, `safe` memeriksa
yang sudah ada. `safe` tidak membangun fitur baru.

Urutan yang dianjurkan:

1. `fast` membangun semua fitur sampai jalur utamanya jalan.
2. Sesudah itu internal user mencoba. Artinya klien yang meminta aplikasinya,
   bukan pengguna sungguhan.
3. Sementara itu jalur tepi dikerjakan (R-01), dan `safe` memeriksa bagian yang
   kritis lebih dulu, lalu menjalar ke bagian lain.

> "Menurut saya tetap a. Kita melakukan pemeriksaan terhadap ada yang sudah ada
> dulu."

Ini menjawab pertanyaan use case kritis: tidak ada perlakuan khusus di `fast`;
bagian kritis didahulukan oleh `safe`.

#### Patokan `safe` (2026-12-30)

Sebelum memeriksa sebuah bagian, owner menyetujui daftar pendek "yang tidak
boleh terjadi". Agent menyusunnya, owner mencoret atau menambah. `safe` mencoba
melanggar setiap butirnya dan memperbaiki yang tembus.

> "a"

#### Daftar K (2026-12-30)

Disetujui sekaligus. Dipakai di `safe`: K-07, K-13, K-16, K-20, K-21. Diubah:
K-04 (daftar "yang tidak boleh terjadi"), K-06 (risiko dipakai untuk
mengurutkan pemeriksaan), K-15 (satu pemeriksa per bagian, bukan penulis
kodenya), K-17 (temuan diukur dari daftar itu). Sisanya dianulir. K-24 dianulir
karena tes penuh sudah diatur F-23, bukan karena tes penuhnya dihapus.
Tambahan: setiap bagian ditandai sudah atau belum diperiksa `safe`, tampil di
viewer.

> "Basically saya setuju semuanya."

#### `done` berarti selesai dites (2026-12-30)

Tidak ada tes apa pun lagi di `done`. Tes tiket dan tes penuh dijalankan di
tahap `review` sampai selesai. Ini mengubah arti `review` dan `done` di tabel
fase, dan waktu jalan F-23.

> "pada tahap done itu sudah tidak ada testing apapun lagi. Sebagaimana
> namanya, Done adalah SELESAI."

#### Penyerahan dan antrean di `review` (2026-12-30)

Mengubah F-18, F-19, dan F-20. Saat tiket diserahkan, alat menggabungkan main
ke tiket, menjalankan tes parsial dan pemeriksaan tipe sekali, lalu land ke
main. Konflik atau merah: tiket tetap `in_progress` pada worker yang sama.
Di `review` tidak ada tes parsial lagi. Sesudah semua tiket wave terkumpul:
penyisiran fungsi (F-22), tes penuh, dan percobaan dari layar. Bug menjadi
tiket; seluruh wave menunggu di `review` sampai bugnya beres dan tes penuh
hijau, lalu `done` bersama. Bug yang tidak mematikan alur utama tetap masuk
wave sesudahnya dan tidak menahan (F-25). `blocked_by` dan wave berikutnya
menunggu "sudah di main", bukan `done`.

> "saya sudah menyetujui poin 1 dan 2"

#### Aturan rilis dan status `safe` (2026-12-30)

Bagian yang belum diperiksa `safe` tidak dipakai dengan uang atau data orang
sungguhan. Alat hanya memperingatkan: tanda di viewer, dan laporan wave
menyebut bagian kritis yang belum diperiksa. Keputusan rilis tetap di owner.

> "a"

Status itu juga bisa ditanyakan ke agent ("apakah proyek ini sudah diperiksa
`safe`?"). Agent menjawab dari catatan alat dan menyebut bagian yang belum;
bertanya tidak menjalankan pemeriksaan.

#### Status `safe` sesudah kode berubah (2026-12-30)

Alat mencatat berkas yang diperiksa. Bila salah satunya berubah, status bagian
itu menjadi "berubah sejak diperiksa", dan pemeriksaan ulangnya cukup untuk
yang berubah.

> "a"

#### Tiket wave yang dihentikan (2026-12-30)

Melengkapi F-16. Tiket yang dihentikan, beserta tiket yang bergantung padanya,
dikeluarkan dari wave dan menunggu owner; sisanya tetap dites dan `done`.
Laporan wave menyebutkannya. Kecuali bila yang dihentikan adalah tiket bug yang
mematikan alur utama: wave tetap tertahan di `review`.

> "a + pengecualian"

#### Minor change tidak mengubah logika (2026-12-30)

Mengubah F-01. Syarat keempat: tidak mengubah logika. Sebelum commit cukup
pemeriksaan tipe, tanpa tes; dokumen tanpa pemeriksaan apa pun. Kalau merah,
perubahannya dibatalkan dan dijadikan tiket.

> "b. Untuk tes minor sebaiknya adalah untuk hal-hal yang tidak melibatkan
> logic. Namanya saja "minor"."

#### Alur fase `safe` (2026-12-30)

Satu tiket `safe` untuk satu bagian.

| Fase | Pelaku | Pekerjaan |
|---|---|---|
| `backlog` | analyst | Menulis tiket bagian itu |
| `todo` | reviewer, owner | Reviewer menyusun "yang tidak boleh terjadi", owner menyetujui. Butir hak akses ditulis dengan "hanya ... yang boleh ..." |
| `in_progress` | worker | Menulis tes tiap butir dan menjalankannya. Yang merah: kodenya diperbaiki, bukan tesnya |
| `review` | reviewer yang sama | Membaca dulu kelengkapan tes tanpa menjalankan; bila kurang, dikembalikan. Lalu mencoba membobol dan merusak pengaman di salinan. Tes penuh di tahap ini |
| `done` | – | Bagian ditandai sudah diperiksa |

> "di fase review, reviewer memeriksa dulu (bukan menjalankan) semua test list
> yang dibuat worker."

#### Reviewer dan penggabungan di `safe` (2026-12-30)

Penggabungan sama seperti `fast`: saat diserahkan. Satu reviewer per tiket,
yang sama dari `todo` sampai `review`, bekerja begitu tiketnya tiba. Daftar yang
disusunnya memuat juga butir tentang sambungan ke bagian lain. Tes penuh tetap
dijalankan alat.

> "a"

#### U-01: pakai (2026-12-30)

> "saya pilih a."
>
> "Tolong tanyakan 3 pertanyaan sekaligus biar lebih cepat."

#### U-02: ubah, U-03: pakai, U-04: ubah (2026-12-30)

U-02: bawaannya selalu satu pertanyaan per pesan; bila owner memintanya, boleh
sampai tiga yang tidak saling bergantung, hanya untuk saat itu. U-03: tetap.
U-04: baris pengingat hanya menghitung yang menunggu jawaban owner.

> "a a a"
>
> "ini hanya untuk saat ini. by default selalu satu persatu."

#### U-05: ubah, U-06 dan U-07: pakai (2026-12-30)

Label tinggal tiga: `Assumption`, `Decision`, `TechDebt`. `Gap` melebur ke
`Assumption`; `Recommendation` dihapus, dan usul yang penting ditulis sebagai
`TechDebt`.

> "a a a"

#### U-08 sampai U-10: pakai (2026-12-30)

U-09 berlaku juga untuk reviewer. U-10: reviewer `safe` yang diganti
melanjutkan dari daftar yang sudah disetujui.

> "a a a"

#### U-11: ubah, U-12: pakai, U-13: ubah (2026-12-30)

U-11: pengecualian DoD (AGT-45g) dihapus. Di atas batas lunak foreman tidak
mengambil tiket baru, kecuali tiket di `todo` tinggal satu: itu diselesaikan
foreman yang sama. Tafsiran penyusun: tidak berlaku di atas batas keras. U-13:
batas waktu tes ikut hitungan F-16, tiga kali.

> "U-11, a. Tapi menurut saya kalau tiket yang ada di todo tinggal satu,
> menurut saya sekalian saja dikerjakan oleh foreman yang ada, nanggung
> banget."
>
> "U-13, b. Ini jarang terjadi kan ya?"

#### U-14: ubah (2026-12-30)

Model foreman, worker, analyst, dan reviewer tetap bisa diatur per proyek.
Pengaturan `worker_escalated` dihapus.

> "a"

#### Wave `safe` terpisah (2026-12-30)

Tiket `safe` punya wave sendiri, tidak dicampur dengan tiket `fast`, dengan
batas 10 tiket yang sama. Owner ingin menjalankannya di waktu tenang dan
panjang, misalnya malam hari, bukan di jam produktif. Tafsiran penyusun: wave
`safe` dimulai hanya bila owner memintanya, dan daftar "yang tidak boleh
terjadi" disetujui di muka supaya sisanya berjalan tanpa owner.

> "Menurut saya a. Karena saya sebenarnya proses pada wave safe ini bisa
> kerjakan disaat tenang dan punya waktu panjang, misal dimalam hari."

### Pengaman dasar di `fast` (2026-12-30)

`fast` wajib memeriksa pemilik data dan status serta menulis penolakan yang
sudah disebut rancangan, tanpa tes tambahan, di semua proyek.

> "a"

### Batas enam kali gagal (2026-12-30)

Selain tiga kegagalan yang sama, enam penyerahan gagal berturut-turut apa pun
sebabnya juga menghentikan tiket.

> "a"

### Isian penyusun disetujui (2026-12-30)

Enam isian disetujui: batas minor change tidak berlaku untuk dokumen; isi
pemeriksaan saat diserahkan; wave `safe` hanya atas permintaan owner; batas 3
bersamaan dipakai kedua mode; `pass` diperbarui saat `done`; pengecualian
`todo` tinggal satu tidak berlaku di atas batas keras.

> "ya benar."

### Jalur tepi bisa ditanyakan (2026-12-30)

> "meskipun hanya ditawarkan sekali, tetapi saya juga bisa menanyakan tentang
> jalur tepi."

Penyesuaian Nukitu (tiket lama tanpa `pass`, antara lain) dikerjakan sesudah
aturan selesai, sebagai pekerjaan tersendiri.

> "Yang pasti project Nukitu adalah pengecualian. [...] Setelah itu baru kita
> terapkan pada project nukitu."
