---
name: skeleto
description: Membangun, mengubah, atau mereview aplikasi TypeScript di atas Skeleto, framework binding yang merangkai fungsi bertanda JSDoc @Config, @Wrapper, @UseCase, dan @Gateway. Pakai saat pengguna ingin memulai aplikasi baru dengan Skeleto dari sebuah cerita, sedang mewawancarai atau merancang area bisnis, use case, entity, gateway, atau glosarium untuk aplikasi Skeleto, menulis atau mengubah kode di repo yang memakai paket `skeleto`, atau mereview perubahan di repo seperti itu.
---

# Skeleto

Skeleto memberi kode buatan AI **satu struktur standar yang dijaga mesin**, supaya manusia bisa mereview dengan cepat dan bisnis dibangun dari bagian yang paling penting lebih dulu. Skill ini pintu masuknya. Aturannya tidak ditulis di sini: semuanya ada di `docs/`, dan berkas di folder ini menautkan ke sana.

| Berkas di folder skill ini | Isinya |
| --- | --- |
| [docs/README.md](docs/README.md) | peta dokumen aturan; baca lebih dulu |
| [docs/](docs/) | **satu-satunya rangkaian aturan** untuk aplikasi; setiap aturan bernomor (`DEV-1`, `UC-9`, `GW-6`, ...) |
| [REVIEW_CHECKLIST.md](REVIEW_CHECKLIST.md) | semua aturan dalam satu daftar, tingkatnya, dan siapa yang memeriksanya (mesin, reviewer, pemilik); juga tes celah untuk disalin |
| [README.md](README.md) | API Skeleto dan **satu-satunya contoh lengkap yang bisa dijalankan** (bagian *Example*) |
| [scripts/install.sh](scripts/install.sh) | memasang Skeleto dan `skeleto-explorer` ke aplikasi |

Kalau isi skill ini berbeda dengan `docs/`, yang berlaku `docs/`.

## Tentukan dulu situasinya

| Situasi | Mulai dari |
| --- | --- |
| Aplikasi baru, atau bagian besar baru | **Mulai dari usulan yang disetujui pemilik** (lihat di bawah), lalu [docs/proses/pengembangan.md](docs/proses/pengembangan.md), dari entity dan use case (DEV-7). **Belum ada kode aplikasi** sampai titik jenuh tercapai (DEV-11). |
| Mengubah aplikasi yang sudah ada | use case yang disentuh perubahan itu; baca aturan sesuai lingkup di tabel berikut |
| Mereview perubahan | [REVIEW_CHECKLIST.md](REVIEW_CHECKLIST.md): cara mereview dan format temuan ada di bagian atasnya |

## Titik mulai: usulan yang disetujui pemilik

Skill ini tidak mewawancarai dari cerita pengguna dan tidak membuat prototipe: tahap itu di luar Skeleto dan ditangani **skill tahap depan** (aturannya di [docs/proses/tahap-depan.md](docs/proses/tahap-depan.md)). Skill ini mulai dari hasilnya, yaitu **usulan yang disetujui pemilik**: kerangka kode untuk entity dan use case yang diperiksa pemilik lewat `skeleto-explorer build`, ditambah berkas area di kode (klasifikasi area beserta alasannya, komentar saja, DEV-5) dan kerangka controller REST per area (`src/controller/<area>.ts`, DEV-17). Dari usulan itu pekerjaan berlanjut menurut [docs/proses/pengembangan.md](docs/proses/pengembangan.md) (dari entity dan use case). Kalau belum ada usulan yang disetujui pemilik, tahap depan dikerjakan lebih dulu; jangan menebak.

## Apa yang dibaca untuk apa

Aturan dibaca **per lingkup**: yang menulis use case membaca aturan use case, ditambah aturan umum di `komponen.md`. Tidak perlu membaca semuanya sekaligus.

| Sedang mengerjakan | Baca |
| --- | --- |
| Tahap sebelum usulan: wawancara, klasifikasi area, draft, prototipe, kerangka controller, titik jenuh, glosarium (untuk memahami asal usulan; dikerjakan skill tahap depan) | [docs/proses/tahap-depan.md](docs/proses/tahap-depan.md) |
| Dari entity dan use case: kerangka, arsip draft, urutan kerja, Core lebih dulu, celah di kode | [docs/proses/pengembangan.md](docs/proses/pengembangan.md) |
| Objek bisnis, aturannya, error bisnis | [docs/konsep/entity.md](docs/konsep/entity.md) |
| Operasi bisnis dan tesnya | [docs/konsep/use-case.md](docs/konsep/use-case.md), [docs/teknis/action.md](docs/teknis/action.md) |
| Database, layanan luar, jam, id baru, perubahan bersamaan | [docs/konsep/gateway.md](docs/konsep/gateway.md), [docs/teknis/action.md](docs/teknis/action.md) |
| HTTP, CLI, job: jalan masuk ke use case; controller REST ditulis sebagai kerangka sejak awal di `src/controller/<area>.ts` di atas paket `skeleto-express`; pembagian kerja frontend dan backend (CTL-2, CTL-7, CTL-8) | [docs/konsep/controller.md](docs/konsep/controller.md) |
| Nama, berkas, letak tes (folder `test/` mencerminkan `src/`), penanda, tes integrasi (berlaku untuk semua komponen) | [docs/teknis/komponen.md](docs/teknis/komponen.md) |
| Transaksi, audit: urusan lintas use case | [docs/teknis/wrapper.md](docs/teknis/wrapper.md) |
| Koneksi, pengaturan, logger | [docs/teknis/config.md](docs/teknis/config.md) |
| Kenapa use case dan gateway adalah jenis bawaan | [docs/teknis/use-case-gateway-bawaan.md](docs/teknis/use-case-gateway-bawaan.md) |
| Celah, stub, jalan pintas, kode usang | [docs/proses/utang-teknis.md](docs/proses/utang-teknis.md) |

## Yang tidak boleh dilupakan

Ringkasan ini hanya pengingat dan penunjuk; aturannya, alasannya, dan contohnya ada di dokumen yang disebut. Yang dijaga mesin (`check`, startup) tidak diulang di sini.

**Proses**

- **Skeleto dimulai dari entity dan use case.** Cerita pengguna, klasifikasi area, dan prototipe ada di luar Skeleto dan hanya dikenai batasan minimal (DEV-16); entity dan use case disimpulkan agent dari kode prototipe dan diputuskan pemilik. Usulan yang disetujui pemilik memuat kerangka entity dan use case, berkas area, dan kerangka controller REST per area yang sudah memanggil use case-nya; tidak ada dokumen kontrak API (DEV-17).
- **Pemilik yang memutuskan.** Agent mengusulkan; klasifikasi area dan istilah baru berlaku setelah pemilik menerimanya, dan keputusannya dicatat di berkas, bukan di percakapan (DEV-4, DEV-5, DEV-9).
- **Urutan kerja:** wawancara dari cerita pengguna (DEV-1, DEV-2), klasifikasi area (DEV-3), draft plaintext (DEV-20), prototipe di luar Skeleto dengan batasan minimal (DEV-16, DEV-17), atau dalam bentuk yang lebih ketat kalau pemilik memutuskan kodenya diteruskan menjadi aplikasi (DEV-25 sampai DEV-31), titik jenuh (DEV-18), kerangka kode berdokumentasi inline (DEV-19, DEV-14), lalu draft diarsipkan (DEV-20), lalu use case dikerjakan menurut urutan DEV-22. **Belum ada kode** sebelum titik jenuh (DEV-11).
- **Core lebih dulu, satu use case setiap kali** (DEV-7, DEV-13). Supporting dan Generic dibangun seluruhnya setelah Core tuntas, menurut urutan DEV-22; satu area satu sesi pada satu waktu, paralel hanya untuk area Supporting dan Generic yang berbeda (DEV-13).
- **Hal bersama antar area** (DEV-32): cari dulu field atau entity yang sudah berarti sama; hanya sesi area asalnya yang mengubahnya, sesi lain menulis `// Recommendation <id>`.
- **Urutan use case** (DEV-22): Core query, Core command, Supporting query, Supporting command, Generic query, Generic command. Query atau command dibaca dari `@Transaction` (modeler menulisnya di kerangka pada use case yang mengubah data). Query menurut area lalu nama; command Core menurut peta keadaan (kelahiran dari `null`, jalur utama `main: true` menurut urutan anggota `@State`, cabang, lalu yang tanpa `transitions`). Skor kompleksitas bukan penentu urutan. Yang belum diputuskan dibuat dummy bertanda `TechDebt`.
- **Bentuk implementasi gateway** (DEV-23): sebelum membangun gateway pertama, cari "Gateway implementation: real database or memory?" di `src/config.ts`; bila belum ada, tulis dulu sebagai `// TechDebt <id>: ...` dan tanyakan kepada pemilik satu pertanyaan, sekali per aplikasi (database sebenarnya atau memori); setelah dijawab, ganti menjadi `// Decision <id> (TechDebt): ... => <jawaban>` (UTG-6), beserta pengecualian per entity bila pemilik menyebutnya. Gateway memori (`src/gateway/memory/<entity snake>.ts`) selalu dibangun untuk tes use case; bila jawabannya database, bangun juga `src/gateway/<teknologi>/<entity snake>.ts` dengan kontrak yang sama dan pasang itu di `main.ts`.
- **Prinsip data** (keputusan pemilik, 2026-12-05; kata-kata lengkapnya di `docs/README.md`, bagian "Prinsip data"): (1) backend tidak wajib berisi data, dan datanya tidak harus berasal dari prototipe; database boleh kosong. (2) Yang diuji adalah logic, bukan data: kalau aplikasi dijalankan, semua aturan yang sudah disepakati harus berjalan dengan benar (tahap Kontrak, Offer yang tidak dijawab sampai batas waktu, uang yang ditahan dan dilepas, siapa boleh melihat apa). (3) Setiap tes menyiapkan data rekayasanya sendiri, hanya untuk membawa sistem ke kondisi tertentu; data itu bukan acuan, hanya alat uji. Alur, aturan, dan cara layar merangkai kalimat tetap diambil dari prototipe, nilainya tidak.
- **Berkas di repo aplikasi**, dengan nama dan letak tetap: berkas area di kode (`src/usecase/<area>/<area>.ts`, hanya komentar: klasifikasi, alasan, keputusan pemilik; DEV-5), `docs/GLOSSARY.md`, `docs/arsip/` (draft). Tidak ada dokumen klasifikasi terpisah.

**Kode** (bentuknya, contohnya, dan contoh lengkap yang bisa dijalankan ada di aturan dan [README.md](README.md))

- **Satu garis lurus:** controller -> use case -> gateway -> config (UC-4, GW-12). Skeleto menolak yang lain saat startup.
- **Penanda JSON.** `@UseCase` menyatakan satu aktor, atau `anyone` (UC-17), dan transisinya (UC-18); `@Gateway` menyatakan sistem luarnya (GW-16) dan jenisnya `read`, `write`, atau `effect` (GW-17); `@Entity` memuat invariant (ENT-10); `@State` memuat fase, waktu, dan `derivedFrom` (ENT-11, ENT-12, ENT-13, ENT-6); `@Ref` menunjuk entity lewat field id (ENT-14). Data penanda kosong atau satu objek JSON dengan kunci yang dikenal (KOM-14); penanda ditulis setelah deskripsi, satu per baris (KOM-9).
- **Judul** tampilan adalah baris pertama JSDoc, penjelasan sesudah satu baris kosong (KOM-13).
- **Tipe nilai bernama:** gabungan literal diberi nama, tidak ditulis di field (ENT-15); dependency selalu alias bernama (KOM-4).
- **Langkah bisnis** di use case ditulis `// Step: <kata-kata>` tepat di atas pernyataannya (UC-20).
- **Satu bentuk action:** setiap `@UseCase` dan `@Gateway` mengembalikan alias dari `ActionHandler<Request, Response>`, bentuk lain dilarang (ACT-4).
- **Kerangka tes transisi sebelum kode (UC-23):** sebelum menulis kode sebuah use case, tulis di `test/usecase/<area>/<use case snake>.test.ts` satu `test.todo` untuk setiap entri `transitions` di `@UseCase`, bernama `<UseCase>: <State> <from> -> <to>` (kelahiran `(none)`, beberapa `from` digabung `|`). Kamu yang menulisnya. Saat use case dibangun, ganti setiap `test.todo` dengan tes `assertTransition` (UC-22).
- **Kontrak murni**: Request dan Response hanya memuat teks, angka, boolean, daftar, objek sederhana, dan nilai bernama; tanggal ditulis teks ISO (UC-21).
- **Jangan mengarang aturan bisnis.** Kondisi yang belum dijawab pemilik menjadi **celah** `// TechDebt <id>: <pertanyaan>` (DEV-10, UTG-1) dan cabangnya menolak dengan `tech_debt` yang membawa id itu (UTG-2). Celah yang dijawab menjadi `// Decision <id> (<asal>): <pertanyaan> => <keputusan>` di tempat yang sama (UTG-6); asumsi dan rekomendasi memakai bentuk di UTG-7; bagian lain merujuknya dengan `(:<id>)` di JSDoc (UTG-9).
- **Kerangka `Planned`:** use case yang belum diisi hanya berisi tepat satu `throw new BusinessError("tech_debt", ...)` tanpa `gap`, dan bertanda `// TechDebt Planned <layer>: <alasan>` (UTG-5).
- **Notifikasi lewat gateway `effect` sejak awal (GW-18):** use case yang kelak memicu notifikasi memanggil gateway `effect` (disarankan satu per entity, `Publish<Entity>Event`) setelah perpindahan keadaannya, dengan implementasi pertama kosong bertanda `// TechDebt Planned Notifications: <apa yang belum dikirim>`. Kerangka yang bertanda `Planned Notifications` dari modeler berarti kamu menulis gateway dan panggilannya saat membangun use case itu, lalu menghapus tanda dari use case dan memasangnya pada implementasi gateway yang masih kosong; use case yang sudah dibangun tidak boleh lagi memuat tanda itu. Beralih ke outbox atau broker kelak tidak mengubah use case.
- **Id 6 karakter dibuat alat, tidak ditulis tangan:** `npx skeleto-explorer id src` (UTG-8; alfabetnya ada di sana).
- **`Decision` hanya untuk jawaban pemilik** (UTG-6): pilihanmu sendiri, juga yang mempersempit apa yang diminta, ditulis `Assumption` atau `Recommendation`, tidak pernah "diputuskan pemilik".
- **Aturan khusus satu aplikasi** (format tampilan, validasi input bersarang, dan sejenisnya) ditulis di `CLAUDE.md` aplikasi itu, bukan di `docs/` Skeleto dan bukan hanya di percakapan (DEV-24).
- **Kutip aturan dengan nomornya** saat menjelaskan keputusan kepada pemilik atau menulis temuan review.

**Tes** (berlaku untuk setiap tes aplikasi)

- Setiap tes menyiapkan keadaannya sendiri dan lulus sendirian, dalam urutan apa pun; tidak ada penyimpanan atau backend bersama. `Skeleto.start` dua kali untuk folder yang sama memberi container yang sama, jadi tes yang menyalakan aplikasi menyalakan container baru lewat tautan simbolik ke folder sumber (KOM-15).
- Waktu dan nilai acak ditetapkan tes, tidak pernah dari jam dinding (UC-14).
- Tes penjaga menjalankan sendiri yang dijaganya, tidak membaca hasil tes lain (KOM-16).
- Setiap cabang baru, juga di controller dan layar, punya tes yang kamu lihat gagal setelah cabangnya dirusak sementara; sebutkan kerusakannya di catatan perubahan (KOM-17).
- Tes pembanding tidak disamakan (diurutkan ulang, dibuang kolomnya) sampai perbedaannya hilang (KOM-18).

## Memasang Skeleto ke aplikasi

Jalankan dari akar repo aplikasi, setelah titik jenuh tercapai (DEV-11):

```sh
sh <folder skill ini>/scripts/install.sh
```

`<folder skill ini>` adalah folder tempat `SKILL.md` ini berada (Claude Code menyebutnya base directory skill saat skill dimuat): `~/.claude/skills/skeleto` bila itu tautan ke `skills/skeleto` di clone repo, atau `skills/skeleto` di dalam folder plugin bila dipasang sebagai plugin. Skrip mencari repo tiga tingkat di atas `scripts/` dengan jalur fisik (`../../..`), jadi ia butuh repo utuh dan tidak bekerja dari salinan skill yang lepas dari repo. Pada plugin, skrip membangun dan menulis `node_modules` dan `dist` di dalam folder plugin yang terpasang; pemasangan ulang atau pembaruan plugin menghapusnya.

Skrip itu membangun Skeleto dan `skeleto-explorer` dari repo tempat skill ini berada, mengemas keduanya ke `vendor/` (`skeleto-<versi>.tgz`, `skeleto-explorer-<versi>.tgz`), memasangnya, lalu memasang `tsx`, `typescript`, dan `@types/node` sebagai devDependency. Aplikasi dijalankan dengan `tsx`, karena Skeleto memindai berkas `.ts` apa adanya (README, bagian *Runtime*). Pakai TypeScript `strict`, ESM, dan `module`/`moduleResolution` `NodeNext`, seperti contoh di README.

Skrip juga menulis `npm test` aplikasi dengan reporter viewer tes langsung (`skeleto-explorer/reporter`) di samping tampilan terminal biasa: tiap `npm test` mencetak satu baris `Live tests: http://127.0.0.1:<port>/`, halaman itu menampilkan kemajuan tes dan berhenti saat tes selesai. `SKELETO_LIVE=0` mematikannya (misalnya di CI). Kode tes tidak diubah.

## Explorer

Perintah `skeleto-explorer` (teks keluarannya berbahasa Inggris secara bawaan):

- `skeleto-explorer id <dir>`: id baru untuk celah, keputusan, asumsi, dan rekomendasi. Jalankan setiap kali butuh id.
- `skeleto-explorer check <dir>`: laporan error dan peringatan dari kode. Jalankan sebelum menyatakan selesai; error diperbaiki, peringatan baru yang ditimbulkan perubahanmu juga diperbaiki (KOM-19), dan peringatan yang memang benar dibiarkan dengan alasan tertulis dan dilaporkan kepada pemilik.
- `skeleto-explorer build <dir> <out>`: halaman viewer statis yang dibaca pemilik; jalankan bila pemilik ingin melihat hasilnya.
- `skeleto-explorer affected <dir> <berkas yang berubah>...`: berkas tes yang terdampak, satu per baris, dihitung dari kode setiap kali. **Selama mengerjakan, jalankan hanya tes itu** (`affected src $(git diff --name-only)`, lalu `tsx --test` atas daftarnya); seluruh suite dan tes integrasi (`main.test.ts`) hanya di gerbang akhir (review atau merge). Berkas yang tidak terjangkau jejak import tes mana pun dan bukan di folder area (misalnya `src/config.ts`), berkas di luar grafik, atau berkas terhapus mencetak semua tes dengan satu baris alasan di stderr; tanpa tes terdampak tidak ada yang dijalankan.
- Tes celah di [REVIEW_CHECKLIST.md](REVIEW_CHECKLIST.md) (bagian *Tes celah*) disalin ke akar proyek sebagai `gaps.test.ts` dan hanya menjalankan `check`. Tes satu berkas kode ditulis di `test/` pada path cermin `src/` (`src/usecase/a/b.ts` dites oleh `test/usecase/a/b.test.ts`), tidak di sebelah kodenya (KOM-8).

## Catatan kerja

Catatan ini cara bekerja, bukan aturan aplikasi; reviewer tidak mengutipnya.

- **Selalu beri pesan pada `assert.ok`**: `assert.ok(found, "the loan is in the list")`. `assert.ok` tanpa pesan yang gagal bisa membuat `tsx --test` berputar dengan CPU 100% tanpa keluaran apa pun, karena ia mencoba menyusun pesan dari teks sumbernya; dengan pesan, kegagalannya langsung tercetak.
- **Hemat CPU**: selama bekerja jalankan hanya tes yang terdampak (`npx skeleto-explorer affected src $(git diff --name-only)`, lalu `tsx --test` atas daftarnya; lihat bagian *Explorer*). Seluruh suite dijalankan sekali, di gerbang akhir sebelum menyerahkan pekerjaan.

## Sebelum menyatakan selesai

- Aplikasi menyala: `Skeleto.start` melaporkan semua kesalahan struktur sekaligus, sebelum berkas aplikasi diimpor. Kesalahan itu diperbaiki, bukan diakali.
- `skeleto-explorer check src` tanpa error dan tanpa peringatan baru (KOM-19), dan tes lulus, termasuk tes integrasi (KOM-11) dan tes celah.
- Setiap celah dan stub yang ditinggalkan punya penanda utang ([docs/proses/utang-teknis.md](docs/proses/utang-teknis.md)).
