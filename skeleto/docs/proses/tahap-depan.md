# Tahap depan: cerita, klasifikasi, dan prototipe

Tahap yang berada di **luar Skeleto**: dari cerita pengguna sampai usulan yang disetujui pemilik. Dokumen ini memuat DEV-1 sampai DEV-6, DEV-16 sampai DEV-18, dan DEV-25 sampai DEV-31. Tahap sesudahnya, dari entity dan use case, ada di [pengembangan.md](pengembangan.md) (DEV-7 sampai DEV-14, DEV-19, DEV-20). Nomor aturan tidak berubah karena pemecahan ini.

## Batas lingkup

Skeleto dimulai dari **entity dan use case**. Cerita pengguna, klasifikasi area (Core, Supporting, Generic), dan prototipe mockup aplikasi berada **di luar Skeleto**: bentuknya bebas, dan Skeleto hanya mengenakan **batasan minimal** pada prototipe supaya entity dan use case bisa disimpulkan darinya (DEV-16). Prototipe bebas bahasa dan kerangka kerjanya (aplikasi web, Flutter, atau lainnya); agent membaca kodenya apa adanya, tanpa perlakuan khusus menurut bahasanya. Kalau kode prototipe diteruskan menjadi aplikasi, bentuknya diperketat (DEV-25 sampai DEV-31), tetap tanpa mengikat bahasa atau kerangka kerja.

Entity dan use case adalah **hasil penyimpulan (inferensi)** agent AI yang membaca dan menganalisis kode prototipe. Agent mengusulkan, dan pemilik yang memutuskan. Skeleto sendiri tidak tahu apa pun tentang HTTP: batas HTTP antara frontend dan backend adalah urusan lapis controller, yang ditulis agent sebagai kerangka di kode, di luar inti Skeleto (DEV-17).

Langkah wawancara, klasifikasi, dan prototipe di bawah ini menjelaskan cara agent dan pemilik bekerja di sekitar Skeleto, bukan bagian dari yang dijaga Skeleto.

## Kapan berlaku

Proses ini berlaku untuk **aplikasi baru, atau bagian besar baru dari aplikasi**. Tidak berlaku untuk setiap perubahan: perubahan pada aplikasi yang sudah ada dimulai dari use case yang disentuhnya.

Aturan prototipe punya dua tingkat, menurut jawaban pemilik di awal prototipe (DEV-25). Prototipe yang **dibuang** setelah entity dan use case disimpulkan darinya hanya dikenai batasan minimal (DEV-16). Prototipe yang kodenya **diteruskan menjadi aplikasi**, sehingga layarnya menjadi frontend sungguhan, juga wajib memenuhi DEV-26 sampai DEV-31: data contohnya dipisahkan sejak hari pertama, supaya setelah integrasi ia bisa dibuang utuh. Yang ditinggalkan hanya contohnya; alur, aturan, dan cara layar merangkai kalimat tetap diambil dari prototipe (prinsip data di [README](../README.md)).

Skeleto tidak memeriksa aturan apa pun di sini. Aturannya disepakati antara agent dan pemilik, dan hasilnya ditinggalkan agent dalam berkas yang bisa dibaca reviewer.

## Yang diserahkan ke tahap berikutnya

Hasil tahap ini adalah **usulan yang disetujui pemilik**: kerangka kode untuk entity dan use case (penanda JSON, dan `Planned` pada use case yang belum dibangun) yang diperiksa pemilik lewat viewer, berkas area untuk setiap area yang memuat klasifikasi beserta alasannya, ditulis di kode sebagai komentar (DEV-3, DEV-4, DEV-5), dan kerangka controller REST, satu berkas per area, yang sudah memanggil use case-nya (DEV-17). Tahap berikutnya ([pengembangan.md](pengembangan.md)) mulai dari usulan itu.

## Ringkasan

Kode adalah satu-satunya sumber kebenaran (keputusan pemilik, 2026-12-01): dokumen yang mengulang isi kode dibuang, karena ia pasti basi. Proses sebelum kode karena itu berbentuk **draft yang sementara**, bukan dokumen yang dipertahankan berdampingan dengan kode (keputusan pemilik, 2026-12-01).

1. **Wawancara dan klasifikasi area** (Core, Supporting, Generic) menghasilkan draft pertama dalam plaintext (DEV-1, DEV-3 sampai DEV-5, DEV-20).
2. **Prototipe** (di luar Skeleto, dalam bahasa dan kerangka kerja apa pun, dengan data contoh) dijelajahi bersama pemilik; hasilnya memperbarui draft, dan keduanya diulang bolak-balik. Dari kode prototipe agent menyimpulkan entity dan use case, dan pemilik memutuskannya (DEV-2, DEV-16, DEV-17).
3. **Titik jenuh**: tidak ada perubahan lagi, setiap layar dan setiap aksinya sudah disepakati (DEV-18).

| Bagian | Hasil | Aturan |
| --- | --- | --- |
| Wawancara dan klasifikasi | draft plaintext; klasifikasi area | DEV-1, DEV-3 sampai DEV-5, DEV-20 |
| Prototipe, bolak-balik dengan draft | jawaban apakah kode prototipe diteruskan; prototipe yang memenuhi batasan minimal, atau bentuk lima tempat kalau diteruskan; draft yang diperbarui; kerangka controller | DEV-2, DEV-16, DEV-17, DEV-25 sampai DEV-28 |
| Titik jenuh | kesepakatan bahwa draft tidak berubah lagi; aturan dummy ditulis sebagai keputusan kalau prototipe diteruskan | DEV-18, DEV-29 |
| Integrasi, kalau prototipe diteruskan | folder dummy dihapus utuh, tanpa mode demo | DEV-30, DEV-31 |

Ada tiga kegiatan yang harus dibedakan:

| Kegiatan | Bersamaan? |
| --- | --- |
| **Menemukan**: calon entity, use case, layar, aksi, celah | ya, bersamaan dan berulang, di draft dan prototipe |
| **Memutuskan**: kelas area, istilah resmi, titik jenuh | tidak; pemilik yang memutuskan |
| **Menulis kode** | setelah titik jenuh, menurut DEV-11 dan DEV-13 |

## Aturan wajib

### DEV-1. Mulai dari cerita pengguna, lalu wawancarai sampai area bisnisnya terlihat

Pengguna menceritakan apa yang mau dibangun, siapa pemakainya, dan bagaimana cara kerjanya. Agent lalu mewawancarai pengguna, dengan pertanyaan dalam bahasa bisnis, sampai **area bisnis** bisa disebut: bagian bisnis yang punya tujuan sendiri, misalnya stok, pemesanan, atau tagihan. Agent tidak mulai merancang sebelum bisa menyebutnya.

Cerita pengguna biasanya berbentuk aktivitas yang melibatkan sesuatu: "pelanggan memesan teknisi; kalau teknisi menerima, jadwalnya terkunci". Karena itu **calon entity dan calon use case ditemukan bersamaan**: kata bendanya (*pelanggan, teknisi, pesanan, jadwal*) menjadi calon entity, dan kata kerjanya (*memesan, menerima*) menjadi calon use case. Keduanya dicatat sebagai kandidat istilah, belum resmi. Celah yang muncul ("bagaimana kalau teknisi tidak menjawab?") menjadi pertanyaan wawancara berikutnya.

Klasifikasi (DEV-3) hanya sebaik daftar area yang menjadi dasarnya. Hasil wawancara ditulis sebagai draft (DEV-20), dan kandidat istilahnya belum resmi. Agent yang merancang dari deskripsi pertama mengisi kekosongan dengan tebakan, dan tebakan yang salah tentang bisnis baru terlihat setelah banyak hal dibangun di atasnya.

### DEV-2. Screen adalah petunjuk: terima sebagai bahan, lalu gali use case-nya

Manusia hampir selalu menjelaskan kebutuhannya lewat screen: "saya ingin yang seperti ini". Itu wajar, dan tidak ditolak. Daftar screen menyebut apa yang ditampilkan, sedangkan daftar use case menyebut apa yang dilakukan bisnis: backend yang dibangun ke bawah dari satu screen berbentuk screen itu, dan kehilangan aturan yang kebetulan tidak tampil di screen mana pun. Screen hanya puncak gunung es. Dari setiap screen yang ditunjukkan, agent menggali use case di baliknya:
- apa yang **diputuskan** ketika tombol ditekan;
- apa yang bisa **gagal**, dan apa jawabannya;
- **siapa lagi** yang memanggil operasi yang sama (job, sistem lain);
- apa yang terjadi kalau dua orang melakukannya **bersamaan**.

**Prototipe** adalah cara utama mempelajari alur bersama pemilik (DEV-16). Prototipe cenderung menarik use case ke arah layar, jadi setiap layar dan setiap aksinya tetap digali menjadi use case seperti di atas, dan UC-6 tetap menjadi penjaganya: Request dan Response dibentuk menurut operasi bisnis, bukan menurut layar. Prototipe menunjukkan bentuk interaksi; state, waktu, dan celah yang tidak tampak di layar ditulis di draft (DEV-20).

Agent juga menjelaskan kepada pemilik, dalam bahasa awam, bahwa screen yang selesai belum berarti aplikasinya selesai. Screen yang use case-nya belum dibangun sengaja belum lengkap, bukan rusak.

### DEV-3. Klasifikasikan setiap area bisnis sebagai Core, Supporting, atau Generic

Satuan klasifikasi adalah **area bisnis**: satu set use case yang saling bergantung. Satu use case mengubah state yang menentukan use case lain bisa bergerak, sehingga semua use case dalam area Core adalah Core. Setengah area yang dibangun dalam-dalam sementara setengahnya dibiarkan sebagai stub tidak akan berjalan.

Kelasnya diukur dari **kapan bagian itu harus ada** (keputusan pemilik, 2026-11-22):

| Kelas | Artinya | Contoh |
| --- | --- | --- |
| **Core** | area yang mewujudkan tujuan utama aplikasi dibuat. Kalau tujuan itu belum tercapai, Core belum selesai. | alur aplikasi, state utama, peran pengguna yang terlibat |
| **Supporting** | kemampuan yang dibutuhkan Core, tetapi versi aslinya bisa menunggu. Selama menunggu, ia berupa stub, dummy, atau versi sederhana (DEV-8), dan dicatat sebagai utang Planned. | algoritma perhitungan biaya, geolokasi yang menentukan alur |
| **Generic** | kemampuan yang dianggap sudah ada dan tidak perlu diputuskan bersama pemilik; biasanya diambil dari pustaka atau layanan luar ("dianggap sudah ada" di DEV-8). | registrasi, login |

Supporting bisa sangat penting bagi bisnis (cara menghitung harga sering justru pembedanya). Ia Supporting bukan karena kurang penting, tetapi karena bisa **digantikan sementara** sampai Core selesai.

**Kualitas bukan kelas.** Query yang optimal dan keamanan bukan area. Optimisasi dipimpin manusia (GW-13 di [gateway.md](../konsep/gateway.md)).

Dengan ukuran yang sama setiap kali, dua agent berbeda memberi jawaban yang sama.

> Definisi lama (dulu P2) mengikuti subdomain DDD: Core "kalau salah, bisnis kehilangan alasan keberadaannya", Supporting "khas bisnis ini tetapi bukan pembeda", Generic "dimiliki hampir setiap aplikasi". Diganti atas keputusan pemilik.

### DEV-4. Pemilik yang memutuskan klasifikasi; agent hanya mengusulkan beserta alasannya

Agent mengusulkan kelas untuk setiap area dan menjelaskan alasannya menurut DEV-3. Ia tidak menganggap usulannya disetujui. Pemilik menerima atau mengubahnya, dan jawaban pemilik adalah klasifikasinya.

Apa yang menjadi tujuan sebuah bisnis hanya diketahui pemiliknya. Kelas yang salah mengirim pekerjaan terdalam ke bagian aplikasi yang salah, dan biayanya baru terlihat belakangan.

### DEV-5. Tulis klasifikasi area di berkas area, di kode

Setiap area bisnis adalah folder di bawah folder use case, `src/usecase/<area>/`, dan punya **satu berkas area yang namanya sama dengan foldernya**: area `loan` punya `src/usecase/loan/loan.ts`. Namanya bukan `area.ts` dan bukan `README.md` (meminjam cara Java: nama konstruktor sama dengan nama kelasnya). Berkas itu hanya berisi **komentar**.

- Satu blok JSDoc di awal berkas. Baris pertamanya judul area, lalu alasan klasifikasinya menurut DEV-3 dalam kalimat biasa, lalu satu baris penanda `@Area {"class": "Core"}`. `class` salah satu dari `Core`, `Supporting`, atau `Generic`, persis begitu tulisannya. Penanda `@Area` dibaca explorer dari komentar; ia bukan penanda Skeleto dan tidak menjadikan apa pun komponen (keputusan pemilik, 2026-12-04).
- Keputusan pemilik tentang area itu ditulis di bawah blok, sebagai label `Decision` (UTG-1; bentuknya milik agent-tickets), dengan pemilik dan tanggalnya. Keputusan yang membentuk beberapa area ditulis **sekali**, di berkas area yang paling berkaitan, dan tempat lain merujuknya dengan `(:<id>)` (UTG-1). Tidak ada dokumen terpisah untuk klasifikasi atau keputusan area.
- Area tanpa use case, misalnya Generic yang dianggap sudah ada (identitas pengguna), tetap ditulis: foldernya hanya berisi berkas areanya.
- Use case ditulis di dalam folder area, bukan langsung di `src/usecase/`.
- Isi draf yang bukan milik satu area punya tempat tetap: **visi aplikasi** ditulis di berkas area Core yang utama, dan **alternatif yang ditolak** ditulis di dalam `// Decision` yang bersangkutan, sebagai bagian alasannya (sesudah `=>`).

```ts
// packages/explorer/example/usecase/loan/loan.ts (excerpt)
/**
 * Peminjaman
 *
 * Meminjamkan buku kepada anggota adalah tujuan aplikasi perpustakaan ini; yang lain ada demi peminjaman.
 *
 * @Area {"class": "Core"}
 */

// Decision 5BATGJ (Recommendation): Berapa lama masa pinjam satu buku? => Empat belas hari sejak disetujui pustakawan. Diputuskan pemilik 2026-12-04.
```

`skeleto-explorer check` menolak folder area tanpa berkas area, dan berkas area yang tidak punya `class` atau yang `class`-nya bukan tepat salah satu dari tiga kelas; use case yang langsung di `src/usecase/` hanya mendapat peringatan. `skeleto-explorer build` menampilkan setiap area, dengan kelas, alasan, keputusan, dan use case-nya, di halaman Areas.

Klasifikasi yang hanya hidup di percakapan hilang bersama percakapannya, dan klasifikasi di dokumen lain berbeda dari kode begitu kode berubah. Berkas yang bernama sama dengan foldernya ditemukan planner, reviewer, dan mesin tanpa diberi tahu, dan keputusan pemilik di dalamnya adalah satu hal yang tidak boleh direka ulang dari ingatan. Daftar use case, entity, dan gateway sengaja tidak ada di sini: kode memilikinya.

### DEV-6. Catat di `docs/GLOSSARY.md` hanya arti bisnis istilah yang tidak jelas dari kode

Glosarium adalah bentuk tertulis dari **ubiquitous language** dalam Domain-Driven Design: satu bahasa yang dipakai sama oleh pemilik, di kode, dan di percakapan. Ia memuat **arti bisnis istilah yang tidak jelas dari kode**, dengan kata-kata pemilik.

| Term | Meaning |
| --- | --- |
| Float | Stock that is counted but not yet on a shelf, because a transfer is still on its way |

- Glosarium **tidak** mendaftar nama entity, use case, gateway, atau area: nama itu dibaca dari kode (folder area dan berkas areanya, DEV-5). Istilah yang artinya jelas dari namanya tidak diberi baris.
- Kata yang punya dua arti di bisnis mendapat satu istilah untuk setiap arti, dengan kata-kata pemilik, sebelum salah satunya dipakai.
- Glosarium diubah ketika bahasanya berubah, dan nama di kode ikut diubah.

Istilah yang artinya hanya ada di kepala pemilik dan ditebak agent menyebar ke setiap berkas yang memakainya. Mengganti nama belakangan lebih mahal daripada sepakat lebih dulu, dan dua nama untuk satu hal menjadi dua entity. Daftar nama yang hanya mengulang kode tidak menambah apa pun, dan pasti basi.

### DEV-16. Prototipe di luar Skeleto, dengan batasan minimal agar entity dan use case bisa disimpulkan

Sesudah draft pertama, agent membuat **prototipe** yang dijelajahi pemilik. Prototipe berada di luar Skeleto, dan bentuk, bahasa, serta kerangka kerjanya bebas. Hasil penjelajahan memperbarui draft (DEV-20), dan prototipe serta draft diulang bolak-balik sampai titik jenuh (DEV-18). Agent lalu menyimpulkan entity dan use case dengan membaca dan menganalisis kode prototipe apa adanya, dalam bahasa apa pun, mengusulkannya, dan pemilik yang memutuskan.

Agar penyimpulan itu bisa dilakukan, prototipe hanya dikenai batasan minimal ini:
- Prototipe **hidup di repo aplikasi sejak hari pertama**, dan tetap di sana **selama ia menjadi sumber** penyimpulan entity dan use case, supaya agent bisa membaca kodenya kapan saja. Prototipe yang menurut jawaban pemilik dibuang (DEV-25) boleh dihapus setelah pemilik memutuskan kerangka entity dan use case yang disimpulkan darinya (DEV-19); yang diteruskan menjadi frontend aplikasi.
- Datanya datang dari lapis **repository**: satu antarmuka, dengan implementasi dummy yang dipakai prototipe. Kalau kodenya diteruskan (DEV-25), repository dummy dan repository API, yang memanggil backend, adalah **dua implementasi dari satu antarmuka**, dan pergantiannya hanya memilih implementasi, jadi aplikasi frontend tidak dikerjakan dua kali. Keduanya berdampingan **hanya sampai integrasi selesai**; sesudahnya dummy tidak ada lagi (DEV-31).
- **Satu metode repository sama dengan satu use case.** Nama use case mengikuti KOM-7 (`<Area><Verb>`), nama metode mengikuti bahasa prototipenya; kalau berbeda, agent mencatat padanannya di usulan. Isi Request dan Response-nya sama, kecuali identitas pelaku yang ditambahkan controller (CTL-9).
- Repository dummy **boleh menjalankan logika bisnis**: batas waktu, perhitungan, perpindahan keadaan, dan penolakan. Logika yang ada di dummy ketika pemilik menyatakan titik jenuh (DEV-18) adalah **aturan yang disepakati**, bukan dugaan: client sudah mencoba prototipe dan menyetujui perilakunya, termasuk aturan yang dijalankan dunia contohnya. Perubahan karena waktu atau cronjob boleh dijalankan logika dummy itu, atau diwakili pemilih skenario.
- Prototipe **tidak diarsipkan** (DEV-20): ia bukan dokumen.
- Batasan ini berlaku untuk setiap prototipe. Kalau pemilik memutuskan kode prototipe diteruskan menjadi aplikasi (DEV-25), ia diperketat oleh DEV-26 sampai DEV-31: antarmuka repository di atas menjadi tempat kontrak, dan repository dummy beserta data contohnya tinggal di satu folder yang dibuang utuh setelah integrasi.

Prototipe tidak menunjukkan semuanya, jadi hasil penyimpulannya tetap ditinjau dan dilengkapi pemilik. Aturan yang dijalankan repository dummy terbaca dari kodenya; kegagalan, aturan, dan keadaan yang tidak dijalankan prototipe dan tidak tampil di layar tidak bisa dibaca darinya, dan menjadi celah (DEV-2, DEV-10).

Tanpa batasan itu, data tertanam di layar dan agent tidak bisa memisahkan operasi bisnis dari tampilan. Tanpa aturan satu metode satu use case, repository dummy tumbuh menjadi bentuk yang dibentuk layar, yang UC-6 larang di backend.

### DEV-17. Batas HTTP ditulis sebagai kerangka controller, bukan dokumen kontrak API

Batas HTTP antara frontend dan backend tidak ditulis sebagai dokumen, tetapi sebagai **kerangka controller REST** di kode, oleh agent modeler dari prototipe frontend. Satu berkas per area, `src/controller/<area>.ts`, berisi satu fungsi biasa yang memasang satu route untuk setiap use case area itu (letak dan bentuk: [controller.md](../konsep/controller.md)). Kerangka itu sudah melakukan semua yang dilakukan controller jadi: mengambil use case, menyusun Request dari isi permintaan, dan memanggil use case. Bentuk permintaan yang belum pasti diteruskan apa adanya dan ditandai `// TechDebt Planned Controller: <alasan>`; selama use case-nya masih kerangka `Planned`, route menjawab 501.

Kontrak use case (Request dan Response) tetap hasil penyimpulan use case (DEV-16); controller menerjemahkan antara permintaan HTTP dan kontrak itu. Frontend adalah pengguna backend, jadi route yang diperlukan prototipe wajib ada.

Prototipe hanya menunjukkan jalur bahagia. Pertanyaan terbuka batas HTTP (bentuk isi dan kode status error, autentikasi dan kepemilikan, idempotensi aksi uang, unggah berkas, paging, kalimat layar) ditulis sebagai `Gap <id>` di route yang bersangkutan, dan sebagai `Decision` setelah pemilik menjawab (UTG-1), sehingga masuk antrean pemilik yang ditampilkan `agt labels`. Tidak ada dokumen kontrak API.

Dokumen kontrak yang terpisah dari kode pasti basi, dan pertanyaannya tidak terhitung di antrean. Kerangka yang sudah memanggil use case-nya membuat batas HTTP terlihat dan terhitung sejak awal, dan menjadi controller jadi tanpa ditulis ulang.

### DEV-18. Titik jenuh: setiap layar dan setiap aksinya disepakati

Bolak-balik antara prototipe dan draft berhenti di **titik jenuh**: tidak ada perubahan lagi. Titik jenuh tercapai setelah **setiap layar dan setiap aksinya disepakati**, termasuk aksi yang tidak punya layar (dipicu cronjob atau scheduler). Pemilik yang menyatakannya. Titik jenuh tidak perlu berlama-lama: kesempurnaan tidak dikejar, karena kode menjadi sumber kebenaran sesudahnya dan celah yang tersisa ditulis sebagai celah.

Tanpa titik berhenti, putaran prototipe tidak berujung. Tanpa kesepakatan, kerangka ditulis dari tebakan.

### DEV-25. Di awal prototipe, pemilik memutuskan apakah kodenya diteruskan menjadi aplikasi, dan jawabannya ditulis di `CLAUDE.md` aplikasi

Keputusan pemilik (2026-12-07). Sebelum baris pertama prototipe ditulis, agent menanyakan satu hal kepada pemilik: apakah kode prototipe ini kelak **diteruskan menjadi aplikasi**, sehingga layarnya menjadi frontend sungguhan yang memanggil backend, atau **dibuang** setelah entity dan use case disimpulkan darinya. Pemilik yang memutuskan; agent boleh mengusulkan beserta alasannya.

Jawabannya ditulis di `CLAUDE.md` di akar repo aplikasi, yang dibaca setiap sesi AI (DEV-24): satu kalimat yang memuat jawabannya, pemilik, dan tanggalnya. Ia tidak hanya ditulis di draft, yang kelak diarsipkan (DEV-20).

- **Dibuang**: prototipe hanya dikenai batasan minimal DEV-16. DEV-26 sampai DEV-31 tidak berlaku.
- **Diteruskan**: DEV-26 sampai DEV-31 wajib sejak hari pertama prototipe, di samping DEV-16.
- Jawabannya hanya diubah pemilik, dan perubahannya ditulis di tempat yang sama dengan tanggalnya. Prototipe yang semula akan dibuang lalu diteruskan lebih dulu dibawa ke bentuk DEV-26 sampai DEV-28, sebelum layar berikutnya ditulis.

Bentuk yang cukup untuk mockup yang dibuang tidak cukup untuk kode yang diteruskan: data contoh dan logika tiruan yang tersebar di antara layar harus dicabut satu per satu setelah backend ada, dan itu jauh lebih mahal daripada memisahkannya sejak awal. Sebaliknya, mockup yang dibuang tidak perlu membayar biaya pemisahan itu. Karena biayanya bergantung pada jawabannya, pertanyaannya diajukan sebelum kode pertama, dan jawabannya ditulis di tempat yang dibaca setiap sesi.

### DEV-26. Prototipe yang diteruskan terbagi lima tempat: layar, kontrak, aturan, dummy, dan API

Berlaku kalau kode prototipe diteruskan menjadi aplikasi (DEV-25).

| Tempat | Isinya | Setelah integrasi |
| --- | --- | --- |
| **Layar** | tampilan, kalimat layar, format angka dan tanggal, state layar, dan validasi sederhana (CTL-7) | dipertahankan |
| **Kontrak** | antarmuka repository (DEV-16) dan tipe datanya: Request, Response, dan tipe nilai yang dibawanya | dipertahankan |
| **Aturan** | aturan bisnis yang dijalankan repository dummy (penolakan, batas, perhitungan, perpindahan keadaan), sebagai fungsi murni | dipindahkan: menjadi bahan entity dan use case (DEV-29), lalu dihapus dari frontend |
| **Dummy** | data contoh, penyimpanan tiruan, dan repository dummy yang memanggil aturan, di **satu folder** | dibuang utuh |
| **API** | implementasi kontrak yang memanggil backend | dipertahankan |

- Setiap berkas prototipe berada di tepat satu tempat, kecuali dua yang merangkai dan menjaga kelimanya: titik perakitan (DEV-27), di awal aplikasi frontend, dan tes penjaga impor (DEV-28). Keduanya dipertahankan setelah integrasi; titik perakitan hanya diubah supaya memakai API (DEV-31). Folder dummy hanya satu; namanya bebas, tetapi tidak ada data contoh di luar folder itu. Kalau repo membagi kodenya per area, folder dummy dan tempat aturan boleh satu per area, dengan nama yang sama di setiap area. Tes milik dummy dan tes milik aturan mengikuti nasib yang diujinya.
- Yang tetap dipakai setelah integrasi tidak tinggal di folder dummy: tipe, formatter, kalimat layar, konstanta tampilan, dan pembantu layar berada di layar atau di kontrak, walaupun pertama kali ditulis untuk dummy. Folder dummy hanya berisi yang ikut terbuang.
- Repository dummy menjalankan aturan bisnis (DEV-16) dengan memanggil berkas aturan, dan tidak memutuskannya sendiri: ia mengambil data, menanyakan aturan, lalu menyimpan hasilnya (keputusan pemilik, 2026-12-26). Berkas aturan tidak mengimpor dummy, API, penyimpanan, jam, atau kerangka tampilan; waktu, batas, dan fakta datang sebagai argumen. Layar tidak mengimpor aturan: ia bertanya lewat kontrak.
- Yang ditinggalkan hanya **contoh**-nya, yaitu data dan nilainya. Alur, aturan, dan cara layar merangkai kalimat tetap diambil dari prototipe (prinsip data di [README](../README.md)).

Folder yang mencampur data contoh, logika tiruan, tipe, rumus, dan pembantu tampilan tidak bisa dibuang sekaligus: setiap berkas harus dipilah, dan setiap layar yang mengimpornya harus diubah. Lima tempat dengan nasib yang berbeda membuat pertanyaan "apa yang dibuang setelah integrasi" terjawab oleh letak berkas, bukan oleh pemilahan belakangan.

### DEV-27. Layar hanya mengenal kontrak; dummy dipilih di satu titik perakitan

Berlaku kalau kode prototipe diteruskan menjadi aplikasi (DEV-25).

- Layar memakai repository hanya lewat tipe kontraknya, dan tidak pernah mengimpor dari folder dummy atau dari API.
- Implementasi yang dipakai, dummy atau API, dipilih di **satu titik perakitan**: satu tempat di awal aplikasi frontend yang membuat implementasinya dan menyerahkannya ke layar. Cara menyerahkannya mengikuti bahasa dan kerangka kerjanya (argumen, penyedia, injeksi); yang wajib hanya bahwa tempatnya satu.
- Kontrak tidak mengimpor dari dummy atau API. Di luar folder dummy, titik perakitan adalah satu-satunya yang mengimpor dari folder dummy. Aturan hanya diimpor oleh dummy, aturan lain, dan tesnya sendiri.
- Tes layar memakai tiruan kontrak dengan data rekayasanya sendiri (prinsip data 3, KOM-15), bukan repository dummy, supaya tes itu tetap berjalan setelah dummy dihapus.

Layar yang mengimpor dummy langsung harus diubah satu per satu ketika dummy dibuang. Dengan satu titik perakitan, pergantian dari dummy ke API adalah perubahan di satu tempat, dan layar tidak dikerjakan dua kali (DEV-16).

### DEV-28. Tes penjaga sejak hari pertama menolak impor dari folder dummy

Berlaku kalau kode prototipe diteruskan menjadi aplikasi (DEV-25).

Sejak commit pertama prototipe, satu tes penjaga memeriksa impor setiap berkas di luar folder dummy, dan gagal kalau ada berkas selain titik perakitan (DEV-27) yang mengimpor dari folder dummy: layar, kontrak, aturan, API, atau tes layar. Tes itu juga gagal kalau layar, kontrak, atau API mengimpor berkas aturan, dan kalau berkas aturan mengimpor yang dilarang DEV-26. Pesannya menyebut berkas dan impornya. Tes itu memeriksa berkasnya sendiri (KOM-16), dan dibuktikan bisa gagal dengan satu impor yang sengaja salah (KOM-17). Caranya mengikuti bahasa prototipe, misalnya membaca baris impor atau memakai alat aturan impor bahasanya; yang wajib hanya bahwa ia berjalan bersama tes lain dan menjadi merah ketika aturannya dilanggar.

Aturan letak yang hanya dijaga reviewer dilanggar sedikit demi sedikit, terutama oleh kode buatan AI, dan pelanggarannya baru terasa ketika dummy dibuang. Tes yang ada sejak hari pertama menolak impor salah yang pertama, ketika memperbaikinya masih murah.

### DEV-29. Aturan yang dijalankan dummy ditulis sebagai keputusan pada titik jenuh, dan backend dites dari tulisan itu, tidak pernah dibandingkan dengan dummy

Berlaku kalau kode prototipe diteruskan menjadi aplikasi (DEV-25).

- Pada titik jenuh (DEV-18), setiap aturan yang dijalankan dummy, yaitu isi berkas aturan (batas waktu, perhitungan, perpindahan keadaan, penolakan; DEV-16, DEV-26), ditulis sebagai aturan di kode backend. Agent modeler menuliskannya di kerangka (DEV-19), di entity atau use case yang kelak menjaganya, sebagai `// Recommendation <id>` dengan berkas dan barisnya sebagai bukti (UTG-1); konfirmasi pemilik menjadikannya `// Decision <id> (Recommendation)` di tempat yang sama. Jawaban pemilik bahwa suatu aturan **tidak dipakai** juga sah, dan dicatat dengan bentuk yang sama, `// Decision <id> (Recommendation): <aturan> => Tidak dipakai. <siapa dan kapan>`: penandanya tidak dihapus (pengecualian dari aturan agent-tickets bahwa rekomendasi yang ditolak dihapus). Satu aturan, satu penanda.
- Setiap `Decision` yang mengonfirmasi aturannya punya sedikitnya satu tes backend yang ditulis dari teksnya, dengan data rekayasanya sendiri (prinsip data 3, KOM-15), paling lambat ketika entity atau use case yang menjaganya dibangun, dan selalu sebelum folder dummy dihapus (DEV-31). Aturan yang dikonfirmasi tanpa tes adalah aturan yang tidak dijaga. `Decision` "tidak dipakai" tidak membutuhkan tes.
- Fungsi di berkas aturan boleh menjadi titik awal isi entity atau use case, sesudah pemilik mengonfirmasi aturannya: isinya disalin dan disesuaikan, tidak pernah diimpor dari frontend.
- Backend **tidak pernah dibandingkan dengan dummy**: tidak ada tes backend yang mengimpor, menjalankan, atau membaca kode, data contoh, atau hasil prototipe, dan tidak ada nilai harapan yang disalin dari keluaran dummy.

Tes yang membandingkan backend dengan dummy menjaga aturan hanya selama dummy ada. Ketika dummy dibuang, tes itu harus ditulis ulang, dan aturan yang hanya dijaga perbandingan itu kehilangan penjaganya tanpa satu tes pun menjadi merah. Aturan yang ditulis sebagai keputusan tetap ada setelah dummy dibuang, dan tes yang dibuat dari tulisan itu tetap menjaganya.

### DEV-30. Aplikasi sungguhan tidak membawa mode demo; versi demo ditandai di git

Berlaku kalau kode prototipe diteruskan menjadi aplikasi (DEV-25).

Setelah integrasi, aplikasi tidak punya mode demo: tidak ada saklar, pengaturan, menu, atau variabel lingkungan yang menghidupkan dummy kembali, dan data contoh tidak ikut dikirim bersama aplikasi. Kalau versi demo untuk client masih dibutuhkan, versi prototipe terakhir sebelum integrasi diberi tag di git, dan demo dijalankan dari tag itu.

Mode demo menahan folder dummy, dan semua yang diimpornya, di dalam aplikasi selamanya, sehingga pemisahannya tidak pernah selesai; ia juga membuka jalan bagi data contoh untuk tampil kepada pengguna sungguhan. Tag di git menyimpan demonya tanpa membawanya ke aplikasi.

### DEV-31. Integrasi selesai ketika menghapus folder dummy dan mengubah titik perakitan sudah cukup, dan semua tes tetap hijau

Berlaku kalau kode prototipe diteruskan menjadi aplikasi (DEV-25). Inilah ukuran keberhasilan DEV-26 sampai DEV-30.

Folder dummy dan berkas aturan **tidak boleh dihapus** selama masih ada `Recommendation` yang diambil darinya (DEV-29) yang belum dijawab pemilik, atau aturan yang dikonfirmasi pemilik yang belum punya tes backend. Jawaban bahwa suatu aturan tidak dipakai adalah jawaban yang sah, dan tetap tertulis di kode (DEV-29). Bukti sebuah aturan ada di berkas aturan, atau di kode dummy: kalau kode itu dihapus sebelum aturannya dijawab dan dites, aturan bisnis bisa hilang tanpa satu tes pun menjadi merah.

Setelah syarat itu terpenuhi dan layar terhubung ke backend lewat implementasi API, satu perubahan menutup integrasi: folder dummy dan berkas aturan beserta tesnya dihapus utuh, dan titik perakitan (DEV-27) diubah supaya memakai implementasi API. Perubahan itu tidak menyentuh layar, kontrak, API, atau tes lain, dan setiap tes, frontend dan backend, tetap hijau sesudahnya. Kalau perubahan itu ternyata membutuhkan lebih, ada aturan di atas yang dilanggar; pelanggarannya diperbaiki lebih dulu dalam perubahan tersendiri, lalu integrasi ditutup dengan perubahan yang hanya berisi penghapusan dan pergantian itu.

Ukuran yang bisa diperiksa pada satu perubahan membuat "dummy sudah terpisah" terbukti, bukan hanya diklaim, dan pelanggaran yang lolos dari reviewer tetap ketahuan sebelum integrasi dianggap selesai.

## Yang bisa diperiksa reviewer

Sebagian besar tahap ini disepakati di percakapan dan tidak terlihat di repo. Yang terlihat, dan harus diperiksa reviewer dengan membaca (`REVIEW_CHECKLIST.md` menyebut yang mana):
- `docs/GLOSSARY.md` ada, dengan nama dan di tempat ini, dan tidak ada berkas dokumen hidup lain (DEV-6);
- setiap folder area di `src/usecase/` punya berkas area bernama sama dengan foldernya, dengan judul, alasan, dan `@Area` berkelas salah satu dari tiga kelas (DEV-5; `skeleto-explorer check` menjaga bentuknya);
- `docs/GLOSSARY.md` hanya memuat arti bisnis istilah yang tidak jelas dari kode (DEV-6);
- prototipe memenuhi batasan minimalnya, dan entity serta use case yang diusulkan darinya sudah diputuskan pemilik (DEV-16); setiap area yang punya use case punya `src/controller/<area>.ts`, dan tidak ada dokumen kontrak API (DEV-17);
- `CLAUDE.md` aplikasi menyatakan apakah kode prototipe diteruskan menjadi aplikasi, dengan pemilik dan tanggalnya (DEV-25); kalau diteruskan: lima tempat, aturan bisnis di berkas aturan, dan satu folder dummy (atau satu per area) yang hanya berisi yang ikut terbuang (DEV-26), layar yang hanya mengenal kontrak dan satu titik perakitan (DEV-27), tes penjaga impor sejak commit pertama prototipe (DEV-28), setiap aturan dummy sebagai `Recommendation` berbukti atau `Decision` jawaban pemilik, dengan tes backend untuk setiap aturan yang dikonfirmasi yang entity atau use case-nya sudah dibangun, dan tidak ada tes backend yang menyentuh prototipe atau menyalin nilai harapan dari dummy (DEV-29), tanpa mode demo (DEV-30), dan perubahan penutup integrasi yang hanya menghapus folder dummy dan mengubah titik perakitan, dengan semua tes hijau, dan folder dummy yang tidak dihapus selama masih ada `Recommendation` darinya yang belum dijawab atau aturan terkonfirmasi tanpa tes (DEV-31).

Aturan lainnya diperiksa bersama pemilik, bukan di kode: wawancara, draft, klasifikasi sebagai keputusan pemilik, dan titik jenuh.
