# Review checklist

Setiap aturan di [docs/](docs/README.md), dalam satu daftar, untuk siapa pun yang mereview perubahan pada aplikasi yang dibangun di atas Skeleto: seorang manusia, atau agent yang diberi berkas ini. `docs/` adalah satu-satunya rangkaian aturan. Alasan dan kode setiap aturan ada di sana; berkas ini hanya menyebut aturan apa saja yang ada, seberapa kuat masing-masing, dan siapa yang memeriksanya. Teks setiap baris adalah judul aturannya, kata demi kata.

## Cara mereview

- Aturan **Mesin** diperiksa Skeleto saat startup, atau perintah `check` di explorer (`skeleto-explorer check src`) yang dijalankan tes aplikasi. Aturan penanda, id, rujukan, judul, dan `Step` termasuk yang kedua; barisnya menyebut apa yang dilaporkan dan tiket pemeriksaannya. Nyalakan aplikasi dan jalankan tesnya; reviewer tidak memeriksanya dengan membaca.
- Aturan **Reviewer** diperiksa dengan membaca perubahan, atau, untuk aturan proses, berkas di repo. Skeleto dan explorer tidak memeriksanya. Termasuk apakah isi sebuah penanda benar: `check` membaca kunci dan bentuknya, bukan maknanya.
- Aturan **Proses** diperiksa bersama pemilik, bukan di kode: repo tidak memperlihatkannya, jadi reviewer tidak mencarinya di sana.
- Perubahan yang melanggar aturan **Wajib** selalu mendapat temuan.
- Perubahan yang menyimpang dari aturan **Opsional** mendapat temuan hanya kalau tidak menuliskan alasannya di komentar.
- Kutip aturan hanya dengan nomornya (`UC-9`, `WRP-5`, `DEV-5`). Nomor tidak pernah dipakai ulang, jadi kutipan tetap bermakna.

## Menulis temuan

Setiap temuan menyebut satu aturan, satu tempat, dan satu perbaikan, dalam satu baris:

> `<rule> <file>:<line>: <what breaks the rule>. Fix: <the change asked for>.`

Misalnya, pada salinan contoh README tempat `implStockTransfer` juga meminta `MemoryWarehouses`, implementasi sebuah gateway:

> UC-9 src/usecase/stock/stock_transfer.ts:17: `implStockTransfer` depends on `MemoryWarehouses`, an implementation, and not on the contract type `LockWarehouses`. Fix: ask for the contract type and leave the choice of implementation to the application's start.

Barisnya adalah baris kode yang melanggar aturan. Temuan tanpa nomor aturan, tempat, atau perbaikan bukan temuan: tulis ulang sampai ketiganya ada.

## Entity

Aturan di [docs/konsep/entity.md](docs/konsep/entity.md).

| Aturan | Isinya | Tingkat | Diperiksa oleh |
| --- | --- | --- | --- |
| ENT-1 | Entity adalah tipe biasa dengan fungsi murni yang mengembalikan salinan baru | Wajib | Reviewer |
| ENT-2 | Entity baru hanya dibuat lewat `new<Entity>`, yang memegang aturan pembuatan dan nilai awalnya | Wajib | Reviewer |
| ENT-3 | Entity yang sudah ada hanya diubah lewat fungsi entity, yang memeriksa invariant-nya | Wajib | Reviewer |
| ENT-4 | Entity tidak mengimpor apa pun di luar entity | Wajib | Mesin: explorer `check`, error kalau berkas di `entity/` mengimpor apa pun selain berkas `entity/` lewat path relatif, juga impor tipe, library, dan modul bawaan Node (tiket 261208233201) |
| ENT-5 | Error bisnis dibedakan menurut jenisnya: `validation`, `not_found`, `conflict`, `tech_debt` | Wajib | Reviewer |
| ENT-6 | Keadaan yang bergantung pada waktu diturunkan dari keadaan tersimpan, waktunya, dan waktu sekarang; tidak ada penjadwal yang mengubah keadaan tersimpan | Wajib | Reviewer |
| ENT-7 | Status turunan tidak pernah disimpan: simpan hasil aksi terakhir dan waktunya, lalu hitung status efektifnya dengan fungsi entity | Wajib | Reviewer |
| ENT-8 | Tes entity membandingkan objek utuh, bukan field yang dipilih | Wajib | Reviewer |
| ENT-10 | Entity ditandai `@Entity`, dan invariant-nya ditulis di entity yang menjaganya | Wajib | Reviewer: explorer `check` hanya memeriksa kunci datanya (tiket 261201211201); apakah invariant ditulis di entity yang menjaganya dibaca reviewer |
| ENT-11 | Keadaan sebuah entity ditulis sebagai union bernama yang ditandai `@State` | Wajib | Mesin: explorer `check`, error kalau pemilik (`entity`) bukan entity aplikasi atau anggota tanpa judul (tiket 261201211201 dan 261201211202) |
| ENT-12 | Keadaan dikelompokkan dengan `phases`, yang berjudul, dan setiap anggotanya masuk tepat satu fase | Wajib | Mesin: explorer `check`, error kalau fase tanpa judul atau anggota di dua fase, peringatan kalau anggota di luar semua fase (tiket 261201211201) |
| ENT-13 | Keadaan yang bisa dihitung dari keadaan lain ditulis dengan `derivedFrom`, dan tidak ditulis ulang oleh use case | Wajib | Mesin: explorer `check`, error kalau peta `derivedFrom` tidak lengkap atau menunjuk anggota yang tidak ada, peringatan kalau use case menulis transisi pada keadaan turunan (tiket 261201211201); benarnya perhitungan diuji tes perpindahan (UC-19) |
| ENT-14 | Relasi antar entity ditulis `@Ref {"entity": "<Entity>"}` di field id | Wajib | Reviewer: explorer `check` hanya memeriksa kunci datanya (tiket 261201211201); apakah entity yang disebut ada dan field memang id dibaca reviewer |
| ENT-15 | Gabungan nilai literal tidak ditulis langsung sebagai tipe field: beri nama sebagai tipe nilai | Wajib | Mesin: explorer `check`, error kalau gabungan literal ditulis di field atau dua tipe nilai bernama sama (tiket 261201211202) |
| ENT-9 | Biarkan penyimpanan ikut menjaga invariant terpenting | Opsional | Reviewer |

## Use case

Aturan di [docs/konsep/use-case.md](docs/konsep/use-case.md).

| Aturan | Isinya | Tingkat | Diperiksa oleh |
| --- | --- | --- | --- |
| UC-1 | Setiap use case ditandai sebagai use case | Wajib | Mesin: Skeleto, saat startup |
| UC-2 | Setiap use case berada di berkasnya sendiri, dinamai menurut use case itu | Wajib | Reviewer |
| UC-3 | Use case hanya mengatur alur: mengambil lewat gateway, memanggil fungsi entity, dan menyimpan lewat gateway | Wajib | Reviewer |
| UC-4 | Use case tidak pernah bergantung pada use case lain, dan hanya bergantung pada gateway | Wajib | Mesin: Skeleto, saat startup |
| UC-5 | Use case punya tipe Request dan Response sendiri dan tidak mengembalikan entity | Wajib | Reviewer |
| UC-6 | Request dan Response dinamai dan dibentuk menurut operasi bisnis, bukan menurut screen | Wajib | Reviewer |
| UC-7 | Query tidak pernah menulis: ia hanya bergantung pada gateway yang kontraknya membaca | Wajib | Reviewer |
| UC-16 | Use case yang menulis ditandai `@Transaction`; query tidak | Wajib | Mesin: explorer `check`, error kalau use case tanpa `@Transaction` bergantung pada gateway `write` atau `effect` (tiket 261202154301); peringatan kalau use case ber-`@Transaction` hanya bergantung pada gateway `read` |
| UC-8 | Use case tidak pernah menulis literal entity | Wajib | Reviewer |
| UC-9 | Use case mengenal gateway hanya lewat tipe kontraknya | Wajib | Reviewer |
| UC-10 | Setiap nilai tak terduga diminta dari gateway sekali, di awal use case | Wajib | Reviewer |
| UC-11 | Use case meneruskan context tanpa pernah membacanya | Wajib | Reviewer |
| UC-12 | Use case yang membaca, memutuskan, lalu menulis dilindungi gateway-nya dari perubahan yang terjadi bersamaan | Wajib | Reviewer |
| UC-13 | Use case dites dengan memanggil fungsi `impl`-nya bersama fake buatan tangan yang bertipe kontrak gateway, tanpa menyalakan Skeleto dan tanpa pustaka mock | Wajib | Reviewer |
| UC-14 | Tes menetapkan setiap nilai tak terduga, termasuk waktu sekarang; tidak ada tes yang bergantung pada jam dinding | Wajib | Reviewer: tidak ada tes, tes use case atau bukan, yang membaca jam sistem atau sumber acak; waktu datang dari fake, argumen, atau gateway jam yang diatur tes |
| UC-17 | Setiap use case menyatakan satu aktor, dengan `@UseCase {"actor": "..."}` | Wajib | Mesin: explorer `check`, error kalau aktor bukan satu teks atau ditulis dengan dua ejaan, peringatan kalau aktor hanya dipakai satu use case (tiket 261201211201) |
| UC-18 | Use case yang mengubah keadaan menulis transisinya di `transitions`, dan tidak menulis keadaan turunan | Wajib | Mesin: explorer `check`, error kalau transisi menyebut keadaan atau anggota yang tidak ada, atau keadaan yang tidak pernah dicapai, peringatan kalau menulis keadaan turunan (tiket 261201211201); benarnya perpindahan diuji tes perpindahan (UC-19) |
| UC-19 | Use case berisiko punya tes perpindahan; yang lain cukup dibaca reviewer | Wajib | Reviewer: use case yang menyentuh uang, saldo, pembayaran, atau pembatalan punya tes perpindahan |
| UC-20 | Langkah bisnis di dalam use case dijelaskan dengan `// Step: <kata-kata>`, tepat di atas pernyataannya | Wajib | Mesin: explorer `check`, error kalau `// Step:` tidak tepat di atas pernyataan use case (tiket 261201211202) |
| UC-21 | Request dan Response hanya memuat data murni: teks, angka, boolean, daftar, objek sederhana, dan nilai bernama; tanggal ditulis teks berformat ISO | Wajib | Mesin: explorer `check`, error kalau Request atau Response memuat entity, gateway, `Date`, `Map`, `Set`, kelas, atau fungsi (tiket 261201203304) |
| UC-22 | Use case berisiko ditandai `"risk": true`, dan tes perpindahannya memakai pembantu tes explorer | Wajib | Mesin: explorer `check`, error kalau `risk` bukan `true` atau `false`; `build` menandai use case berisiko tanpa hasil tes yang lolos (tiket 261201203301) |
| UC-23 | Sebelum kode use case ditulis, tiap transisinya punya satu `test.todo` di berkas tes yang mencerminkannya; saat use case dibangun, `test.todo` diganti tes `assertTransition` | Wajib | Reviewer: setiap entri `transitions` punya tes yang bernama `<UseCase>: <State> <from> -> <to>`; `test.todo` yang tersisa di use case yang sudah ada kodenya adalah temuan (halaman rencana dan viewer tes langsung menampilkannya kuning) |

## Gateway

Aturan di [docs/konsep/gateway.md](docs/konsep/gateway.md).

| Aturan | Isinya | Tingkat | Diperiksa oleh |
| --- | --- | --- | --- |
| GW-1 | Setiap gateway ditandai sebagai gateway | Wajib | Mesin: Skeleto, saat startup |
| GW-2 | Semua yang di luar proses dijangkau lewat gateway, termasuk nilai tak terduga | Wajib | Reviewer |
| GW-3 | Kontrak gateway dipisahkan dari implementasinya | Wajib | Reviewer |
| GW-4 | Gateway pembaca memetakan data tersimpan ke tipe tanpa menerapkan aturan bisnis: validasi saat menulis, bukan saat membaca | Wajib | Reviewer |
| GW-5 | Gateway menjangkau sumber dayanya hanya lewat fungsi dari context | Wajib | Reviewer |
| GW-6 | Perlindungan dari perubahan bersamaan milik gateway dan teknologinya, dan terlihat di kontraknya | Wajib | Reviewer |
| GW-7 | Entity yang diubah sebuah use case dikunci sekali, oleh satu gateway, dengan urutan kunci yang tetap | Wajib | Reviewer |
| GW-8 | Keunikan dijaga penyimpanan, bukan dengan memeriksa lebih dulu | Wajib | Reviewer |
| GW-9 | Tidak ada efek di luar penyimpanan transaksi yang terjadi sebelum commit | Wajib | Reviewer |
| GW-10 | Bentuk setiap efek dipilih menurut boleh tidaknya ia hilang: setelah commit kalau boleh, outbox kalau tidak boleh | Wajib | Reviewer |
| GW-11 | Penerima pesan yang dikirim lewat outbox tahan terhadap duplikat | Wajib | Reviewer |
| GW-12 | Gateway hanya bergantung pada config | Wajib | Mesin: Skeleto, saat startup |
| GW-16 | Gateway menyatakan sistem luar yang dijangkaunya, dengan `@Gateway {"system": "..."}` | Wajib | Reviewer: explorer `check` hanya memeriksa kunci datanya (tiket 261201211201); apakah sistem luar yang disebut benar dibaca reviewer |
| GW-17 | Gateway menyatakan jenisnya, dengan `@Gateway {"kind": "..."}` | Wajib | Mesin: explorer `check`, error kalau gateway tanpa `kind` atau `kind` selain tiga nilai itu (tiket 261202154301) |
| GW-18 | Use case yang kelak memicu notifikasi memanggil gateway `effect` sejak awal, dengan implementasi pertama kosong yang ditandai utang | Wajib | Reviewer: penanda `// TechDebt Planned Notifications:` pada implementasi kosong, dan use case yang sudah dibangun tidak lagi memuat penanda itu (tanda berpindah ke gateway saat use case dibangun); bentuk `Publish<Entity>Event` per entity hanya saran |
| GW-13 | Pembaruan atomik atau optimisasi yang memindahkan aturan bisnis ke penyimpanan hanya boleh dengan alasan tertulis | Opsional | Reviewer |
| GW-14 | Selama pengembangan, gateway boleh berupa dummy, di memori atau hardcode, di balik kontrak yang sama dengan yang asli | Opsional | Reviewer |
| GW-15 | Gateway untuk menyisipkan, menyimpan, mencari satu, dan mencari banyak memakai bentuk standar | Opsional | Reviewer |

## Controller

Aturan di [docs/konsep/controller.md](docs/konsep/controller.md).

| Aturan | Isinya | Tingkat | Diperiksa oleh |
| --- | --- | --- | --- |
| CTL-1 | Controller membuat context dan hanya memanggil use case, tidak pernah gateway | Wajib | Reviewer |
| CTL-2 | Controller memeriksa bentuk input, juga yang sudah diperiksa frontend; aturan bisnis diperiksa entity | Wajib | Reviewer: setiap validasi sederhana di frontend punya pasangan di backend, bentuknya di controller dan aturannya di entity; tidak ada pemeriksaan yang dilewati, dan tidak ada nilai, hitungan, keadaan, atau hak dari frontend yang diterima tanpa diperiksa |
| CTL-3 | Controller menerjemahkan error bisnis; entity dan use case tidak pernah menyebut transport | Wajib | Reviewer |
| CTL-4 | Satu screen boleh memanggil banyak use case, dan satu use case boleh melayani banyak controller | Wajib | Reviewer |
| CTL-5 | Instance diambil dari container satu kali, saat aplikasi dimulai, dan hanya oleh awal aplikasi | Wajib | Reviewer |
| CTL-7 | Frontend memegang logika untuk menjalankan dirinya sendiri dan semua validasi sederhana | Wajib | Reviewer: setiap input di frontend punya validasi sederhana (wajib diisi, format, panjang, rentang) sebelum dikirim; logika frontend sendiri, seperti state layar, navigasi, dan penyajian data, bukan temuan |
| CTL-8 | Proses bisnis hanya ada di backend | Wajib | Reviewer: tidak ada aturan, perhitungan yang hasilnya berlaku, perpindahan keadaan, atau keputusan boleh tidaknya aksi yang hanya ada di frontend; keputusan yang ditampilkan frontend berasal dari Response use case |
| CTL-6 | Tampilan yang butuh data yang dikumpulkan untuk satu screen dilayani di sisi controller, atau oleh use case query tersendiri, bukan dengan mengubah use case yang sudah ada | Opsional | Reviewer |

## Komponen

Aturan di [docs/teknis/komponen.md](docs/teknis/komponen.md).

| Aturan | Isinya | Tingkat | Diperiksa oleh |
| --- | --- | --- | --- |
| KOM-1 | Komponen adalah fungsi yang menerima dependency-nya dan mengembalikan apa yang disediakannya | Wajib | Reviewer |
| KOM-2 | Tahap luar hanya menyimpan dependency; pekerjaan sebuah panggilan terjadi di handler | Wajib | Reviewer |
| KOM-3 | Setiap komponen punya alias tipe bernama, dan alias itulah nama komponennya | Wajib | Reviewer |
| KOM-4 | Setiap tipe yang dipakai sebagai dependency adalah alias bernama, tidak pernah tipe inline atau generik | Wajib | Reviewer |
| KOM-5 | Fungsi di balik komponen dinamai `impl` diikuti nama komponennya | Wajib | Reviewer |
| KOM-6 | Parameter dependency dinamai menurut tipenya, dengan huruf pertama kecil | Wajib | Reviewer |
| KOM-7 | Nama komponen disusun dari kata-kata di tabel berikut, dan tidak dari yang lain | Wajib | Reviewer |
| KOM-8 | Path berkas mengikuti nama isinya | Wajib | Reviewer: explorer `check` menolak `*.test.ts` yang masih di dalam `src/` dan tes di `test/` yang tidak punya berkas sumber di path cerminnya; reviewer memeriksa path semua berkas lain dan nama foldernya |
| KOM-9 | Blok JSDoc berisi deskripsi lebih dulu, lalu penanda, satu per baris, tanpa apa pun setelah penanda selain datanya | Wajib | Reviewer |
| KOM-10 | Penanda yang sah disimpan di satu konstanta yang diekspor, dan selalu diberikan ke `Skeleto.start` | Wajib | Reviewer |
| KOM-11 | Satu tes integrasi menyalakan Skeleto dan membuktikan aplikasinya bisa menyala | Wajib | Reviewer |
| KOM-12 | Berkas tes dan berkas hasil generator dikecualikan dari pemindaian | Wajib | Reviewer |
| KOM-13 | Judul tampilan adalah baris pertama JSDoc, dan penjelasan menyusul sesudah satu baris kosong | Wajib | Mesin: explorer `check`, error kalau judul anggota keadaan, entity, use case, atau gateway kosong, berakhir titik, lebih dari satu baris, atau kembar; peringatan kalau judul entity, field, use case, gateway, union keadaan, anggotanya, tipe nilai, atau nilai lebih dari 40 karakter (fungsi biasa tidak diukur) (tiket 261201211202) |
| KOM-14 | Data penanda utama kosong atau satu objek JSON, dan setiap kuncinya dikenal | Wajib | Mesin: Skeleto menolak data yang bukan objek JSON saat startup, dan explorer `check` menolak kunci yang tidak dikenal (tiket 261201211201) |
| KOM-15 | Setiap tes menyiapkan keadaannya sendiri dan lulus saat dijalankan sendirian, dan setiap use case bisa dijalankan dan dites sendirian; tes tidak berbagi penyimpanan atau backend | Wajib | Reviewer: setiap use case bisa dijalankan dan dites tanpa use case lain dijalankan lebih dulu, setiap berkas tes lulus saat dijalankan sendirian, dan tidak ada penyimpanan atau backend tingkat modul yang dipakai lebih dari satu tes; setiap tes yang menyalakan aplikasi (selain tes KOM-11) menyalakan container baru lewat path folder yang lain, bukan `Skeleto.start` ke folder yang sama |
| KOM-16 | Tes penjaga memanggil sendiri yang dijaganya, dan tidak membaca hasil tes lain | Wajib | Reviewer: tes penjaga menjalankan pemeriksaannya sendiri dan tidak membaca berkas hasil, log, atau keadaan dari tes lain |
| KOM-17 | Setiap cabang baru punya tes yang terbukti bisa gagal, termasuk cabang di sisi pemanggil | Wajib | Reviewer: setiap cabang baru, juga di controller dan layar, punya tes yang melewatinya, dan catatan perubahan menyebut kerusakan yang membuat tes itu gagal |
| KOM-18 | Tes pembanding membandingkan kedua sisi apa adanya, dan tidak menyamakannya sampai perbedaannya hilang | Wajib | Reviewer: tes pembanding tidak mengurutkan ulang, membuang field, atau membulatkan salah satu sisi tanpa alasan tertulis dari aturannya |
| KOM-19 | Perubahan tidak menambah peringatan `check`: `check` bersih berarti tanpa error dan tanpa peringatan baru | Wajib | Reviewer: `check` dijalankan sebelum dan sesudah perubahan; peringatan yang hanya ada sesudahnya, tanpa alasan tertulis di tempatnya, adalah temuan |

## Action

Aturan di [docs/teknis/action.md](docs/teknis/action.md).

| Aturan | Isinya | Tingkat | Diperiksa oleh |
| --- | --- | --- | --- |
| ACT-2 | Handler hanya menerima context dan input; semua yang lain datang sebagai dependency | Wajib | Reviewer |
| ACT-3 | Context adalah metadata untuk infrastruktur; data bisnis tidak pernah dititipkan di context | Wajib | Reviewer |
| ACT-4 | Setiap use case dan gateway mengembalikan alias dari `ActionHandler<Request, Response>`; bentuk lain dilarang | Wajib | Mesin: Skeleto saat startup, dan explorer `check`; keduanya menolak tipe kembalian yang bukan alias `ActionHandler` dengan dua argumen: fungsi biasa, objek, tipe inline, atau alias ke tipe lain (tiket 261202155703) |

## Wrapper

Aturan di [docs/teknis/wrapper.md](docs/teknis/wrapper.md).

| Aturan | Isinya | Tingkat | Diperiksa oleh |
| --- | --- | --- | --- |
| WRP-1 | Satu wrapper per penanda yang dibacanya, dinamai menurut penanda itu, dan langkah pertamanya mengembalikan handler apa adanya kalau penandanya tidak ada | Wajib | Reviewer |
| WRP-2 | Wrapper transaksi membuka transaksi dan menyimpannya di context | Wajib | Reviewer |
| WRP-3 | Transaksi yang sudah ada di context diikuti, tidak pernah digandakan | Wajib | Reviewer |
| WRP-4 | Wrapper transaksi menjalankan efek yang diantrekan hanya setelah commit berhasil | Wajib | Reviewer |
| WRP-5 | Urutan lapisan wrapper adalah urutan penulisannya | Wajib | Mesin: Skeleto, saat startup |
| WRP-7 | Wrapper yang urutannya penting ditulis di satu berkas | Wajib | Reviewer |

## Config

Aturan di [docs/teknis/config.md](docs/teknis/config.md).

| Aturan | Isinya | Tingkat | Diperiksa oleh |
| --- | --- | --- | --- |
| CFG-1 | Config asinkron memasang batas waktunya sendiri | Wajib | Reviewer |
| CFG-2 | Sumber daya yang harus dipakai di dalam transaksi diserahkan sebagai fungsi dari context, bukan sebagai koneksi | Wajib | Reviewer |
| CFG-3 | Membangun nilai adalah pekerjaan config; config tidak menjalankan pekerjaan per permintaan | Wajib | Reviewer |

## Tahap depan

Aturan di [docs/proses/tahap-depan.md](docs/proses/tahap-depan.md).

| Aturan | Isinya | Tingkat | Diperiksa oleh |
| --- | --- | --- | --- |
| DEV-1 | Mulai dari cerita pengguna, lalu wawancarai sampai area bisnisnya terlihat | Wajib | Proses |
| DEV-2 | Screen adalah petunjuk: terima sebagai bahan, lalu gali use case-nya | Wajib | Proses |
| DEV-3 | Klasifikasikan setiap area bisnis sebagai Core, Supporting, atau Generic | Wajib | Proses |
| DEV-4 | Pemilik yang memutuskan klasifikasi; agent hanya mengusulkan beserta alasannya | Wajib | Proses |
| DEV-5 | Tulis klasifikasi area di berkas area, di kode | Wajib | Reviewer: setiap folder area di `src/usecase/` punya berkas area bernama sama dengan foldernya, berisi judul, alasan, dan `@Area` berkelas Core, Supporting, atau Generic (explorer `check` menjaga bentuknya) |
| DEV-6 | Catat di `docs/GLOSSARY.md` hanya arti bisnis istilah yang tidak jelas dari kode | Wajib | Reviewer: `docs/GLOSSARY.md` ada, dan tidak mendaftar nama entity, use case, gateway, atau area |
| DEV-16 | Prototipe di luar Skeleto, dengan batasan minimal agar entity dan use case bisa disimpulkan | Wajib | Reviewer: selama prototipe menjadi sumber penyimpulan entity dan use case, ia ada di repo aplikasi, bukan di `docs/arsip/`, dengan lapis repository dan satu metode satu use case; prototipe yang dijawab dibuang boleh sudah dihapus setelah pemilik memutuskan kerangkanya; kalau diteruskan, repository dummy dan repository API adalah dua implementasi satu antarmuka sampai integrasi selesai, dan sesudahnya dummy tidak ada lagi |
| DEV-17 | Batas HTTP ditulis sebagai kerangka controller, bukan dokumen kontrak API | Wajib | Reviewer: setiap area yang punya use case punya `src/controller/<area>.ts` yang memanggil use case-nya, pertanyaan terbuka batas HTTP ada di sana sebagai `TechDebt` atau `Decision`, dan tidak ada dokumen kontrak API |
| DEV-18 | Titik jenuh: setiap layar dan setiap aksinya disepakati | Wajib | Proses |
| DEV-25 | Di awal prototipe, pemilik memutuskan apakah kodenya diteruskan menjadi aplikasi, dan jawabannya ditulis di `CLAUDE.md` aplikasi | Wajib | Reviewer: `CLAUDE.md` di akar repo aplikasi menyatakan apakah kode prototipe diteruskan, dengan pemilik dan tanggalnya; tanpa kalimat itu, prototipe dianggap belum diputuskan dan itu temuan. Kalau jawabannya dibuang, DEV-26 sampai DEV-31 tidak diperiksa |
| DEV-26 | Prototipe yang diteruskan terbagi empat tempat: layar, kontrak, dummy, dan API | Wajib | Reviewer: setiap berkas prototipe berada di layar, kontrak, dummy, atau API, selain titik perakitan dan tes penjaga impor; data contoh dan logika tiruan hanya ada di satu folder dummy; tidak ada tipe, formatter, kalimat layar, atau pembantu layar yang masih dipakai di luar dummy tetapi tinggal di folder dummy |
| DEV-27 | Layar hanya mengenal kontrak; dummy dipilih di satu titik perakitan | Wajib | Reviewer: layar dan kontrak tidak mengimpor dari dummy atau API; dummy atau API dipilih di satu tempat saja; tes layar memakai tiruan kontrak dengan datanya sendiri, bukan repository dummy |
| DEV-28 | Tes penjaga sejak hari pertama menolak impor dari folder dummy | Wajib | Reviewer: tes penjaga impor ada sejak commit pertama prototipe, berjalan bersama tes lain, gagal untuk berkas mana pun selain titik perakitan yang mengimpor dari folder dummy, dan catatan perubahannya menyebut impor salah yang membuatnya gagal |
| DEV-29 | Aturan yang dijalankan dummy ditulis sebagai keputusan pada titik jenuh, dan backend dites dari tulisan itu, tidak pernah dibandingkan dengan dummy | Wajib | Reviewer: setiap aturan yang dijalankan logika dummy ada di kode backend sebagai `Recommendation` dengan bukti berkas dan baris dummy, atau sebagai `Decision` setelah pemilik menjawabnya, juga ketika jawabannya tidak dipakai; setiap `Decision` yang mengonfirmasi aturan dan entity atau use case-nya sudah dibangun punya sedikitnya satu tes backend dengan data rekayasanya sendiri; tidak ada tes backend yang mengimpor, menjalankan, atau membaca kode, data contoh, atau hasil prototipe, dan tidak ada nilai harapan yang disalin dari keluaran dummy |
| DEV-30 | Aplikasi sungguhan tidak membawa mode demo; versi demo ditandai di git | Wajib | Reviewer: setelah integrasi tidak ada saklar, pengaturan, menu, atau variabel lingkungan yang menghidupkan dummy, dan tidak ada data contoh yang dikirim bersama aplikasi; demo yang masih dibutuhkan berjalan dari tag git |
| DEV-31 | Integrasi selesai ketika menghapus folder dummy dan mengubah titik perakitan sudah cukup, dan semua tes tetap hijau | Wajib | Reviewer: folder dummy tidak dihapus selama masih ada `Recommendation` yang diambil darinya yang belum dijawab pemilik, atau aturan yang dikonfirmasi tanpa tes backend; jawaban bahwa aturannya tidak dipakai sah dan tetap tertulis sebagai `Decision`; perubahan yang menutup integrasi hanya menghapus folder dummy dan mengubah titik perakitan, dan semua tes frontend dan backend lulus sesudahnya |

## Pengembangan

Aturan di [docs/proses/pengembangan.md](docs/proses/pengembangan.md).

| Aturan | Isinya | Tingkat | Diperiksa oleh |
| --- | --- | --- | --- |
| DEV-7 | Rancang hanya area Core lebih dulu: use case-nya, entity dasarnya, dan alurnya | Wajib | Proses |
| DEV-8 | Kebutuhan Core dari area lain ditangani dengan salah satu dari tiga cara, dan setiap cara dicatat | Wajib | Proses |
| DEV-9 | Rancangan Core hidup di kode, bukan di dokumen | Wajib | Reviewer: tidak ada dokumen yang mendaftar use case, entity, gateway, stub, anggapan, atau penyederhanaan |
| DEV-10 | Kondisi yang belum dijawab pemilik ditulis sebagai celah di kode, bukan dikarang sebagai cabang | Wajib | Reviewer: tidak ada berkas peta atau daftar celah di luar kode, dan setiap kondisi yang hanya diduga ada sebagai penanda `TechDebt` |
| DEV-11 | Tulis kode hanya setelah titik jenuh, dan tulis Core lebih dulu, sampai tuntas, sebelum lapis lain | Wajib | Proses |
| DEV-13 | Di dalam satu area, kerja berputar satu use case setiap kali, dan satu area dikerjakan satu sesi AI pada satu waktu | Wajib | Proses |
| DEV-14 | Kerangka Core dan Core selesai | Wajib | Reviewer: setiap celah punya penanda `TechDebt` atau sudah menjadi `Decision` di kode, dan setiap cabang punya tes |
| DEV-19 | Kerangka kode ditulis dengan dokumentasi inline, walaupun isinya masih kosong | Wajib | Reviewer: explorer `check` menolak kerangka use case tanpa `Planned` (UTG-5); reviewer memeriksa bahwa setiap kerangka use case punya JSDoc dan bertanda `Planned` |
| DEV-20 | Hasil wawancara dan klasifikasi ditulis dulu sebagai draft plaintext, yang diarsipkan ke `docs/arsip/` setelah isinya yang tidak punya rumah dipindahkan | Wajib | Reviewer: draft plaintext hasil wawancara dan klasifikasi ada di `docs/arsip/`, dan isinya yang tidak punya rumah di kode ada di berkas area atau `docs/GLOSSARY.md` |
| DEV-22 | Use case dikerjakan menurut fase: Core query, Core command, Supporting query, Supporting command, lalu Generic query dan Generic command | Wajib | Proses; reviewer: kerangka use case yang mengubah data bertanda `@Transaction` dengan bukti prototipe; mesin: `check` memberi peringatan untuk `@Transaction` pada use case yang hanya memanggil gateway `read` |
| DEV-23 | Bentuk implementasi gateway ditanyakan sekali kepada pemilik | Wajib | Reviewer: celah `// TechDebt` bentuk implementasi, atau `// Decision <id> (TechDebt)` setelah dijawab, ada di `src/config.ts` |
| DEV-24 | Aturan yang hanya berlaku untuk satu aplikasi ditulis di `CLAUDE.md` aplikasi itu, bukan di rangkaian aturan Skeleto | Wajib | Reviewer: aturan khusus aplikasi yang dipakai di tinjauan atau di catatan perubahan ada di `CLAUDE.md` di akar repo aplikasi |
| DEV-32 | Hal yang dipakai bersama oleh beberapa area punya satu pemilik pada satu waktu | Wajib | Reviewer: tidak ada field atau entity berarti sama dengan nama berbeda (cari di kode dan `docs/GLOSSARY.md`), dan perubahan pada hal bersama dibuat oleh sesi area asalnya atau ditulis sebagai `// Recommendation <id>` |

## Utang teknis

Aturan di [docs/proses/utang-teknis.md](docs/proses/utang-teknis.md).

| Aturan | Isinya | Tingkat | Diperiksa oleh |
| --- | --- | --- | --- |
| UTG-1 | Utang ditandai di kode, di baris tepat di atas yang bersangkutan, dengan salah satu dari tiga bentuk tetap, dan tidak ada penanda yang merujuk nomor tiket | Wajib | Reviewer: explorer `check` menolak komentar penanda yang bentuknya salah, id yang bukan 6 karakter alfabetnya, dan penanda yang menyebut nomor tiket (`tiket`, `ticket`, atau `issue` diikuti angka, id papan tiket 12 angka, atau `#<angka>`; tiket 261208233201); reviewer memeriksa bahwa penanda ada di baris tepat di atas yang bersangkutan dan tidak merujuk hal lain di luar repo |
| UTG-2 | Cabang tempat celah tercapai menolak dengan `tech_debt` yang membawa id celahnya | Wajib | Reviewer: `gap` berisi id celahnya yang 6 karakter |
| UTG-3 | Setiap id celah, keputusan, asumsi, dan rekomendasi unik, dan setiap rujukan `(:<id>)` menunjuk id yang ada | Wajib | Mesin: explorer `check`, yang juga dijalankan tes celah (di bawah tabel ini); id ganda dan rujukan `(:<id>)` yang menggantung adalah error (tiket 261201211202) |
| UTG-4 | Kode usang dihapus dalam perubahan yang menggantikannya, bersama penandanya | Wajib | Reviewer: tidak ada kode usang yang tersisa, dan tidak ada penanda yang utangnya sudah lunas |
| UTG-5 | Kerangka use case boleh ada di area mana pun, asal bertanda `Planned` dan terhitung | Wajib | Mesin: explorer `check`, error kalau use case yang hanya melempar `BusinessError` `tech_debt` tanpa `gap` tidak bertanda `// TechDebt Planned <layer>: <reason>` |
| UTG-6 | Celah yang dijawab menjadi `// Decision <id> (<asal>): <pertanyaan> => <keputusan>` di tempat yang sama, dan tidak dihapus; `Decision` hanya memuat jawaban pemilik | Wajib | Reviewer: explorer `check` menolak `Decision` yang bentuknya salah (asal, `=>`, pertanyaan atau keputusan kosong); reviewer memeriksa bahwa tidak ada celah yang dijawab lalu dihapus atau dibiarkan terbuka; setiap `Decision` memuat jawaban pemilik dengan tanggalnya, dan pilihan agent yang belum dijawab, juga yang mempersempit permintaan, ditulis `Assumption` atau `Recommendation` |
| UTG-7 | Asumsi dan rekomendasi ditulis di kode sebagai `// Assumption <id>: ...` dan `// Recommendation <id>: ...` | Wajib | Reviewer: explorer `check` menolak `Assumption` dan `Recommendation` yang bentuknya salah atau idnya ganda; reviewer memeriksa bahwa pilihan agent yang menunggu pemilik ada sebagai penanda di tempatnya, bukan di percakapan |
| UTG-8 | Id adalah 6 karakter acak dari alfabet 32 karakter, dibuat oleh alat, bukan ditulis tangan, dan unik di kode aplikasi | Wajib | Mesin: explorer `check`, error kalau id tidak berbentuk 6 karakter alfabet itu atau dipakai dua kali (tiket 261201211202); bahwa alat yang membuatnya, bukan tangan, tidak terlihat dari kode |
| UTG-9 | Rujukan antarbagian ditulis `(:<id>)` di JSDoc, dalam teks biasa | Wajib | Mesin: explorer `check`, error kalau `(:<id>)` tidak bertemu penanda, dan peringatan untuk `(<id>)` tanpa titik dua (tiket 261201211202) |

### Tes celah

Satu berkas tes di akar proyek (`gaps.test.ts`, bersebelahan dengan `main.test.ts`; bukan di `test/`, karena tes di sana wajib punya berkas sumber pasangannya, KOM-8), disalin apa adanya. Ia hanya menjalankan `skeleto-explorer check src` dan gagal bila `check` melaporkan error; ia tidak menyalakan aplikasi dan tidak memuat pemeriksaan sendiri. Id ganda, rujukan menggantung, penanda yang bentuknya salah, dan kerangka tanpa `Planned` (UTG-3, UTG-5) semuanya diperiksa `check`, di satu tempat.

```ts
// gaps.test.ts
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { test } from "node:test";

test("the explorer check finds no error in the code of the application", () => {
  const checked = spawnSync("npx", ["skeleto-explorer", "check", "src"], { encoding: "utf8" });
  assert.equal(checked.status, 0, checked.stdout + checked.stderr);
});
```
