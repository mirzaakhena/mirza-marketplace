# Dokumentasi praktik Skeleto

Dokumen di folder ini disusun **per komponen**: setiap berkas membahas satu hal, mulai dari definisi, alasan keberadaannya, struktur, nama dan berkas, yang boleh dan tidak boleh, sampai hubungannya dengan komponen lain.

## Status

Folder ini adalah **satu-satunya rangkaian aturan** untuk backend aplikasi yang dibangun di atas Skeleto. Tidak ada dokumen praktik backend lain. Bentuk kode frontend supaya backendnya bisa dimodelkan (FE-1 sampai FE-10) ada di [skill `frontend`](../skills/frontend/SKILL.md); kalau bertentangan dengan folder ini, folder ini yang berlaku. Tiga berkas di akar repo (`BEST_PRACTICES.md`, `TECHNICAL_PRACTICES.md`, `DEVELOPMENT_PROCESS.md`) sudah dihapus. Selain itu, `REVIEW_CHECKLIST.md` memuat setiap aturan folder ini dalam satu daftar untuk reviewer. Tes repo (`test/readme.test.ts`) memeriksa strukturnya: nomor aturan, setiap kutipan nomor, isi checklist, dan contoh kodenya terhadap contoh di README.

Aturan di sini untuk aplikasi yang Anda bangun, bukan aturan framework. Yang dijaga Skeleto sendiri saat startup (jenis komponen dan dependency-nya, urutan lapisan wrapper) ditandai **Mesin** di checklist; selebihnya Skeleto tidak memeriksanya, dan aplikasi yang tersusun lain tetap menyala.

Satu pengecualian: aplikasi yang `CLAUDE.md`-nya menyatakan backendnya ditulis dengan **cara naif** mengikuti [skill `naive`](../skills/naive/SKILL.md), bukan folder ini. Aturan mana yang dikecualikan di sana, dan alasannya, ada di [cara-naif.md](cara-naif.md), untuk reviewer dan pemilik.

## Lingkup

Skeleto dimulai dari **entity dan use case**. Cerita pengguna, klasifikasi area (Core, Supporting, Generic), dan prototipe mockup aplikasi berada di luar Skeleto; prototipe hanya dikenai batasan minimal supaya entity dan use case bisa disimpulkan darinya (DEV-16), kecuali kalau pemilik memutuskan kodenya diteruskan menjadi aplikasi: bentuknya lalu diperketat supaya data contohnya bisa dibuang utuh setelah integrasi (DEV-25 sampai DEV-31). Entity dan use case adalah hasil penyimpulan agent AI yang membaca kode prototipe: agent mengusulkan, pemilik memutuskan. Batas HTTP antara frontend dan backend ditulis agent sebagai kerangka controller di kode, satu berkas per area, bukan sebagai dokumen (DEV-17). Skeleto menangani **low level design**: struktur di dalam satu aplikasi (komponen, nama, berkas, dependency, transaksi). **High level design** (pembagian sistem, layanan, broker pesan, deployment) berada di luar dokumen ini.

## Tujuan

Skeleto memberi kode buatan AI satu struktur standar yang dijaga mesin, supaya manusia bisa mereview dengan cepat dan bisnis bisa dibangun dari bagian yang paling penting lebih dulu.

## Prinsip data

Tiga prinsip ini berlaku untuk semua aplikasi di atas Skeleto (keputusan pemilik, 2026-12-05). Data di prototipe frontend hanya dummy untuk ditunjukkan ke klien, bukan kebenaran; setelah integrasi, frontend tidak tahu apa-apa soal data dan semua data berasal dari backend. Alur, aturan, dan cara layar merangkai kalimat tetap diambil dari prototipe; nilainya tidak.

1. Backend tidak wajib berisi data, dan datanya tidak harus berasal dari prototipe. Database boleh kosong.
2. Yang diuji adalah logic, bukan data. Kalau aplikasi dijalankan, semua aturan yang sudah disepakati harus berjalan dengan benar. Contohnya tahap Kontrak, Offer yang tidak dijawab sampai batas waktu, uang yang ditahan dan dilepas, serta siapa boleh melihat apa.
3. Setiap tes menyiapkan data rekayasanya sendiri. Data itu dibuat hanya untuk membawa sistem ke kondisi tertentu, misalnya "Kontrak sedang Berjalan dan Mitra meminta tambah jam". Setelah itu logic-nya dijalankan dan hasilnya diperiksa. Data rekayasa ini bukan acuan, hanya alat untuk menguji.

## Dua lapis

| Lapis | Isi | Siapa yang menjaga |
| --- | --- | --- |
| **Konsep** (arsitektur) | entity, use case, gateway, controller | dokumen, reviewer, tes salinan; aturan antara use case, gateway, dan config dijaga Skeleto lewat jenis bawaan `@UseCase`, `@Gateway` |
| **Mekanisme** (Skeleto) | `@UseCase`, `@Gateway`, `@Wrapper`, `@Config`, container | kode Skeleto, saat startup |

Hubungan keduanya:

| Konsep | Ditulis sebagai |
| --- | --- |
| Entity | tipe biasa dan fungsi murni; bukan komponen |
| Use case | `@UseCase` |
| Gateway | `@Gateway` |
| Controller | kode biasa di luar container; bukan komponen |
| Urusan lintas-use-case (transaksi, audit) | `@Wrapper`, dipilih per action lewat penanda tambahan |
| Sumber daya (koneksi, pengaturan, logger) | `@Config` |

## Pemisahan logika dan infrastruktur

- **Entity** memegang **aturan bisnis**: perhitungan, keputusan boleh atau tidak, invariant.
- **Use case** memegang **keputusan alur**: urutan langkah dan cabang menurut hasil entity atau gateway. Ia mengorkestrasi entity dan gateway, dan tidak memegang aturan bisnis.
- **Gateway** adalah **infrastruktur di sisi keluar**: I/O, database, file, HTTP keluar, dan semua yang tidak deterministik (jam, id baru, angka acak). Ia boleh berlogika teknis, tetapi tidak berisi aturan bisnis.
- **Controller** adalah **infrastruktur di sisi masuk**: menerima permintaan, memeriksa bentuk input, juga yang sudah diperiksa frontend, memanggil use case, dan menerjemahkan error (CTL-2).
- **Frontend** berada di luar backend: ia memegang logika untuk menjalankan dirinya sendiri dan semua validasi sederhana (CTL-7), sedangkan proses bisnis hanya ada di backend (CTL-8).

## Cara mereview

Review berjalan dalam dua lapis (keputusan pemilik, 2026-11-22):

| Lapis | Pertanyaan | Ditangani oleh |
| --- | --- | --- |
| 1. Kepatuhan konsep | apakah kode mengikuti struktur: jenis komponen, dependency, nama, berkas, penanda | mesin (Skeleto) dan LLM |
| 2. Logika dan requirement | apakah kode melakukan yang diminta bisnis, dan benar | sebagian LLM, sebagian reviewer manusia |

Lapis pertama dibuat semekanis mungkin, supaya waktu manusia terpakai di lapis kedua. [REVIEW_CHECKLIST.md](../REVIEW_CHECKLIST.md) memuat setiap aturan di folder ini, tingkatnya, dan siapa yang memeriksanya: mesin, reviewer, atau proses.

Aturan dibaca **per lingkup**: reviewer yang sedang membaca use case cukup menerapkan aturan di [use-case.md](konsep/use-case.md), ditambah aturan umum di [komponen.md](teknis/komponen.md). Itulah alasan dokumen dipecah per komponen.

## Daftar dokumen

| Dokumen | Isi |
| --- | --- |
| [konsep/entity.md](konsep/entity.md) | objek bisnis dan aturannya; error bisnis; `@Entity`, `@State`, `@Ref`, tipe nilai |
| [konsep/use-case.md](konsep/use-case.md) | operasi bisnis dan orkestrasinya; aktor, transisi, `// Step:`; kerangka tes transisi; tes use case |
| [konsep/gateway.md](konsep/gateway.md) | jalan keluar; sistem luar; perubahan bersamaan; efek di luar penyimpanan |
| [konsep/controller.md](konsep/controller.md) | jalan masuk; penerjemahan error; container; pembagian kerja frontend dan backend |
| [teknis/komponen.md](teknis/komponen.md) | aturan yang berlaku untuk semua komponen: dua tahap, nama, berkas, penanda, judul, data penanda, tes integrasi; aturan untuk setiap tes aplikasi dan hasil `check` |
| [teknis/action.md](teknis/action.md) | `@UseCase`, `@Gateway` dan context |
| [teknis/wrapper.md](teknis/wrapper.md) | `@Wrapper`; transaksi |
| [teknis/config.md](teknis/config.md) | `@Config`; config asinkron |
| [teknis/use-case-gateway-bawaan.md](teknis/use-case-gateway-bawaan.md) | `@UseCase` dan `@Gateway` sebagai jenis bawaan Skeleto |
| [proses/tahap-depan.md](proses/tahap-depan.md) | tahap di luar Skeleto: wawancara, klasifikasi area, draft, prototipe, kerangka controller, titik jenuh, usulan yang diserahkan ke tahap berikutnya, dan bentuk prototipe yang kodenya diteruskan menjadi aplikasi (DEV-1 sampai DEV-6, DEV-16 sampai DEV-18, DEV-25 sampai DEV-31) |
| [proses/pengembangan.md](proses/pengembangan.md) | batas dan urutan membangun dari entity dan use case: kerangka, arsip draft, Core lebih dulu, urutan use case, bentuk implementasi gateway, tempat aturan khusus satu aplikasi (DEV-7 sampai DEV-14, DEV-19, DEV-20, DEV-22 sampai DEV-24, DEV-32) |
| [proses/utang-teknis.md](proses/utang-teknis.md) | celah, keputusan, asumsi, rekomendasi, id, stub, jalan pintas, dan kode usang |
| [cara-naif.md](cara-naif.md) | aturan yang dikecualikan di aplikasi yang memilih cara naif; hanya untuk reviewer dan pemilik |

## Cara membaca aturan

Setiap aturan punya nomor dengan awalan dokumennya (`ENT-1`, `UC-3`, `GW-6`, ...). Nomor tidak pernah dipakai ulang.

| Tingkat | Artinya |
| --- | --- |
| **Wajib** | kode yang melanggarnya salah, atau akan salah setelah perubahan berikutnya; review meminta perbaikan |
| **Opsional** | anjuran; kode yang menyimpang menuliskan alasannya |
