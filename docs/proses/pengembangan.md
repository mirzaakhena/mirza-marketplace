# Proses pengembangan: dari entity dan use case

Urutan membangun aplikasi di atas Skeleto sesudah usulan disetujui pemilik, dan apa yang disepakati dengan pemilik sebelum dan sesudah kode ditulis. Dokumen ini memuat DEV-7 sampai DEV-14, DEV-19, DEV-20, DEV-22, DEV-23, DEV-24, dan DEV-32. Tahap sebelumnya (cerita pengguna, klasifikasi, prototipe, kerangka controller, titik jenuh) di luar Skeleto dan ada di [tahap-depan.md](tahap-depan.md) (DEV-1 sampai DEV-6, DEV-16 sampai DEV-18, dan DEV-25 sampai DEV-31).

## Titik mulai

Tahap ini mulai dari **usulan yang disetujui pemilik**: kerangka kode untuk entity dan use case yang diperiksa pemilik lewat viewer, ditambah berkas area di kode yang memuat klasifikasi area beserta alasannya (DEV-5) dan kerangka controller REST per area (lihat [tahap-depan.md](tahap-depan.md)). Dari situ kerangka diisi dan dibangun, Core lebih dulu.

Skeleto tidak memeriksa aturan apa pun di sini, seperti di tahap depan. Aplikasi baru, atau bagian besar baru, yang melewatinya; perubahan pada aplikasi yang sudah ada dimulai dari use case yang disentuhnya.

## Kenapa urutannya menurut area, bukan menurut screen

Aplikasi dirancang dari use case-nya, bukan dari screen-nya (DEV-2): screen hanya petunjuk, dan use case di baliknya yang digali. Prinsip ini berlaku untuk setiap perubahan. Dokumen ini menjawab pertanyaan lain: use case mana yang dibangun lebih dulu. Satu screen mencampur bagian yang sangat penting dengan bagian yang dimiliki setiap aplikasi, sehingga screen tidak bisa diurutkan. Yang bisa diurutkan hanya use case, dan area bisnis tempat use case itu berada. Karena itu urutan di bawah ini menurut area bisnis, dan yang pertama dibangun adalah **Core**.

## Gunung es

Anggap frontend sebagai puncak gunung es: bagian yang dilihat orang, dan bagian kecil dari yang dikerjakan aplikasi. Di bawah permukaan ada bagian yang lebih besar dan lebih rumit. Tidak satu pun terlihat di screen, dan semuanya harus benar supaya screen itu ada gunanya.

Ini pernyataan tentang **letak kerumitan**, bukan tentang **apa yang penting**. Frontend sama pentingnya dengan bagian lain: ia yang ditemui pengguna, dan layak mendapat perhatian yang sama. Yang lebih kecil adalah kerumitan aturannya, sehingga rancangan yang mengikuti screen ke bawah membentuk bagian yang besar menurut bagian yang kecil.

| Di bawah permukaan | Diatur oleh |
| --- | --- |
| Aturan bisnis dan invariant | ENT-1 sampai ENT-3, ENT-9 |
| Validasi dan error | CTL-2, ENT-5, CTL-3 |
| Permintaan yang datang bersamaan | UC-12, GW-6 sampai GW-8, GW-13 |
| Transaksi yang gagal di tengah | WRP-2, WRP-3, GW-5 |
| Efek yang harus menunggu commit | GW-9 sampai GW-11, WRP-4 |
| Nilai tak terduga (jam, id baru) | UC-10, GW-2 |

## Ringkasan

Kode adalah satu-satunya sumber kebenaran (keputusan pemilik, 2026-12-01), jadi tahap ini berpindah dari draft ke kode.

1. **Kerangka kode**: entity dan kandidat use case ditulis dengan dokumentasi inline, walaupun isinya masih kosong (DEV-19).
2. **Arsip draft**: yang tidak punya rumah di kode dipindahkan ke berkas area di kode (DEV-5) dan ke `docs/GLOSSARY.md`, lalu draft dipindahkan ke `docs/arsip/` (DEV-20). Prototipe tidak diarsipkan.
3. **Kode Core**, satu area satu sesi AI pada satu waktu, lalu Supporting dan Generic seluruhnya menurut urutan DEV-22 (DEV-7, DEV-11, DEV-13, DEV-14, DEV-22).

| Bagian | Hasil | Aturan |
| --- | --- | --- |
| Kerangka kode | entity dan kerangka use case dengan dokumentasi inline | DEV-19 |
| Arsip draft | berkas area di kode, `docs/GLOSSARY.md`, `docs/arsip/` | DEV-5, DEV-6, DEV-9, DEV-20 |
| Kode, Core lebih dulu | kode, tes, penanda utang | DEV-7, DEV-11, DEV-13, DEV-14 |
| Urutan use case dan bentuk gateway | urutan pengerjaan menurut fase, query lalu command; bentuk implementasi gateway ditanyakan sekali | DEV-22, DEV-23 |

Celah (DEV-10) dan penanda utang ([utang-teknis.md](utang-teknis.md)) tidak diatur ulang oleh alur ini.

Dokumen hidup, `docs/GLOSSARY.md` (tanpa berkas kedua), dan `docs/arsip/` berada di repo **aplikasi**, bukan di repo Skeleto.

## Aturan wajib

### DEV-7. Rancang hanya area Core lebih dulu: use case-nya, entity dasarnya, dan alurnya

Untuk area Core, dan hanya untuk itu, agent menyusun use case, entity dasar, dan alur di antaranya, dengan kata-kata pemilik. Area Supporting dan Generic **tidak dirancang dan tidak dibangun sebelum Core selesai (DEV-14)**; sesudahnya keduanya dibangun seluruhnya menurut urutan DEV-22.

Ini mungkin karena use case mengenal gateway hanya lewat kontraknya (UC-9): Core bisa dirancang, dibangun, dan dites sementara apa yang ada di balik gateway belum diputuskan.

Core adalah tempat bisnis berdiri, jadi ia mendapat pemikiran terbanyak dan pertama. Merancang sisanya dalam putaran yang sama menghabiskan tenaga untuk bagian yang dimiliki setiap aplikasi, dan yang bisa berubah setelah Core dikenal. Menunda bukan berarti membuang: kerangka semua kandidat use case tetap ditulis sejak awal (DEV-19), dan Supporting serta Generic dikerjakan penuh setelah Core.

### DEV-8. Kebutuhan Core dari area lain ditangani dengan salah satu dari tiga cara, dan setiap cara dicatat

| Cara | Artinya | Yang dicatat |
| --- | --- | --- |
| **Stub** | pengganti palsu di balik kontrak gateway; area aslinya dibangun belakangan oleh lapis berikutnya, yang melunasi utangnya | kontrak gateway, apa yang dilakukan stub sebagai pengganti, dan lapis mana yang menggantinya |
| **Dianggap sudah ada** | layanan luar atau pustaka menyediakannya, aplikasi hanya memanggilnya | apa yang dianggap dilakukannya, siapa penyedianya, dan apa yang tidak bisa berjalan tanpanya |
| **Disederhanakan** | versi minimal yang benar-benar berjalan, bukan palsu | apa yang dilakukan dan ditinggalkan versi itu, dan apa yang akan membuatnya tumbuh |

Pemilik menyetujui caranya, dan keputusannya dicatat bersamanya, di samping use case Core yang membutuhkannya. Stub yang meninggalkan utang diberi penanda (lihat [utang-teknis.md](utang-teknis.md)).

Use case Core yang diam-diam bergantung pada sesuatu yang belum dibangun akan salah atau macet. Menyebut caranya membuat ketergantungan itu terlihat, dan menuliskannya membuat pembaca berikutnya bisa membedakan stub yang menunggu lapisnya dari bagian yang terlupa.

### DEV-9. Rancangan Core hidup di kode, bukan di dokumen

Use case, entity, gateway, stub, anggapan, dan penyederhanaan area Core ditulis di kode, lewat kerangka (DEV-19) dan penanda ([utang-teknis.md](utang-teknis.md)), dan dibaca dari sana. Tidak ada dokumen yang mendaftarnya, termasuk klasifikasi area, yang ditulis di berkas area (DEV-5). Keputusan pemilik yang membentuk rancangan itu ditulis di tempatnya di kode; yang membentuk banyak berkas sekaligus ditulis sekali di berkas area yang paling berkaitan dan dirujuk dari tempat lain dengan `(:<id>)` (DEV-5).

Daftar yang menyalin kode berbeda dari kode begitu kode berubah pertama kali, dan pembaca tidak bisa tahu yang mana yang benar. Satu sumber, yaitu kode, menghilangkan pertanyaan itu.

### DEV-10. Kondisi yang belum dijawab pemilik ditulis sebagai celah di kode, bukan dikarang sebagai cabang

Alur sebuah proses bisnis dibaca dari kode: keadaan dan transisinya (`@State` di [entity.md](../konsep/entity.md), `transitions` di `@UseCase`), langkah di dalam use case (`// Step:` di [use-case.md](../konsep/use-case.md)), dan penolakannya (`BusinessError`). Tidak ada berkas peta di luar kode, dan tidak ada array celah di berkas mana pun (keputusan pemilik, 2026-12-01).

Pertanyaan tentang proses yang belum dijawab pemilik ditulis sebagai celah, di tempat tercapainya: label celah dengan id 6 karakter dari alat, dan jawabannya menjadi label `Decision` di tempat yang sama; bentuk dan aturan label milik agent-tickets ([utang-teknis.md](utang-teknis.md), UTG-1). Agent tidak boleh mengarang aturan bisnis: kondisi yang hanya diduga ditulis sebagai celah, bukan sebagai cabang.

Alur yang ditulis sebagai prosa di dokumen menyembunyikan lubangnya dan berbeda dari kode begitu kode berubah. Celah di tempatnya terlihat oleh pembaca kode, terhitung oleh alat, dan tidak bisa basi tanpa kodenya ikut berubah.

### DEV-11. Tulis kode hanya setelah titik jenuh, dan tulis Core lebih dulu, sampai tuntas, sebelum lapis lain

Tidak ada kode aplikasi sebelum area bisnis diklasifikasi dan diputuskan (DEV-3 sampai DEV-5) dan titik jenuh tercapai (DEV-18). Prototipe (DEV-16) ada sejak awal di luar Skeleto, dan bukan kode backend. Lalu kerangka ditulis (DEV-19), dan Core dibangun lebih dulu, sampai tuntas: entity-nya, use case-nya, dan tesnya, sampai berjalan. Core tuntas (DEV-14) sebelum Supporting dimulai; sesudahnya Supporting dan Generic dibangun seluruhnya menurut urutan DEV-22, bukan hanya sejauh yang dibutuhkan Core. Utang yang tercatat Core yang berupa stub atau dummy menjadi bagian pekerjaan itu.

Kode yang ditulis sebelum kesepakatan ditulis berdasarkan tebakan, dan harus dibongkar ketika tebakannya salah. Membangun Core lebih dulu membuat bagian tempat bisnis berdiri menjadi bagian yang paling teruji, dan sisanya dibangun di atas sesuatu yang berjalan.

### DEV-13. Di dalam satu area, kerja berputar satu use case setiap kali, dan satu area dikerjakan satu sesi AI pada satu waktu

Keputusan pemilik (2026-11-22, diperbarui 2026-12-07). Untuk setiap use case di area yang sedang dikerjakan:
1. **Use case:** kontraknya (Request, Response, kontrak gateway yang dibutuhkan) dan alurnya, dari kerangka (DEV-19) dan hasil penyimpulan dari prototipe.
2. **Entity:** fungsi entity yang ditemukan dari alur itu, beserta tesnya.
3. **Gateway dummy** (GW-14) di balik kontrak gateway yang belum punya implementasi asli.
4. **`impl` use case** beserta tesnya dengan fake.

Lalu use case berikutnya di area yang sama, dengan putaran yang sama. Setelah area punya beberapa use case: config dan wrapper yang dibutuhkan, awal aplikasi (`main.ts`) dan satu tes integrasi (KOM-11), dan penanda utang untuk setiap celah dan stub ([utang-teknis.md](utang-teknis.md)).

Use case menunjukkan aturan entity mana yang benar-benar dibutuhkan, sehingga tidak ada fungsi entity yang dibuat "untuk jaga-jaga". Entity tetap ditulis sebelum `impl` use case karena use case memanggilnya, dan reviewer bisa memeriksa aturan bisnis terpisah dari alurnya.

**Satu area, satu sesi AI pada satu waktu.** Dua sesi yang bekerja pada area yang sama pasti bisa memutuskan hal berbeda tentang entity, nama, atau alur yang sama, dan konflik itu tidak perlu terjadi. Sesi berikutnya boleh melanjutkan area itu setelah sesi sebelumnya selesai, karena keputusan sebelumnya sudah ada di kode. Putaran per use case di atas tidak berubah.

**Kerja paralel** hanya untuk area yang berbeda, dan hanya untuk area Supporting dan Generic, masing-masing oleh sesinya sendiri. Ia baru layak ketika entity utama sudah terbentuk dan Core selesai, dan harus dipertimbangkan matang sebelum dimulai. Urutan kerja tetap urutan DEV-22.

**Keputusan pemilik, 2026-12-07.** Urutan kerja adalah urutan DEV-22: Supporting dan Generic dibangun seluruhnya setelah Core. Pemilik: "Saya setuju usulmu soal aturan DEV-22 yang menang." Satu area dikerjakan satu sesi pada satu waktu, sesi berikutnya boleh melanjutkan, putaran per use case tidak berubah, dan sesi paralel tetap untuk area Supporting dan Generic yang berbeda setelah entity utama ada. Pemilik: "Saya menyetujui usulmu."

### DEV-14. Kerangka Core dan Core selesai

Ada dua tingkat (keputusan pemilik, 2026-11-22).

**Kerangka Core berjalan** ketika alur aplikasi, state utama, dan peran pengguna yang terlibat sudah ada di kode, skenario positif berjalan, dan beberapa contoh skenario negatif juga berjalan. Pada tingkat ini aplikasi sudah punya kerangka dasarnya.

**Core selesai** ketika tujuan utama aplikasi tercapai, yaitu ketika keduanya terpenuhi:
- setiap langkah jalur utama dan setiap cabang use case Core punya tes yang terbukti bisa gagal (KOM-17);
- setiap celah punya penanda `TechDebt` di use case yang bersangkutan, atau sudah dijawab dan menjadi `Decision` di tempat yang sama (UTG-1).

Apakah gateway-nya sudah asli bukan bagian dari syarat ini: selama pengembangan, gateway boleh tetap dummy di memori. Dummy yang menggantikan lapis berikutnya adalah utang Planned dan diberi penanda. Dummy yang hanya ada supaya Core bisa dikembangkan dan dites tidak diberi penanda.

"Selesai" harus bisa diperiksa reviewer terhadap berkas. Tes untuk setiap cabang menunjukkan alurnya berjalan, dan penanda atau keputusan untuk setiap celah menunjukkan setiap pertanyaan terbuka sudah dibiarkan sebagai utang yang terlihat atau sudah dijawab. Mensyaratkan gateway asli akan menghentikan Core pada lapis yang justru dibangun setelahnya.

Alat membantu membuktikannya: `agt labels` milik agent-tickets menampilkan celah yang masih terbuka (UTG-1), halaman Plan viewer explorer menghitung kerangka `Planned`, dan explorer `check` melaporkan keadaan yang tidak pernah dicapai.

### DEV-19. Kerangka kode ditulis dengan dokumentasi inline, walaupun isinya masih kosong

Sesudah titik jenuh, agent mengidentifikasi **entity dan kandidat use case**, lalu menulis kerangkanya dengan semua dokumentasi inline (JSDoc dan penanda), walaupun isinya masih kosong. Kerangka use case bertanda `Planned` dan terhitung (UTG-5). Celah, asumsi, dan rekomendasi yang muncul ditulis di tempat yang bersangkutan di kode, sebagai code labels agent-tickets ([utang-teknis.md](utang-teknis.md), UTG-1), bukan di dokumen. Request dan Response disimpulkan dari kode prototipe dan diputuskan pemilik (DEV-16). Kalau kode prototipe diteruskan menjadi aplikasi (DEV-25), setiap aturan yang dijalankan dummy-nya ditulis di kerangka ini sebagai rekomendasi yang dikonfirmasi pemilik menjadi keputusan, dan tes backend dibuat dari tulisan itu, tidak dari prototipe (DEV-29). Controller REST ikut ditulis sebagai kerangka, satu berkas per area, yang sudah memanggil use case-nya (DEV-17). Use case yang mengubah data diberi `@Transaction` sejak kerangka, dengan bukti dari prototipe (berkas dan baris yang mengubah data), supaya query dan command sudah terbaca dari kerangka pertama (DEV-22); kerangka belum punya gateway, jadi tanda itulah satu-satunya pembeda. Setelah backend ada, tipe di backend menjadi sumber kebenaran untuk kontrak use case, dan prototipe mengikutinya dengan cara bahasanya sendiri; backend menyimpulkan tipenya dari prototipe, bukan sebaliknya.

Dokumentasi inline adalah rumah yang tidak basi: ia berubah bersama kodenya. Kerangka yang kosong tetap bisa dibaca, dan dihitung sebagai pekerjaan yang belum selesai.

### DEV-20. Hasil wawancara dan klasifikasi ditulis dulu sebagai draft plaintext, yang diarsipkan ke `docs/arsip/` setelah isinya yang tidak punya rumah dipindahkan

Wawancara dan klasifikasi area (DEV-1, DEV-3 sampai DEV-5) tetap titik awal, dan hasilnya ditulis dulu sebagai **draft** plaintext (markdown boleh): area, kandidat istilah, kandidat entity dan use case, layar yang disebut pemilik, aksi yang tidak punya layar (dipicu cronjob atau scheduler), dan pertanyaan yang belum dijawab. Bentuknya bebas dan tidak diperiksa mesin. Draft adalah bahan kerja, bukan sumber kebenaran: ia diperbarui oleh hasil prototipe (DEV-16), dan tidak dipertahankan berdampingan dengan kode. Draft yang tidak terikat bentuk tetap membuat agent bebas menangkap apa saja yang muncul di wawancara, tanpa memikirkan rumah akhirnya lebih dulu.

Setelah kerangka ada, sebelum draft diarsipkan, isinya diperiksa: yang tidak punya rumah di kode (visi, klasifikasi area, keputusan lintas berkas, alternatif yang ditolak) dipindahkan lebih dulu ke berkas area di kode (DEV-5): visi ke berkas area Core yang utama, alternatif yang ditolak ke dalam `// Decision` yang bersangkutan, dan arti istilah yang tidak jelas dari kode ke `docs/GLOSSARY.md` (DEV-6). Lalu **semua dokumen draft dipindahkan ke `docs/arsip/`**, dengan satu dokumen hidup yang kecil saja yang tersisa. Prototipe tidak diarsipkan: ia di luar Skeleto dan bukan dokumen (DEV-16).

Arsip pasti basi, dan itu disengaja: ia bukan sumber kebenaran, dan tidak ada yang boleh menganggapnya begitu. Tidak ada duplikat dari kode, dan tidak ada informasi basi yang tampak resmi.

### DEV-22. Use case dikerjakan menurut fase: Core query, Core command, Supporting query, Supporting command, lalu Generic query dan Generic command

Keputusan pemilik (2026-12-04). Setelah kerangka (DEV-19), use case tidak dikerjakan menurut abjad. Urutannya:

1. Core query, 2. Core command, 3. Supporting query, 4. Supporting command, 5. Generic query, 6. Generic command.

Kelas area dibaca dari berkas area di kode (DEV-5). Kelas mendahului jenis: seluruh Core, query lalu command, selesai sebelum Supporting dimulai (DEV-11). Supporting dan Generic dibangun seluruhnya sesudah itu, tidak hanya sejauh yang dibutuhkan Core (keputusan pemilik, 2026-12-07; kata-katanya di DEV-13). Di dalam satu fase, urutannya dapat diulang oleh siapa pun yang membaca kodenya:

- **Query atau command dibaca dari `@Transaction`** (UC-16). Use case ber-`@Transaction` adalah command; tanpa itu adalah query. Dasarnya bukan gateway, karena kerangka belum punya gateway. Agent modeler menulis `@Transaction` di kerangka pada setiap use case yang mengubah data, dengan bukti dari prototipe (berkas dan baris yang mengubahnya). Setelah gateway ada, `check` menjaga tanda itu: use case tanpa `@Transaction` yang bergantung pada gateway `write` atau `effect` adalah error, dan `@Transaction` pada use case yang hanya memanggil gateway `read` adalah peringatan (`@Transaction` seperti itu tidak menjadikannya command).
- **Query: menurut area, lalu menurut nama use case**, abjad. Query biasanya sederhana (paging, filter, urutan), dan tidak ada ukuran kemudahan yang sah sebelum kode terhubung ke gateway dan entity.
- **Command Core: menurut peta keadaan** (`@State`, ENT-11, dan `transitions`, UC-18), dalam tiga kelompok berurutan: (a) **kelahiran**, yaitu transisi dari `null`; (b) **jalur utama**, yaitu transisi yang bertanda `main: true`, menurut urutan anggota `@State` yang dituju; (c) **cabang**, yaitu transisi lain; lalu command yang tidak punya `transitions`. Use case yang sama-sama berada di satu kelompok diurutkan menurut area, lalu nama. Command Supporting dan Generic memakai aturan yang sama.
- **Skor kompleksitas tidak dipakai untuk urutan.** Skor baru ada setelah kode terhubung ke gateway dan entity, jadi ia hanya informasi (halaman Complexity di viewer), bukan penentu urutan.

Bagian yang butuh data atau layanan yang belum diputuskan atau belum ada (alamat peta, payment gateway) boleh dibuat **dummy** yang bertanda `TechDebt` (utang-teknis.md), dan urutan jalan terus. Sebagian utang Core selesai di fase Supporting, sebagian boleh tersisa sampai Generic selesai.

Why: urutan menurut abjad mengerjakan bagian yang tidak penting lebih dulu dan menyembunyikan bagian bisnis yang harus ada. Query lebih dulu memberi sesuatu yang bisa dilihat dan dites dengan cepat, dan command yang mengikuti peta keadaan dibangun dalam urutan yang sama dengan hidup datanya, sehingga setiap command bertumpu pada yang sudah teruji.

### DEV-23. Bentuk implementasi gateway ditanyakan sekali kepada pemilik

Keputusan pemilik (2026-12-04). **Sebelum gateway pertama dibangun**, agent menanyakan kepada pemilik, sekali per aplikasi, bentuk implementasi gateway: database sebenarnya atau memori. Jawabannya berlaku untuk semua entity; pemilik boleh menyebut pengecualian untuk entity tertentu, dan agent mencatatnya. Pertanyaan itu ditulis dulu sebagai celah `// TechDebt <id>: Gateway implementation: real database or memory?` di `src/config.ts`, dan setelah pemilik menjawab menjadi `// Decision <id> (TechDebt): Gateway implementation: real database or memory? => <jawaban>` (label agent-tickets, UTG-1); agent membacanya sebelum membangun gateway dan hanya bertanya bila belum ada.

Yang dibangun:
- **Gateway memori selalu dibangun** di `src/gateway/memory/<entity snake>.ts` (KOM-8), karena tes use case berjalan di atasnya.
- **Bila jawabannya database sebenarnya**, dibangun juga gateway di `src/gateway/<teknologi>/<entity snake>.ts` dengan kontrak yang sama (GW-14), dan `main.ts` memakai yang itu.

Why: bentuk implementasi menentukan apa yang dibangun, dan hanya pemilik yang tahu apakah database sungguhan sudah dibutuhkan; menanyakannya sekali dan mencatatnya di kode mencegah pertanyaan berulang.

### DEV-24. Aturan yang hanya berlaku untuk satu aplikasi ditulis di `CLAUDE.md` aplikasi itu, bukan di rangkaian aturan Skeleto

Permintaan pemilik (2026-12-06). Pelajaran dari tinjauan atau dari pekerjaan sebuah aplikasi menjadi aturan di `docs/` Skeleto hanya kalau ia benar untuk aplikasi jenis apa pun. Pelajaran yang hanya benar untuk satu aplikasi, karena bergantung pada bisnisnya, layarnya, atau jalan masuknya, tetap wajib ditulis sebagai aturan, tetapi di `CLAUDE.md` di akar repo aplikasi itu, yang dibaca setiap sesi AI yang mengerjakannya. Ia tidak dibiarkan di percakapan, catatan tiket, atau ingatan reviewer.

Contoh aturan yang tempatnya di `CLAUDE.md` aplikasi: setiap field bersarang di input divalidasi (kosong, teks, negatif, tak hingga) menjadi error validasi bercode yang menyebut field-nya; use case per aktor menolak id aktor yang tidak dikenalnya dengan `not_found`; invariant sebuah angka hasil hitungan diuji juga setelah jam dimajukan melewati batas waktu dan pada backend yang baru dinyalakan, dengan satu sumber untuk angka itu; aturan tampilan seperti format angka diterapkan lewat satu formatter dan dicari di setiap formatter yang dipakai layar. Semuanya berguna, tetapi masing-masing bergantung pada bentuk input, aktor, angka, atau layar satu aplikasi.

Aturan khusus yang ditulis di rangkaian aturan Skeleto membebani setiap aplikasi lain dengan aturan yang tidak berlaku baginya; aturan khusus yang tidak ditulis di mana pun dilupakan sesi berikutnya dan pelanggarannya terulang.

### DEV-32. Hal yang dipakai bersama oleh beberapa area punya satu pemilik pada satu waktu

Keputusan pemilik (2026-12-07, disetujui 2026-12-09). Yang dipakai bersama adalah hal yang hidup di luar folder area mana pun (misalnya `src/entity/`) dan dipakai banyak area: entity, field, tipe nilai, business error, kontrak gateway, nama aktor, dan nama sistem luar. Dua sesi bisa sama-sama benar dan tetap memutuskan hal berbeda tentang hal yang sama, dan mesin hanya menolak nama yang sama ditulis dua kali, bukan arti yang sama dengan dua nama.

**Cari dulu, selalu.** Sesi yang butuh field atau entity baru lebih dulu mencari di kode dan di `docs/GLOSSARY.md` yang sudah berarti sama, lalu memakainya. Ini berlaku di setiap sesi, juga kalau hanya satu sesi yang bekerja.

**Satu pemilik.** Pemilik hal bersama adalah sesi yang mengerjakan area asalnya. Area asal sebuah entity adalah area yang use case-nya membuatnya dengan `new<Entity>`. Hal yang tidak punya area asal yang jelas (business error, nama aktor, nama sistem luar) milik area Core utama. Hanya pemilik yang mengubah hal itu. Sesi dari area lain yang butuh hal baru di atasnya menulis `// Recommendation <id>` di tempat yang membutuhkannya (utang-teknis.md), lalu mengerjakan hal lain; ia tidak menambahkannya sendiri. Aturan ini paling penting untuk sesi paralel (DEV-13); aturan satu area satu sesi tidak berubah.

Contoh: sesi area Peminjaman menambah `dueAt` ke `Loan`, dan sesi area Denda, pada waktu yang sama, menambah `deadline` ke `Loan` untuk tujuan yang sama. Mesin tidak menolaknya karena namanya berbeda, dan sekarang ada dua sumber untuk satu tanggal. Yang seharusnya terjadi: `Loan` dibuat use case area Peminjaman, jadi sesi Denda mencari lebih dulu dan menemukan `dueAt`, lalu memakainya; kalau ia butuh field yang memang belum ada, ia menulis `// Recommendation <id>` dan menunggu sesi Peminjaman.

Why: arti yang sama dengan dua nama tidak bisa ditangkap mesin dan baru ketahuan di tinjauan, saat mengubahnya sudah mahal; satu pemilik pada satu waktu menutup celah itu tanpa menambah mesin.

## Yang bisa diperiksa reviewer

Sebagian besar proses ini disepakati di percakapan dan tidak terlihat di repo. Yang terlihat, dan harus diperiksa reviewer dengan membaca (`REVIEW_CHECKLIST.md` menyebut yang mana):
- tidak ada dokumen yang mendaftar use case, entity, gateway, stub, atau anggapan (DEV-9);
- draft ada di `docs/arsip/`, tidak berdampingan dengan kode di luar arsip (DEV-20);
- tidak ada berkas peta atau daftar celah di luar kode, dan setiap kondisi yang hanya diduga ditulis sebagai celah di kodenya (DEV-10);
- aturan yang hanya berlaku untuk aplikasi ini ada di `CLAUDE.md` aplikasi, bukan di dokumen lain atau di percakapan (DEV-24);
- field atau entity yang artinya sama tidak ada dua kali di bawah dua nama, dan perubahan pada hal bersama datang dari sesi pemiliknya atau berupa `// Recommendation` (DEV-32);
- syarat Core selesai (DEV-14), dan aturan utang di [utang-teknis.md](utang-teknis.md): id 6 karakter yang unik, rujukan yang menunjuk id yang ada, celah yang dijawab menjadi keputusan di tempatnya, tidak ada kode usang, dan setiap kerangka use case bertanda `Planned`.

Aturan lainnya diperiksa bersama pemilik, bukan di kode: penanganan kebutuhan Core, urutan kerja termasuk urutan lapisnya (DEV-11, DEV-22), urutan use case menurut fase (DEV-22), bentuk implementasi gateway (DEV-23), dan satu area satu sesi AI (DEV-13). Yang bisa dilihat reviewer: kerangka use case yang mengubah data bertanda `@Transaction` dengan bukti prototipe (DEV-19, DEV-22), dan celah atau keputusan bentuk implementasi gateway di `src/config.ts` (DEV-23).
