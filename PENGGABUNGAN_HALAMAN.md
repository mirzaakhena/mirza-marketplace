# Halaman viewer mana yang bisa digabung (9 Desember 2026)

Ini usulan untuk diputuskan; belum ada halaman yang diubah. Jawab tiap usul dengan **ya** (digabung) atau **tidak** (tetap terpisah).

Semua contoh berasal dari viewer yang dibangun dari aplikasi contoh perpustakaan (`packages/explorer/example`): 16 use case (satu perbuatan yang bisa dilakukan seseorang atau sistem, misalnya "Anggota membayar denda"), 7 entity (benda bisnis, misalnya Peminjaman), dan 4 area (kelompok use case: Peminjaman, Denda, Reservasi, Identitas). Di aplikasi sungguhan daftarnya jauh lebih panjang; usul ini belum dicoba di sana.

## Jawaban singkat

| Usul | Pertanyaan | Saran |
| --- | --- | --- |
| 1 | Gabung halaman Actors dan Plan? | Ya |
| 2 | Masukkan halaman Areas ke halaman gabungan dari usul 1? | Ya |
| 3 | Masukkan halaman Impact ke halaman Entity? | Ya |
| 4 | Masukkan halaman State ke halaman Entity? | Tidak |
| 5 | Masukkan halaman Complexity ke daftar use case? | Tidak |
| 6 | Masukkan halaman Rejections ke halaman Sequence? | Tidak |
| 7 | Gabung halaman Queue dan Plan? | Tidak |
| 8 | Gabung halaman Components dan Impact? | Tidak |

Kalau semua saran diikuti, 11 halaman menjadi 8.

## Sebelas halaman yang ada sekarang

Nama halaman ditulis seperti di bilah atas viewer.

| Halaman | Pertanyaan yang dijawab | Yang ditampilkan |
| --- | --- | --- |
| **Actors** (halaman depan) | Siapa bisa melakukan apa, dan sudah dibangun atau belum? | Satu tab per aktor (Anggota 9, Pustakawan 5, Sistem 2) berisi daftar use case dengan status Built atau Not built yet, bisa disaring menurut status. |
| **Areas** | Bagian mana yang paling penting, dan kenapa? | Area per golongan (Core: inti bisnis; Supporting: pendukung; Generic: umum, dianggap bisa dipakai jadi). Tiap area dibuka untuk melihat alasannya, keputusan pemilik, dan use case-nya per aktor. |
| **Queue** | Apa yang menunggu jawaban saya, dan catatan apa saja yang tertinggal di kode? | Tab celah terbuka (5), asumsi (1), rekomendasi (1), kerangka yang belum diisi (2), jalan pintas (1), keputusan (3), dan use case berisiko yang belum terbukti tes (1), dengan kotak cari. |
| **Plan** | Apa yang dikerjakan berikutnya, dan sudah sejauh mana? | Angka ringkasan, tabel per tahap (Core dulu; yang hanya membaca sebelum yang mengubah data), lalu daftar berurutan dengan area, aktor, dan status Planned, Built, Failing, atau Proven (terbukti oleh tes). |
| **State** | Bagaimana status sebuah benda berpindah, dan siapa yang memindahkannya? | Gambar perpindahan untuk 4 status (ketersediaan buku, status denda, tahap peminjaman, tahap reservasi), saringan per aktor, dan tabel perpindahan. |
| **Sequence** | Apa yang terjadi, langkah demi langkah, di satu use case? | Gambar urutan: panggilan keluar, percabangan, penolakan, dan perpindahan status. Satu use case pada satu waktu. |
| **Entity** | Benda apa saja yang ada, isinya apa, dan saling merujuk bagaimana? | Satu gambar semua entity dan sambungannya, lalu kartu per entity: isian, daftar nilai yang mungkin untuk isian tertentu, aturan yang dijaga, status yang dimiliki, dan siapa merujuknya. |
| **Impact** | Kalau entity ini diubah, use case mana yang terkena? | Pilih entity, lihat use case yang menyentuhnya dan caranya: membuat, memindahkan status, memanggil fungsi bisnisnya, atau hanya membaca. |
| **Complexity** | Use case mana yang paling rumit, jadi perlu direview lebih teliti? | Satu tabel 16 baris dengan skor dan enam rinciannya (percabangan, perulangan, panggilan keluar, panggilan fungsi bisnis, penolakan, catatan terbuka), bisa diurutkan dan disaring. |
| **Rejections** (judulnya "Rules that refuse") | Aturan bisnis apa saja yang membuat permintaan ditolak? | 17 penolakan dari semua use case beserta syarat, use case, dan letaknya di kode, bisa dicari dan disaring; 11 di antaranya ditandai belum punya kalimat bisnis. |
| **Components** | Use case di area ini memakai sambungan keluar apa, dan sistem luar apa? | Per area: gambar aktor, use case, gateway (sambungan ke luar, misalnya "Simpan peminjaman"), dan sistem luar (database, email), ditambah peringkat gateway dan use case. |

## Tumpang tindih

**A. Actors, Plan, dan Areas mendaftar use case yang sama.** "Anggota memperpanjang peminjaman" muncul di Actors (tab Anggota, "Not built yet"), di Plan (tahap Core query nomor 1, "Planned"), dan di Areas (area Peminjaman, "not built yet"). Actors dan Areas sama-sama menulis "not built yet", sedangkan Plan memakai istilah lain: "Planned" di sini, dan "Anggota mengembalikan buku" yang tertulis "Built" di Actors tertulis "Proven" di Plan.

**B. Impact dan Entity berpusat pada entity yang sama.** Keduanya punya daftar 7 entity di kiri. Tautannya hanya satu arah: Impact menautkan ke kartu di Entity, tetapi Entity tidak menautkan balik ke Impact. Kartu Peminjaman di Entity memberi tahu isi dan aturannya; Impact untuk Peminjaman memberi tahu 10 use case yang menyentuhnya. Untuk memahami Peminjaman, kita bolak-balik dua halaman.

**C. State dan Impact sama-sama menyebut siapa yang memindahkan status.** Tabel "Tahap peminjaman" di State menyebut mengajukan, menyetujui, mengembalikan, dan memperpanjang. Empat use case yang sama muncul di Impact Peminjaman sebagai "Creates it" atau "Moves its state", di samping 6 lainnya yang hanya membaca atau memanggil fungsi bisnis.

**D. State dan Entity.** Kartu Buku di Entity sudah menyebut "Ketersediaan buku (Tersedia, Sedang dipinjam)" dengan tautan ke gambarnya di State.

**E. Components, Complexity, dan Sequence menghitung atau menggambar isi use case.** Untuk "Anggota mengajukan peminjaman": Components menggambar 3 gateway yang dipakainya, Complexity menulis angka 3 panggilan keluar dan 2 penolakan, Sequence menggambar panggilan dan penolakan itu berurutan.

**F. Rejections dan Sequence.** Penolakan "Peminjaman harus sudah dikembalikan" ada di Rejections dan juga digambar di Sequence "Sistem menagih denda keterlambatan". Mengeklik nama aturannya di Rejections membuka tempat itu.

**G. Queue dan Plan.** "Pustakawan membebaskan denda" ada di Queue (berisiko, belum terbukti) dan di Plan ("Built, no transition test has run"). Kerangka "memperpanjang peminjaman" ada di Queue dan di Plan ("Planned").

## Usul, satu per satu

### 1. Gabung Actors dan Plan? Saran: ya

Hasilnya satu halaman depan, "Use cases", dengan dua cara melihat daftar yang sama: **per aktor** (tampilan awal) dan **urutan kerja** (seperti Plan sekarang, dengan angka ringkasannya). Status memakai satu istilah saja: Planned, Built, Failing, Proven.

- **Didapat:** satu daftar, satu istilah status, dan kemajuan terlihat sejak halaman pertama.
- **Hilang:** halaman depan yang sesederhana sekarang; ada satu tombol pilihan lagi, dan status "Not built yet" diganti "Planned".

### 2. Masukkan Areas ke halaman gabungan dari usul 1? Saran: ya

Hanya berlaku kalau usul 1 dijawab ya; kalau tidak, jawabannya tidak. Halaman "Use cases" mendapat cara melihat ketiga, **per area**: golongan, alasan, keputusan, lalu use case-nya. Area tanpa use case (Identitas) tetap tampil.

- **Didapat:** "kenapa ini dikerjakan dulu" berada di halaman yang sama dengan urutan kerjanya.
- **Hilang:** Areas tidak lagi punya tempat sendiri di bilah atas, padahal itu halaman yang paling mudah ditunjukkan kepada orang bisnis. Halaman depan juga jadi paling padat.

### 3. Masukkan Impact ke Entity? Saran: ya

Kartu tiap entity mendapat bagian "Dipakai use case": daftar yang sekarang ada di Impact, dengan cara menyentuhnya. Peringatan "tidak ada use case yang membuat entity ini" ikut pindah ke kartu.

- **Didapat:** semua tentang satu entity ada di satu tempat; satu halaman dan satu daftar entity berkurang.
- **Hilang:** jumlah use case di samping tiap nama entity dan tab "No entity" (use case yang tidak menyentuh entity apa pun, sekarang kosong di contoh) harus diberi tempat baru di Entity, atau dibuang. Kartu menjadi lebih panjang: Peminjaman bertambah 10 baris, dan di aplikasi besar bisa puluhan.

### 4. Masukkan State ke Entity? Saran: tidak

- **Didapat:** gambar status tampil di kartu pemiliknya; satu halaman berkurang.
- **Hilang:** melihat semua perjalanan status berurutan dari satu menu. Halaman Entity akan memuat dua jenis gambar, saringan aktor, dua tabel, dan (bila usul 3 diikuti) daftar use case, sehingga terlalu panjang.
- **Alasan:** State menjawab "bagaimana prosesnya berjalan", Entity menjawab "datanya apa". Kartu di Entity sudah menautkan ke gambar statusnya di State, dan itu arah yang paling dibutuhkan. Sebaliknya tidak: State hanya menyebut nama entity pemiliknya, tanpa tautan.

### 5. Masukkan Complexity ke daftar use case? Saran: tidak

- **Didapat:** satu halaman berkurang; skor terlihat di samping status.
- **Hilang:** rincian enam angka, pengurutan per angka, dan batas skor tidak muat di daftar; kalau hanya skornya yang dibawa, kita tidak tahu kenapa nilainya tinggi.
- **Alasan:** Complexity dipakai untuk memilih apa yang direview teliti, bukan apa yang dikerjakan berikutnya. Urutan di Plan sengaja tidak memakai skor ini.

### 6. Masukkan Rejections ke Sequence? Saran: tidak

- **Didapat:** satu halaman berkurang.
- **Hilang:** daftar semua aturan penolakan se-aplikasi dalam satu layar, termasuk hitungan 11 dari 17 yang belum punya kalimat bisnis. Sequence hanya menampilkan satu use case.
- **Alasan:** isinya sama, pertanyaannya berbeda; tautan dari Rejections ke Sequence sudah ada.

### 7. Gabung Queue dan Plan? Saran: tidak

- **Didapat:** satu halaman "apa yang belum selesai".
- **Hilang:** pemisahan antara yang menunggu **jawaban pemilik** (Queue) dan yang menunggu **dikerjakan** (Plan). Isinya juga tidak sama: Queue punya kerangka di luar use case (satu di bagian penerima permintaan web), jadi Queue mencatat 2 kerangka sedangkan Plan 1.

### 8. Gabung Components dan Impact? Saran: tidak

- **Didapat:** satu halaman "apa disentuh apa": use case, entity, gateway, dan sistem luar.
- **Hilang:** gambar Components yang sudah padat untuk satu area (7 use case, 5 gateway di Peminjaman) menjadi sulit dibaca bila ditambah entity.
- **Alasan:** Components melihat dari area ke sambungan luar; Impact melihat dari entity ke use case, dan lebih cocok bergabung dengan Entity (usul 3).

## Yang tetap seperti sekarang

Sequence, State, Complexity, Rejections, Components, dan Queue. Kalau usul 1 sampai 3 disetujui, bilah atas berisi: Use cases, Queue, State, Sequence, Entity, Complexity, Rejections, Components. Tampilan tes langsung tidak ikut dinilai karena sedang dibuang.
