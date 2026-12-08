# Aturan mana yang bisa dinilai mesin

Daftar untuk memutuskan aturan mana yang dipindahkan berikutnya ke `check` (perintah yang memeriksa kode aplikasi dan gagal kalau ada pelanggaran). Dibuat 2026-12-09.

Isinya setiap aturan yang sebelum pekerjaan ini bergantung pada orang (peninjau, atau kesepakatan proses dengan pemilik): 108 dari 131 aturan. Satu di antaranya, ENT-4, sudah dipindahkan. Teks lengkap tiap aturan ada di `docs/`; kolom "Singkatnya" hanya pengingat.

## Hasil hitungan

| Vonis | Artinya | Jumlah |
| --- | --- | --- |
| Bisa | seluruh aturan bisa dinilai mesin tanpa menebak | 12 |
| Sebagian | hanya bagian yang disebut; sisanya tetap untuk peninjau | 43 |
| Tidak | mesin harus menebak, atau yang dinilai tidak ada di berkas | 53 |

"Bisa" berarti menurut pembacaan aturannya; belum ada yang dicoba pada kode kecuali dua yang sudah dipindahkan, jadi tiap pemindahan tetap harus mencobanya dulu pada contoh dan aplikasi.

## Entity (objek bisnis)

| Aturan | Singkatnya | Vonis | Alasan |
| --- | --- | --- | --- |
| ENT-1 | Entity tipe biasa dengan fungsi murni | Sebagian | Bisa: tidak ada `class` di folder entity (selain error bisnis) dan tidak ada penugasan langsung ke isi parameter. Apakah fungsinya sungguh murni tidak bisa dipastikan. |
| ENT-2 | Entity baru hanya lewat fungsi pembuatnya | Tidak | Objek yang ditulis langsung bisa berarti membuat baru atau membaca data tersimpan; bedanya ada di makna. |
| ENT-3 | Entity diubah hanya lewat fungsi entity | Tidak | Apakah sebuah perubahan melewati aturan yang perlu dijaga adalah soal makna. |
| ENT-4 | Entity tidak mengimpor apa pun di luar entity | Bisa | **Sudah dipindahkan ke `check`.** Tiap impor punya alamat yang tertulis. |
| ENT-5 | Empat jenis error bisnis | Sebagian | Bisa: daftar jenisnya tepat empat. Apakah jenis yang dipilih tepat, tidak. |
| ENT-6 | Keadaan karena waktu dihitung, bukan diubah penjadwal | Sebagian | Bisa: folder entity tidak membaca jam sendiri. Ada tidaknya penjadwal yang mengubah data, tidak. |
| ENT-7 | Status turunan tidak disimpan | Sebagian | Bisa: tidak ada isian entity yang bertipe keadaan yang ditandai turunan. Status turunan yang tidak ditandai tidak terlihat. |
| ENT-8 | Tes entity membandingkan objek utuh | Tidak | Memeriksa satu nilai kadang memang benar; mesin harus menebak mana yang seharusnya objek utuh. |
| ENT-9 | Penyimpanan ikut menjaga aturan terpenting (opsional) | Tidak | Aturan mana yang terpenting dan bentuk penyimpanannya berbeda tiap aplikasi. |
| ENT-10 | Entity ditandai, aturan tetapnya ditulis di sana | Sebagian | Sudah: nama kunci penandanya. Tipe mana yang seharusnya entity dan di entity mana sebuah aturan seharusnya ditulis, tidak. |
| ENT-14 | Relasi antar entity ditandai di isian id | Sebagian | Bisa: nama entity yang disebut penanda memang ada (sekarang belum diperiksa). Isian mana yang sebenarnya id entity lain, tidak. |

## Use case (satu operasi bisnis)

| Aturan | Singkatnya | Vonis | Alasan |
| --- | --- | --- | --- |
| UC-2 | Satu use case satu berkas, dinamai menurutnya | Bisa | Jumlah use case per berkas dan nama berkasnya bisa dibandingkan huruf demi huruf. |
| UC-3 | Use case hanya mengatur alur | Tidak | Membedakan keputusan alur dari aturan bisnis adalah soal makna. |
| UC-5 | Request dan Response sendiri, tidak mengembalikan entity | Bisa | Nama dan tempat kedua tipe pasti; entity di dalamnya sudah ditolak `check` (UC-21). |
| UC-6 | Request dan Response dibentuk menurut operasi, bukan layar | Tidak | Soal rancangan. |
| UC-7 | Query tidak pernah menulis | Sebagian | Sudah lewat UC-16: use case tanpa tanda transaksi yang memakai gateway penulis ditolak. Apakah gateway jujur menyebut dirinya pembaca, tidak. |
| UC-8 | Use case tidak menulis objek entity sendiri | Sebagian | Bisa: objek yang terang-terangan diberi tipe entity, atau salinan entity yang ditimpa. Sisanya butuh pemeriksa tipe TypeScript, yang belum dipakai `check`. |
| UC-9 | Use case mengenal gateway hanya lewat kontraknya | Bisa | Impor ke folder implementasi gateway terlihat dari alamatnya. |
| UC-10 | Nilai tak terduga diminta dari gateway sekali, di awal | Sebagian | Bisa: use case tidak membaca jam atau angka acak sendiri. "Sekali, di awal", tidak pasti. |
| UC-11 | Use case meneruskan context tanpa membacanya | Bisa | Context hanya boleh muncul sebagai argumen yang diteruskan; pemakaian lain terlihat. |
| UC-12 | Baca, putuskan, tulis dilindungi dari perubahan bersamaan | Tidak | Perlindungannya bergantung pada teknologi penyimpanan. |
| UC-13 | Tes use case memakai tiruan buatan tangan | Sebagian | Bisa: tes use case tidak menyalakan Skeleto dan tidak mengimpor pustaka tiruan. Mutu tiruannya, tidak. |
| UC-14 | Tes tidak bergantung pada jam atau angka acak | Sebagian | Bisa: berkas tes tidak membaca jam sistem atau sumber acak secara langsung. Yang dibaca lewat kode aplikasi yang dijalankan tes, tidak. |
| UC-19 | Use case berisiko punya tes perpindahan keadaan | Sebagian | Bisa: yang sudah ditandai berisiko punya tesnya. Use case mana yang menyentuh uang, tidak. |
| UC-23 | Rencana tes ditulis sebelum kode use case | Sebagian | Bisa: tiap perpindahan punya tes bernama baku, dan tidak ada rencana tes tersisa pada use case yang sudah jadi. Urutan menulisnya, tidak. |

## Gateway (jalan keluar ke penyimpanan dan layanan)

| Aturan | Singkatnya | Vonis | Alasan |
| --- | --- | --- | --- |
| GW-2 | Semua yang di luar proses lewat gateway | Sebagian | Bisa: jam, angka acak, berkas, dan jaringan bawaan Node tidak dipakai di luar gateway dan config. Pustaka pihak ketiga tidak bisa dikenali. |
| GW-3 | Kontrak dipisah dari implementasi | Bisa | Tipe kontrak dan fungsinya ada di berkas yang sama atau tidak. |
| GW-4 | Gateway pembaca tidak menerapkan aturan bisnis | Sebagian | Bisa: gateway pembaca tidak memanggil fungsi pembuat entity. Aturan yang ditulis sendiri, tidak. |
| GW-5 | Gateway menjangkau sumber daya lewat context | Tidak | Config mana yang berupa koneksi harus ditebak. |
| GW-6 | Perlindungan perubahan bersamaan terlihat di kontrak | Tidak | Soal makna dan teknologi. |
| GW-7 | Penguncian sekali dengan urutan tetap | Tidak | Perilaku saat jalan. |
| GW-8 | Keunikan dijaga penyimpanan | Tidak | Aturannya ada di penyimpanan, di luar kode yang dibaca. |
| GW-9 | Tidak ada efek keluar sebelum commit | Tidak | Bentuk penundaan efek berbeda tiap aplikasi. |
| GW-10 | Bentuk efek menurut boleh tidaknya hilang | Tidak | Boleh tidaknya hilang adalah keputusan bisnis. |
| GW-11 | Penerima pesan tahan duplikat | Tidak | Perilaku saat jalan; dibuktikan lewat tes. |
| GW-16 | Gateway menyebut sistem luar yang dijangkaunya | Sebagian | Bisa: setiap gateway mengisinya, dengan ejaan yang sama. Benar tidaknya nama itu, tidak. |
| GW-18 | Notifikasi dipanggil sejak awal, kosong dan ditandai | Sebagian | Bisa: penanda utang notifikasi tidak tertinggal di use case yang sudah jadi. Use case mana yang butuh notifikasi, tidak. |
| GW-13 | Optimisasi hanya dengan alasan tertulis (opsional) | Tidak | Mesin tidak tahu mana yang optimisasi. |
| GW-14 | Gateway tiruan boleh selama pengembangan (opsional) | Tidak | Berupa izin; tidak ada yang dilarang. |
| GW-15 | Bentuk baku sisip, simpan, cari (opsional) | Sebagian | Bisa: bentuk kontrak untuk nama yang diawali Insert, Save, dan Find. Penyimpangan yang disengaja tetap dinilai orang. |

## Controller (jalan masuk) dan frontend

| Aturan | Singkatnya | Vonis | Alasan |
| --- | --- | --- | --- |
| CTL-1 | Controller hanya memanggil use case | Sebagian | Bisa: folder controller tidak mengimpor gateway. Pembuatan context di tempat yang tepat, tidak pasti. |
| CTL-2 | Controller memeriksa bentuk input | Tidak | Cukup tidaknya pemeriksaan adalah soal makna. |
| CTL-3 | Entity dan use case tidak menyebut cara kirim (HTTP) | Tidak | Mesin harus menebak kata mana yang berbau HTTP. |
| CTL-4 | Layar dan use case boleh banyak-ke-banyak | Tidak | Berupa izin; tidak ada yang dilarang. |
| CTL-5 | Container dibaca sekali, hanya saat aplikasi mulai | Sebagian | Bisa: tidak ada yang membaca container di dalam `src/`. "Sekali" di berkas awal aplikasi, tidak pasti. |
| CTL-7 | Frontend memegang logika dirinya dan validasi sederhana | Tidak | Frontend di luar kode yang dibaca, dalam bahasa apa pun. |
| CTL-8 | Proses bisnis hanya di backend | Tidak | Sama; dan soal makna. |
| CTL-6 | Data gabungan untuk satu layar (opsional) | Tidak | Soal rancangan. |

## Komponen dan tes aplikasi

| Aturan | Singkatnya | Vonis | Alasan |
| --- | --- | --- | --- |
| KOM-1 | Komponen menerima dependency, mengembalikan layanannya | Sebagian | Sudah: Skeleto menolak action dan wrapper yang tidak menghasilkan fungsi. Selebihnya soal rancangan. |
| KOM-2 | Pekerjaan terjadi saat dipanggil, bukan saat startup | Sebagian | Bisa: dependency tidak dipanggil di luar handler. Pekerjaan lain saat startup tidak bisa dikenali pasti. |
| KOM-3 | Setiap komponen punya nama tipe sendiri | Bisa | Tipe kembalian berupa nama tipe atau tidak. |
| KOM-4 | Dependency selalu nama tipe sendiri | Bisa | Bentuk tulisan tipe parameter pasti. |
| KOM-5 | Fungsi dinamai `impl` + nama komponen | Bisa | Perbandingan nama. |
| KOM-6 | Parameter dinamai menurut tipenya | Bisa | Perbandingan nama. |
| KOM-7 | Nama disusun dari kata baku | Sebagian | Bisa: huruf besar-kecil, akhiran Request, Response, dan Wrapper. Mana kata area dan mana kata kerja, tidak. |
| KOM-8 | Letak berkas mengikuti namanya | Sebagian | Sudah: letak tes. Bisa ditambah: letak use case, config, daftar penanda, entity. Nama folder teknologi dan pengelompokan gateway, tidak. |
| KOM-9 | Deskripsi dulu, lalu penanda | Sebagian | Sudah: data penanda utama. Pada penanda tambahan, kalimat tidak bisa dibedakan dari data berupa teks. |
| KOM-10 | Daftar penanda sah selalu diberikan saat startup | Sebagian | Bisa: pemanggilan startup yang tertulis menyertakan daftar. `check` harus mulai membaca berkas di luar `src/`; daftar yang lengkap tidak pasti. |
| KOM-11 | Satu tes menyalakan aplikasi | Sebagian | Bisa: berkas tesnya ada dan memanggil startup. Apakah tes itu sungguh membuktikan, tidak. |
| KOM-12 | Berkas tes dan hasil generator tidak dipindai | Sebagian | Bisa: opsi pengecualian tidak membuang daftar bawaan. Folder mana yang hasil generator, tidak. |
| KOM-15 | Setiap tes dan use case bisa jalan sendirian | Sebagian | Bisa dengan menjalankan tiap tes sendirian (alat penjalan tes, bukan `check`). Urutan sembarang tidak bisa dicoba semuanya. |
| KOM-16 | Tes penjaga memeriksa sendiri | Tidak | Mesin tidak tahu tes mana yang penjaga. |
| KOM-17 | Cabang baru punya tes yang terbukti bisa gagal | Sebagian | Alat cakupan bisa menunjukkan cabang yang tidak pernah dilewati. Terbukti bisa gagal butuh merusak kode, di luar `check`. |
| KOM-18 | Tes pembanding tidak menyamakan kedua sisi | Tidak | Penyamaan yang sah dan tidak, bedanya di makna. |
| KOM-19 | Perubahan tidak menambah peringatan | Sebagian | Bisa dengan membandingkan hasil `check` sebelum dan sesudah. Layak tidaknya alasan untuk peringatan yang dibiarkan, tidak. |

## Action, wrapper, config

| Aturan | Singkatnya | Vonis | Alasan |
| --- | --- | --- | --- |
| ACT-2 | Handler hanya menerima context dan input | Sebagian | Bentuk parameternya sudah dijaga tipe TypeScript; bisa ditambah larangan membaca container. Variabel global lain tidak pasti. |
| ACT-3 | Data bisnis tidak dititipkan di context | Tidak | Data mana yang bisnis harus ditebak. |
| WRP-1 | Satu wrapper per penanda | Sebagian | Bisa: nama wrapper cocok dengan penanda yang ada. Isi dan langkah pertamanya terlalu beragam bentuknya. |
| WRP-2 | Wrapper transaksi membuka dan menyimpan transaksi | Tidak | Perilaku saat jalan; dibuktikan lewat tes. |
| WRP-3 | Transaksi yang ada diikuti | Tidak | Sama. |
| WRP-4 | Efek jalan setelah commit | Tidak | Sama. |
| WRP-7 | Wrapper yang urutannya penting di satu berkas | Tidak | Wrapper mana yang urutannya penting harus ditebak. |
| CFG-1 | Config asinkron punya batas waktu sendiri | Tidak | Cara memberi batas waktu berbeda tiap pustaka. |
| CFG-2 | Sumber daya transaksi diserahkan sebagai fungsi | Tidak | Config mana yang dipakai dalam transaksi harus ditebak. |
| CFG-3 | Config tidak bekerja per permintaan | Tidak | Soal rancangan. |

## Tahap depan (sebelum kode backend)

| Aturan | Singkatnya | Vonis | Alasan |
| --- | --- | --- | --- |
| DEV-1 | Mulai dari cerita dan wawancara | Tidak | Terjadi di percakapan. |
| DEV-2 | Gali use case dari layar | Tidak | Terjadi di percakapan. |
| DEV-3 | Klasifikasi area | Tidak | Tepat tidaknya kelas adalah penilaian (tertulisnya diperiksa di DEV-5). |
| DEV-4 | Pemilik yang memutuskan klasifikasi | Tidak | Siapa yang memutuskan tidak terlihat di kode. |
| DEV-5 | Klasifikasi tertulis di berkas area | Bisa | Sudah: berkas dan kelasnya. Tinggal judul, alasan, dan isinya hanya komentar. Bagus tidaknya alasan bukan bagian aturan yang diperiksa. |
| DEV-6 | Glosarium hanya istilah yang tidak jelas | Sebagian | Bisa: berkasnya ada dan tidak mendaftar nama yang sudah ada di kode. Jelas tidaknya sebuah istilah, tidak. |
| DEV-16 | Batasan prototipe | Tidak | Prototipe bebas bahasanya. |
| DEV-17 | Batas HTTP sebagai kerangka controller | Sebagian | Bisa: tiap area ber-use-case punya berkas controller yang memanggilnya. Mengenali "dokumen kontrak API" harus menebak. |
| DEV-18 | Titik jenuh disepakati | Tidak | Terjadi di percakapan. |
| DEV-25 | Pemilik memutuskan nasib kode prototipe | Tidak | Kalimatnya bebas; baru bisa kalau bentuk kalimatnya dibakukan. |
| DEV-26 | Prototipe terbagi empat tempat | Tidak | Bahasa bebas, dan letak tiap isi adalah penilaian. |
| DEV-27 | Layar hanya mengenal kontrak | Tidak | Bahasa bebas; sudah dijaga tes milik aplikasi (DEV-28). |
| DEV-28 | Tes penjaga impor sejak hari pertama | Tidak | Bahasa tesnya bebas. |
| DEV-29 | Aturan tiruan ditulis sebagai keputusan | Tidak | Mesin tidak bisa mendaftar aturan yang dijalankan tiruan. |
| DEV-30 | Tidak ada mode demo | Tidak | Mode demo tidak punya bentuk baku. |
| DEV-31 | Integrasi selesai kalau tiruan bisa dihapus | Tidak | Dibuktikan sekali pada perubahan penutupnya, di prototipe berbahasa bebas. |

## Pengembangan

| Aturan | Singkatnya | Vonis | Alasan |
| --- | --- | --- | --- |
| DEV-7 | Rancang area Core dulu | Tidak | Merancang terjadi di percakapan; urutan membangunnya dinilai di DEV-11. |
| DEV-8 | Kebutuhan dari area lain dicatat caranya | Tidak | Mesin tidak tahu kebutuhan apa yang ada. |
| DEV-9 | Rancangan hidup di kode, bukan dokumen | Tidak | Mengenali dokumen yang mendaftar harus menebak. |
| DEV-10 | Yang belum dijawab ditulis sebagai celah | Tidak | Mesin tidak tahu cabang mana yang dikarang. |
| DEV-11 | Core tuntas sebelum yang lain | Sebagian | Bisa: use case luar Core sudah jadi padahal Core masih kerangka. "Setelah titik jenuh", tidak. |
| DEV-13 | Satu use case, satu sesi per area | Tidak | Cara kerja, tidak terlihat di kode. |
| DEV-14 | Kapan Core selesai | Sebagian | Bisa: menghitung celah dan kerangka (sudah). Setiap cabang punya tes, tidak pasti. |
| DEV-19 | Kerangka ditulis dengan dokumentasi | Sebagian | Sudah lewat UTG-5 dan KOM-13: judul dan tanda kerangka. Lengkap tidaknya daftar use case, tidak. |
| DEV-20 | Draft diarsipkan | Tidak | Draft bebas bentuknya, jadi tidak bisa dikenali. |
| DEV-22 | Urutan use case menurut fase | Sebagian | Bisa: peringatan kalau fase belakang sudah jadi padahal fase depan masih kerangka. Urutan di dalam fase tidak terlihat dari hasil akhir. |
| DEV-23 | Bentuk penyimpanan ditanyakan sekali | Bisa | Teks pertanyaannya sudah baku dan tempatnya satu berkas. |
| DEV-24 | Aturan khusus aplikasi ditulis di CLAUDE.md | Tidak | Mesin tidak tahu aturan apa yang dipakai. |

## Utang teknis (penanda di komentar)

| Aturan | Singkatnya | Vonis | Alasan |
| --- | --- | --- | --- |
| UTG-1 | Bentuk dan letak penanda, tanpa nomor tiket | Sebagian | Sudah: bentuk, id, dan **nomor tiket (baru)**. Letak "tepat di atas yang bersangkutan" dan rujukan lain ke luar repo, tidak pasti. |
| UTG-2 | Celah yang tercapai menolak dengan id-nya | Sebagian | Bisa: id pada penolakan memang id celah yang ada. Apakah tiap celah punya cabang penolak, tidak. |
| UTG-4 | Kode usang dihapus | Tidak | Mesin tidak tahu mana yang usang. |
| UTG-6 | Celah dijawab menjadi keputusan | Sebagian | Sudah: bentuknya. Bisa ditambah: ada tanggal. Apakah sungguh jawaban pemilik, tidak. |
| UTG-7 | Asumsi dan rekomendasi ditulis di kode | Sebagian | Sudah: bentuk dan id. Pilihan yang tidak ditulis tidak bisa ditemukan. |

## Usulan urutan pemindahan berikutnya

Satu nomor satu tiket. Didahulukan yang pernah terbukti dilanggar, lalu yang paling pasti dan paling murah.

1. **Jam dan angka acak yang dibaca langsung** di tes, use case, dan entity (UC-14, UC-10, ENT-6). Pemeriksaan pemakaian menemukan lima berkas tes memakai jam sistem tanpa tertangkap; sebagian mungkin sah, jadi dicoba dulu pada Nukitu.
2. **Arah impor antar bagian**: use case tidak mengimpor implementasi gateway, controller tidak mengimpor gateway, `src/` tidak membaca container (UC-9, CTL-1, CTL-5). Memakai pembaca impor yang baru dibuat untuk entity.
3. **Letak dan nama berkas**: satu use case satu berkas, letak yang pasti, judul dan alasan area (UC-2, KOM-8, DEV-5). Aturan letak berkas (KOM-8) termasuk lima yang paling sering menangkap kesalahan.
4. **Nama komponen** (KOM-3, KOM-4, KOM-5, KOM-6, GW-3). Pasti dan murah, tetapi jarang dilanggar.
5. **Isian penanda yang harus ada atau cocok**: entity yang dirujuk, sistem luar gateway, tipe Request dan Response sendiri, id celah pada penolakan (ENT-14, GW-16, UC-5, UTG-2).
6. **Context dan nama tes perpindahan** (UC-11, UC-23).
7. **Urutan membangun** sebagai peringatan, bukan error (DEV-11, DEV-22), dan pertanyaan bentuk penyimpanan (DEV-23).
