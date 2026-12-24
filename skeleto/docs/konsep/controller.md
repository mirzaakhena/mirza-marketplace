# Controller

## Definisi

**Controller** adalah pintu masuk aplikasi: kode yang menerima permintaan dari luar lalu memanggil use case. Contohnya handler HTTP, job terjadwal, konsumen antrean, perintah CLI, dan tes.

Nama "controller" dipakai mulai 2026-11-21 (keputusan pemilik); sebelumnya disebut **caller**.

Controller bukan komponen Skeleto. Ia tidak berpenanda dan tidak masuk container. Ia mengambil use case dari container satu kali saat aplikasi dimulai, lalu memanggilnya sebagai fungsi biasa.

## Kenapa ada

Use case yang sama dipanggil lewat HTTP, oleh job terjadwal, dari antrean, dan oleh tes. Setiap jalur masuk punya urusannya sendiri: bentuk input yang datang, cara menjawab, kode status, pesan untuk pengguna. Controller menampung urusan itu supaya use case dan entity tidak pernah tahu siapa yang memanggil.

## Tempatnya dalam pemisahan logika dan infrastruktur

Controller adalah **infrastruktur di sisi masuk**, sedangkan gateway adalah infrastruktur di sisi keluar. Controller tidak memegang aturan bisnis. Ia memeriksa **bentuk** input, bukan **aturan** bisnisnya.

Di seberang controller ada **frontend**, aplikasi yang dipakai pengguna. Pembagian kerjanya berlaku untuk setiap aplikasi, dengan frontend apa pun, dan apa pun nasib prototipenya: frontend memegang logika untuk menjalankan dirinya sendiri dan semua validasi sederhana (CTL-7), proses bisnis hanya ada di backend (CTL-8), dan backend tidak mempercayai frontend, jadi input diperiksa lagi di backend (CTL-2).

## Struktur

```ts
// main.ts (excerpt)
const stockTransfer: StockTransfer = container.get("StockTransfer")!.getInstance();
console.log(await stockTransfer(newContext(), { from: "north", to: "south", units: 3 }));
```

```ts
// main.ts (excerpt)
// The caller translates the kind of a business error into what its own users understand.
const answers = { validation: "rejected", not_found: "unknown", conflict: "refused", tech_debt: "not available yet" } satisfies Record<BusinessErrorKind, string>;
```

## Nama dan berkas

| Apa | Berkas |
| --- | --- |
| Awal aplikasi, yang menyalakan Skeleto dan menyerahkan use case ke controller | `main.ts` di akar proyek |
| Satu tes integrasi yang menyalakan Skeleto | `main.test.ts` di akar proyek (KOM-8) |

Controller HTTP (semuanya REST) ditulis sebagai **kerangka sejak awal**, bersama kerangka entity dan use case, oleh agent modeler: implementasinya boleh masih kosong, tetapi ia sudah memanggil use case-nya. Dokumentasinya satu dengan kodenya: pertanyaan terbuka tentang batas HTTP (bentuk dan kode status error, autentikasi dan kepemilikan, idempotensi aksi uang, unggah berkas, paging, kalimat layar) ditulis sebagai `TechDebt` atau `Decision` di controller, sehingga masuk antrean pemilik yang ditampilkan `agt labels` (UTG-1).

| Apa | Aturannya |
| --- | --- |
| Letak dan nama | `src/controller/<area>.ts`: satu berkas per area, berisi satu fungsi biasa yang memasang semua route area itu; use case dari semua area tidak dicampur dalam satu berkas |
| Bentuk | fungsi biasa tanpa penanda Skeleto, bukan komponen; menerima router dan use case yang sudah diambil dari container (CTL-5); `main.ts` memasang semuanya |
| Route | GET untuk use case query, POST untuk command (tanda `@Transaction`); path `/<area>/<use case kebab>` (contoh `POST /contract/contract-accept`); path yang sudah dipanggil prototipe menang; ini hanya bawaan kerangka |
| Paket | `skeleto-express` di `packages/express`, di luar inti: fungsi `mount` yang memasang satu route, memanggil use case, dan menjawab Response sebagai JSON 200. Nilai yang dilempar hanya dianggap penolakan bisnis kalau jenisnya ada di peta status (`validation` 400, `not_found` 404, `conflict` 409, `tech_debt` 501, ditambah atau ditimpa per route); status dan isi jawabannya ditentukan aplikasi di satu tempat. Selain itu (error tanpa jenis, jenis yang tidak dikenal, teks yang dilempar) disembunyikan: pemanggil menerima 500 tanpa pesan, nama, atau stack error, isinya boleh dipilih aplikasi, dan error aslinya dicatat lengkap lewat fungsi log yang boleh diganti aplikasi. Fungsi `mountFallback`, dipasang setelah semua route, menjawab path yang tidak dikenal (404), body JSON yang rusak (400), body yang terlalu besar (413), dan parameter path dengan escape `%` yang rusak (400) tanpa teks error, dan menyembunyikan serta mencatat error tak terduga di luar route |
| Contoh yang menyala | `packages/express/example`, dinyalakan Skeleto dan dites lewat HTTP |

## Aturan wajib

### CTL-1. Controller membuat context dan hanya memanggil use case, tidak pernah gateway

Controller yang memanggil gateway melewati setiap aturan bisnis dan setiap wrapper use case: tanpa transaksi, tanpa audit, tanpa pemeriksaan. Use case adalah seluruh yang ditawarkan aplikasi ke luar.

### CTL-2. Controller memeriksa bentuk input, juga yang sudah diperiksa frontend; aturan bisnis diperiksa entity

Ini dua pertanyaan berbeda. Apakah input berbentuk benar (bilangan di tempat bilangan, field wajib ada) bergantung pada cara input itu datang, dan hanya controller yang tahu. Apakah operasinya boleh (stok cukup, id tidak kosong) adalah pertanyaan bisnis, dan harus dijawab sama untuk setiap controller, jadi tempatnya di entity. Use case menerima Request yang sudah bertipe.

**Backend tidak mempercayai frontend** (keputusan pemilik, 2026-12-07). Validasi sederhana yang sudah dijalankan frontend (CTL-7) dijalankan lagi di backend: bentuknya di controller, dan aturan bisnisnya di entity. Tidak ada pemeriksaan yang dilewati karena "frontend sudah memeriksanya", dan tidak ada nilai dari frontend yang dianggap benar karena frontend yang mengirimnya, termasuk hasil hitungan, keadaan, atau hak yang dihitung di sisi frontend.

Jalan masuk backend bisa dipanggil langsung, tanpa melewati frontend mana pun, dan oleh frontend versi lama atau versi lain. Pemeriksaan di frontend mempercepat umpan balik bagi pengguna; hanya pemeriksaan di backend yang menjaga data.

### CTL-3. Controller menerjemahkan error bisnis; entity dan use case tidak pernah menyebut transport

Use case yang berbicara tentang kode status hanya melayani satu jenis controller. Setiap controller mengubah jenis error ([entity.md](entity.md), ENT-5) menjadi jawabannya sendiri.

Untuk `tech_debt`, controller menjawab "belum tersedia", berbeda dari tiga jenis lainnya. Tiga jenis lainnya menyatakan aturan sudah diterapkan, dan mengulang panggilan yang sama tidak mengubah apa pun sampai input atau keadaannya berubah. `tech_debt` menyatakan operasinya akan ada setelah bisnis memutuskan. Controller tidak boleh menyajikannya sebagai kesalahan pengguna, sebagai sesuatu yang tidak ada, atau sebagai keadaan yang cukup ditunggu.

### CTL-4. Satu screen boleh memanggil banyak use case, dan satu use case boleh melayani banyak controller

Screen yang menampilkan stok dan menawarkan pemindahan butuh setidaknya dua use case, dan pemindahan juga diminta job dan tes. Memasangkan setiap screen dengan satu use case akan menduplikasi aturan per pemanggil, atau mengikat use case ke screen pertama yang membutuhkannya. Screen yang use case-nya belum semua dibangun sengaja belum lengkap, bukan rusak.

### CTL-5. Instance diambil dari container satu kali, saat aplikasi dimulai, dan hanya oleh awal aplikasi

Awal aplikasi mengambil setiap use case yang dibutuhkannya sekali, dengan tipenya, lalu menyerahkan fungsi bertipe itu ke controller. Tidak ada komponen yang membaca container, dan tidak ada yang membacanya per panggilan.

Container dicari dengan string dan mengembalikan instance tanpa tipe. Melakukannya sekali, di satu tempat, mengubah nama yang salah menjadi kegagalan saat startup, bukan di panggilan pertama yang membutuhkannya. Komponen yang membaca container akan menyembunyikan dependency yang tidak bisa dilihat atau diurutkan Skeleto.

### CTL-7. Frontend memegang logika untuk menjalankan dirinya sendiri dan semua validasi sederhana

Keputusan pemilik (2026-12-07). Frontend adalah aplikasi tersendiri, dan ia memang punya logika. Miliknya:
- **logika menjalankan frontend**: state untuk menampilkan data, navigasi antarlayar, keadaan muat dan galat, dan cara data disajikan (urutan tampilan, pengelompokan, format angka dan tanggal, kalimat layar);
- **semua validasi sederhana**, sebelum input dikirim: wajib diisi, format, panjang, dan rentang, dengan pesan yang dipahami penggunanya.

Bentuk dan letaknya mengikuti bahasa dan kerangka kerja frontend-nya. Validasi sederhana di frontend tidak menggantikan pemeriksaan di backend (CTL-2), dan logika frontend tidak memuat proses bisnis (CTL-8).

Pengguna mendapat umpan balik tanpa menunggu backend, dan backend tidak dibebani urusan tampilan yang hanya diketahui satu frontend. Kalau aplikasi kelak pindah ke frontend lain, yang ditulis ulang hanya logika layar dan validasi sederhana; proses bisnisnya tetap di backend.

### CTL-8. Proses bisnis hanya ada di backend

Keputusan pemilik (2026-12-07). Proses bisnis, yaitu aturan, perhitungan yang hasilnya berlaku, perpindahan keadaan, dan keputusan boleh tidaknya sebuah aksi, ada di backend saja: di entity dan use case ([pemisahan logika dan infrastruktur](../README.md)). Frontend memakai hasilnya: menampilkan, menyajikan, dan menyusun kalimat dari Response use case, dan boleh memakai hasil itu untuk logikanya sendiri (CTL-7), misalnya menyembunyikan tombol yang menurut backend tidak boleh ditekan. Yang berlaku tetap jawaban backend.

Aturan bisnis yang hanya ada di frontend tidak berlaku bagi pemanggil lain (job, sistem lain, frontend kedua), dan aturan yang ditulis di keduanya pasti berbeda suatu saat. Satu tempat untuk proses bisnis membuatnya bisa dites tanpa layar, dan sama bagi setiap pemanggil.

### CTL-9. Identitas pelaku diambil dari sesi oleh controller, dan kepemilikan diperiksa di backend

Keputusan pemilik (2026-12-24). Siapa yang memanggil (id pelaku dan perannya) diambil controller dari sesi yang sudah diperiksa, tidak pernah dari body, query, atau path. Controller menolak sesi yang tidak ada atau yang perannya bukan aktor use case itu (UC-17; `anyone` terbuka), lalu memasukkan id pelaku ke Request. Id pelaku bukan bagian dari yang dikirim frontend, jadi Request di backend boleh memuat satu field lebih daripada Request di kontrak frontend (DEV-16). Id milik orang lain, misalnya penerima, tetap argumen biasa.

Apakah data yang diminta milik pelaku adalah aturan bisnis: fungsi entity yang memutuskan, dipanggil use case. Data orang lain dijawab `not_found`, supaya keberadaannya tidak bocor. Aktor sistem (penjadwal) tidak punya sesi: controllernya adalah penjadwal itu sendiri.

Cara login dan bentuk sesinya di luar Skeleto. Selama belum ada, ditulis sebagai `Gap` di route yang bersangkutan (DEV-17), dan id pelaku tidak diambil dari permintaan sebagai gantinya tanpa label `TechDebt Planned`.

Id yang dipercaya dari permintaan berarti siapa pun bisa bertindak atas nama siapa pun.

## Aturan opsional

### CTL-6. Tampilan yang butuh data yang dikumpulkan untuk satu screen dilayani di sisi controller, atau oleh use case query tersendiri, bukan dengan mengubah use case yang sudah ada

Membengkokkan use case yang sudah ada supaya memberi satu screen data yang diinginkannya memasukkan bentuk screen ke kontrak setiap pemanggil lain (UC-6). Mengumpulkan data di sisi controller, dari use case yang sudah ada, membiarkan use case itu apa adanya. Kalau pengumpulan itu sendiri pertanyaan bisnis yang ditanyakan lebih dari satu pemanggil, ia menjadi use case query tersendiri.

## Hubungan dengan komponen lain

| Dengan | Hubungannya |
| --- | --- |
| Use case | satu-satunya yang dipanggil controller |
| Gateway | tidak pernah dipanggil langsung |
| Entity | tidak disentuh; controller menerima Response use case |
| Context | dibuat controller dengan `newContext()`, beserta apa yang mengenali panggilan, misalnya trace id |
| Container | dibaca sekali oleh awal aplikasi (CTL-5) |
| Skeleto | tidak mengenal controller |
| Batas HTTP | kerangka controller adalah batas itu, dan controller menerjemahkan antara batas itu dan kontrak use case |
| Frontend | memegang logikanya sendiri dan validasi sederhana (CTL-7); controller memeriksa inputnya lagi (CTL-2); proses bisnis tidak di frontend (CTL-8) |

## Status implementasi

Controller tidak terpengaruh jenis bawaan `@UseCase` dan `@Gateway`. Impor gateway oleh controller (CTL-1) diperingatkan `check` di explorer; selebihnya dijaga reviewer.
