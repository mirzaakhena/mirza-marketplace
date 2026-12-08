# Audit pemakaian Skeleto (8 Desember 2026)

Pertanyaannya: dari 13 kemampuan Skeleto, mana yang benar-benar dipakai dalam kerja nyata, mana yang diabaikan, rusak, atau membingungkan, dan berapa ongkos membawanya. Audit ini hanya membaca; tidak ada aturan, kode, atau repo lain yang diubah. Semua keputusan ada di bagian terakhir.

## Hasil singkat

- **Yang jelas bekerja:** merangkai otomatis, bentuk baku use case dan gateway, pencatatan keputusan dan celah di kode, dan perintah `check`. Semuanya tampak di kode aplikasi terbaru dalam jumlah besar.
- **Yang jelas tidak terpakai:** tampilan tes langsung (tidak pernah dipasang di aplikasi), tes kombinasi (0 pemakaian), dan fungsi pemasang route dari sambungan HTTP (aplikasi menulis fungsinya sendiri).
- **Dokumen aturan jarang dibuka.** Dari 219 agent yang menyentuh kode inti aplikasi terbaru, 42 memuat skill Skeleto dan paling banyak 14 membuka satu dokumen aturan tertentu.
- **Aturan bernomor:** dari 134 aturan, 31 pernah menangkap kesalahan, 2 terlihat dilanggar tanpa tertangkap, 64 hanya pernah disebut, 11 tidak disebut tetapi bentuknya terlihat di kode, dan 26 tidak berjejak sama sekali.
- **Pagar startup** tidak pernah tercatat menangkap kesalahan sungguhan; pesan yang muncul berasal dari uji yang sengaja merusak kode, ditambah satu folder yang memang masih kosong.

| No | Kemampuan | Putusan | Bukti utama | Ongkos (kata dokumen / baris kode / baris tes) |
| --- | --- | --- | --- | --- |
| 1 | Merangkai otomatis + container | Dipakai; container bersama membingungkan | 355 komponen di aplikasi terbaru | 5181 / 553 / 2245 (bersama no. 2) |
| 2 | Pagar struktur saat startup | Tidak ada bukti menangkap | 7 pesan, tidak satu pun kesalahan sungguhan | (lihat no. 1) |
| 3 | Pembungkus | Dipakai untuk transaksi saja | 1 pembungkus, 104 `@Transaction` | 1427 / di dalam `src/` / di dalam tes inti |
| 4 | Dokumen aturan, daftar review, glosarium | Menangkap bila ada yang sengaja mereview dengan aturan itu; sehari-hari jarang dibuka; glosarium ditinggalkan | satu laporan tinjauan menemukan 15 aturan tidak dipenuhi; dari 75 putaran review yang mengembalikan kerja, 9 menyebut nomor aturan | 24118 / 0 / 850 |
| 5 | Celah, asumsi, rekomendasi, keputusan | Dipakai banyak; bentuk id sering salah | 46 keputusan, 27 rekomendasi, 12 asumsi, 16 celah | 1834 / 251 / 248 |
| 6 | Tahap depan | Modeler dipakai; wawancara hampir tidak | modeler 2 kali, skill wawancara 1 kali | 7735 / 0 / 370 |
| 7 | Pemeriksa kode (`check`) | Dipakai paling nyata; peringatan judul berisik | 497 kali dijalankan, 87 baris error berbeda | 3220 / 1394 / 912 |
| 8 | Halaman viewer | Diminta pemilik; pernah rusak di aplikasi besar | 11 pesan minta dibuatkan; 3 tiket lambat atau kehabisan memori | (dokumen di no. 7) / 2578 / 1900 |
| 9 | Alat bantu tes | Transisi dipakai; kombinasi tidak; tes terdampak hampir tidak | 72 / 0 / 4 | (di no. 7) / 332 / 593 |
| 10 | Tampilan tes langsung | Diabaikan | 0 jejak di aplikasi | (di no. 7) / 178 / 143 |
| 11 | Sambungan HTTP | Hanya tipenya dipakai | 2 baris impor tipe; fungsi `mount` ditulis ulang | 112 / 46 / 61 |
| 12 | Pemasang dan skill | Dipakai; salinan di aplikasi cepat basi | skill dimuat 90 kali di sesi aplikasi | 2288 / 50 / 215 |
| 13 | Bentuk baku `ActionHandler`, `Context` | Dipakai penuh | 348 alias untuk 347 use case dan gateway | 1760 / di dalam `src/` / di dalam tes inti |

Jumlah: 47675 kata dokumen, 5382 baris kode, 7537 baris tes. Kata dihitung sebagai potongan teks yang dipisah spasi; baris termasuk baris kosong dan komentar; semuanya di repo Skeleto pada commit `6de5a57`.

## Cara menghitung

Skripnya `audit/count.py`, hasil lengkapnya `audit/hasil.txt`, penilaian tangan atas temuan review di `audit/review_findings.tsv`. Menjalankan ulang:

```sh
npm ci && python3 -I audit/count.py > audit/hasil.txt
```

Repo dibaca pada commit yang dipatok dan transkrip hanya sampai 8 Desember 2026 pukul 14.00 UTC, jadi hasilnya sama selama transkrip lama tidak terhapus.

**Sumber.**

| Label | Folder (di `~/Workspace`) | Commit | Masa | Catatan |
| --- | --- | --- | --- | --- |
| A1 | `nukitu-old3` | `92f3fb5` | 16 sampai 18 Nov | sebelum aturan bernomor ada |
| A2 | `nukitu-old4` | `f4d2bce` | 19 sampai 22 Nov | sebelum aturan bernomor ada |
| A3 | `nukitu-2612031930` | `f559fd3` | 23 Nov sampai 1 Des | sebelum `check` dan viewer ada |
| A4 | `nukitu` | `5d2c50d` | 3 sampai 8 Des | satu-satunya yang memakai semua alat |

Transkrip dari `~/.claude/projects`: 984 berkas sesi dan subagent untuk aplikasi (28 Okt sampai 8 Des) dan 298 berkas untuk repo Skeleto. `nukitu-flutter-sumber` tidak dihitung karena salinan A4.

**Cara membaca angka.** Kalau tidak disebut lain: hitungan isi kode adalah dari A4 pada commit di tabel; hitungan perintah, skill, agent, pesan pemilik, dan temuan `check` adalah dari transkrip sesi aplikasi sejak 23 November (A3 sampai 1 Desember, A4 3 sampai 8 Desember); angka yang berasal dari sesi repo Skeleto disebut begitu dan mencakup semua tanggalnya; pesan startup dihitung sejak 16 November; hitungan review adalah dari papan tiket dan laporan tinjauan di repo aplikasi; hitungan ongkos adalah dari repo Skeleto pada commit `6de5a57`.

**Memisahkan "dimuat" dari "dipakai".** Yang dihitung sebagai kutipan hanya teks yang **ditulis** agent atau pemilik: balasan agent, laporan, pesan ke agent lain, isi berkas yang ditulis atau disunting, catatan tiket dan pesan commit, serta pesan yang diketik pemilik. Yang tidak dihitung: hasil membaca berkas, isi skill yang dimuat, lampiran, dan ringkasan percakapan. Di semua sumber kutipan (transkrip, tiket, berkas aplikasi) berlaku dua saringan yang sama: baris yang memuat judul aturan kata demi kata (salinan, bukan pemakaian) dan satu tulisan atau berkas yang menyebut lebih dari 15 aturan sekaligus (daftar periksa borongan). Kutipan dari transkrip sebelum aturannya ada juga dibuang. Kolom "mentah" di `hasil.txt` menunjukkan angka transkrip tanpa pemisahan; selisihnya besar (contoh: aturan "use case hanya mengatur alur", UC-3, 144 kemunculan mentah, 6 agent yang menulisnya).

**Menilai temuan review.** Kutipan saja tidak bisa membedakan "aturan ini dilanggar" dari "aturan ini dipenuhi". Karena itu setiap baris yang menyebut aturan di bagian Review (semua putaran, juga yang lulus) dan Follow-ups tiap tiket, serta di laporan tinjauan di `arsip/` dan `docs/`, dinilai dengan tangan: 151 pasangan sumber dan aturan, dicatat di `audit/review_findings.tsv`. Laporan borongan tidak dihitung sebagai kutipan, tetapi temuannya tetap dinilai.

**Batas yang perlu diingat.**

- Disebut belum tentu diterapkan, dan diterapkan sering tanpa disebut. "Tanpa jejak" berarti tidak ditemukan, bukan terbukti tidak berguna.
- Agent bisa membaca dokumen dengan cara yang tidak tertangkap (misalnya berpindah folder lalu membaca dengan path pendek). Angka "dokumen dibuka" adalah batas bawah.
- Pikiran agent yang tidak ditulis tidak terlihat. Temuan review yang hanya diucapkan di percakapan dan tidak pernah ditulis ke tiket atau berkas tidak ikut dinilai.
- Hanya satu keluarga aplikasi (Nukitu) dan satu pemilik. Umur alat sangat pendek: `check` dan viewer baru ada sejak 2 Desember, tes terdampak dan tampilan tes langsung sejak 4 Desember, sebagian aturan baru ada sejak 6 atau 7 Desember.
- Isi dan tanggal pesan pemilik yang diceritakan ulang di bawah (kebingungan, permintaan) diambil dengan membaca, bukan dihitung skrip.
- Temuan `check` dan startup diambil dari keluaran perintah di transkrip; keluaran yang dipotong bisa terlewat. Temuan dari agent yang sengaja merusak salinan kode untuk menguji dipisahkan dengan melihat perintahnya; cara itu bisa meleset ke dua arah.

## Per kemampuan

### 1. Merangkai otomatis, hasilnya di container

**Dipakai.** Komponen di kode (use case, gateway, config, pembungkus): A2 43, A3 118, A4 355. Container diambil di awal aplikasi (`getContainer` 2 kali di A4). `getMetadata` dipakai di A1 sampai A3 dan tidak lagi di A4. Config asinkron hanya ada satu, di A1. Selain awal aplikasi, pembungkus, dan tes, alat yang membaca container hanya ada di A2 (halaman coba-coba dan pengamat); viewer sekarang membaca kode sumber, bukan container.

**Membingungkan.** `Skeleto.start` memberi container yang sama untuk folder yang sama, jadi tes saling berbagi data. Jejaknya: aturan khusus di `CLAUDE.md` aplikasi, satu catatan pelajaran di papannya, aturan "setiap tes menyiapkan keadaannya sendiri" (KOM-15, 501 kata, aturan terpanjang), dan satu tiket Skeleto yang ditunda soal cara resmi memulai container baru.

### 2. Pagar struktur saat startup

**Tidak ada bukti pernah menangkap kesalahan sungguhan.** Di sesi aplikasi muncul 7 baris masalah yang berbeda: 6 berasal dari perintah yang sengaja merusak salinan kode untuk membuktikan pagarnya hidup, 1 berasal dari folder yang memang masih kosong saat pemasangan. Pelanggaran arah dependency (misalnya use case memanggil use case lain, UC-4) tidak pernah muncul.

Ini tidak membuktikan pagarnya sia-sia: agent mungkin tidak melanggar justru karena contoh dan pagarnya ada.

### 3. Pembungkus (transaksi, audit)

**Dipakai untuk transaksi.** A4 punya satu pembungkus (transaksi) dan 104 `@Transaction`. Pembungkus pencatat log hanya di A1, pembungkus pengamat gateway hanya di A2. **Audit tidak pernah dibuat** di aplikasi mana pun. Aturan pengamat gateway (WRP-6, 311 kata) tanpa jejak di A3 dan A4. Satu gesekan yang tercatat: penolakan sesudah menulis ikut hilang karena transaksi dibatalkan, dan itu masuk catatan pelajaran aplikasi.

### 4. Dokumen aturan, daftar review, glosarium

**Dibuka** (sejak 23 November, dari agent yang menyentuh `src/usecase`, `entity`, atau `gateway`; A3 = 225, A4 = 219):

| Dokumen | A3 | A4 | Kata |
| --- | --- | --- | --- |
| skill `skeleto` (pintu masuk) | 69 | 42 | 2288 |
| daftar review | 36 | 14 | 4937 |
| utang teknis | 24 | 13 | 1834 |
| gateway | 20 | 14 | 3434 |
| use case | 23 | 9 | 3908 |
| entity | 18 | 7 | 2456 |
| aturan umum komponen | 18 | 9 | 3030 |
| pengembangan | 15 | 8 | 3183 |
| pembungkus | 2 | 3 | 1427 |
| "kenapa use case dan gateway bawaan" | 0 | 0 | 443 |

**Menangkap.** Hasilnya sangat bergantung pada apakah ada yang sengaja membaca kode dengan aturan di tangan.

- **Satu laporan tinjauan independen** (A3, 28 November, diminta pemilik) menemukan 15 aturan tidak dipenuhi, padahal semua tes dan pemeriksaan mesin saat itu lulus. Contohnya: aturan bisnis ditulis di use case (UC-3), jawaban use case mengembalikan entity apa adanya (UC-5), use case menulis sendiri objek bisnis (UC-8), entity tanpa fungsi pembuat dan pengubah (ENT-2, "entity baru hanya dibuat lewat fungsi pembuatnya", dan ENT-3, "entity hanya diubah lewat fungsi entity"), serta tebakan agent yang sudah menjadi aturan bisnis (DEV-10, "yang belum dijawab pemilik ditulis sebagai celah", dan DEV-4, "pemilik yang memutuskan"). Dua tiket menindaklanjutinya.
- **Review tiket sehari-hari** jarang memakai nomor aturan. Di keempat aplikasi ada 75 putaran review yang mengembalikan pekerjaan; 9 menyebut nomor aturan. Selebihnya dinilai terhadap isi tiket dan keputusan pemilik; sebagian mungkin melanggar aturan tanpa menyebutnya, dan itu tidak terhitung.
- Temuan lain tersebar di catatan review yang lulus dan usulan lanjutan: tes yang membandingkan sebagian field saja (ENT-8, "tes entity membandingkan objek utuh"), pembacaan waktu dua kali (UC-10, "nilai tak terduga diminta sekali di awal"), pengatur HTTP yang memanggil gateway langsung (CTL-1, "controller hanya memanggil use case").

**Glosarium.** A2 dan A3 punya `docs/GLOSSARY.md` (955 dan 2579 kata). A4 tidak punya, padahal aturannya masih ada (DEV-6, "catat hanya arti bisnis istilah yang tidak jelas dari kode"). Apakah karena tidak ada istilah yang perlu dicatat, tidak bisa diketahui.

Rincian per aturan ada di lampiran.

### 5. Celah, asumsi, rekomendasi, keputusan di kode

**Dipakai banyak** di A4: 46 `Decision`, 27 `Recommendation`, 12 `Assumption`, 16 celah terbuka, 13 kerangka `Planned`, 3 jalan pintas, 377 rujukan `(:id)`. Id dibuat dengan alat 41 kali.

**Gesekan.** Baris error `check` terbanyak justru di sini: 27 soal id ganda atau rujukan putus (UTG-3, "setiap id unik dan setiap rujukan menunjuk id yang ada"), 3 soal bentuk penanda, 3 soal id yang bukan 6 karakter. Di kode akhir masih ada 5 baris penanda yang menyebut nomor tiket, yang dilarang UTG-1 ("penanda utang berbentuk tetap dan tidak merujuk nomor tiket") dan tidak diperiksa mesin. Pemilik pernah bertanya (2 Desember) ada berapa macam penanda dan kenapa sebagian tidak punya id (di sesi repo Skeleto).

### 6. Tahap depan

**Sebagian dipakai.** Agent modeler dipanggil 2 kali di A4. Dari 137 use case di commit usulannya, 88 masih bernama sama di akhir (akhirnya 185 use case). Skill wawancara (`discovery`) dipanggil 1 kali; A4 berangkat dari prototipe yang sudah ada. Klasifikasi area dipakai (21 berkas area). Tiga aturan tanpa jejak: DEV-15 ("hasil wawancara ditulis sebagai draft teks biasa"), DEV-19 ("kerangka kode ditulis dengan dokumentasi di dalamnya"), dan DEV-20 ("draft diarsipkan"). Aturan tentang bentuk prototipe yang kodenya diteruskan menjadi aplikasi (DEV-25 sampai DEV-31) baru ada sejak 7 Desember: **belum bisa dinilai**.

### 7. Pemeriksa kode (`check`)

**Dipakai paling nyata.** Di A4 dijalankan 497 kali oleh 142 agent, dan ikut di `npm test`. Pada kode akhir: 0 error, 0 peringatan. Baris error berbeda yang pernah muncul dari kerja biasa: 87 (id dan rujukan 27, isi Request atau Response yang bukan data murni 19, keadaan 18, letak tes 16, sisanya 7). Sembilan baris lain hanya muncul dari uji yang sengaja merusak salinan dan tidak dihitung.

**Berisik.** 390 baris peringatan, 385 di antaranya soal judul (lebih dari 40 huruf atau kosong), termasuk judul fungsi biasa. Aturan KOM-19 ("perubahan tidak menambah peringatan `check`", ada sejak 6 Desember) kini mewajibkan membereskannya. Sehari sebelum aturan itu ada, satu tiket sudah dikembalikan karena nilai baru tanpa judul (KOM-13, "judul tampilan adalah baris pertama komentar"). Catatan pelajaran aplikasi juga memperingatkan bahwa `check` bisa selesai dengan sukses tetapi masih berisi peringatan.

### 8. Halaman viewer

**Diminta pemilik.** 11 pesan pemilik meminta viewer dibuat atau diperbarui (9 di sesi aplikasi, 2 di sesi repo Skeleto). Halaman yang disebut namanya: plan di sesi aplikasi (1 pesan); areas (3), index (1), dan queue (1) di sesi repo Skeleto, yaitu saat viewer dibangun. Pemilik juga memberi banyak masukan tampilan lewat tangkapan layar di sana; itu bukti ia melihatnya, bukan bukti halaman itu dipakai untuk memutuskan sesuatu di aplikasi. Halaman mana yang dibuka tidak tercatat di mana pun.

**Rusak dan membingungkan.** Di aplikasi besar, `build` pernah butuh sembilan menit, lalu kehabisan memori, lalu pembacaannya membengkak (tiga tiket perbaikan, 5 sampai 8 Desember). Pemilik pernah bertanya arti kode aturan yang tampil di layar (2 Desember, sesi repo Skeleto) dan arti angka di halaman rencana (4 Desember, sesi aplikasi). Halaman kombinasi kosong karena tes kombinasi tidak pernah ditulis.

Ini bagian dengan kode terbanyak: 2578 baris dan 1900 baris tes.

### 9. Alat bantu tes

- **Bukti perpindahan keadaan (`assertTransition`): dipakai.** 72 pemanggilan di A4, 33 use case ditandai berisiko.
- **Tes kombinasi (`assertCombination`): tidak dipakai.** 0 di semua aplikasi.
- **Tes terdampak (`affected`): hampir tidak.** 4 kali oleh 2 agent, walau skill menyuruh memakainya. Alatnya baru ada sejak 4 Desember.

### 10. Tampilan tes langsung

**Diabaikan.** Skrip pemasang menuliskannya ke `npm test` aplikasi, tetapi `npm test` A4 tidak pernah memuatnya sepanjang riwayat; tidak ada keluaran yang mencetak alamatnya; pemilik tidak pernah menyebutnya di sesi aplikasi. Di repo Skeleto dijalankan 6 kali saat membangunnya. Yang tidak dibuktikan: bahwa ia tidak berguna. Ia belum pernah sampai ke tangan pemakainya. Saat dirancang, pemilik sempat mengatakan tidak paham istilah yang dipakai untuk menjelaskannya.

### 11. Sambungan HTTP (`skeleto-express`)

**Hanya tipenya dipakai.** A4 mengimpor tipe `Route` di 2 berkas, lalu menulis `mount` sendiri (karena penolakan harus dijawab dengan kode, bukan kalimat) dan `mountActor` di atasnya (165 pemakaian, untuk mengambil pelaku dari sesi). Pemasang tetap memasang paket ini ke setiap aplikasi.

### 12. Pemasang dan skill

**Dipakai.** Di sesi aplikasi skill `skeleto` dipanggil 49 kali di A3 dan 41 kali di A4; skrip pemasang dijalankan 3 kali. **Gesekan:** aplikasi memakai salinan terkemas di `vendor/` (inti masih 0.3.0 sementara repo 0.4.0), dan pemilik pernah bertanya apakah aplikasinya masih memakai viewer lama dan harus bagaimana (4 Desember, sesi repo Skeleto).

### 13. Bentuk baku use case dan gateway

**Dipakai penuh.** 348 alias `ActionHandler` di A4 untuk 347 use case dan gateway, dijaga saat startup dan oleh `check` (ACT-4, "setiap use case dan gateway mengembalikan alias `ActionHandler`"). Tidak pernah tercatat dilanggar. Dua aturan tentang `Context` (ACT-2 "handler hanya menerima context dan input", ACT-3 "data bisnis tidak dititipkan di context") tidak pernah disebut.

## Yang ada di repo tetapi tidak masuk daftar 13

1. **Panduan urutan kerja** (Core lebih dulu, urutan use case, halaman rencana). Ini termasuk yang paling sering disebut di tiket: DEV-13 ("di dalam satu area, satu use case setiap kali") di 56 tiket, DEV-23 ("bentuk implementasi gateway ditanyakan sekali kepada pemilik") di 35, dan DEV-22 ("use case dikerjakan menurut fase") di 34.
2. **Aturan menulis tes aplikasi:** setiap tes menyiapkan keadaannya sendiri (KOM-15), tes penjaga menjalankan sendiri yang dijaganya (KOM-16), setiap cabang baru punya tes yang terbukti bisa gagal (KOM-17), tes pembanding tidak menyamakan kedua sisi (KOM-18), tidak menambah peringatan `check` (KOM-19), use case dites dengan gateway tiruan (UC-13), waktu ditetapkan oleh tes (UC-14), setiap use case bisa dijalankan sendirian (UC-15), dan kerangka tes perpindahan ditulis sebelum kode (UC-23).
3. **Pembagian kerja frontend dan backend** serta tiga "prinsip data": frontend memegang logika dirinya dan validasi sederhana (CTL-7), proses bisnis hanya di backend (CTL-8), dan bentuk prototipe yang diteruskan menjadi aplikasi (DEV-25 sampai DEV-31).
4. **Perintah `read` dan `id`**: data aplikasi untuk alat lain, dan pembuat id.
5. **Skor kompleksitas dan halaman dampak**, yang sekarang tersembunyi di dalam "viewer".
6. **Kerangka controller REST** sebagai pengganti dokumen kontrak API.
7. **Perawatan Skeleto sendiri**: tes yang menjaga dokumen (850 baris) serta skill wawancara dan modeler (370 baris), `CLAUDE.md`, `TEMUAN.md` (621 baris).

Folder `review-skeleto`, `skeleto-lab`, dan contoh lama di `002/` adalah pendahulu atau percobaan; tidak dihitung sebagai pemakaian.

## Lampiran: aturan bernomor satu per satu

Aplikasi A3 dan A4. "Agent / tiket / kode" = jumlah agent yang menuliskan nomornya / tiket papan aplikasi / kemunculan di berkas aplikasi. "Tangkap" = tiket atau laporan tinjauan yang menyatakan aturan itu tidak dipenuhi (entah pekerjaannya dikembalikan atau tidak) ditambah baris error atau peringatan `check` yang berbeda. Status:

- **menangkap**: pernah menangkap kesalahan (review atau `check`);
- **dilanggar**: terlihat tidak dipenuhi di kode akhir tanpa tertangkap: satu berkas entity mengimpor dari luar entity (ENT-4, "entity tidak mengimpor apa pun di luar entity"), dan lima berkas tes memakai jam sistem (UC-14, "tidak ada tes yang bergantung pada jam dinding"; sebagian mungkin sah);
- **dikutip**: pernah disebut, tidak ada catatan menangkap;
- **di kode saja**: tidak pernah disebut, tetapi bentuknya terlihat dipakai di kode;
- **tanpa jejak**: tidak ditemukan apa pun. Sebagian dijaga mesin saat startup (misalnya UC-1, "setiap use case ditandai"), jadi tanpa jejak tidak sama dengan tidak bekerja.

| Aturan dan isinya | Diperiksa | Agent / tiket / kode | Tangkap | Status |
| --- | --- | --- | --- | --- |
| ENT-1: Entity adalah tipe biasa dengan fungsi murni yang mengembalikan salinan baru | Reviewer | 1 / 1 / 0 |  | dikutip |
| ENT-2: Entity baru hanya dibuat lewat `new<Entity>`, yang memegang aturan pembuatan dan nilai awalnya | Reviewer | 1 / 1 / 0 | 1 | menangkap |
| ENT-3: Entity yang sudah ada hanya diubah lewat fungsi entity, yang memeriksa invariant-nya | Reviewer | 2 / 2 / 0 | 1 | menangkap |
| ENT-4: Entity tidak mengimpor apa pun di luar entity | Reviewer | 0 / 0 / 0 |  | dilanggar |
| ENT-5: Error bisnis dibedakan menurut jenisnya: `validation`, `not_found`, `conflict`, `tech_debt` | Reviewer | 9 / 5 / 6 |  | dikutip |
| ENT-6: Keadaan yang bergantung pada waktu diturunkan dari keadaan tersimpan, waktunya, dan waktu sekarang; tidak ada penjadwal yang mengubah keadaan tersimpan | Reviewer | 9 / 4 / 5 |  | dikutip |
| ENT-7: Status turunan tidak pernah disimpan: simpan hasil aksi terakhir dan waktunya, lalu hitung status efektifnya dengan fungsi entity | Reviewer | 9 / 4 / 5 |  | dikutip |
| ENT-8: Tes entity membandingkan objek utuh, bukan field yang dipilih | Reviewer | 8 / 5 / 0 | 2 | menangkap |
| ENT-9: Biarkan penyimpanan ikut menjaga invariant terpenting (opsional) | Reviewer | 0 / 0 / 0 |  | tanpa jejak |
| ENT-10: Entity ditandai `@Entity`, dan invariant-nya ditulis di entity yang menjaganya | Reviewer | 0 / 0 / 0 |  | di kode saja |
| ENT-11: Keadaan sebuah entity ditulis sebagai union bernama yang ditandai `@State` | Mesin | 0 / 0 / 0 |  | di kode saja |
| ENT-12: Keadaan dikelompokkan dengan `phases`, yang berjudul, dan setiap anggotanya masuk tepat satu fase | Mesin | 0 / 0 / 0 |  | di kode saja |
| ENT-13: Keadaan yang bisa dihitung dari keadaan lain ditulis dengan `derivedFrom`, dan tidak ditulis ulang oleh use case | Mesin | 0 / 0 / 0 |  | tanpa jejak |
| ENT-14: Relasi antar entity ditulis `@Ref {"entity": "<Entity>"}` di field id | Reviewer | 0 / 0 / 0 |  | di kode saja |
| ENT-15: Gabungan nilai literal tidak ditulis langsung sebagai tipe field: beri nama sebagai tipe nilai | Mesin | 0 / 0 / 0 |  | tanpa jejak |
| UC-1: Setiap use case ditandai sebagai use case | Mesin | 0 / 0 / 0 |  | tanpa jejak |
| UC-2: Setiap use case berada di berkasnya sendiri, dinamai menurut use case itu | Reviewer | 0 / 0 / 0 | 1 | menangkap |
| UC-3: Use case hanya mengatur alur: mengambil lewat gateway, memanggil fungsi entity, dan menyimpan lewat gateway | Reviewer | 6 / 2 / 2 | 2 | menangkap |
| UC-4: Use case tidak pernah bergantung pada use case lain, dan hanya bergantung pada gateway | Mesin | 1 / 0 / 18 |  | dikutip |
| UC-5: Use case punya tipe Request dan Response sendiri dan tidak mengembalikan entity | Reviewer | 7 / 3 / 6 | 1 | menangkap |
| UC-6: Request dan Response dinamai dan dibentuk menurut operasi bisnis, bukan menurut screen | Reviewer | 5 / 0 / 6 |  | dikutip |
| UC-7: Query tidak pernah menulis: ia hanya bergantung pada gateway yang kontraknya membaca | Reviewer | 4 / 15 / 2 |  | dikutip |
| UC-8: Use case tidak pernah menulis literal entity | Reviewer | 2 / 2 / 0 | 1 | menangkap |
| UC-9: Use case mengenal gateway hanya lewat tipe kontraknya | Reviewer | 0 / 0 / 0 |  | di kode saja |
| UC-10: Setiap nilai tak terduga diminta dari gateway sekali, di awal use case | Reviewer | 6 / 4 / 2 | 2 | menangkap |
| UC-11: Use case meneruskan context tanpa pernah membacanya | Reviewer | 1 / 0 / 2 |  | dikutip |
| UC-12: Use case yang membaca, memutuskan, lalu menulis dilindungi gateway-nya dari perubahan yang terjadi bersamaan | Reviewer | 6 / 3 / 2 | 2 | menangkap |
| UC-13: Use case dites dengan memanggil fungsi `impl`-nya bersama fake buatan tangan yang bertipe kontrak gateway, tanpa menyalakan Skeleto dan tanpa pustaka mock | Reviewer | 10 / 4 / 0 | 2 | menangkap |
| UC-14: Tes menetapkan setiap nilai tak terduga, termasuk waktu sekarang; tidak ada tes yang bergantung pada jam dinding | Reviewer | 4 / 1 / 0 |  | dilanggar |
| UC-15: Setiap use case bisa dijalankan sendirian | Reviewer | 0 / 0 / 0 |  | tanpa jejak |
| UC-16: Use case yang menulis ditandai `@Transaction`; query tidak | Mesin | 7 / 18 / 5 |  | dikutip |
| UC-17: Setiap use case menyatakan satu aktor, dengan `@UseCase {"actor": "..."}` | Mesin | 0 / 0 / 2 | 4 | menangkap |
| UC-18: Use case yang mengubah keadaan menulis transisinya di `transitions`, dan tidak menulis keadaan turunan | Mesin | 0 / 0 / 0 | 18 | menangkap |
| UC-19: Use case berisiko punya tes perpindahan; yang lain cukup dibaca reviewer | Reviewer | 0 / 0 / 0 |  | di kode saja |
| UC-20: Langkah bisnis di dalam use case dijelaskan dengan `// Step: <kata-kata>`, tepat di atas pernyataannya | Mesin | 0 / 0 / 0 |  | di kode saja |
| UC-21: Request dan Response hanya memuat data murni: teks, angka, boolean, daftar, objek sederhana, dan nilai bernama; tanggal ditulis teks berformat ISO | Mesin | 6 / 0 / 2 | 19 | menangkap |
| UC-22: Use case berisiko ditandai `"risk": true`, dan tes perpindahannya memakai pembantu tes explorer | Mesin | 3 / 0 / 7 |  | dikutip |
| UC-23: Sebelum kode use case ditulis, tiap transisinya punya satu `test.todo` di berkas tes yang mencerminkannya; saat use case dibangun, `test.todo` diganti tes `assertTransition` | Reviewer | 11 / 11 / 7 |  | dikutip |
| GW-1: Setiap gateway ditandai sebagai gateway | Mesin | 0 / 0 / 0 |  | tanpa jejak |
| GW-2: Semua yang di luar proses dijangkau lewat gateway, termasuk nilai tak terduga | Reviewer | 0 / 0 / 0 |  | tanpa jejak |
| GW-3: Kontrak gateway dipisahkan dari implementasinya | Reviewer | 1 / 1 / 0 |  | dikutip |
| GW-4: Gateway pembaca memetakan data tersimpan ke tipe tanpa menerapkan aturan bisnis: validasi saat menulis, bukan saat membaca | Reviewer | 2 / 2 / 0 |  | dikutip |
| GW-5: Gateway menjangkau sumber dayanya hanya lewat fungsi dari context | Reviewer | 2 / 1 / 1 |  | dikutip |
| GW-6: Perlindungan dari perubahan bersamaan milik gateway dan teknologinya, dan terlihat di kontraknya | Reviewer | 2 / 1 / 14 |  | dikutip |
| GW-7: Entity yang diubah sebuah use case dikunci sekali, oleh satu gateway, dengan urutan kunci yang tetap | Reviewer | 5 / 6 / 7 | 1 | menangkap |
| GW-8: Keunikan dijaga penyimpanan, bukan dengan memeriksa lebih dulu | Reviewer | 1 / 0 / 35 |  | dikutip |
| GW-9: Tidak ada efek di luar penyimpanan transaksi yang terjadi sebelum commit | Reviewer | 3 / 3 / 11 |  | dikutip |
| GW-10: Bentuk setiap efek dipilih menurut boleh tidaknya ia hilang: setelah commit kalau boleh, outbox kalau tidak boleh | Reviewer | 4 / 3 / 4 |  | dikutip |
| GW-11: Penerima pesan yang dikirim lewat outbox tahan terhadap duplikat | Reviewer | 1 / 0 / 2 |  | dikutip |
| GW-12: Gateway hanya bergantung pada config | Mesin | 1 / 1 / 0 |  | dikutip |
| GW-13: Pembaruan atomik atau optimisasi yang memindahkan aturan bisnis ke penyimpanan hanya boleh dengan alasan tertulis (opsional) | Reviewer | 1 / 1 / 2 |  | dikutip |
| GW-14: Selama pengembangan, gateway boleh berupa dummy, di memori atau hardcode, di balik kontrak yang sama dengan yang asli (opsional) | Reviewer | 0 / 0 / 0 |  | tanpa jejak |
| GW-15: Gateway untuk menyisipkan, menyimpan, mencari satu, dan mencari banyak memakai bentuk standar (opsional) | Reviewer | 13 / 6 / 7 | 2 | menangkap |
| GW-16: Gateway menyatakan sistem luar yang dijangkaunya, dengan `@Gateway {"system": "..."}` | Reviewer | 0 / 0 / 0 |  | di kode saja |
| GW-17: Gateway menyatakan jenisnya, dengan `@Gateway {"kind": "..."}` | Mesin | 0 / 0 / 0 |  | di kode saja |
| GW-18: Use case yang kelak memicu notifikasi memanggil gateway `effect` sejak awal, dengan implementasi pertama kosong yang ditandai utang | Reviewer | 9 / 6 / 18 | 1 | menangkap |
| CTL-1: Controller membuat context dan hanya memanggil use case, tidak pernah gateway | Reviewer | 9 / 13 / 25 | 1 | menangkap |
| CTL-2: Controller memeriksa bentuk input, juga yang sudah diperiksa frontend; aturan bisnis diperiksa entity | Reviewer | 7 / 12 / 6 |  | dikutip |
| CTL-3: Controller menerjemahkan error bisnis; entity dan use case tidak pernah menyebut transport | Reviewer | 3 / 0 / 4 |  | dikutip |
| CTL-4: Satu screen boleh memanggil banyak use case, dan satu use case boleh melayani banyak controller | Reviewer | 2 / 1 / 2 |  | dikutip |
| CTL-5: Instance diambil dari container satu kali, saat aplikasi dimulai, dan hanya oleh awal aplikasi | Reviewer | 6 / 2 / 27 |  | dikutip |
| CTL-6: Tampilan yang butuh data yang dikumpulkan untuk satu screen dilayani di sisi controller, atau oleh use case query tersendiri, bukan dengan mengubah use case yang sudah ada (opsional) | Reviewer | 6 / 2 / 10 |  | dikutip |
| CTL-7: Frontend memegang logika untuk menjalankan dirinya sendiri dan semua validasi sederhana | Reviewer | 2 / 1 / 0 |  | dikutip |
| CTL-8: Proses bisnis hanya ada di backend | Reviewer | 2 / 1 / 0 |  | dikutip |
| ACT-2: Handler hanya menerima context dan input; semua yang lain datang sebagai dependency | Reviewer | 0 / 0 / 0 |  | tanpa jejak |
| ACT-3: Context adalah metadata untuk infrastruktur; data bisnis tidak pernah dititipkan di context | Reviewer | 0 / 0 / 0 |  | tanpa jejak |
| ACT-4: Setiap use case dan gateway mengembalikan alias dari `ActionHandler<Request, Response>`; bentuk lain dilarang | Mesin | 0 / 0 / 0 |  | di kode saja |
| WRP-1: Satu wrapper per penanda yang dibacanya, dinamai menurut penanda itu, dan langkah pertamanya mengembalikan handler apa adanya kalau penandanya tidak ada | Reviewer | 1 / 0 / 1 |  | dikutip |
| WRP-2: Wrapper transaksi membuka transaksi dan menyimpannya di context | Reviewer | 1 / 1 / 1 |  | dikutip |
| WRP-3: Transaksi yang sudah ada di context diikuti, tidak pernah digandakan | Reviewer | 1 / 0 / 1 |  | dikutip |
| WRP-4: Wrapper transaksi menjalankan efek yang diantrekan hanya setelah commit berhasil | Reviewer | 1 / 0 / 1 |  | dikutip |
| WRP-5: Urutan lapisan wrapper adalah urutan penulisannya | Mesin | 0 / 0 / 0 |  | tanpa jejak |
| WRP-6: Wrapper pengamat gateway menyerahkan setiap panggilan gateway ke pengamat di context, dan meneruskan panggilannya kalau tidak ada pengamat (opsional) | Reviewer | 0 / 0 / 0 |  | tanpa jejak |
| WRP-7: Wrapper yang urutannya penting ditulis di satu berkas | Reviewer | 1 / 0 / 1 |  | dikutip |
| CFG-1: Config asinkron memasang batas waktunya sendiri | Reviewer | 0 / 1 / 0 |  | dikutip |
| CFG-2: Sumber daya yang harus dipakai di dalam transaksi diserahkan sebagai fungsi dari context, bukan sebagai koneksi | Reviewer | 3 / 1 / 4 |  | dikutip |
| CFG-3: Membangun nilai adalah pekerjaan config; config tidak menjalankan pekerjaan per permintaan | Reviewer | 0 / 0 / 0 |  | tanpa jejak |
| KOM-1: Komponen adalah fungsi yang menerima dependency-nya dan mengembalikan apa yang disediakannya | Reviewer | 0 / 0 / 0 |  | tanpa jejak |
| KOM-2: Tahap luar hanya menyimpan dependency; pekerjaan sebuah panggilan terjadi di handler | Reviewer | 0 / 0 / 0 |  | tanpa jejak |
| KOM-3: Setiap komponen punya alias tipe bernama, dan alias itulah nama komponennya | Reviewer | 0 / 0 / 0 |  | tanpa jejak |
| KOM-4: Setiap tipe yang dipakai sebagai dependency adalah alias bernama, tidak pernah tipe inline atau generik | Reviewer | 1 / 1 / 0 |  | dikutip |
| KOM-5: Fungsi di balik komponen dinamai `impl` diikuti nama komponennya | Reviewer | 0 / 0 / 0 |  | di kode saja |
| KOM-6: Parameter dependency dinamai menurut tipenya, dengan huruf pertama kecil | Reviewer | 1 / 1 / 0 |  | dikutip |
| KOM-7: Nama komponen disusun dari kata-kata di tabel berikut, dan tidak dari yang lain | Reviewer | 3 / 31 / 1 |  | dikutip |
| KOM-8: Path berkas mengikuti nama isinya | Reviewer | 9 / 3 / 0 | 18 | menangkap |
| KOM-9: Blok JSDoc berisi deskripsi lebih dulu, lalu penanda, satu per baris, tanpa apa pun setelah penanda selain datanya | Reviewer | 0 / 0 / 0 |  | tanpa jejak |
| KOM-10: Penanda yang sah disimpan di satu konstanta yang diekspor, dan selalu diberikan ke `Skeleto.start` | Reviewer | 1 / 1 / 0 |  | dikutip |
| KOM-11: Satu tes integrasi menyalakan Skeleto dan membuktikan aplikasinya bisa menyala | Reviewer | 7 / 3 / 2 | 1 | menangkap |
| KOM-12: Berkas tes dan berkas hasil generator dikecualikan dari pemindaian | Reviewer | 2 / 2 / 0 | 1 | menangkap |
| KOM-13: Judul tampilan adalah baris pertama JSDoc, dan penjelasan menyusul sesudah satu baris kosong | Mesin | 4 / 2 / 0 | 386 | menangkap |
| KOM-14: Data penanda utama kosong atau satu objek JSON, dan setiap kuncinya dikenal | Mesin | 0 / 0 / 0 |  | tanpa jejak |
| KOM-15: Setiap tes menyiapkan keadaannya sendiri dan lulus saat dijalankan sendirian; tes tidak berbagi penyimpanan atau backend | Reviewer | 3 / 2 / 1 |  | dikutip |
| KOM-16: Tes penjaga memanggil sendiri yang dijaganya, dan tidak membaca hasil tes lain | Reviewer | 3 / 1 / 0 |  | dikutip |
| KOM-17: Setiap cabang baru punya tes yang terbukti bisa gagal, termasuk cabang di sisi pemanggil | Reviewer | 3 / 1 / 0 | 1 | menangkap |
| KOM-18: Tes pembanding membandingkan kedua sisi apa adanya, dan tidak menyamakannya sampai perbedaannya hilang | Reviewer | 3 / 1 / 0 |  | dikutip |
| KOM-19: Perubahan tidak menambah peringatan `check`: `check` bersih berarti tanpa error dan tanpa peringatan baru | Reviewer | 2 / 1 / 0 |  | dikutip |
| DEV-1: Mulai dari cerita pengguna, lalu wawancarai sampai area bisnisnya terlihat | Proses | 1 / 2 / 1 |  | dikutip |
| DEV-2: Screen adalah petunjuk: terima sebagai bahan, lalu gali use case-nya | Proses | 2 / 1 / 3 |  | dikutip |
| DEV-3: Klasifikasikan setiap area bisnis sebagai Core, Supporting, atau Generic | Proses | 5 / 2 / 4 |  | dikutip |
| DEV-4: Pemilik yang memutuskan klasifikasi; agent hanya mengusulkan beserta alasannya | Proses | 5 / 1 / 3 | 2 | menangkap |
| DEV-5: Tulis klasifikasi area di berkas area, di kode | Reviewer | 7 / 3 / 3 | 1 | menangkap |
| DEV-6: Catat di `docs/GLOSSARY.md` hanya arti bisnis istilah yang tidak jelas dari kode | Reviewer | 5 / 3 / 2 | 1 | menangkap |
| DEV-7: Rancang hanya area Core lebih dulu: use case-nya, entity dasarnya, dan alurnya | Proses | 4 / 1 / 0 |  | dikutip |
| DEV-8: Kebutuhan Core dari area lain ditangani dengan salah satu dari tiga cara, dan setiap cara dicatat | Proses | 1 / 1 / 2 |  | dikutip |
| DEV-9: Rancangan Core hidup di kode, bukan di dokumen | Reviewer | 7 / 2 / 2 |  | dikutip |
| DEV-10: Kondisi yang belum dijawab pemilik ditulis sebagai celah di kode, bukan dikarang sebagai cabang | Reviewer | 11 / 16 / 10 | 1 | menangkap |
| DEV-11: Tulis kode hanya setelah titik jenuh, dan tulis Core lebih dulu, sampai tuntas, sebelum lapis lain | Proses | 8 / 8 / 4 |  | dikutip |
| DEV-13: Di dalam satu area, kerja berputar satu use case setiap kali, dan satu area dikerjakan satu sesi AI pada satu waktu | Proses | 10 / 56 / 1 |  | dikutip |
| DEV-14: Kerangka Core dan Core selesai | Reviewer | 10 / 6 / 2 | 1 | menangkap |
| DEV-15: Hasil wawancara dan klasifikasi ditulis sebagai draft plaintext | Proses | 0 / 0 / 0 |  | tanpa jejak |
| DEV-16: Prototipe di luar Skeleto, dengan batasan minimal agar entity dan use case bisa disimpulkan | Reviewer | 4 / 0 / 0 |  | dikutip |
| DEV-17: Batas HTTP ditulis sebagai kerangka controller, bukan dokumen kontrak API | Reviewer | 1 / 0 / 0 |  | dikutip |
| DEV-18: Titik jenuh: setiap layar dan setiap aksinya disepakati | Proses | 2 / 0 / 0 |  | dikutip |
| DEV-19: Kerangka kode ditulis dengan dokumentasi inline, walaupun isinya masih kosong | Reviewer | 0 / 0 / 0 |  | tanpa jejak |
| DEV-20: Draft diarsipkan ke `docs/arsip/` setelah isinya yang tidak punya rumah dipindahkan | Reviewer | 0 / 0 / 0 |  | tanpa jejak |
| DEV-22: Use case dikerjakan menurut fase: Core query, Core command, Supporting query, Supporting command, lalu Generic query dan Generic command | Proses | 4 / 34 / 0 |  | dikutip |
| DEV-23: Bentuk implementasi gateway ditanyakan sekali kepada pemilik | Reviewer | 4 / 35 / 0 |  | dikutip |
| DEV-24: Aturan yang hanya berlaku untuk satu aplikasi ditulis di `CLAUDE.md` aplikasi itu, bukan di rangkaian aturan Skeleto | Reviewer | 2 / 0 / 2 |  | dikutip |
| DEV-25: Di awal prototipe, pemilik memutuskan apakah kodenya diteruskan menjadi aplikasi, dan jawabannya ditulis di `CLAUDE.md` aplikasi | Reviewer | 2 / 0 / 0 |  | dikutip |
| DEV-26: Prototipe yang diteruskan terbagi empat tempat: layar, kontrak, dummy, dan API | Reviewer | 0 / 0 / 0 |  | tanpa jejak |
| DEV-27: Layar hanya mengenal kontrak; dummy dipilih di satu titik perakitan | Reviewer | 0 / 0 / 0 |  | tanpa jejak |
| DEV-28: Tes penjaga sejak hari pertama menolak impor dari folder dummy | Reviewer | 0 / 0 / 0 |  | tanpa jejak |
| DEV-29: Aturan yang dijalankan dummy ditulis sebagai keputusan pada titik jenuh, dan backend dites dari tulisan itu, tidak pernah dibandingkan dengan dummy | Reviewer | 0 / 0 / 0 |  | tanpa jejak |
| DEV-30: Aplikasi sungguhan tidak membawa mode demo; versi demo ditandai di git | Reviewer | 0 / 0 / 0 |  | tanpa jejak |
| DEV-31: Integrasi selesai ketika menghapus folder dummy dan mengubah titik perakitan sudah cukup, dan semua tes tetap hijau | Reviewer | 1 / 0 / 0 |  | dikutip |
| UTG-1: Utang ditandai di kode, di baris tepat di atas yang bersangkutan, dengan salah satu dari tiga bentuk tetap, dan tidak ada penanda yang merujuk nomor tiket | Reviewer | 7 / 5 / 2 | 4 | menangkap |
| UTG-2: Cabang tempat celah tercapai menolak dengan `tech_debt` yang membawa id celahnya | Reviewer | 5 / 3 / 0 |  | dikutip |
| UTG-3: Setiap id celah, keputusan, asumsi, dan rekomendasi unik, dan setiap rujukan `(:<id>)` menunjuk id yang ada | Mesin | 16 / 4 / 4 | 27 | menangkap |
| UTG-4: Kode usang dihapus dalam perubahan yang menggantikannya, bersama penandanya | Reviewer | 4 / 3 / 0 | 1 | menangkap |
| UTG-5: Kerangka use case boleh ada di area mana pun, asal bertanda `Planned` dan terhitung | Mesin | 1 / 1 / 0 |  | dikutip |
| UTG-6: Celah yang dijawab menjadi `// Decision <id> (<asal>): <pertanyaan> => <keputusan>` di tempat yang sama, dan tidak dihapus; `Decision` hanya memuat jawaban pemilik | Reviewer | 3 / 1 / 0 |  | dikutip |
| UTG-7: Asumsi dan rekomendasi ditulis di kode sebagai `// Assumption <id>: ...` dan `// Recommendation <id>: ...` | Reviewer | 3 / 0 / 0 |  | dikutip |
| UTG-8: Id adalah 6 karakter acak dari alfabet 32 karakter, dibuat oleh alat, bukan ditulis tangan, dan unik di kode aplikasi | Mesin | 1 / 0 / 0 | 3 | menangkap |
| UTG-9: Rujukan antarbagian ditulis `(:<id>)` di JSDoc, dalam teks biasa | Mesin | 1 / 0 / 0 |  | dikutip |

## Keputusan untuk pemilik

Urut dari yang paling berpengaruh. Cukup jawab dengan nomor dan huruf.

### 1. Dokumen aturan: dipangkas atau dibiarkan?

**Keadaan.** Ada 134 aturan dan sekitar 24 ribu kata dokumen. Kebanyakan agent menulis kode tanpa membukanya, tetapi ketika satu reviewer memakainya dengan sengaja, ia menemukan banyak hal yang lolos dari tes.
**Contoh.** Dari 219 agent yang menyentuh kode inti A4, 9 membuka dokumen use case. Aturan "tahap luar komponen hanya menyimpan dependency" (KOM-2) tidak pernah disebut siapa pun.
**Pilihan.**
- A. Biarkan. Tidak ada kerja; setiap aturan baru menambah ongkos baca dan rawat.
- B. Pangkas bertahap, mulai dari 26 aturan tanpa jejak: satu per satu Anda putuskan hapus, gabung, atau tahan. Lebih ringan; ada risiko membuang aturan yang bekerja diam-diam.
- C. Hapus semua yang tidak pernah menangkap. Paling ringan, paling berisiko: banyak aturan mencegah tanpa pernah tercatat.

**Rekomendasi: B.** Jangan nilai dulu lima aturan bentuk prototipe yang diteruskan (DEV-26 sampai DEV-30), karena baru ada sejak 7 Desember, dan jangan hapus yang dijaga mesin saat startup. Pertimbangkan juga menjadwalkan tinjauan berkala dengan daftar review: itulah cara yang terbukti menangkap.

### 2. Aturan sampai ke agent lewat jalan apa?

**Keadaan.** Yang dijaga mesin dipatuhi; yang hanya ditulis di dokumen bergantung pada apakah agent membukanya.
**Contoh.** Bentuk `ActionHandler` (dijaga mesin) dipatuhi di semua komponen. "Entity tidak mengimpor apa pun di luar entity" (ENT-4, hanya dibaca reviewer) dilanggar satu berkas dan tidak tertangkap.
**Pilihan.**
- A. Seperti sekarang.
- B. Pindahkan sebanyak mungkin aturan ke `check`, lalu dokumen cukup menjelaskan alasannya. Ada kerja kode; hasilnya tidak bergantung pada kebiasaan agent. Calon pertama: "entity tidak mengimpor apa pun di luar entity" (ENT-4) dan "penanda tidak menyebut nomor tiket" (UTG-1).
- C. Tulis ringkasan pendek wajib di `CLAUDE.md` tiap aplikasi. Murah; ringkasan bisa basi.

**Rekomendasi: B**, sesuai arah yang sudah Anda pilih sebelumnya (mekanis dulu).

### 3. Tampilan tes langsung (kemampuan 10)

**Keadaan.** Tidak pernah dipasang di aplikasi.
**Contoh.** `npm test` A4 menjalankan tes dan `check`, tanpa tampilan ini.
**Pilihan.**
- A. Hapus (178 baris kode, 143 baris tes). Kalau nanti diinginkan, bisa diambil dari riwayat git.
- B. Pasang di A4 dan nilai setelah Anda memakainya beberapa hari.
- C. Biarkan tidak terpasang. Ongkos rawat jalan terus tanpa manfaat.

**Rekomendasi: A**, kecuali Anda memang ingin menonton tes berjalan; kalau ya, B.

### 4. Tes kombinasi dan halamannya

**Keadaan.** Alat dan halaman ada; tidak satu pun tes kombinasi pernah ditulis di aplikasi.
**Contoh.** Halaman kombinasi A4 kosong, sementara tes perpindahan keadaan dipakai 72 kali.
**Pilihan.**
- A. Hapus fungsi `assertCombination` dan halamannya; tes perpindahan tetap.
- B. Jadikan wajib untuk use case berisiko. Tambahan kerja di setiap aplikasi.
- C. Biarkan.

**Rekomendasi: A.**

### 5. Sambungan HTTP (kemampuan 11)

**Keadaan.** Aplikasi hanya meminjam tipenya dan menulis pemasang route sendiri.
**Contoh.** Paket menjawab penolakan bisnis dengan kalimat; aplikasi harus menjawab dengan kode, jadi `mount` ditulis ulang.
**Pilihan.**
- A. Ubah paket supaya bentuk jawaban penolakan bisa diatur aplikasi. Paket jadi berguna lagi; perlu kerja dan keputusan bentuknya.
- B. Hapus paket dan jadikan contoh yang disalin di dokumen. Satu hal berkurang untuk dirawat; A4 perlu menyalin satu tipe.
- C. Biarkan.

**Rekomendasi: B** selama hanya ada satu aplikasi; pilih A kalau aplikasi kedua akan segera ada.

### 6. Halaman viewer (kemampuan 8)

**Keadaan.** Bagian dengan kode terbanyak, dan halaman mana yang Anda pakai tidak tercatat.
**Contoh.** Dari kode A4 viewer membuat 12 jenis halaman. Nama yang pernah Anda sebut: plan di sesi aplikasi; areas, index, dan queue di sesi repo Skeleto.
**Pilihan.**
- A. Anda sebutkan halaman yang benar-benar Anda pakai untuk memutuskan; yang lain dihapus.
- B. Bekukan: perbaiki kalau rusak, jangan tambah halaman.
- C. Teruskan seperti sekarang.

**Rekomendasi: A.** Ini satu-satunya hal yang tidak bisa dijawab oleh audit, hanya oleh Anda. Kalau belum sempat, B.

### 7. Peringatan judul di `check`

**Keadaan.** Hampir semua peringatan soal judul, dan aturan mewajibkan membereskannya.
**Contoh.** Fungsi pembantu di dalam entity diperingatkan karena kalimat pertama komentarnya lebih dari 40 huruf.
**Pilihan.**
- A. Peringatan panjang judul hanya untuk yang tampil sebagai nama di viewer (use case, entity, gateway, keadaan); fungsi biasa dibebaskan. Kerja agent berkurang; label panjang di diagram untuk fungsi biasa mungkin muncul.
- B. Biarkan.
- C. Hapus batas 40 huruf sama sekali.

**Rekomendasi: A.**

### 8. Pagar startup (kemampuan 2)

**Keadaan.** Tidak pernah menangkap kesalahan sungguhan, tetapi murah dibaca agent dan merupakan janji dasar Skeleto.
**Contoh.** Satu-satunya yang "tertangkap" adalah kesalahan yang sengaja dibuat untuk mengujinya.
**Pilihan.**
- A. Pertahankan apa adanya, tanpa tambahan.
- B. Kurangi pemeriksaan penulisan penanda yang jarang berguna. Kode inti lebih kecil; perlu tiket dan mengubah kontrak.

**Rekomendasi: A.**

### 9. Container yang sama saat tes (kemampuan 1)

**Keadaan.** Setiap aplikasi harus menemukan sendiri cara memulai container baru untuk tiap tes.
**Contoh.** A4 membuat fungsi bantu sendiri dan menulis aturan khusus tentang itu di `CLAUDE.md`-nya.
**Pilihan.**
- A. Sediakan satu cara resmi di Skeleto (tiketnya sudah ada, ditunda). Menambah sedikit API inti.
- B. Biarkan tiap aplikasi membuatnya.

**Rekomendasi: A.**
