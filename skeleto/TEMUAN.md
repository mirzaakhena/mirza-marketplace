# Temuan peninjauan konsep

Catatan hasil mengulik ulang Skeleto terhadap konsep dasarnya (`CLAUDE.md` bagian 1–2). Setiap butir berisi apa yang ditemukan, letaknya, dan kenapa layak dibahas. Butir di sini **belum** keputusan; statusnya diisi setelah dibahas dengan pemilik.

Dimulai: 2026-11-21.

| No | Temuan | Status |
| --- | --- | --- |
| 1 | Ukuran inti di atas patokan | ditunda pemilik (2026-11-22); ingatkan lagi |
| 2 | Dokumen praktik di luar "hanya binding" | ditutup (2026-11-22): bagian dari tujuan |
| 3 | README memuat konsep bisnis | ditutup (2026-11-22): bagian dari tujuan |
| 4 | `Context` dan `newContext()` di API publik | diputuskan: tetap di inti, sebagai metadata; ditulis sebagai ACT-3 |
| 5 | Tujuan sebenarnya tidak tertulis di mana pun | diputuskan: 11 tujuan disetujui; ditulis di `CLAUDE.md` |
| 6 | Pembaca kodenya tetap manusia | dijawab pemilik: review dua lapis |
| 7 | Belum ada jalur resmi untuk optimisasi | diputuskan: optimisasi dipimpin manusia; ditulis di GW-13 dan ENT-7 |
| 8 | Urutan menulis kode di dalam Core tidak tertulis | diputuskan; ditulis sebagai DEV-13 (termasuk syarat kerja paralel) |
| 9 | Jumlah aturan sangat besar dibanding kodenya | dijawab pemilik: aturan dibaca per lingkup dokumen |
| 10 | Pemisahan kode infrastruktur dan kode logika tidak dinyatakan sebagai prinsip | lima poin diterima pemilik |
| 11 | B1: screen adalah petunjuk, bukan larangan | arahan pemilik; ditulis sebagai DEV-2 di `docs/` |
| 12 | `@UseCase` dan `@Gateway` sebagai jenis khusus `@Action` | selesai: diimplementasi lewat tiket 261122101201 (main `bcdb4e0`) |
| 13 | Satu dokumen per komponen, dibuat baru | selesai: `docs/` satu-satunya sumber aturan (`a7b7917`) |
| 14 | Kontrak tak tertulis antara Skeleto dan penjejak scenario-explorer | pemilik ingin diteliti lebih dalam |
| 15 | Celah di praktik transaksi dan locking, dan urusan lintas-use-case lain yang belum diatur | dicatat; dibahas lain waktu |
| 16 | Proses pengembangan ditulis berurutan, padahal penemuan berjalan bersamaan | disetujui; ditulis di `pengembangan.md`; bounded context belum diputuskan |
| 17 | Definisi Core, Supporting, Generic menurut pemilik berbeda dari yang tertulis | diputuskan; ditulis di DEV-3 dan DEV-14 |
| 18 | Aturan dependency use case dan gateway lebih ketat: use case → gateway saja, gateway → config saja | selesai: main `78d4ab8` (tiket 261122113801) |
| 19 | Hasil review independen kode dan aturan (main `78d4ab8`) | selesai: tiga tiket digabung (`299895a`, `cd2e5a3`, `a7b7917`) |
| 20 | Permintaan nukitu: Response disaring menurut pengguna | diputuskan pemilik (2026-11-23): ditunda, tanpa aturan baru; ditulis bersama aturan identitas dan otorisasi (temuan 15) |
| 22 | Klasifikasi command dan query, jenis gateway, dan gambarnya di peta komponen | disetujui pemilik sebagai usulan (2026-12-02); belum ditulis di `docs/` maupun di `check` explorer |

---

## 1. Ukuran inti di atas patokan

- **Fakta:** `src/` sekarang 468 baris (`scanner.ts` 186, `skeleto.ts` 124, `decorator.ts` 58, `type.ts` 51, `dependency.ts` 46, `index.ts` 3). Patokannya sekitar 400.
- **Kenapa dibahas:** patokan ini bukan batas, tetapi alasan untuk bertanya "kenapa ini harus ada di framework?". Kelebihan sekitar 17% layak ditelusuri: bagian mana yang tumbuh dan apakah semuanya memang milik framework.

## 2. Dokumen praktik di luar "hanya binding"

- **Fakta:** selain `README.md` dan `CLAUDE.md`, repo memuat `BEST_PRACTICES.md`, `TECHNICAL_PRACTICES.md`, `DEVELOPMENT_PROCESS.md`, dan `REVIEW_CHECKLIST.md`. README merujuk keempatnya. Isinya mencakup cara menyusun aplikasi (use case per berkas, aturan bisnis di entity), proses pengembangan (Core lebih dulu), serta tes arsitektur dan tes celah untuk disalin.
- **Kenapa dibahas:** prinsip lite menyatakan Skeleto tidak tahu apa pun di luar binding. Dokumen-dokumen ini tidak menambah kode, tetapi menjadikan repo framework sekaligus panduan arsitektur aplikasi dan proses kerja. Perlu diputuskan apakah semuanya memang milik repo ini atau lebih tepat dipindah ke repo atau paket terpisah.

## 3. README memuat konsep bisnis

- **Fakta:** contoh di README (pemindahan stok antargudang) memuat `BusinessError` dengan `kind` `"validation" | "not_found" | "conflict" | "tech_debt"` dan field `gap`.
- **Kenapa dibahas:** contoh yang kaya konsep aplikasi membuat pembaca bisa mengira konsep itu bagian dari Skeleto. Contoh untuk framework yang "hanya binding" mungkin cukup menunjukkan config, wrapper, dan action.

## 4. `Context` dan `newContext()` di API publik

- **Fakta:** `src/type.ts` mendefinisikan `Context` (`data`, `traceId`, `date`) dan `newContext()`, keduanya diekspor `src/index.ts`. `ActionHandler` ditetapkan sebagai `(ctx: Context, request) => Promise<response>`. README memakai keduanya.
- **Kenapa dibahas:** `traceId` dan "satu permintaan" adalah konsep eksekusi permintaan, bukan binding. Skeleto sendiri tidak pernah membuat atau membaca `Context`; ia hanya mewajibkan bentuknya lewat tipe. Ini bertentangan dengan semangat "tidak tahu apa pun tentang request". Di sisi lain, ini bagian API publik (`CLAUDE.md` bagian 5), jadi mengubahnya butuh keputusan pemilik dan merusak kode pemakai.

- **Catatan setelah membaca scenario-explorer (2026-11-21):** `Context.data` ternyata dipakai sebagai saluran antara aplikasi dan alat luar (`ctx.data.gatewayObserver`, `ctx.data.transaction`, `ctx.data.afterCommit`; lihat temuan 14). Jadi `Context` bukan sisa yang tidak sengaja. Pertanyaannya bergeser: apakah konsep ini milik inti, atau milik preset clean architecture (temuan 12).

## 5. Tujuan sebenarnya tidak tertulis di mana pun

- **Fakta:** pemilik menyatakan (2026-11-21) bahwa tujuan Skeleto adalah **konsistensi struktur kode**: karena kode ditulis AI yang tidak deterministik, harus ada satu struktur pegangan standar supaya developer bisa mereview dengan cepat tanpa mempelajari struktur dari awal. Strukturnya tidak harus yang ini; yang penting ada satu standar. Tujuan ini tidak tercantum di `CLAUDE.md` maupun `README.md`. `CLAUDE.md` bagian 1 hanya menjelaskan *apa* yang dikerjakan (binding), bukan *untuk apa*.
- **Kenapa dibahas:** setiap sesi AI membaca `CLAUDE.md` dan mengambil keputusan dari sana. Tanpa tujuan tertulis, AI menilai setiap perubahan dengan ukuran "apakah ini binding?", bukan "apakah ini membuat struktur lebih seragam dan mudah direview?". Kemungkinan inilah sumber arah pengembangan yang terasa melenceng.
- **Daftar tujuan (disusun bersama pemilik, 2026-11-21, belum final):**
  1. Merangkai kode secara otomatis (binding dengan dependency injection).
  2. Menjaga kode mudah dibaca lewat struktur yang konsisten dan konsep yang teruji (clean architecture).
  3. Memandu proses dan tahapan pengembangan.
  4. Menunjukkan bagian mana yang layak didahulukan (Core lebih dulu).
  5. Menjadi pagar otomatis bagi kode buatan AI: pelanggaran struktur ditolak mesin saat startup, bukan bergantung pada ketelitian reviewer.
  6. Mempercepat review: setiap berkas punya peran yang jelas, jadi reviewer tahu harus mencari apa dan di mana.
  7. Memisahkan logika dari infrastruktur, supaya aturan bisnis bisa dites tanpa database atau jaringan, dan infrastruktur bisa diganti tanpa menyentuh logika.
  8. Menjadikan pekerjaan yang belum selesai terlihat: celah, stub, dan utang ditandai dan bisa dihitung.
  9. Menyimpan keputusan dan bahasa bisnis di repo (`AREAS.md`, `GLOSSARY.md`, `CORE.md`), bukan di percakapan.
  10. Memungkinkan frontend dan backend dikerjakan bersamaan lewat kontrak use case.
  11. Membuat aplikasi bisa dibaca dan diamati alat lain (container, metadata, observer).
- **Akibat bagi temuan 2 dan 3:** dengan tujuan ini, dokumen praktik dan contoh README bisa jadi bukan penyimpangan, melainkan bagian terpenting, karena merekalah yang mendefinisikan struktur standarnya. Yang perlu diputuskan bukan "buang atau tidak", tetapi di mana batasnya: aturan mana yang dijaga **mesin** (kode Skeleto, gagal saat startup) dan mana yang hanya **tulisan** (dokumen, dijaga reviewer).

## 6. Pembaca kodenya tetap manusia

- **Fakta:** pemilik menyatakan (2026-11-21) bahwa Skeleto lahir dari clean architecture untuk menyeragamkan kode tim. Struktur itu terlalu rumit bagi pemula, tetapi sekarang penulisnya AI, sehingga biaya belajar dianggap hilang.
- **Kenapa dibahas:** biaya belajar penulis memang hilang, tetapi **reviewer tetap manusia**. Clean architecture menghasilkan lebih banyak berkas dan lapisan per fitur, dan setiap berkas tambahan harus dibaca reviewer. Biayanya berpindah dari *menulis* ke *membaca*. Struktur standar ini perlu dinilai juga dari sisi reviewer: berapa banyak yang harus dibaca untuk satu fitur, dan apakah polanya bisa dikenali sekilas.

## 7. Belum ada jalur resmi untuk optimisasi

- **Fakta:** pemilik menghindari premature optimization: yang penting logikanya benar, optimisasi belakangan, misalnya satu gateway dengan satu query gabungan menggantikan bolak-balik use case dan gateway. Dokumen praktik tidak memuat kata "optimization" atau "performance" sama sekali. Satu aturan malah secara tegas menutup satu jenis optimisasi: `BEST_PRACTICES.md` B37 menyatakan query yang menyaring status turunan "does not add a status column to answer the query faster".
- **Kenapa dibahas:** menunda optimisasi itu tepat. Masalahnya, saat optimisasi akhirnya dibutuhkan, tidak ada aturan tentang **bentuk** kode yang dioptimasi. AI akan mengarang bentuknya sendiri, dan setiap optimisasi menjadi pengecualian yang berbeda. Akibatnya konsistensi, yaitu tujuan utamanya (temuan 5), justru rusak di bagian yang paling perlu direview dengan teliti. Perlu ada aturan seperti "optimisasi dilakukan di dalam gateway, kontrak tetap sama, dan diberi tanda X", supaya kode yang sudah dioptimasi pun tetap berpola.

## 8. Urutan menulis kode di dalam Core tidak tertulis

- **Fakta:** `DEVELOPMENT_PROCESS.md` mengatur urutan proses dengan rinci (P1–P14: wawancara, `AREAS.md`, `GLOSSARY.md`, `CORE.md`, scenario map, lalu kode). Untuk kodenya sendiri, P8 hanya menulis "its entities, its use cases and their tests". Urutan yang lebih rinci (entity → kontrak gateway → use case + tes dengan fake → dummy gateway → wrapper dan config → start dan tes integrasi) hanya bisa **disimpulkan** dari aturan B dan T yang tersebar, tidak tertulis sebagai urutan.
- **Kenapa dibahas:** tujuan utamanya konsistensi (temuan 5). Kalau urutan menulis kode tidak tertulis, dua sesi AI bisa memulai dari ujung yang berbeda, misalnya satu dari gateway dan satu dari use case. Hasil akhirnya mungkin sama bentuknya, tetapi riwayat perubahan dan potongan yang direview akan berbeda.

- **Usulan urutan (dibahas 2026-11-21, belum diputuskan):** rancang dari atas, bangun dari bawah, satu use case setiap kali:
  1. tulis **kontrak use case** (Request, Response, kontrak gateway yang dibutuhkan) dan sketsa alurnya, dari scenario map;
  2. tulis **fungsi entity** yang dibutuhkan alur itu, beserta tesnya;
  3. tulis **`impl` use case** beserta tesnya dengan fake.

  Alasannya: use case menunjukkan aturan entity mana yang benar-benar dibutuhkan, sehingga tidak ada fungsi entity yang dibuat "untuk jaga-jaga". Entity tetap ditulis sebelum `impl` use case karena use case memanggilnya. Ini sedikit berbeda dari P8 ("its entities, its use cases and their tests"), yang terbaca seperti semua entity lebih dulu.

## 9. Jumlah aturan sangat besar dibanding kodenya

- **Fakta:** ada 78 aturan bernomor (B 37, T 27, P 14) dalam sekitar 1.150 baris dokumen praktik, ditambah `REVIEW_CHECKLIST.md` (255 baris). Kode framework-nya 468 baris. `DEVELOPMENT_PROCESS.md` mewajibkan enam artefak dokumen di repo aplikasi (`AREAS.md`, `GLOSSARY.md`, `CORE.md`, `docs/scenarios/*.json`, penanda utang T25, tes celah T27) sebelum dan selama menulis kode.
- **Kenapa dibahas:** bagi AI, jumlah ini bukan masalah. Bagi reviewer manusia (temuan 6), 78 aturan terlalu banyak untuk diingat saat mereview. Kalau reviewer tidak bisa memegang standarnya di kepala, review cepat (tujuan temuan 5) tidak tercapai. Perlu dipilah: aturan mana yang inti (sedikit, dihafal reviewer), mana yang bisa dijaga mesin (tes arsitektur, Skeleto), dan mana yang cukup menjadi rujukan.

## 10. Pemisahan kode infrastruktur dan kode logika tidak dinyatakan sebagai prinsip

- **Pernyataan pemilik (2026-11-21):** kode infrastruktur (I/O, database, file, HTTP) hidup di gateway; kode logika (algoritma, perhitungan, keputusan) hidup di use case dan entity; use case adalah orkestrator entity dan gateway.
- **Fakta:** isinya tersebar di beberapa aturan (B7 use case hanya mengatur alur, B21 semua yang di luar proses lewat gateway, B22 nilai tak terduga lewat gateway, B15 gateway baca tanpa aturan bisnis, B17 entity tidak mengimpor apa pun di luar entity). Kata "infrastructure" hanya muncul sekali (B36), dan kata "logic" tidak muncul. Tidak ada satu kalimat prinsip yang menjadi induk aturan-aturan itu.
- **Yang belum tercakup atau berbeda dari pernyataan pemilik:**
  1. **Logika di use case.** Dokumen (B7) lebih ketat: aturan bisnis hanya di entity, dan use case "decides nothing". Perlu dibedakan **aturan bisnis** (entity) dari **keputusan alur** (use case: urutan langkah, cabang menurut hasil entity atau gateway).
  2. **Nilai tak terduga** (jam, id baru, angka acak) bukan I/O, tetapi tetap harus lewat gateway (B22). Batasnya lebih tepat disebut "tidak deterministik", bukan "I/O".
  3. **HTTP masuk bukan gateway.** Gateway adalah jalan *keluar* (memanggil sesuatu). Server HTTP, job, dan CLI adalah *caller* (B27): membuat context, memeriksa bentuk input (B24), menerjemahkan error (B26), dan memanggil use case.
  4. **Gateway boleh berlogika teknis.** Contohnya pemetaan data, query, penguncian (B29), dan optimisasi (temuan 7). Yang dilarang hanya aturan bisnis.
  5. **Wrapper dan config tidak disebut.** Infrastruktur lintas-action (transaksi, logging) hidup di wrapper, dan sumber daya (koneksi, pengaturan) hidup di config.
- **Tanggapan pemilik (2026-11-21):** kelima poin diterima. Rumusan prinsip yang pertama diusulkan mencampur konsep (gateway, use case, entity) dengan mekanisme Skeleto (action, wrapper, config). Rumusan dua lapis:
  - **Lapis konsep (arsitektur):** *caller* adalah pintu masuk; *use case* mengatur alur; *entity* memegang aturan bisnis; *gateway* menjangkau dunia luar dan semua yang tidak deterministik. Urusan lintas-use-case (transaksi, logging) dan sumber daya (koneksi, pengaturan) adalah infrastruktur di luar keempatnya.
  - **Lapis mekanisme (Skeleto):** use case dan gateway ditulis sebagai `@Action`; urusan lintas-use-case sebagai `@Wrapper`; sumber daya sebagai `@Config`; entity dan caller bukan komponen.

## 11. B1: screen adalah petunjuk, bukan larangan

- **Pernyataan pemilik (2026-11-21):** isi B1 benar, tetapi manusia hampir selalu menjelaskan kebutuhannya lewat screen ("saya ingin yang seperti ini"). Banyak orang awam juga berpikir "kalau screennya selesai, aplikasinya selesai". Screen hanya memberi petunjuk.
- **Fakta:** B1 berbunyi "Start from the list of use cases, not from the list of screens" (Optional). Penjelasan gunung es di bagian "Built from use cases" sudah ada, tetapi ditujukan kepada agent dan pembaca teknis.
- **Usulan:** B1 dirumuskan sebagai **petunjuk kerja**: terima screen sebagai bahan, gali use case dari setiap screen (apa yang diputuskan, apa yang bisa gagal, siapa lagi yang memanggil), lalu tunjukkan kepada pemilik bahwa screen hanya puncak gunung es. Perlu juga penjelasan untuk orang awam (bukan untuk agent) bahwa screen yang selesai belum berarti aplikasi selesai.

## 12. `@UseCase` dan `@Gateway` sebagai jenis khusus `@Action`

- **Usulan pemilik (2026-11-21):** `@UseCase` dan `@Gateway` menjadi jenis khusus `@Action`, sehingga tidak perlu menulis `@Action` bersama `@UseCase` atau `@Gateway` (B5). `@Action` tetap ada untuk yang tidak memakai konsep use case dan gateway.
- **Fakta:** sekarang Skeleto hanya mengenal tiga penanda utama, `ALLOWED_DEPENDENCIES` di `src/skeleto.ts` berisi tiga jenis itu, dan `BEST_PRACTICES.md` menyatakan Skeleto tidak tahu apa pun tentang use case dan gateway. B8 (use case tidak bergantung pada use case) dan B18 hanya dijaga dokumen dan tes arsitektur salinan.
- **Tanggapan:** idenya bagus, karena aturan yang sekarang hanya tertulis bisa dijaga mesin: use case tidak boleh bergantung pada use case (B8), gateway tidak boleh bergantung pada use case, dan setiap action harus salah satu dari dua (B5). Ada dua cara:
  1. **Ditanam di Skeleto** (`@UseCase` dan `@Gateway` menjadi penanda utama bawaan). Paling sederhana dipakai, tetapi memasukkan konsep clean architecture ke inti dan melanggar prinsip "tidak tahu use case" yang tertulis.
  2. **Didefinisikan aplikasi lewat opsi**, misalnya `kinds: { UseCase: { is: "Action", dependsOn: ["Config", "Gateway"] }, Gateway: { is: "Action", dependsOn: ["Config", "Gateway"] } }`. Inti tetap netral, aturan dependency bisa dipilih aplikasi, dan konsep clean architecture menjadi preset yang ditulis di dokumen. Biayanya, inti bertambah besar dan API publik berubah.
- **Fakta tambahan (diperiksa 2026-11-21):** di `src/` tidak ada satu baris pun yang menyebut `UseCase` atau `Gateway`. Bagi Skeleto keduanya hanya penanda tambahan biasa di `additionalDecorators`. Semua "logika" untuk keduanya ada di sisi aplikasi, sebagai kode yang **disalin** oleh setiap aplikasi:
  - `REVIEW_CHECKLIST.md`, bagian "The architecture test": tes yang menyalakan Skeleto lalu memeriksa container untuk B5 (tepat satu dari `@UseCase`/`@Gateway`), B8 (use case tidak bergantung pada use case), dan gateway yang tidak boleh bergantung pada use case. Tes ini hanya berjalan saat tes dijalankan.
  - `REVIEW_CHECKLIST.md`: `implUseCaseWrapper` (Optional), sebuah wrapper yang menghentikan startup kalau B8 dilanggar. Ini memakai wrapper sebagai alat validasi. Akibatnya pelanggaran baru ketahuan **setelah** berkas aplikasi diimpor dan config dibuat, bertentangan dengan semangat "gagal sebelum impor". Cara ini juga bergantung pada urutan pembuatan internal Skeleto.
  - README: `implGatewayWrapper` membaca penanda `@Gateway` untuk observer.
  - `test/readme.test.ts` menguji semua salinan di atas.
- **Akibat:** aturan inti clean architecture dijaga oleh kode salinan yang bisa lupa disalin, diubah, atau tertinggal versinya. Ini memperkuat alasan usulan pemilik: kalau Skeleto mengenal jenisnya (cara 1 atau 2), ketiga pemeriksaan itu berpindah ke inti dan dilaporkan sebelum impor bersama kesalahan lain.
- **Arah pemilik (2026-11-21):** `@UseCase` dan `@Gateway` diperkenalkan langsung di Skeleto sebagai **paket bawaan tambahan**. Ini jalan tengah antara cara 1 dan 2: inti tetap netral dengan mekanisme umum (cara 2), dan Skeleto ikut mengirim satu preset siap pakai untuk clean architecture, misalnya `import { cleanArchitecture } from "skeleto/clean"` lalu `Skeleto.start("src", { ...cleanArchitecture })`. Yang perlu diputuskan nanti:
  - preset ini **opt-in** (harus dipasang) atau aktif bawaan. Usulan: opt-in, supaya `@Action` polos tetap berjalan untuk yang tidak memakai konsep ini;
  - isi preset: hanya jenis dan aturan dependency-nya (B5, B8, gateway tidak bergantung pada use case), atau juga wrapper siap pakai (transaksi, observer gateway);
  - bentuknya: subpath export di paket yang sama (`skeleto/clean`) atau paket npm terpisah. Subpath tetap memenuhi aturan "satu dependency runtime".
- **Dampak yang perlu diperiksa:** `mainDecorator.name` akan berisi `UseCase` atau `Gateway`, bukan `Action`, sehingga wrapper dan alat luar yang membaca nama itu ikut berubah. `CLAUDE.md` bagian 4.4 dan 4.6, README, B5, dan tes arsitektur di `REVIEW_CHECKLIST.md` perlu disesuaikan.

## 13. Satu dokumen per komponen, dibuat baru

- **Pernyataan pemilik (2026-11-21):** `BEST_PRACTICES.md` mencampur banyak konsep, Mandatory dan Optional, serta semua komponen dalam satu dokumen. Lebih baik satu berkas per komponen (misalnya gateway), yang membahas definisi, alasan keberadaannya, struktur, konvensi nama komponen, nama berkas, yang boleh dan tidak boleh, dan hubungannya dengan komponen lain.
- **Fakta:** nomor aturan (`B5`, `T25`, `P13`, ...) dirujuk di `DEVELOPMENT_PROCESS.md`, `TECHNICAL_PRACTICES.md`, `REVIEW_CHECKLIST.md`, `test/readme.test.ts`, dan banyak tiket `.kerjaan2/`. Karena itu pemilik memilih membuat dokumen baru daripada mengubah yang ada.
- **Catatan:** saat dokumen baru dibuat, perlu diputuskan nasib dokumen lama (dibekukan, diberi tanda usang, atau dipetakan nomor lama ke bagian baru). Kalau tidak, akan ada dua sumber aturan, dan AI bisa memakai yang mana saja. Itu bertentangan dengan tujuan konsistensi.
- **Status:** ditunda atas keputusan pemilik; dicatat dulu.
- **Pembaruan (2026-11-21):** atas permintaan pemilik, rancangan pengganti dibuat di `docs/` (bahasa Indonesia; konsep, teknis, proses; dengan tabel pemetaan nomor lama ke baru di `docs/README.md`). Dokumen lama tidak diubah dan masih berlaku sampai pemilik memutuskan. Rencana preset ditulis sebagai konsep dan ditandai "belum terealisasi"; temuan yang belum diputuskan ditandai "usulan". Contoh kode di `docs/` belum diperiksa tes seperti contoh di dokumen lama.
- **Catatan untuk temuan 9:** jumlah aturan bernomor naik dari 78 menjadi 87. Sebagian besar karena satu aturan lama dipecah ke dua dokumen (misalnya B5 menjadi UC-1, GW-1, ACT-1), dan sebagian karena aturan yang sebelumnya hanya ada di tes (GW-12) atau aturan usulan baru (WRP-5, DEV-13). Per dokumen, reviewer hanya perlu memegang 2 sampai 15 aturan.

## 14. Kontrak tak tertulis antara Skeleto dan penjejak scenario-explorer

- **Fakta:** repo `~/Workspace/scenario-explorer` berisi dua bagian:
  - **Engine peta skenario** (`engine/`, `schema/`, `bin/`, skill `scenario-explorer`). Peta interaktif satu proses bisnis: state, pilihan per aktor, waktu, dan celah (`pos`, `cabang`, `celah`, `ditunda`). Tanpa dependency dan tidak tahu Skeleto. Inilah alat untuk P10 (`docs/scenarios/<proses>.json`, array `gaps`).
  - **Penjejak use case** (`tracer/`, sekitar 1.800 baris TypeScript). Menjalankan use case sungguhan dari container Skeleto, menggambar diagram urutan (input, panggilan gateway, begin/commit/rollback, efek setelah commit, output atau error), merekam dan memutar ulang jawaban gateway, dan menjalankan pilihan peta yang bertautan ke use case untuk menghitung cakupan (dekat dengan definisi "selesai" P12). Ia memakai Skeleto (`vendor/skeleto-0.1.0.tgz`, peer `>=0.1.0`) dan ts-morph.
- **Hubungannya:** peta menunjukkan apa yang *seharusnya* terjadi; penjejak menunjukkan apa yang *benar-benar* terjadi di kode Skeleto. Bersama Skeleto, keduanya membentuk rangkaian: rancang proses (peta) → tulis kode (Skeleto) → buktikan kode sesuai peta (penjejak).
- **Masalah:** `TECHNICAL_PRACTICES.md`, bagian "What a tool outside the application may rely on", menjamin hanya container, metadata, nama komponen, penanda `@UseCase`/`@Gateway`, dan `ctx.data.gatewayObserver`, lalu menyatakan "A tool takes nothing else from the application". Penjejak ternyata bergantung pada lebih banyak hal:
  - `ctx.data.transaction` (dengan `commit()`/`rollback()`) dan `ctx.data.afterCommit` dari wrapper transaksi;
  - bentuk `BusinessError` (`name`, `kind`, `gap`) dan jenisnya;
  - pola teks penanda utang T25 di kode;
  - alias tipe `type X = ActionHandler<Input, Output>`, yang dibaca isinya dengan ts-morph;
  - wrapper pengamat T26 yang disalin aplikasi.
- **Kenapa dibahas:** kontrak ini tersebar di tiga tempat (dokumen Skeleto, README penjejak, kode salinan aplikasi), dan sebagian tidak tertulis di sisi Skeleto. Perubahan kecil di dokumen Skeleto, misalnya nama field di context, bisa merusak penjejak tanpa ada tes yang gagal di repo Skeleto. Ini juga menjelaskan asal temuan 3 dan 4: `BusinessError`, `kind`/`gap`, dan `Context` ada karena dibutuhkan rangkaian alat ini. Kalau preset clean architecture jadi dibuat (temuan 12), kontrak ini sebaiknya dimiliki preset itu: satu tempat, tertulis, dan dites.

## 15. Celah di praktik transaksi dan locking, dan urusan lintas-use-case lain yang belum diatur

- **Fakta:** inti Skeleto tidak menangani transaksi maupun locking sama sekali (tidak ada kode tentang keduanya di `src/`). Transaksi ditangani wrapper contoh (WRP-2 sampai WRP-4, dulu T12–T15). Locking adalah tanggung jawab gateway (GW-6 sampai GW-8 dan GW-13, dulu B28–B32). Contoh README memakai kunci di memori yang tidak re-entrant, diambil terurut menurut id, yang di database setara `SELECT ... FOR UPDATE`.
- **Yang belum diatur di praktik transaksi dan locking:**
  1. **Percobaan ulang setelah `conflict` atau deadlock.** Dulu B29 hanya menyebut "its caller may retry from the start". Tidak ditetapkan siapa yang mengulang (controller atau wrapper), berapa kali, dan untuk use case apa saja.
  2. **Batas waktu kunci dan transaksi.** Kunci yang menunggu tanpa batas membuat permintaan menggantung. Hanya config asinkron saat startup yang diatur batas waktunya (CFG-1).
  3. **Pilihan antara kunci pesimis dan versi (optimis).** Keduanya disebut sebagai contoh, tetapi tidak ada panduan kapan memakai yang mana.
  4. **Tingkat isolasi transaksi** tidak disebut.
  5. **Panggilan lambat di dalam transaksi.** Efek luar sudah diatur (setelah commit atau outbox), tetapi membaca layanan luar yang lambat sambil memegang kunci belum diatur.
  6. **Lebih dari satu proses.** Kunci di memori hanya berlaku di satu proses. Dokumen tidak menyatakan bahwa kunci harus milik penyimpanan bersama ketika aplikasi berjalan di beberapa instance.
- **Urusan lain yang belum diatur sama sekali:**
  1. **Identitas dan otorisasi.** **Catatan (2026-11-23):** permintaan nukitu agar Response disaring menurut pengguna (temuan 20) ditunda ke aturan ini; tulis keduanya bersama. Tidak ada aturan di mana "siapa pengguna ini" disimpan dan siapa yang memeriksa haknya. UC-11 melarang use case membaca context, jadi identitas harus datang lewat Request atau gateway, tetapi itu tidak tertulis. Aturan hak ("hanya pemilik gudang boleh memindahkan stok") adalah aturan bisnis, jadi seharusnya di entity.
  2. **Idempotensi permintaan masuk.** GW-11 hanya mengatur penerima pesan outbox. Permintaan ganda dari controller (tombol ditekan dua kali, retry HTTP) belum diatur.
  3. **Batas waktu dan percobaan ulang panggilan keluar** (HTTP ke pihak ketiga) di gateway.
  4. **Error program** (bukan `BusinessError`): bagaimana controller menjawab dan mencatatnya.
  5. **Siklus hidup sumber daya.** Skeleto tidak punya mekanisme shutdown, sehingga config yang membuka koneksi tidak pernah ditutup secara teratur. README hanya memperingatkan kebocoran saat startup diulang.
  6. **Proses bisnis yang melewati beberapa use case** (saga, kompensasi ketika langkah berikutnya gagal). UC-4 melarang use case memanggil use case, tetapi tidak ada panduan pengganti.
  7. **Observabilitas.** Audit dan pengamat gateway ada sebagai contoh, tetapi logging, trace id (field `traceId` di context), dan metrik belum punya aturan.
  8. **Cache dan invalidasinya.** Disebut sebagai efek setelah commit, tetapi cara membaca dari cache tidak diatur.
  9. **Event-driven (dibahas 2026-11-22).** Yang sudah ada: menerbitkan event adalah efek lewat gateway, setelah commit atau lewat outbox (GW-9, GW-10), dan penerima tahan duplikat (GW-11). Yang belum diatur: nama gateway penerbit dan isi event (usulan: dinamai menurut fakta bisnis, misalnya `PublishStockTransferred`, bukan menurut pendengarnya seperti `NotifyEmailService`); bahwa konsumen event di dalam aplikasi yang sama adalah **controller** yang memanggil use case; dan larangan bus event di dalam proses yang membuat gateway memanggil use case lain secara langsung, karena itu menyembunyikan pelanggaran UC-4 dan GW-12.
- **Kenapa dibahas:** setiap hal yang tidak diatur akan dikarang AI dengan bentuk yang berbeda-beda, dan itu bertentangan dengan tujuan konsistensi (temuan 5). Tidak semuanya harus diatur sekarang. Usulan prioritas: identitas dan otorisasi, idempotensi permintaan masuk, percobaan ulang setelah `conflict`, dan error program, karena keempatnya muncul di hampir setiap aplikasi.

## 16. Proses pengembangan ditulis berurutan, padahal penemuan berjalan bersamaan

- **Pernyataan pemilik (2026-11-22):** cerita pengguna biasanya berupa aktivitas yang melibatkan entitas ("aplikasi yang bisa begini dan begitu, kalau dia begini maka kita begitu"). Karena itu use case dan entity bisa diidentifikasi bersamaan sejak awal. Lalu prioritas disusun (Core, Supporting, Generic), alur ditentukan (boleh dengan mockup aplikasi yang hanya untuk mempelajari alur), dan semua itu dilakukan bersamaan.
- **Fakta:** `docs/proses/pengembangan.md` (dan `DEVELOPMENT_PROCESS.md` lama) menulis lima tahap berurutan, dan DEV-11 melarang kode sebelum DEV-1 sampai DEV-10 selesai. Mockup tidak disebut sama sekali.
- **Tanggapan:**
  1. **Bedakan menemukan, memutuskan, dan menulis kode.** *Menemukan* (calon entity dari kata benda, calon use case dari kata kerja, calon alur, calon celah) memang berjalan bersamaan dan berulang. *Memutuskan* tetap punya gerbang: klasifikasi diputuskan pemilik sebelum perancangan mendalam, dan istilah disepakati sebelum dipakai sebagai nama di kode. *Menulis kode* mengikuti DEV-13.
  2. **Klasifikasi tetap per area, bukan per use case** (DEV-3). Use case dalam satu area saling bergantung. Prioritas *di dalam* area Core bisa diurutkan menurut alur: jalur utama lebih dulu, lalu cabang.
  3. **Mockup cocok dengan DEV-2** (screen sebagai petunjuk), dengan dua syarat: ditandai sebagai alat belajar yang akan dibuang, dan setiap screen-nya digali menjadi use case. Risikonya adalah pemilik mengira "screen sudah ada, berarti aplikasi hampir selesai". Peta skenario adalah "mockup alur" tanpa screen; keduanya saling melengkapi: mockup untuk *bentuk interaksi*, peta untuk *state, waktu, dan celah*.
  4. **Usulan perubahan dokumen:** tahap 1–4 ditulis sebagai satu **putaran penemuan** yang diulang (wawancara → kandidat glosarium, entity, use case → mockup/peta → pertanyaan baru → wawancara), dengan dua **gerbang keputusan** yang tetap berurutan: klasifikasi area (DEV-4) dan kesepakatan istilah (DEV-6).
- **Catatan istilah:** glosarium adalah bentuk tertulis dari **ubiquitous language** DDD. Area bisnis dan kelas Core/Supporting/Generic sesuai dengan **subdomain** DDD (core, supporting, generic subdomain). Dokumen belum menyebut **bounded context**: dalam DDD, ubiquitous language berlaku di dalam satu bounded context, dan kata yang sama boleh berarti berbeda di context lain. Aturan DEV-6 "satu kata untuk satu hal" sekarang berlaku untuk seluruh aplikasi.

## 17. Definisi Core, Supporting, Generic menurut pemilik berbeda dari yang tertulis

- **Yang tertulis** (DEV-3, dulu P2, mengikuti subdomain DDD), diukur dari **pentingnya bagi bisnis**:
  - Core: kalau salah, bisnis kehilangan alasan keberadaannya; pembeda bisnis.
  - Supporting: khas bisnis ini dan dibutuhkan, tetapi bukan pembeda.
  - Generic: dimiliki hampir setiap aplikasi (login, notifikasi, unggah berkas, pembayaran).
- **Menurut pemilik (2026-11-22)**, diukur dari **kapan harus ada**:
  - Core: tujuan utama aplikasi dibuat; kalau tujuan itu belum tercapai, Core belum selesai. Contoh: alur aplikasi, state utama, peran pengguna yang terlibat, skenario positif lebih dulu lalu beberapa contoh skenario negatif, sehingga aplikasi punya kerangka dasar.
  - Supporting: sebenarnya bagian dari Core, tetapi bisa ditunda atau diganti data dummy sampai Core selesai. Contoh: algoritma perhitungan biaya, geolokasi yang menentukan alur.
  - Generic: tidak perlu disebut bahwa ia harus ada, karena sudah umum dan selayaknya ada. Contoh: registrasi, login, query yang optimal, hal-hal keamanan.
- **Pemilik juga menegaskan:** satu area adalah satu set use case yang saling bergantung (satu use case mengubah state yang menentukan use case lain bisa bergerak), dan semuanya Core.
- **Perbedaan yang perlu diputuskan:**
  1. **Supporting.** Di DDD, supporting adalah subdomain tersendiri. Menurut pemilik, supporting adalah *bagian dari Core yang bisa ditunda*. Ini lebih dekat ke tiga cara di DEV-8 (stub, disederhanakan) daripada ke klasifikasi area. Contohnya, "algoritma perhitungan biaya" di DDD sering justru Core, karena harga bisa jadi pembeda.
  2. **Satuan klasifikasi.** Kalau Supporting adalah bagian dari Core, yang diklasifikasi bukan lagi hanya area, tetapi juga kemampuan di dalam area. Ini perlu dirumuskan supaya tidak bertentangan dengan "yang diklasifikasi adalah area" (DEV-3) yang baru disetujui pemilik.
  3. **Generic mencampur area dan kualitas.** Registrasi dan login adalah area. "Query yang optimal" dan "keamanan" adalah kualitas atau urusan lintas-use-case, bukan area. Keduanya punya tempat lain: optimisasi di jalur gateway (GW-13), keamanan di aturan identitas dan otorisasi (temuan 15).
  4. **Definisi selesai.** Menurut pemilik, kerangka Core cukup dengan skenario positif dan contoh skenario negatif. DEV-14 lebih ketat: setiap cabang peta punya tes dan setiap celah punya penanda atau keputusan.
- **Keputusan pemilik (2026-11-22): usulan di bawah diterima.** `docs/proses/pengembangan.md` (DEV-3, DEV-14) belum diubah.
- **Usulan:** pakai definisi pemilik sebagai dasar karena lebih praktis untuk menentukan urutan kerja, dengan rumusan:
  - **Core**: area yang mewujudkan tujuan utama aplikasi. Selesai ketika tujuan itu tercapai.
  - **Supporting**: kemampuan yang dibutuhkan Core, tetapi versi aslinya bisa menunggu. Selama menunggu, ia berupa stub, dummy, atau versi sederhana (DEV-8), dan dicatat sebagai utang Planned.
  - **Generic**: kemampuan yang dianggap sudah ada dan tidak perlu diputuskan bersama pemilik. Biasanya diambil dari pustaka atau layanan luar ("dianggap sudah ada" di DEV-8).
  - Kualitas (optimisasi, keamanan) dikeluarkan dari klasifikasi dan diatur di tempatnya sendiri.
  - "Selesai" dua tingkat: **kerangka Core** (jalur utama dan contoh skenario negatif berjalan) dan **Core selesai** (DEV-14).

---

## Jawaban pemilik, 2026-11-22

- **#1:** diabaikan dulu; optimasi ukuran kode nanti. Pemilik minta diingatkan lagi.
- **#2, #3:** ditutup. Dokumen praktik dan contoh bisnis di README adalah bagian dari tujuan (#5), bukan penyimpangan.
- **#4:** `Context` tetap di inti. Context adalah **metadata** yang boleh dipakai infrastruktur, bukan bagian proses bisnis: data bisnis tidak boleh dititipkan di context. Sebelumnya hanya tertulis sebagian (B23/UC-11: "carries what the technical level needs, not business input"; use case tidak membacanya); larangan menitipkan data bisnis belum tertulis tegas.
- **#5:** 11 tujuan disetujui. `CLAUDE.md` diperbarui.
- **#6:** review dua lapis: (1) **kepatuhan konsep**, bisa ditangani mesin dan LLM; (2) **logika dan requirement**, sebagian oleh LLM dan sebagian oleh reviewer manusia. Ini menjawab temuan 6: struktur dibuat semekanis mungkin supaya waktu manusia hanya untuk lapis kedua.
- **#7:** optimisasi tidak boleh diserahkan langsung ke AI. Prosesnya melibatkan manusia, perkaranya besar, dan tidak punya pola khusus. Usulan "jalur resmi optimisasi" (GW-13) diganti: AI boleh menunjukkan kandidat, tetapi tidak mengoptimasi tanpa keputusan pemilik.
- **#8:** urutan awal adalah mengidentifikasi Core. Di dalam satu area, kerja berputar: use case → entity → dummy gateway, lalu use case berikutnya di area yang sama. Satu area idealnya dikerjakan **satu sesi AI**, karena dua sesi bisa memutuskan hal berbeda dan menimbulkan konflik yang tidak perlu.
- **#9:** aturan dibaca per lingkup: reviewer yang membaca use case menerapkan aturan use case saja. Inilah alasan `docs/` dipecah per komponen.
- **#12:** pemilik condong menjadikan `@UseCase` dan `@Gateway` bagian inti framework, bukan preset. Belum final.
- **#13:** pemilik minta dicek apakah `docs/` sudah mencakup seluruh isi tiga dokumen lama.
- **#14:** pemilik ingin meneliti lebih dalam apa yang dibutuhkan penjejak. Skeleto sebagai *penyedia informasi*: hal yang hanya untuk penjejak tidak dibuat di Skeleto, tetapi yang bermanfaat umum boleh diformalkan.
- **#15:** tetap dicatat, dibahas lain waktu.
- **#16:** disetujui.
- **WRP-5:** pemilik ingin membuang `ordinal` dan memakai urutan penulisan sebagai urutan resmi lapisan wrapper. Belum diputuskan.
- **Lingkup:** pemilik melihat Skeleto menangani **low level design** (struktur di dalam satu aplikasi), bukan high level design.

## Hasil pemeriksaan cakupan `docs/` (#13), 2026-11-22

Semua aturan bernomor sudah ada di `docs/`. Yang hilang terutama penjelasan "kenapa" dan contoh kerja:

- **Bagian tanpa nomor:** paragraf "gunung es soal letak kerumitan, bukan soal penting tidaknya" (frontend sama penting), tabel "Under the waterline / Covered by", dan argumen "screen tidak bisa diurutkan, hanya use case dan area" (pembuka `pengembangan.md`).
- **Tingkat berubah tanpa tanda:** B1 dulu Opsional, DEV-2 diletakkan di aturan wajib.
- **Konkurensi (GW-6):** penjelasan isolasi bawaan penyimpanan, "tidak ada yang bisa dikunci karena barangnya belum ada", cara `LockWarehouses` membuat B menunggu lalu kena `conflict`, dan pemeriksaan versi yang mengubah perubahan hilang menjadi `conflict` yang bisa diulang.
- **Detail teknis:** KOM-8 (nama teknologi dalam bentuk `<snake>`), KOM-10 (daftar minimal `UseCase`, `Gateway`, `Transaction`), KOM-11 (memakai `MARKERS` yang sama), UC-13 (tes kedua, kasus `conflict`), UC-7 (gateway pembaca di luar transaksi), GW-15 (alasan bentuk standar), WRP-4 (keluaran README), WRP-6 (alasan dan "boleh mengukur waktu panggilan"), komponen.md ("alat tidak mengambil apa pun selain itu, dan membaca container sekali").
- **Proses:** sebagian besar alasan P3–P7, P9, P11; P10 (cara menulis state bebas, alasan id celah tetap, contoh tabel celah, `<process>` = nama berkas peta); P12 (dummy untuk pengembangan tidak diberi penanda; alasannya); P14 ("area itu tetap boleh disketsa"); penunjuk ke `REVIEW_CHECKLIST.md` di bagian reviewer.
- **Kontradiksi baru:** DEV-10 menyebut scenario-explorer membaca peta, padahal aturan lama menyatakan bagian state dan pilihan "hanya dibaca manusia".
- **Kesalahan tabel pemetaan:** catatan di bawah tabel `docs/README.md` menyebut CFG-3 dan GW-12 tanpa padanan lama, padahal tabel memetakan T2 → CFG-3 dan B8 → GW-12.

## Jawaban pemilik dan pembaruan `docs/`, 2026-11-22 (lanjutan)

- **#12:** `@Action` polos tetap boleh dipakai, dan aturannya bebas. `docs/teknis/preset-clean-architecture.md` diganti menjadi `docs/teknis/use-case-gateway-bawaan.md`. ACT-1 dirumuskan ulang; tambahan "yang sebenarnya use case atau gateway tetap ditandai begitu" ditandai usulan. Prinsip "Hanya binding" di `CLAUDE.md` belum ditulis ulang; itu dilakukan saat jenis bawaan diimplementasi.
- **WRP-5:** pemilik condong wrapper yang ditulis pertama menjadi lapisan terdalam (kulit bawang, dipasang dari dalam). Ditulis sebagai rencana dengan syarat semua wrapper di satu berkas; arahnya belum final.
- **#8, kerja paralel:** boleh, tetapi dipertimbangkan sangat matang; baru layak setelah sebagian besar entity terbentuk dan use case Core selesai, terutama untuk Supporting dan Generic.
- **Pembaruan `docs/`:** kekurangan dari pemeriksaan #13 diisi; keputusan #4 (ACT-3), #6 dan #9 (bagian "Cara mereview" di `docs/README.md`), #7, #8, #16, #17, dan lingkup LLD ditulis. Perubahan tingkat B1 → DEV-2 (Opsional → Wajib) ditandai belum diputuskan. Catatan tabel pemetaan diperbaiki.

## Keputusan pemilik untuk implementasi, 2026-11-22

- **Dependency `@Action` polos:** boleh bergantung pada semua jenis action (`@Action`, `@UseCase`, `@Gateway`), selain `@Config`. Belum diputuskan: apakah `@UseCase` dan `@Gateway` boleh bergantung pada `@Action` polos. Risikonya: `@Action` polos bisa menjadi perantara use case → use case.
- **Urutan wrapper:** `ordinal` dibuang. Wrapper yang ditulis pertama di `src/wrappers.ts` menjadi lapisan **terdalam**.
- **Wrapper di luar satu berkas:** kesalahan saat startup.
- **Cara kerja:** lewat papan kerjaan2.
- **Dampak di luar repo:** penjejak scenario-explorer mencari use case dengan `mainDecorator.name === "Action"` dan wrapper contohnya memakai `{"ordinal": -10}`; keduanya rusak setelah perubahan ini.
- **Jawaban lanjutan (2026-11-22):** use case dan gateway tidak boleh bergantung pada `@Action` polos. Jenis dibaca dari nama penanda utama di metadata. Action dibuat dalam tiga kelompok: gateway, lalu use case, lalu `@Action` polos. Tidak ada pemakai lama, jadi tidak perlu kompatibilitas mundur. Tes arsitektur salinan diciutkan menjadi satu pemeriksaan (tidak ada `@Action` polos), dan wrapper penjaga dihapus.
- **Aturan satu berkas dibatalkan:** pemilik: "Tidak ada aturan khusus secara teknis untuk meletakkan disatu berkas baik itu untuk wrapper, config, action bahkan usecase dan gateway. semua tergantung oleh scanner." Urutan wrapper mengikuti urutan pemindai (berkas menurut path, fungsi menurut tulisan). Satu berkas wrapper hanya default opsional di dokumen praktik. `@Wrapper` tidak menerima data apa pun, dengan pesan yang sama seperti `@Config` dan `@Action`.

## Hasil implementasi, 2026-11-22

- **Tiket 261122101201** (`@UseCase`/`@Gateway` bawaan) digabung di `bcdb4e0`, lulus di putaran 2. Putaran 1 dikembalikan karena `docs/` masih mengajarkan cara lama.
- **Tiket 261122101202** (urutan wrapper menurut tulisan, tanpa `ordinal`) digabung di `6c05558`, lulus di putaran 1. Ini menutup WRP-5: arah "ditulis pertama = terdalam" kini berlaku, tanpa aturan satu berkas.
- **Pengingat #1:** `src/` sekarang 479 baris.
- **Tindak lanjut untuk temuan 14 (penjejak scenario-explorer):** penjejak kini rusak. Ia mencari use case dengan `mainDecorator.name === "Action"` ditambah penanda `UseCase` (seharusnya `mainDecorator.name === "UseCase"`), dan wrapper contohnya memakai `{"ordinal": -10}` yang kini menghentikan startup ("takes no data"); wrapper pengamat harus ditulis pertama supaya menjadi lapisan terdalam. Dikerjakan di repo scenario-explorer nanti (keputusan pemilik).

## 18. Aturan dependency use case dan gateway lebih ketat

- **Pernyataan pemilik (2026-11-22):** `@UseCase` hanya boleh bergantung pada `@Gateway`, bukan pada `@Config`. `@Gateway` hanya boleh bergantung pada `@Config`, bukan pada `@Gateway`.
- **Yang berlaku sekarang** (baru diimplementasi lewat tiket 261122101201): use case → config, gateway; gateway → config, gateway. GW-12 dan B8 lama juga menyatakan "gateway boleh dibangun dari gateway lain".
- **Tanggapan:** setuju. Hasilnya graf berlapis yang paling sederhana: controller → use case → gateway → config. Setiap jenis hanya punya satu jenis di bawahnya, dan reviewer bisa memeriksanya sekilas.
- **Concern yang perlu diputuskan:**
  1. **Parameter bisnis** (batas unit, persentase biaya, feature flag) tidak bisa lagi dibaca use case dari config. Jalannya lewat gateway (misalnya `GetTransferPolicy`), atau sebagai konstanta di entity. Ini sejalan dengan "semua di luar proses lewat gateway", tetapi perlu ditulis.
  2. **Kode bersama antargateway** (klien HTTP, pemetaan) tidak bisa lagi lewat gateway lain. Jalannya lewat config (klien), atau fungsi biasa yang bukan komponen.
  3. **Gateway yang butuh nilai tak terduga** (jam, id) untuk menulis rekaman tidak bisa memanggil gateway `Now`/`NewId`. Use case memintanya sekali di awal lalu memberikannya lewat input (sudah begitu menurut UC-10).
  4. **Gateway tak langsung di penjejak scenario-explorer** (contoh: gateway outbox yang memanggil gateway pembayaran setelah commit) tidak lagi mungkin; fiturnya menjadi usang. Pengirim outbox adalah proses lain (controller → use case → gateway), jadi kebutuhannya tetap terpenuhi.
  5. **`@Action` polos** tetap boleh bergantung pada semua jenis action. Belum jelas apakah ia juga boleh bergantung pada config saja (sekarang boleh).
- **Dampak:** `CLAUDE.md` 4.6, README (kalimat aturan dan contoh; contoh sekarang sudah patuh: use case hanya ke gateway, gateway hanya ke config), dokumen GW-12, UC, dan tabel di `docs/teknis/use-case-gateway-bawaan.md`, serta tesnya.

## 19. Hasil review independen kode dan aturan (main `78d4ab8`), 2026-11-22

Reviewer independen (tidak membaca `TEMUAN.md` dan papan) memeriksa `src/`, tes, `CLAUDE.md`, README, `docs/`, dokumen lama, dan `REVIEW_CHECKLIST.md`. Dasar: 354 tes lulus, typecheck bersih. Temuan 1 dan 3 juga dicek ulang dengan membaca kode.

**Bug (semua direproduksi reviewer):**
1. Entri huruf kecil di `decorators` (misalnya `"logging"`) tidak pernah bisa dipenuhi: `@logging` ditolak dengan saran "write @logging", dan `@Logging` ditolak karena tidak ada di daftar. Isi daftar tidak divalidasi (`src/scanner.ts` sekitar baris 112, `src/skeleto.ts` `listOption`).
2. `export declare function` lolos pemindaian, lalu gagal setelah impor ("create is not a function"), padahal terlihat dari teks sumber (melanggar `CLAUDE.md` 4.8).
3. Fungsi yang diekspor lewat `export { implX }` ditolak sebagai "not exported by name" (`src/scanner.ts` sekitar baris 136); dengan `export { implX as other }` nama impornya juga salah.
4. Parameter `this:` dihitung sebagai dependency, sehingga urutan argumen bergeser.

**Celah kontrak:**
5. "Config asinkron ditunggu satu per satu, tidak berbarengan" (`CLAUDE.md` 4.7) tidak punya tes; `Promise.all` atas config yang saling bebas akan tetap lulus.

**Kontradiksi:**
6. `CLAUDE.md` 4.2 menyebut method sebagai tempat salah yang dilaporkan bila `decorators` diberikan, tetapi 4.5 dan kode hanya memeriksa konstanta yang diekspor dan fungsi di namespace. Penanda di method statis dan di blok JSDoc yang lebih atas dilewati diam-diam.
7. B10/UC-7 ("query tanpa `@Transaction`") bertentangan dengan T13/GW-5 (`Database` melempar error tanpa transaksi): menurut contoh, setiap query juga harus ber-`@Transaction`.
8. Dokumen mana yang berlaku ambigu: `CLAUDE.md` menyebut `docs/` lebih dulu, `docs/README.md` menyatakan dokumen lama masih berlaku; tingkat B1 (Opsional) dan DEV-2 (Wajib) berbeda; `REVIEW_CHECKLIST.md` hanya memakai nomor lama dan belum memuat aturan gateway → config saja.
9. Status WRP-5 tidak konsisten: "rencana" di `docs/README.md`, "terealisasi" di `docs/teknis/wrapper.md`, dan diletakkan di aturan opsional padahal ia perilaku mesin.
10. `GatewayWrapper` melanggar T7/T11 (wrapper dinamai menurut penanda tambahan yang dibacanya), karena kini ia membaca nama penanda utama.

**Concern desain:**
11. Lapisan wrapper bergantung pada urutan path berkas. Memindah atau mengganti nama berkas wrapper bisa diam-diam menukar transaksi dan audit. Di Windows pemisah path `\` mengurutkan berbeda dari `/` (belum dijalankan di Windows).
12. B5 ("tidak ada `@Action` polos") masih dijaga tes salinan yang menyalakan seluruh aplikasi, membaca container (bertentangan dengan T17), dan menjadi tes start kedua (bertentangan dengan T21). Belum dijaga mesin.

**Kesimpulan reviewer:** inti kode kecil, koheren, dan teruji untuk sebagian besar `CLAUDE.md` bagian 4; aturan dependency use case/gateway konsisten di semua dokumen. Bagian yang lemah adalah dokumen aturan: dua set aturan hidup bersamaan, checklist belum memuat aturan baru, dan beberapa aturan "mesin" masih bergantung pada tes salinan.

**Keputusan pemilik atas temuan 19 (2026-11-22):**
- Bug 1–4 dan celah tes 5 diperbaiki dalam satu tiket (261122135601), beserta penanda di method (kontradiksi 6) dan pemisah path `/` di semua OS (dari concern 11). Hanya `export function implX` yang dihitung diekspor; daftar export ditolak dengan pesan jelas.
- Concern 12: `@Action` polos ditolak mesin lewat opsi `Skeleto.start`, dan tes arsitektur salinan dihapus (261122135602).
- Kontradiksi 8: `docs/` menjadi satu-satunya sumber aturan, dan tiga dokumen lama dipensiunkan (261122135603), bersama kontradiksi 7 (semua use case ber-`@Transaction`, termasuk query), 9 (status WRP-5), 10 (aturan nama wrapper), dan penegasan concern 11 di dokumen (wrapper yang urutannya penting ditaruh di satu berkas).
- Urutan kerja: 261122135601, lalu 261122135602, lalu 261122135603.
- **Perubahan keputusan (2026-11-22):** setelah dibahas kenapa `@Action` polos ada, pemilik memutuskan: "Ya sudah, hapus saja `@Action`." Tidak ada opsi start. Penanda utama tinggal `@Config`, `@Wrapper`, `@UseCase`, `@Gateway`; setiap action adalah use case atau gateway. Tiket 261122135602 ditulis ulang ("Remove the plain @Action marker").

## Hasil tiket dari temuan 19, 2026-11-22

- 261122135601 (bug ekspor, penanda, parameter; tes config satu per satu; pemisah path `/`) digabung di `299895a`.
- 261122135602 (`@Action` dihapus; penanda utama tinggal `@Config`, `@Wrapper`, `@UseCase`, `@Gateway`) digabung di `cd2e5a3`.
- 261122135603 (`docs/` satu-satunya sumber aturan; tiga dokumen lama menjadi penunjuk; `REVIEW_CHECKLIST.md` berbahasa Indonesia dengan nomor baru; UC-16 semua use case ber-`@Transaction`; WRP-5 wajib, WRP-7 baru) digabung di `a7b7917`. Ini menutup temuan 13.
- Pengingat #1: `src/` sekarang 510 baris.

## 20. Permintaan nukitu: Response disaring menurut pengguna, 2026-11-23

- **Asal:** pemilik aplikasi nukitu memutuskan (2026-11-23) bahwa data Response yang dikirim server ke aplikasi client harus difilter supaya tidak membuka data yang tidak relevan bagi penggunanya. nukitu punya tiga jenis pengguna (Customer, Partner, Admin), masing-masing dengan aplikasi client sendiri, melihat Contract yang sama. Pemilik nukitu setuju ini aturan umum milik Skeleto, bukan milik nukitu.
- **Fakta:** UC-5 (use case punya Response sendiri, tidak mengembalikan entity) dan UC-6 (Response dibentuk menurut operasi bisnis, bukan screen) belum mengatur penyaringan per pengguna. Temuan 15 (urusan lain, butir 1) mencatat bahwa identitas dan otorisasi belum punya aturan; UC-11 melarang use case membaca context, jadi identitas hanya bisa datang lewat Request atau gateway.
- **Pilihan:**
  1. **Tunda sampai aturan identitas dan otorisasi (temuan 15) ada**, lalu tulis keduanya bersama. Tidak ada aturan baru sekarang; nukitu menunggu.
  2. **Tulis aturan UC baru sekarang**, berdiri sendiri: Response memuat hanya yang relevan bagi peran peminta; peran datang lewat Request (bukan context); tiap peran yang berbeda mendapat operasi bisnis dan tipe Response sendiri, bukan satu Response lebar yang disaring controller atau wrapper. Aturan ini memberi nomor, baris di `REVIEW_CHECKLIST.md`, dan contoh README.
- **Keputusan pemilik (2026-11-23):** pilihan 1. "Tunda: catat sebagai temuan 20 saja, tanpa aturan baru; aturannya ditulis nanti bersama aturan identitas dan otorisasi (temuan 15)." Tidak ada aturan, nomor, baris checklist, atau perubahan README sekarang.
- **Status:** diputuskan (ditunda). Saat aturan identitas dan otorisasi ditulis (temuan 15), aturan penyaringan Response per pengguna ditulis bersamanya, di dekat UC-5 dan UC-6. Pemberitahuan hasil ke sesi nukitu dilakukan di luar repo ini.

## 21. Kode sebagai satu-satunya sumber: viewer dibaca dari penanda di kode, 2026-12-01

- **Asal:** arahan pemilik lewat nukitu-a2 (2026-12-01): semua entity dan use case didefinisikan di kode, bukan di markdown, supaya ada satu sumber kebenaran dan tidak ada informasi basi. Skeleto adalah framework sekaligus code convention: aplikasi yang mengikutinya mendapat viewer gratis. Semua viewer (entity, use case/sequence, alur, state) dikerjakan di scenario-explorer, yang dipindah ke repo ini sebagai `explorer/` (satu repo, dua paket, inti tidak berubah; tiket 261201103901). Nama `explorer` karena isinya bukan hanya skenario.
- **Analisis:** subagent membaca skema, kode explorer, dan 8 peta nukitu. Dengan rancangan awal hanya sekitar 15–20% isi peta bisa dibangkitkan dari kode; dengan keputusan di bawah, perkiraan 40–50%. Temuan yang membentuk keputusan: nukitu tidak menyimpan status (tahap dihitung `contractStage`, ENT-6/ENT-7), transisi waktu tidak dimiliki use case mana pun, sebagian celah ditandai di entity, dan tiga use case pembaca punya banyak aktor.

**Keputusan pemilik (2026-12-01), diambil bertahap:**
1. **UTG-5 diubah (sudah ditulis di docs dan di-commit):** kerangka use case boleh di area mana pun, asal bertanda `// TechDebt Planned <layer>` dan terhitung. Penghitungan otomatis belum jadi bagian tes celah.
2. **Dokumen yang mengulang isi kode dibuang** (peta `docs/scenarios/*.json`; CORE.md dan GLOSSARY.md hanya menyimpan yang tidak terbaca dari kode). Dokumen aturan, proses, visi, keputusan lintas berkas, dan alternatif yang ditolak tetap ada. DEV-6 dan DEV-9 belum diubah di docs.
3. **Penanda memakai JSON di penanda yang sudah ada, bukan decorator baru:**
   - `@UseCase {"actor": "<satu aktor>", "transitions": [{"state": "<nama tipe keadaan>", "from": "a" atau ["a","b"], "to": "b", "main": true, "when": "<teks>"}]}`. Satu use case satu aktor; use case yang tidak membedakan peran memakai aktor `"anyone"`. Transisi kelahiran memakai `from` kosong. Penolakan tidak ditulis di JSON (cukup JSDoc dan `BusinessError`).
   - `@Gateway {"system": "<sistem luar>"}`.
   - Penanda baru hanya untuk tipe: `@Entity {"invariants": ["..."]}` (aturan ditaruh di entity yang menjaganya), `@State {"entity": "X", "timed": [{"from", "to", "when"}]}` pada tipe union keadaan (satu entity boleh punya banyak keadaan; keadaan turunan tetap boleh), dan `@Ref {"entity": "X"}` untuk relasi pada field id.
   - Use case yang melanggar satu aktor dipecah per aktor (`ContractGet` menjadi tiga, dst.); logika bersama ke fungsi biasa tanpa penanda atau gateway.
4. **CLAUDE.md 4.4 berubah:** data `@UseCase` dan `@Gateway` boleh kosong atau satu objek JSON; `@Config` dan `@Wrapper` tetap tanpa data. Inti hanya memeriksa bentuk objek JSON; makna kunci dibaca dan dicek explorer (kunci tak dikenal, keadaan yang tidak ada di union, keadaan yatim atau buntu). Konsekuensi: sisa `{"readTypeArguments": true}` tidak lagi dihentikan inti, penjaganya pindah ke explorer.
5. **Celah dan keputusan hidup di kode:** celah terbuka `// TechDebt <id>: <pertanyaan>`, celah dijawab menjadi `// Decision <id>: <keputusan>` di tempat yang sama dan tidak dihapus saat lunas. `docs/scenarios/*.json` dan array `gaps` dihapus; tes celah (UTG-3) dan DEV-10 diubah. Rujukan antarbagian tetap teks bebas `(<id>)` di JSDoc, tanpa penanda baru; explorer melaporkan rujukan menggantung dan id ganda. **Dikoreksi (keputusan pemilik, 2026-12-02):** `Decision` ditulis `// Decision <id> (<asal>): <pertanyaan atau pernyataan asal> => <keputusan>` dengan `<asal>` salah satu dari `TechDebt`, `Assumption`, `Recommendation`, supaya pembaca tahu jawaban itu untuk apa dan dari mana; rujukan ditulis `(:<id>)`, dan `(<id>)` tanpa titik dua bukan lagi rujukan (tiket 261202092501). Bentuk lama di atas tidak berlaku lagi.
6. **Format id baru:** `YYMMDDHHMM` + dua digit urutan (mis. `261205150301`), dibuat oleh alat dan bukan ditulis tangan, satu zona waktu tetap. **Dikoreksi (keputusan pemilik, 2026-12-02):** id adalah 6 karakter acak dari alfabet 32 karakter tanpa karakter yang mudah tertukar (mis. `K7M2QX`), dibuat oleh alat yang memeriksa kode dan mengundi ulang bila bentrok; tidak ada penghitung, zona waktu, atau berkas status, karena pemilik tidak mau memelihara penghitung. Bentuk 12 digit di atas tidak berlaku lagi. Semua id lama (`contract-NN`, sekitar 64 celah dan 519 rujukan di nukitu) dimigrasikan lewat skrip sekali jalan; skrip tidak boleh menyentuh id data contoh di tes (mis. `contractId: "contract-1"`). Migrasi adalah tugas sisi nukitu.
7. **Penjagaan penanda transisi, bertahap:** pemeriksaan statis di explorer dulu; tes perpindahan wajib untuk use case berisiko (uang, saldo, pembayaran, pembatalan); sisanya reviewer. Penanda transisi tidak bisa dicek statis karena tidak ada penugasan status di kode.
8. **Alat untuk agent** (cari entity dan field, tambah atau ubah field, baca dan tulis dokumentasi dan penanda, buat id baru): ide pemilik, dikerjakan setelah bentuk penanda stabil, bukan di inti. Belum ada bentuknya.
9. **Judul tampilan = baris pertama JSDoc** (keputusan pemilik, 2026-12-01; menggantikan pilihan label di JSON). Berlaku untuk anggota union keadaan, entity, use case, dan gateway: baris pertama adalah judul (tanpa titik di akhir, maksimal sekitar 40 karakter), penjelasan sesudah satu baris kosong, dan komentar satu baris berarti hanya judul. Wajib dan menjadi kesalahan `check` untuk keempatnya; untuk field hanya peringatan. Pemeriksaannya ada di explorer, bukan di inti: anggota keadaan tanpa JSDoc atau judul kosong, judul berakhir titik atau terlalu panjang atau lebih dari satu baris, dan dua keadaan satu tipe dengan judul sama. Menjawab pertanyaan bahasa tampilan: judul boleh berbahasa Indonesia bisnis walaupun identifier berbahasa Inggris.
10. **Peta kombinasi** (keputusan pemilik, 2026-12-01): arah akhirnya tes yang dapat dijalankan, satu kombinasi satu tes (keadaan sebelum, kejadian, yang boleh dan ditolak, nasib uang), dibangun bertahap mulai dari yang berisiko (uang, saldo, pembatalan). Explorer tidak memakai berkas `kombinasi-*.md` selama ini; yang memakainya tes nukitu lewat kolom "Node peta". Sementara itu berkas tetap markdown, kolom "Node peta" diganti rujukan ke anggota keadaan dan nama use case yang dicek explorer di `check`, dan baris yang sudah tertutup tes dihapus dari markdown. Tidak ada skema JSON untuk kombinasi. Kolom tampilan layar tetap milik frontend. Belum diputuskan: cara viewer membaca hasil tes (menangkap keluaran terstruktur dari helper yang menegaskan sekaligus merekam, atau parsing statis).
11. **Urutan pengembangan: wawancara dan klasifikasi, lalu mockup, bolak-balik** (keputusan pemilik, 2026-12-01): wawancara dan klasifikasi area (Core, Supporting, Generic) tetap titik awal dan menghasilkan dokumen draft pertama dalam plaintext (boleh markdown). Lanjutannya mockup frontend, biasanya webapp, yang dijelajahi client; hasilnya memperbarui draft, dan keduanya diulang bolak-balik sampai titik jenuh (tidak ada perubahan lagi). Sesudah itu agent mengidentifikasi entity dan use case dan menulis kode, dengan celah, asumsi, dan rekomendasi yang ikut ditulis. Catatan: mockup cenderung menarik use case ke arah layar, padahal UC-6 menetapkan Response menurut operasi bisnis; aturan itu tetap menjadi penjaga. Titik jenuh tidak perlu berlama-lama: tercapai setelah setiap layar dan setiap aksinya disepakati, termasuk aksi yang tidak punya layar (dipicu cronjob atau scheduler). Sesudah itu entity dan kandidat use case dibuat dengan semua dokumentasi inline, walaupun isinya masih kosong (kerangka `Planned`, UTG-5). Mockup boleh mencatat use case mana yang menanganinya. Semua dokumen draft lalu dipindahkan ke arsip, tidak dipertahankan berdampingan dengan kode, karena arsip pasti basi dan itu disengaja: tidak ada duplikat dan tidak ada informasi basi yang dianggap sumber. Sebelum diarsipkan, isi draft yang tidak punya rumah di kode (visi, klasifikasi area, keputusan lintas berkas, alternatif yang ditolak) dipindahkan lebih dulu ke satu dokumen hidup yang kecil (disetujui pemilik, 2026-12-01). Mockup dibuat dengan lapis repository berisi data dummy yang kelak diganti pemanggilan API ke backend, supaya aplikasi mockup tidak dikerjakan dua kali. Satu metode repository sama dengan satu use case (nama dan tipe Request/Response sama; disetujui pemilik, 2026-12-01); repository dummy hanya memutar data contoh per skenario tanpa logika bisnis, dan perubahan karena waktu atau cronjob diwakili pemilih skenario di mockup (**sudah diubah 2026-12-03, lihat bagian 23**). Request dan Response use case diturunkan dari repository mockup saat kerangka dibuat, lalu tipe di backend menjadi sumber kebenaran. Harus ada contract type bersama antara backend dan frontend (pemilik, 2026-12-01); bentuk yang diusulkan dan diterima: tipe Request/Response tetap di berkas use case backend dan frontend mengimpornya dengan `import type`, hanya tipe murni tanpa menarik entity atau gateway (aplikasi yang frontend-nya di repo lain memerlukan paket tipe terbangkit, belum diputuskan). Asumsi dan rekomendasi ditulis sebagai komentar `// Assumption <id>: ...` dan `// Recommendation <id>: ...` di tempat yang bersangkutan, tanpa decorator baru, dengan id 6 karakter acak dari alat (diubah 2026-12-02, butir 6); yang dikonfirmasi atau diterima pemilik menjadi `// Decision <id>`, yang dibantah atau ditolak dihapus, dan explorer menghitung yang masih terbuka sebagai antrean menunggu pemilik (disetujui pemilik, 2026-12-01). Mockup disimpan sebagai aplikasi frontend di repo aplikasi sejak hari pertama, dengan repository dummy dan repository API sebagai dua implementasi antarmuka yang sama; mockup tidak diarsipkan, hanya dokumen draft (disetujui pemilik, 2026-12-01).
12. **Peta uang (peta 05)** (keputusan pemilik, 2026-12-01): dibuang. Sebuah keadaan selalu punya pemilik, tetapi pemiliknya tidak harus entity yang menyimpannya (disimpan seperti `Payout.status`, atau turunan seperti `ContractStage`); kunci `entity` di `@State` memaksa pertanyaan "milik siapa" dijawab. `Balance` hanya menyimpan nominal dan id pembayaran; Hold dihitung dari Contract (`holdOf`, ENT-6/ENT-7), jadi "saldoCustomer", "hold", dan "saldoMitra" di peta bukan keadaan. Nasib uang per pesanan, kalau bisnis perlu melihatnya, dinyatakan sebagai dimensi keadaan kedua pada Contract (mis. `ContractMoney`: ditahan, dibayarkan ke Mitra, dikembalikan ke Customer) lewat `@State`, diturunkan dari `holdOf`. Nominal (naik turunnya `amount`) dijaga tes perpindahan uang. Gambar aliran uang dibangkitkan viewer dari use case dan gateway.
13. **DEV-6 dan DEV-9 diubah** (keputusan pemilik, 2026-12-01): `docs/GLOSSARY.md` hanya memuat arti bisnis istilah yang tidak jelas dari kode, tanpa daftar nama entity dan use case; `docs/CORE.md` hanya memuat klasifikasi Core beserta alasannya dan keputusan lintas berkas, tanpa daftar use case, entity, gateway, stub, anggapan, dan penyederhanaan, yang dibaca dari penanda `Planned`, `Assumption`, `Decision` di kode. Pemeriksaan "ada baris untuk setiap nama" di `REVIEW_CHECKLIST.md` dihapus. Perubahannya di docs dikerjakan tiket 261201211206 (belum dimulai).
14. **Penegakan mekanis lebih dulu** (arahan pemilik, 2026-12-01): aturan-aturan ini idealnya menjadi skill standar Skeleto, dan bagian yang bisa ditegakkan mekanis (pemeriksaan di explorer, tes, `check`) lebih baik ditegakkan mekanis; skill memuat sisanya.
15. **Aktor ditulis sebagai nama yang dibaca manusia** (keputusan pemilik, 2026-12-01): nilai `actor` di `@UseCase` langsung berupa nama seperti "Anggota" atau "Pustakawan", tanpa kamus label, berkas konfigurasi, atau penanda baru; `anyone` tetap satu-satunya nilai khusus (tampil "Siapa saja"). Explorer menampilkan daftar aktor dengan jumlah use case dan melaporkan: aktor yang bukan satu teks, aktor yang hanya dipakai satu use case (kemungkinan salah ketik, bila ada lebih dari satu aktor), dan dua ejaan untuk satu nama (beda huruf besar-kecil atau spasi). Dibuktikan di `skeleto-lab` (viewer prototipe, `viewer/read.mjs` fungsi `actorsOf`). Mengganti nama aktor berarti cari-ganti di semua use case yang memakainya.
16. **Fase di `@State` dan tampilan diagram** (keputusan pemilik, 2026-12-01, dibuktikan di `skeleto-lab`): kunci opsional `"phases": [{"title": "...", "members": ["...", ...]}]` di `@State` mengelompokkan keadaan menjadi kolom yang berjudul di atas diagram (dimensi seperti fase di scenario-explorer); tanpa kunci itu kolom adalah jarak dari keadaan awal, dinamai dari judul keadaannya. Explorer melaporkan fase tanpa `title`, anggota yang tidak ada, anggota di dua fase, dan anggota yang belum masuk fase mana pun. Diagram keadaan dan relasi entity memakai gaya kabel papan sirkuit dari scenario-explorer (garis tegak lurus bersudut membulat, satu jalur per kabel, jembatan di persilangan, sorotan saat kursor di atas kotak), dan memuat dengan ukuran pas di bingkai, bisa digeser dan di-zoom. Hubungan entity keluar dari baris field `@Ref`.
17. **Tipe nilai bernama** (keputusan pemilik, 2026-12-01, dibuktikan di `skeleto-lab`): gabungan nilai literal string (`"A" | "B"`) tidak boleh ditulis langsung sebagai tipe field; ia harus diberi nama sebagai tipe sendiri (mis. `ClosedAs`) dan field memakai namanya. Tanpa decorator baru: alias gabungan literal tanpa `@State` dikenali pembaca sebagai tipe nilai, dengan judul tiap nilai dari baris pertama JSDoc seperti anggota keadaan. Explorer melaporkan sebagai kesalahan gabungan literal pada field dan nama tipe nilai ganda, dan sebagai peringatan tipe atau nilai tanpa judul. Di diagram entity tampil nama tipenya, dengan nilai dan judulnya di tooltip, dan bagian "Tipe nilai" di bawah memuat nilai serta field yang memakainya. Catatan: nilai `Cancelled` dan `Fulfilled` pada `ClosedAs` di contoh sama dengan anggota `ReservationStage`, tanda bahwa `closedAs` mungkin lebih baik diturunkan dari keadaan.
18. **Keadaan turunan: `derivedFrom`** (keputusan pemilik, 2026-12-01, dibuktikan di `skeleto-lab`): `@State` boleh berisi `"derivedFrom": {"state": "<tipe keadaan sumber>", "map": {"<anggota sumber>": "<anggota ini>", ...}}`. Transisi keadaan turunan dihitung dari transisi sumber: tiap transisi sumber menjadi transisi antara anggota yang dipetakan, dan dibuang bila kedua ujungnya terpetakan ke anggota yang sama; kelahiran sumber tidak menggerakkan keadaan turunan. Tidak ada use case yang menulisnya dua kali, jadi tidak ada yang bisa lupa; use case yang tetap menulis transisi pada keadaan turunan mendapat peringatan. Explorer juga melaporkan anggota sumber yang belum dipetakan, pemetaan ke anggota yang tidak ada, dan keadaan sumber yang tidak ada. Diagram menandai transisinya "turunan dari <sumber>", dan halaman sequence menambah "(turunan)" pada akibat tiap use case. Catatan: pemetaan hanya menyatakan akibat; tidak ada yang memeriksa bahwa kode benar-benar menghitungnya demikian (tahap 2, tes perpindahan).
19. **Urutan kotak di diagram entity**: dicari urutan dengan jembatan paling sedikit (semua urutan di dalam kolom bila kumpulannya kecil, tukar tetangga dari rata-rata posisi tetangga bila besar), sekali per kumpulan entity supaya melipat satu kotak tidak menggeser yang lain. Pada contoh 7 entity urutan baca berkas butuh 26 jembatan, urutan terbaik 10; rata-rata posisi tetangga saja ternyata menghasilkan urutan terburuk, jadi biaya harus dihitung dari hasil gambar, bukan ditebak.
20. **Alur di dalam use case: `// Step:`** (keputusan pemilik, 2026-12-01, dibuktikan di `skeleto-lab`): scenario-explorer ditinggalkan dan prototipe viewer di `skeleto-lab` menjadi dasar viewer baru. Sequence mengikuti pola dasar badan use case yang dibaca dari kode: panggilan ke dependency, `if`/`else if`/`else` (alt, atau opt bila tanpa else), `for`/`while` (loop), `throw` (panah galat ke aktor), `continue`/`break`/`return` dini (catatan kecil). Struktur selalu dari kode sehingga tidak bisa basi; komentar `// Step: <kata-kata>` tepat di atas pernyataan (komentar lain seperti Decision boleh berada di antaranya, baris kosong tidak) hanya memberi kata-kata bisnis: judul bingkai, label panggilan, label throw, atau catatan pada lifeline bila pernyataannya tidak memanggil apa pun. Tanpa Step, alat memakai teks kodenya. Komentar Step yang tidak melekat pada pernyataan dilaporkan. Panggilan ke fungsi domain (fungsi biasa tingkat atas yang bukan komponen, misalnya `approve(loan, now)` di berkas entity) tampil sebagai pesan ungu ke lifeline yang dinamai menurut entity di berkas itu, dengan JSDoc fungsinya sebagai tooltip, urut menurut selesainya panggilan (panggilan dalam argumen lebih dulu) dan bisa disembunyikan. `try`/`catch` tampil sebagai bingkai `try` dengan cabang "coba" dan "jika gagal" (try tanpa catch diratakan), dan `switch` sebagai bingkai bercabang satu per case (case yang jatuh ke case berikutnya berbagi cabang, `break` penutup case tidak digambar). Belum diikuti: `Promise.all`/`.map`. Tiket 261201103901 (memindahkan scenario-explorer) dibatalkan karena keputusan ini; tiket 261201133003 (pembaca kode dan pemeriksaan) dan 261201133005 (tampilan) ditulis ulang untuk viewer baru dari prototipe `skeleto-lab`, dengan asumsi paket barunya berada di `explorer/` di repo ini (dikonfirmasi pemilik, 2026-12-01).
21. **Urutan pengerjaan dan alasannya** (bacaan planner `fable`, model sementara, atas permintaan pemilik 2026-12-01; usulan saja, belum disetujui): 
   - **Gelombang:** (1) 261201133001 sendirian; (2) tiga berdampingan, `max_parallel` 3: 261201133003 (paket dan pembaca), 261201133002 (utang dan id), 261201211206 (proses, mockup, arsip); (3) 261201211201, 261201211202, 261201133006; (4) 261201133005 (kerangka tampilan) dan 261201133004 (tes celah); (5) 261201211203 dan 261201211204 berdampingan, lalu 261201211205 (memakai kabel dari 211203); (6) 261201133007 (skill) terakhir, setelah semua tiket aturan, pembaca, alat id, dan kerangka tampilan. 261201211207 (penanda dan konsep) ikut gelombang 3 bila contoh di dokumen dikutip dari contoh perpustakaan di `explorer/example/`.
   - **Aman dan tidak aman paralel:** `explorer/` dan `docs/` tidak berbagi berkas. Dua potongan docs (211206 dan 133002) sama-sama menyentuh `REVIEW_CHECKLIST.md`, `docs/README.md`, dan penomoran di `test/readme.test.ts`: yang mendarat belakangan harus menjalankan ulang tes penomoran. Dua tiket `check` (211201 dan 211202) harus memakai satu berkas per kelompok pemeriksaan.
   - **Bukan tiket pekerja:** 261201203305 (daftar pemilik). 261201203301 sampai 203304 adalah percakapan rancangan dulu, baru tiket pekerja, karena baris Done-when pertamanya "pemilik menyetujui rancangan".
   - **Tiket diagram (204101 sampai 204107):** kerjakan 204102 (katalog penolakan, satu-satunya rumah bagi 116 label penolakan nukitu yang hilang bersama peta JSON), 204106 (peta keadaan per aktor, hampir gratis), dan 204101 (peta komponen); jatuhkan 204103 (swimlane, menjawab pertanyaan yang sama dengan 204106); tahan 204104 (rumus kompleksitas belum ada), 204105 (relasi "membaca lewat gateway" tidak dideklarasikan di mana pun), dan 204107 (menunggu tiket tes). Tujuh entri baru tidak muat di bilah navigasi ponsel; bilah perlu dikelompokkan sebelum entri ketiga.
   - **Risiko:** (a) jalur kritis panjang, 133001 → pembaca → check → kerangka → peta keadaan → diagram entity → skill, sekitar enam putaran; (b) aturan yang sama ditulis dua kali, di docs dan di `check`, sehingga jawaban pertanyaan 133003 (batas judul, kesalahan atau peringatan, keadaan buntu) harus ada sebelum keduanya ditulis; (c) `test/readme.test.ts` menolak blok kode di `docs/` yang bukan kutipan atau berkas baru, jadi sumber contoh penanda baru harus diputuskan (133002 Q2); (d) worktree hanya menjalankan `npm install` di akar, jadi tes `explorer/` gagal di worktree kecuali memakai workspaces atau `worktree_setup` diubah (133003 Q2; planner tidak bisa mengubah `settings.yml`); (e) prototipe `skeleto-lab` di luar repo, tanpa tes, dan pekerja butuh akses baca ke folder di luar worktree: tiketnya lebih mirip penulisan ulang dengan tes; (f) setelah 133001 mendarat inti tidak lagi menghentikan sisa `{"readTypeArguments": true}` sampai `check` jadi, dapat diterima menurut aturan tanpa dukungan mundur; (g) inti 503 baris dari patokan sekitar 400; (h) hanya satu contoh kecil (14 use case), skala 60 use case dan 116 penolakan belum terbukti; (i) rantai 203301 → 203302 → 204107 punya dua keputusan rancangan yang belum dibuat.
   - **Pertanyaan:** 32 pertanyaan penghalang tercatat di `k2 inbox` (jawab dengan `k2 answer`). Yang menghalangi gelombang 1 dan 2 (10 pertanyaan, tanyakan ini dulu): 133001 Q1; 133002 Q1, Q3, Q4; 133003 Q1, Q2, Q3, Q4, Q5, Q10. Dua puluh dua sisanya menunggu gelombangnya: 133002 Q2 (contoh di dokumen, untuk 211207) dan 133003 Q6 sampai Q9 (rincian `check`, gelombang 3); 133006 Q1 dan Q2 (gelombang 3); 133004 Q1 sampai Q3 dan 133005 Q1 dan Q2 (gelombang 4); 133007 Q1 sampai Q3 (gelombang 6); 203301 sampai 203304, 204104, dan 204105 ditanyakan hanya bila tiketnya dipilih. Rekomendasi planner untuk yang paling menentukan: paket `skeleto-explorer` dengan perintah `check`, `build`, `id`; npm workspaces; TypeScript dengan pesan `check` berbahasa Inggris dan label viewer berbahasa Indonesia; pembaca penanda sendiri ditambah tes yang membandingkannya dengan pembaca inti; contoh perpustakaan disalin ke `explorer/example/` dari commit `ede93f5`; contoh dokumen dikutip dari contoh itu; `docs/CORE.md` dan `docs/GLOSSARY.md` sebagai dokumen hidup dan `docs/arsip/` sebagai arsip.
22. **Batas lingkup dan arah multi-bahasa** (keputusan pemilik, 2026-12-02): Skeleto adalah framework dan aturan untuk backend dan dimulai dari entity dan use case. Cerita pengguna, klasifikasi Core, Supporting, dan Generic, serta prototipe mockup berada di luar Skeleto; prototipe bebas bentuk dan bahasanya (webapp, Flutter, atau lainnya) dan hanya dikenai batasan minimal agar entity dan use case bisa disimpulkan (DEV-16). Entity dan use case disimpulkan (inferensi) oleh agent AI yang membaca dan menganalisis kode prototipe; agent mengusulkan, pemilik memutuskan. Tidak ada perlakuan khusus menurut bahasa prototipe: aturan `import type` untuk prototipe (DEV-21) dihapus (keputusan pemilik, 2026-12-02), karena backend menyimpulkan tipenya dari prototipe, bukan sebaliknya; setelah backend ada, tipe di backend menjadi sumber kebenaran dan prototipe mengikutinya dengan cara bahasanya sendiri. Skeleto tidak pernah tahu HTTP.
   - **Kontrak API:** Kontrak API antara frontend dan backend diusulkan oleh agent AI dari hasil inferensi terhadap prototipe frontend, disetujui pemilik, dan disimpan di repo sebagai artefak batas HTTP di luar Skeleto. Frontend adalah pengguna backend, jadi backend wajib menyediakan apa yang diperlukan frontend. Lapis controller menerjemahkan antara kontrak API dan kontrak use case, dan harus sesuai dengan keduanya.
   - **Dua kontrak:** kontrak API (batas HTTP, sumbernya prototipe frontend) dan kontrak use case (Request dan Response, sumbernya penyimpulan use case) berbeda. Prototipe hanya menunjukkan jalur bahagia, sehingga usulan kontrak perlu ditinjau dan dilengkapi pemilik. Dirumuskan di DEV-17.
   - **Arah multi-bahasa:** Skeleto tidak terikat TypeScript dan kelak bisa diterapkan pada Go, Java, Python, dan bahasa lain; TypeScript sementara menjadi tempat menyempurnakan aturan dan viewer. Rancangannya: penanda berupa komentar yang netral bahasa; pembaca per bahasa; model data dan tampilan netral bahasa; inti pengikatan (binding) yang khas TypeScript tidak ikut berpindah. Belum ada tiket; ini catatan arah.

**Sudah terjawab oleh keputusan di atas:** alur sebelum entity ada (menjadi isi mockup, butir 11), peta uang (butir 12), dan label cabang yang bukan transisi (JSDoc dan `BusinessError`).

**Belum diputuskan:** nasib tes nukitu yang bergantung pada kunci node peta (bagian migrasi di sisi nukitu), dan cara viewer membaca hasil tes. Tiket implementasinya sudah ditulis (lihat butir 21).

**Status (2026-12-02):** keputusan arah sudah menjadi tiket di papan (26 tiket di backlog, belum ada yang dimulai; pemindahan scenario-explorer 261201103901 dibatalkan). Pemberitahuan ke nukitu-a2 baru dikirim untuk UTG-5; scenario-explorer-54 dan nukitu-a2 belum dikabari bahwa pemindahan dibatalkan (menunggu izin pemilik).

**Tiga keputusan rancangan tahap depan (disetujui pemilik, 2026-12-02; tercatat di tiket 261202125901):**

1. **Bentuk usulan: kerangka kode ditambah dokumen pendek.** Yang diserahkan agent kepada pemilik adalah kerangka kode untuk entity dan use case (penanda JSON, dan `Planned` pada use case yang belum dibangun), yang diperiksa pemilik lewat viewer. Satu dokumen teks pendek menyertainya, hanya untuk klasifikasi area beserta alasannya dan draf kontrak API. Selain itu tidak ada dokumen: kode adalah sumber kebenaran, dan pemilik membaca rancangan di kode.
2. **Metode inferensi: berpangkal pada repository tiruan, dengan bukti pada setiap butir.** Agent menyimpulkan entity dan use case dari kode prototipe, dimulai dari lapis repository tiruan (satu metode sama dengan satu use case). Setiap butir usulan menyebut bukti di prototipe yang mendasarinya, supaya pemilik bisa memeriksa dari mana ia datang, dan yang tidak punya bukti ditandai sebagai dugaan, bukan dinyatakan sebagai fakta (**aturan dari logika dummy sudah diubah 2026-12-03, lihat bagian 23**).
3. **Pembagian aturan dan pemecahan berkas.** Cerita pengguna, klasifikasi, dan prototipe berada di luar Skeleto. Skill tahap depan memegang DEV-1, 2, 3, 4, 5, 6, 15, 16, 17, dan 18 (berkas `docs/proses/tahap-depan.md`). Skill `skeleto` memegang DEV-7 sampai 14, 19, dan 20 (berkas `docs/proses/pengembangan.md`) dan mulai dari usulan yang disetujui pemilik. Nomor aturan tidak berubah, dan DEV-21 tetap tidak dipakai.

## 22. Klasifikasi command dan query, jenis gateway, dan gambarnya di peta komponen, 2026-12-02

- **Asal:** pemilik menggambar use case dan gateway sebagai kotak yang dihubungkan garis, dan membayangkan banyak kotak seperti komponen di papan PCB, sehingga terlihat gateway mana yang paling banyak digunakan dan use case mana yang paling banyak atau sedikit gateway-nya. Bentuk papannya dicatat di tiket 261201204101 (peta komponen). Dari situ pemilik menanyakan klasifikasi use case (command dan query), klasifikasi gateway, penggambaran use case bertransaksi, dan urusan lain selain transaksi.
- **Ukuran "digunakan", bukan "dipanggil"** (pemilik): yang dihitung untuk gateway adalah jumlah use case yang bergantung padanya. Satu use case bisa memanggil gateway yang sama berulang kali; jumlah panggilan tidak terbaca dari kode dan tidak dihitung.
- **Command dan query sudah ada di aturan, tidak perlu penanda baru:** UC-7 (query tidak pernah menulis) dan UC-16 (use case yang menulis ditandai `@Transaction`, query tidak). Use case ber-`@Transaction` adalah command; tanpa `@Transaction` adalah query. Celahnya: tidak ada yang memeriksa tanda itu. UC-16 sendiri menyatakan use case penulis yang lupa `@Transaction` tidak gagal dan "yang menangkapnya reviewer", karena Skeleto tidak membaca kontrak gateway.
- **Jenis gateway, dua pertanyaan yang dipisah:** contoh pemilik (query, insert, kirim email, panggil HTTP, panggil layanan lain) mencampur dua hal.
  1. *Ke mana* gateway pergi (database, penyedia email, layanan lain): sudah dinyatakan `@Gateway {"system": "..."}` (GW-16). "Panggil HTTP" dan "panggil layanan lain" adalah cara mencapai sistem luar, jadi termasuk di sini, bukan jenis.
  2. *Apa akibatnya*: kunci baru di data `@Gateway`, misalnya `{"system": "Penyimpanan gudang", "kind": "write"}`, dengan tiga nilai:

| `kind` | Contoh | Arti |
| --- | --- | --- |
| `read` | Find one, Find many (GW-15) | tidak mengubah apa pun |
| `write` | Insert, Save, Lock | mengubah data di dalam transaksi, bisa dibatalkan |
| `effect` | kirim email, terbitkan event, tagih pembayaran | mengubah sesuatu di luar transaksi dan tidak bisa ditarik kembali; terjadi setelah commit atau lewat outbox (GW-9) |

- **Yang dibuka untuk pemeriksaan mesin** (sejalan dengan butir 14 temuan 21, penegakan mekanis lebih dulu): `check` explorer dapat menolak use case tanpa `@Transaction` yang bergantung pada gateway `write` atau `effect`, sehingga UC-7 dan UC-16 dijaga mesin dan status command atau query sebuah use case terbukti, bukan klaim. Inti tidak berubah: arti kunci di data `@Gateway` dibaca dan dicek explorer (CLAUDE.md 4.4, temuan 21 butir 4).
- **Gambarnya di peta komponen:** use case ber-`@Transaction` digambar dengan pelindung di sekeliling kotaknya (seperti tutup logam pada komponen PCB: semua di dalamnya berhasil atau batal bersama); query tanpa pelindung. Kabel menurut jenis gateway: `read` tipis, `write` tebal, `effect` putus-putus dan keluar menembus pelindung, karena efeknya di luar transaksi. Penanda tambahan lain (`@Audit` dan sejenisnya) tampil sebagai label kecil di badan kotak.
- **Selain transaksi:** jawabannya sudah dicatat di temuan 15. Yang sudah punya contoh wrapper: transaksi, audit, logging dan pengukuran waktu, pengamat gateway. Yang belum diatur: identitas dan otorisasi, idempotensi permintaan masuk, percobaan ulang setelah `conflict` atau deadlock, batas waktu, cache, error program, observabilitas (trace id, metrik), dan proses yang melewati beberapa use case. Catatan otorisasi: pemeriksaan "pengguna sudah masuk" cocok untuk wrapper, tetapi aturan hak ("hanya pemilik gudang boleh memindahkan stok") adalah aturan bisnis dan tempatnya di entity. Kalau kelak menjadi penanda tambahan (`@Idempotent`, `@Retry`, dan sebagainya), semuanya tampil sebagai label di kotak.
- **Status:** disetujui pemilik sebagai usulan (2026-12-02). Belum ditulis di `docs/` (UC-7, UC-16, GW-15, GW-16) dan belum ada pemeriksaannya di `check`; dikerjakan tiket 261202154301, yang menjawab bagian UC-16 dari tiket rancangan 261202074101 (penanda tambahan lain tetap dibahas di sana). Penggambarannya ditambahkan ke tiket 261201204101.
- **Keputusan pemilik (2026-12-02):** `kind` wajib di setiap gateway; gateway tanpa `kind` adalah kesalahan `check`.

## 23. Logika di repository dummy prototipe adalah aturan yang disepakati, 2026-12-03

- **Keputusan pemilik (2026-12-03, lewat sesi "Desain aplikasi flash sale"):** logika di dunia contoh prototipe adalah kesepakatan dengan client. Client mencoba mockup dan menyetujui perilakunya, termasuk aturan yang dijalankan dunia contohnya. Contohnya Nukitu: frontend dibekukan sebagai versi yang disepakati, dan dunia contohnya menjalankan logika bisnis sungguhan (batas jawab 10 menit, Mitra pengganti, tarif dan grading, penguncian form pencatatan, uang ditahan dan dilepas).
- **Mengubah** aturan lama (DEV-16, bagian 21 butir 11 dan bagian tahap depan butir 2) yang menyatakan repository dummy tanpa logika bisnis dan aturannya dianggap dugaan. Kini repository dummy boleh menjalankan logika bisnis; logika yang ada saat titik jenuh (DEV-18) adalah aturan yang disepakati; perubahan karena waktu boleh dijalankan logika itu atau diwakili pemilih skenario.
- **Agent modeler** membaca logika dummy, termasuk modul yang dipanggilnya, sebagai sumber aturan dengan bukti berkas dan baris. Yang tidak terbaca dari kode tetap celah (DEV-10) dan tidak dikarang. Satu metode repository sama dengan satu use case tidak berubah.
- Versi plugin skeleto dinaikkan ke 0.2.0.

## 24. Paket tambahan berada di folder `packages/`, 2026-12-04

- **Keputusan pemilik (2026-12-04):** semua paket tambahan di luar inti berada dalam satu folder akar `packages/`: `packages/explorer/` (dulu `explorer/`) dan kelak `packages/express/` (tiket 261204091902). Nama `plugin` dihindari karena repo ini sudah punya plugin Claude Code (`.claude-plugin/`).
- **Yang berubah:** daftar workspace, tsconfig, skrip pemasangan skill, tes, dan semua dokumen, skill, dan agent yang menyebut letaknya. Nama paket (`skeleto-explorer`), perintahnya, dan perilakunya tetap. Bin hasil build kini `dist/packages/explorer/src/cli.js`.
- Penyebutan `explorer/` di bagian-bagian di atas adalah catatan sejarah dan tidak diubah.
- Versi plugin skeleto: 0.3.0 (dinaikkan sekali setelah gelombang keputusan 2026-12-04).

## 25. Tes dipisah dari kode ke folder `test/` yang mencerminkan `src/`, 2026-12-04

- **Keputusan pemilik (2026-12-04, lewat sesi "Desain aplikasi flash sale"):** tes aplikasi tidak lagi ditulis di sebelah kodenya, karena jumlah berkas di folder sumber berlipat. Letaknya `test/` di akar proyek, bersebelahan dengan `src/`, dengan path yang sama di bawahnya: `src/usecase/contract/contract_accept.ts` dites oleh `test/usecase/contract/contract_accept.test.ts`. Hubungannya bisa ditebak mesin tanpa opsi atau konfigurasi.
- **Cakupan:** setiap `*.test.ts` di `test/` (use case, entity, gateway memori) wajib punya berkas sumber di path cerminnya. `main.test.ts` tetap di akar proyek dan tidak diperiksa; berkas pembantu yang bukan tes (pembangun data rekayasa, fixture bersama) bebas dan tidak diperiksa.
- **Pemeriksaan:** `skeleto-explorer check src` mencari di `src/../test`. `*.test.ts` yang masih di dalam `src/` adalah error yang menyebut berkasnya dan letak barunya; `*.test.ts` yatim di `test/` adalah error yang menyebut berkasnya. Berkas sumber tanpa tes tidak dilaporkan (itu urusan cakupan perpindahan, tiket 261201204107).
- **Tes celah** pindah dari `test/gaps.test.ts` ke `gaps.test.ts` di akar proyek, bersebelahan dengan `main.test.ts`, karena tes di `test/` wajib punya pasangan di `src/`.
- **Diselaraskan:** KOM-8 (tabel letak berkas), tabel nama use case dan contoh tesnya di `use-case.md` (UC-13), tes celah di `REVIEW_CHECKLIST.md`, skill `skeleto`, README explorer. Inti Skeleto tidak berubah (tesnya sudah di `test/`).
- Versi plugin skeleto: 0.3.0 (dinaikkan sekali setelah gelombang keputusan 2026-12-04).

## 26. Urutan pengerjaan use case menurut fase, query lalu command, dan seed dari prototipe, 2026-12-04

- **Keputusan pemilik (2026-12-04, tiket 261204091904):** setelah kerangka, use case dikerjakan dalam urutan Core query, Core command, Supporting query, Supporting command, Generic query, Generic command (DEV-22). Kelas area mendahului jenis; Generic dipecah seperti dua kelas lainnya.
- **Query atau command dibaca dari `@Transaction`**, bukan dari jenis gateway, karena kerangka belum punya gateway. Agent modeler menulis `@Transaction` di kerangka pada use case yang mengubah data, dengan bukti prototipe. Setelah gateway ada, `check` menjaga tanda itu: tanpa `@Transaction` dengan gateway `write` atau `effect` adalah error (sudah ada, UC-16), dan `@Transaction` pada use case yang hanya memanggil gateway `read` kini peringatan.
- **Urutan di dalam fase:** query menurut area lalu nama; command Core menurut peta keadaan (kelahiran dari `null`, jalur utama `main: true` menurut urutan anggota `@State`, cabang, lalu command tanpa `transitions`; seri menurut area lalu nama). **Skor kompleksitas tidak dipakai**: skor baru ada setelah kode terhubung ke gateway dan entity, jadi hanya informasi di halaman Complexity.
- **Dummy bertanda `TechDebt`** untuk yang belum diputuskan atau belum ada (alamat peta, payment gateway); sebagian utang Core selesai di fase Supporting, sebagian boleh tersisa sampai Generic selesai.
- **Seed (DEV-23), ditiadakan 2026-12-05 (bagian 35):** data contoh prototipe menjadi konstanta bernama di gateway memori setiap entity, JSDoc menyebut berkas dan baris asal; tes yang butuh data lain memberi datanya sendiri.
- Halaman viewer yang menampilkan urutan ini ada di tiket 261204091905.
- Versi plugin skeleto: 0.3.0 (dinaikkan sekali setelah gelombang keputusan 2026-12-04).

## 27. Notifikasi lewat gateway `effect` sejak awal, ditandai utang, 2026-12-04

- **Keputusan pemilik (2026-12-04, lewat sesi "Desain aplikasi flash sale"):** notifikasi sebagian ada di Core, tetapi ditandai utang dulu. Use case yang kelak memicu notifikasi memanggil gateway `kind` `effect` (misalnya `PublishContractEvent`) sejak awal; implementasi pertamanya kosong dan bertanda `// TechDebt Planned Notifications: <apa yang belum dikirim>`. Celah dengan id dipakai hanya bila belum diputuskan apakah notifikasi dikirim sama sekali.
- **Jalur evolusi:** implementasi gateway diganti outbox atau broker, ditambah controller pendengar (consumer) yang memanggil use case notifikasi; use case pemicunya tidak berubah.
- **Bentuk gateway:** satu per entity, `Publish<Entity>Event`, dengan nama peristiwa dan id entity. Ini bawaan yang disarankan dan keputusan rancangan aplikasi yang bisa diubah saat pengembangan, bukan keharusan yang diperiksa mesin.
- **Pembagian kerja:** agent modeler menulis `// TechDebt Planned Notifications: <siapa diberi tahu tentang apa>` di kerangka use case yang prototipenya menampilkan notifikasi, dengan bukti berkas dan baris di laporannya, tanpa menulis gateway; agent yang membangun use case itu menulis gateway `effect` dan panggilannya.
- **Ditulis di:** GW-18 (`docs/konsep/gateway.md`), baris di `docs/konsep/use-case.md`, `REVIEW_CHECKLIST.md`, skill `skeleto`, dan `agents/modeler.md`. Memilih broker atau outbox dan membangun controller pendengar di luar lingkup.
- Versi plugin skeleto: 0.3.0 (dinaikkan sekali setelah gelombang keputusan 2026-12-04).

## 28. Controller REST dibangkitkan sejak awal sebagai kerangka, di atas paket Express, 2026-12-04

- **Keputusan pemilik (2026-12-04, tiket 261204091902):** seperti entity dan use case, controller wajib ada sejak awal sebagai kerangka (isi boleh kosong) yang sudah memanggil use case-nya, ditulis agent modeler. Kerangka ini menggantikan dokumen kontrak API; dokumentasi menyatu dengan kode. Semua controller dianggap REST; controller pendengar event (consumer) mungkin nanti. Express dulu; OpenAPI dilewati.
- **Letak:** `src/controller/<area>.ts`, satu berkas per area, berisi satu fungsi biasa tanpa penanda Skeleto yang memasang semua route area itu; `main.ts` mengambil use case dari container satu kali (CTL-5) dan memasang semuanya. Daftar controller di explorer ditunda ke tiket sendiri.
- **Route bawaan kerangka:** GET untuk query, POST untuk command (menurut `@Transaction`), path `/<area>/<use case kebab>`; path yang sudah dipanggil prototipe menang.
- **Paket `skeleto-express`** di `packages/express` (privat, bergantung pada `express` 5 sendiri; inti tetap hanya `ts-morph` dan tidak tahu HTTP): satu fungsi `mount` yang memasang satu route, menjawab Response JSON 200, dan menerjemahkan jenis error bisnis (`validation` 400, `not_found` 404, `conflict` 409, `tech_debt` 501, selain itu 500, bisa ditimpa per route). Ia hanya membaca field `kind` pada error, tidak mengimpor kelas error aplikasi.
- **Pertanyaan terbuka batas HTTP** (bentuk isi error, autentikasi dan kepemilikan, idempotensi aksi uang, unggah berkas, paging, kalimat layar) menjadi `TechDebt` atau `Decision` di controller supaya masuk antrean viewer. Perubahan DEV-17 dan tugas modeler dikerjakan tiket 261204092301.
- **Contoh yang menyala dan dites:** `packages/express/example`.
- Versi plugin skeleto: 0.3.0 (dinaikkan sekali setelah gelombang keputusan 2026-12-04).

## 29. Klasifikasi area ditulis di kode, satu berkas per folder area, 2026-12-04

- **Keputusan pemilik (2026-12-04, lewat sesi "Desain aplikasi flash sale"):** pengembangan harus mudah, cepat, dan nyaman, dengan nol dokumen terpisah; dokumentasi menyatu dengan kode. Klasifikasi area (Core, Supporting, Generic) dan alasannya tidak lagi di `docs/AREAS.md`. Setiap folder area di bawah folder use case punya satu berkas bernama sama dengan foldernya (`src/usecase/<area>/<area>.ts`, meminjam cara Java: nama konstruktor sama dengan nama kelas; bukan `area.ts`, bukan `README.md`), untuk sekarang hanya komentar: klasifikasi, alasannya, dan keputusan pemilik. Bentuk kode area selain komentar belum dibayangkan pemilik. Area tanpa use case (misalnya Identity, Generic, dianggap sudah ada) menjadi folder yang hanya berisi berkas areanya.
- **Penanda `@Area` sementara:** klasifikasi dibaca explorer dari satu blok JSDoc di awal berkas (judul, alasan, lalu `@Area {"class": "Core"}`). Pemilik tidak setuju memperkenalkan decorator baru, apalagi untuk komentar, tetapi menerimanya untuk sementara karena explorer menemukannya lebih mudah. `@Area` bukan penanda Skeleto: inti tidak mengenalnya, dan tidak ada fungsi yang menjadi komponen karenanya. Pemilik menolak bentuk ini sebagai final; bentuk pengganti belum ditetapkan.
- **Keputusan lintas area:** ditulis sekali di berkas area yang paling berkaitan sebagai `// Decision <id> (...)`, dan tempat lain merujuknya dengan `(:<id>)` (UTG-9). Tidak ada dokumen kecil untuk keputusan lintas area.
- **Explorer:** `check` menolak folder area tanpa berkas area, dan berkas area yang `class`-nya hilang atau bukan tepat `Core`, `Supporting`, atau `Generic`; use case yang langsung di `src/usecase/` hanya peringatan. `build` menambah halaman Areas (kelas, alasan, keputusan, use case; area tanpa use case tampil "No use cases yet, assumed to exist") dan menyebut area di halaman setiap use case.
- **Diubah:** DEV-5 (judul dan isi), DEV-20, KOM-8 (satu baris tabel), dokumen tahap depan dan pengembangan, `REVIEW_CHECKLIST.md`, agent modeler (menyerahkan berkas area, dengan `// Recommendation` untuk klasifikasi yang menunggu pemilik, bukan tabel), skill `skeleto` dan `discovery`, dan contoh perpustakaan di `packages/explorer/example/` (use case dipindah ke folder area, satu area tanpa use case).
- **Visi dan alternatif yang ditolak (pemilik, 2026-12-04, "setuju semua"):** visi aplikasi ditulis di berkas area Core yang utama; alternatif yang ditolak ditulis di dalam `// Decision` yang bersangkutan sebagai bagian alasannya. Dokumen klasifikasi lama tidak dirujuk lagi oleh aturan mana pun, termasuk DEV-22.
- **Status:** kalimat aturan DEV-5 disetujui pemilik (2026-12-04).
- Versi plugin skeleto: 0.3.0 (dinaikkan sekali setelah gelombang keputusan 2026-12-04).

## 30. Tanda utang notifikasi berpindah ke implementasi gateway saat use case dibangun, 2026-12-04

- **Keputusan pemilik (2026-12-04, tiket 261204125801):** explorer menganggap use case yang masih memuat tanda utang terencana sebagai belum dibangun, jadi tanda `// TechDebt Planned Notifications:` di use case harus hilang saat use case dibangun. Agent yang membangun use case menulis panggilan gateway notifikasi, menghapus tanda dari use case, dan memasangnya pada implementasi gateway yang masih kosong. Dengan begitu viewer menampilkan use case itu sebagai sudah dibangun dan utang notifikasinya tetap terhitung.
- **Ditulis di:** GW-18 (`docs/konsep/gateway.md`), skill `skeleto`, dan `REVIEW_CHECKLIST.md` (use case yang sudah dibangun tidak lagi memuat tanda). Cara explorer mengenali use case belum dibangun tidak diubah.
- **Status:** kalimat tambahan di GW-18 menunggu persetujuan pemilik.
- Versi plugin skeleto: 0.3.0 (dinaikkan sekali setelah gelombang keputusan 2026-12-04).

## 31. Kerangka tes transisi ditulis agent sebelum kode use case, 2026-12-04

- **Keputusan pemilik (2026-12-04, tiket 261204092303, Q1 dan Q2):** agent, dipandu skill `skeleto`, menulis kerangka tes dari `transitions` sebelum menulis kode use case. Tidak ada perintah pembangkit (pembangkit kode sudah dibatalkan, tiket 261118104605); mesin menjaga di sisi pemeriksaan lewat halaman rencana dan viewer tes langsung.
- **Bentuk:** satu `test.todo` (`node:test`) untuk setiap entri `transitions`, bernama `<UseCase>: <State> <from> -> <to>`, di berkas tes yang mencerminkan berkas use case (`test/usecase/<area>/<use case snake>.test.ts`). Tidak dihitung gagal, kuning di viewer; diganti tes `assertTransition` saat use case dibangun.
- **Asumsi pekerja (A1):** kelahiran ditulis `(none)` dan beberapa nilai `from` digabung `|`, seperti pesan `assertTransition`.
- **Ditulis di:** UC-23 (`docs/konsep/use-case.md`), `docs/README.md`, `REVIEW_CHECKLIST.md`, dan skill `skeleto`.
- Versi plugin skeleto: 0.3.0 (dinaikkan sekali setelah gelombang keputusan 2026-12-04).

## 32. Modeler menulis kerangka controller, bukan dokumen kontrak API, 2026-12-04

- **Keputusan pemilik (2026-12-04, tiket 261204092301, melanjutkan bagian 28):** agent modeler dan skill tahap depan menulis kerangka controller REST, satu berkas per area (`src/controller/<area>.ts`, satu fungsi biasa berisi satu route untuk setiap use case area itu), di atas paket `skeleto-express`. Tidak ada dokumen kontrak API; DEV-17 kini berjudul "Batas HTTP ditulis sebagai kerangka controller, bukan dokumen kontrak API".
- **Isi kerangka (pemilik, Q1):** sudah melakukan semua yang dilakukan controller jadi: mengambil use case, menyusun Request, memanggil use case. Bentuk request yang belum pasti diteruskan apa adanya dengan `// TechDebt Planned Controller: <alasan>`; selama use case masih kerangka `Planned` (melempar `tech_debt`), route menjawab 501.
- **Pertanyaan terbuka batas HTTP:** bentuk isi dan kode status error, autentikasi dan kepemilikan, idempotensi aksi uang, unggah berkas, paging, dan kalimat layar ditulis `// TechDebt <id>` di route yang bersangkutan (id dari `skeleto-explorer id`), dan `Decision` setelah pemilik menjawab; antrean viewer menghitungnya seperti celah lain.
- **Aplikasi yang sudah berjalan (pemilik, Q2):** keadaan tidak ideal sebuah aplikasi (misalnya Nukitu) tidak menjadi aturan umum. Aturan, skill, dan modeler tidak menyebut dokumen kontrak lama atau cara memigrasikannya; penyesuaiannya dikerjakan di repo aplikasi itu.
- **Diubah:** DEV-17 dan barisnya di `REVIEW_CHECKLIST.md`, dokumen tahap depan dan pengembangan, `docs/README.md`, agent modeler (keluaran C), skill `discovery` dan `skeleto`, dan contoh perpustakaan di `packages/explorer/example/controller/` (tiga berkas, dihitung antrean).
- **Status:** kata-kata baru DEV-17 dan baris terkaitnya di `tahap-depan.md` menunggu persetujuan pemilik.
- Versi plugin skeleto: 0.3.0 (dinaikkan sekali setelah gelombang keputusan 2026-12-04).

## 33. Selama mengerjakan hanya tes yang terdampak yang dijalankan, 2026-12-04

- **Keputusan pemilik (2026-12-04, tiket 261204091906):** menunggu dan memperbaiki seluruh tes terlalu lambat. Selama mengerjakan agent hanya menjalankan tes yang terdampak perubahan, ditentukan mesin; seluruh suite dan tes integrasi (`main.test.ts`) hanya di gerbang akhir (review atau merge).
- **Rumusan terdampak:** gabungan (a) semua tes di area yang sama dengan berkas yang berubah (`test/usecase/<area>/`) dan (b) semua tes yang terhubung lewat jejak import (menangkap entity dan gateway lintas area); dihitung dari kode setiap kali, tanpa agent, tanpa disimpan.
- **Perintah:** `skeleto-explorer affected <dir> <berkas>...`. Berkas di luar grafik (bukan `.ts`, atau `.ts` di luar `src/` dan `test/`) dan berkas terhapus mencetak semua tes dengan satu baris alasan di stderr; berkas tes yang berubah mencetak dirinya; berkas sumber yang tidak dicapai tes mana pun lewat import dan tidak berada di folder area (`src/config.ts`, `src/wrappers.ts`, `src/main.ts`) juga mencetak semua tes dengan satu baris alasan; tanpa tes terdampak (berkas area tanpa tes di areanya) tidak mencetak apa pun dan keluar 0; `main.test.ts` tidak pernah dicetak.
- **Status:** kalimat aturan lapis tes menunggu persetujuan pemilik. Kerangka tes dari `transitions` dipisah ke tiket 261204092303.
- Versi plugin skeleto: 0.3.0 (dinaikkan sekali setelah gelombang keputusan 2026-12-04).

## 34. Bentuk implementasi gateway ditanyakan kepada pemilik, 2026-12-04

- **Keputusan pemilik (2026-12-04, tiket 261204122701):** bentuk implementasi gateway, database sebenarnya atau memori, ditanyakan sekali per aplikasi sebelum gateway pertama dibangun. Jawabannya berlaku untuk semua entity; pengecualian per entity boleh disebut pemilik dan dicatat agent.
- **Dibangun:** gateway memori selalu dibuat karena tes use case berjalan di atasnya; bila jawabannya database, dibuat juga `src/gateway/<teknologi>/<entity snake>.ts` dengan kontrak yang sama (GW-14), dan `main.ts` memakainya.
- **Seed pada database sebenarnya (ditiadakan 2026-12-05, bagian 35):** konstanta seed (bentuk dan aturan asal-usul sama dengan DEV-23) ditulis di berkas gateway teknologi, dan dimasukkan oleh satu langkah pengisian data yang hanya dijalankan untuk pengembangan dan tes, tidak pernah di produksi.
- **Tempat jawaban:** pertanyaan ditulis dulu sebagai celah `// TechDebt <id>: Gateway implementation: real database or memory?` di `src/config.ts` (masuk antrean viewer); setelah dijawab menjadi `// Decision <id> (TechDebt): Gateway implementation: real database or memory? => <jawaban>` (UTG-6); agent membacanya dan hanya bertanya bila belum ada.
- **Ditulis di:** DEV-23 (judulnya diubah), GW-14, `REVIEW_CHECKLIST.md`, dan skill `skeleto`.
- **Status:** kalimat aturan disetujui pemilik (2026-12-04), dengan perbaikan bentuk Decision di atas.
- Versi plugin skeleto: 0.3.0 (dinaikkan sekali setelah gelombang keputusan 2026-12-04).

## 35. Seed dari prototipe ditiadakan, diganti prinsip data, 2026-12-05

- **Keputusan pemilik (2026-12-05, tiket 261205173401; dikonfirmasi "ya. itu permintaan saya."):** data di prototipe frontend hanya dummy untuk ditunjukkan ke klien, bukan kebenaran. Aturan seed dari prototipe (bagian DEV-23 dari bagian 26 dan 34) ditiadakan sepenuhnya, tanpa aturan peralihan untuk aplikasi lama.
- **Gantinya tiga prinsip data**, dengan kata-kata pemilik, di `docs/README.md` (bagian "Prinsip data") dan diringkas di skill `skeleto`: backend tidak wajib berisi data; yang diuji adalah logic, bukan data; setiap tes menyiapkan data rekayasanya sendiri. Alur, aturan, dan cara layar merangkai kalimat tetap diambil dari prototipe, nilainya tidak.
- **DEV-23** hanya mengatur bentuk implementasi gateway (database atau memori, ditanyakan sekali); judul, isi, dan butir periksanya disesuaikan. Tidak ditaruh di CLAUDE.md.
- Versi plugin skeleto: 0.4.0.

## 36. Riwayat keputusan dan pemetaan nomor lama dari `docs/README.md`, 2026-12-06

Dipindahkan dari `docs/README.md` (keputusan pemilik, 2026-12-06, tiket 261206220801): README itu hanya peta, dan nomor lama (B, T, P) tidak dipakai lagi di aplikasi, jadi `REVIEW_CHECKLIST.md` tidak lagi menunjuk ke tabel ini. Isinya dipindahkan apa adanya; "di bawah ini" dan "di atas" dalam kutipan merujuk ke bagian ini.

## Pemetaan nomor lama ke nomor baru

| Lama | Baru | | Lama | Baru | | Lama | Baru |
| --- | --- | --- | --- | --- | --- | --- | --- |
| B1 | DEV-2 | | T1 | KOM-1 | | P1 | DEV-1 |
| B2 | UC-6 | | T2 | KOM-2, CFG-3 | | P2 | DEV-3 |
| B3 | CTL-4 | | T3 | KOM-3 | | P3 | DEV-4 |
| B4 | CTL-6 | | T4 | KOM-4 | | P4 | DEV-5 |
| B5 | UC-1, GW-1 | | T5 | KOM-5 | | P5 | DEV-6 |
| B6 | UC-2 | | T6 | KOM-6 | | P6 | DEV-7 |
| B7 | UC-3 | | T7 | KOM-7 | | P7 | DEV-8 |
| B8 | UC-4, GW-12 | | T8 | KOM-8 | | P8 | DEV-11 |
| B9 | UC-5 | | T9 | KOM-9 | | P9 | DEV-9 |
| B10 | UC-7, UC-16 | | T10 | KOM-10 | | P10 | DEV-10 |
| B11 | ENT-1 | | T11 | WRP-1 | | P11 | DEV-11, DEV-22 |
| B12 | ENT-2 | | T12 | WRP-2 | | P12 | DEV-14 |
| B13 | ENT-3 | | T13 | GW-5, CFG-2 | | P13 | dicabut 2026-12-13, ke agent-tickets |
| B14 | UC-8 | | T14 | WRP-3 | | P14 | UTG-5 |
| B15 | GW-4 | | T15 | WRP-4, GW-10 | | | |
| B16 | ENT-9 | | T16 | CFG-1 | | | |
| B17 | ENT-4 | | T17 | CTL-5 | | | |
| B18 | UC-9 | | T18 | UC-13 | | | |
| B19 | GW-3 | | T19 | UC-14 | | | |
| B20 | GW-15 | | T20 | ENT-8 | | | |
| B21 | GW-2 | | T21 | KOM-11 | | | |
| B22 | UC-10, GW-2 | | T22 | KOM-12 | | | |
| B23 | UC-11, ACT-3, tabel context di action.md | | T23 | GW-14 | | | |
| B24 | CTL-2 | | T24 | KOM-15 | | | |
| B25 | ENT-5, CTL-3, UTG-2 | | T25 | UTG-1 | | | |
| B26 | CTL-3 | | T26 | dihapus | | | |
| B27 | CTL-1 | | T27 | dicabut 2026-12-13, ke agent-tickets | | | |
| B28 | UC-12, GW-6 | | | | | | |
| B29 | GW-6 | | | | | | |
| B30 | GW-7 | | | | | | |
| B31 | GW-8 | | | | | | |
| B32 | GW-13 | | | | | | |
| B33 | GW-9 | | | | | | |
| B34 | GW-10 | | | | | | |
| B35 | GW-11 | | | | | | |
| B36 | ENT-6 | | | | | | |
| B37 | ENT-7 | | | | | | |

Nomor 1 dari awalan ACT ("setiap action adalah use case atau gateway") dihapus sebagai aturan karena selalu benar dengan sendirinya; nomornya tidak dipakai ulang.

Aturan yang dirumuskan baru dari isi lama: CFG-3 (bagian pengecualian T2), GW-12 (bagian B8), dan UTG-2 (bagian B25). Aturan yang tidak punya padanan lama: GW-17 (jenis gateway, keputusan pemilik, 2026-12-02), GW-18 (notifikasi lewat gateway `effect` bertanda utang, keputusan pemilik, 2026-12-04), ACT-2, ACT-3 (keputusan pemilik tentang context), ACT-4 (keputusan pemilik, 2026-12-02: setiap use case dan gateway memakai `ActionHandler`), WRP-5 (urutan lapisan wrapper), WRP-7 (wrapper yang urutannya penting ditulis di satu berkas), dan UC-16 (use case yang menulis ditandai `@Transaction`, query tidak). DEV-13 menuliskan keputusan pemilik tentang urutan kerja di dalam satu area.

B10 terbagi dua (keputusan pemilik, 2026-11-22): UC-7 mempertahankan "query tidak pernah menulis", dan UC-16 mewajibkan `@Transaction` di setiap use case, termasuk query. Aturan UC-16 diubah (keputusan pemilik, 2026-11-25): hanya use case yang menulis memakai `@Transaction`, query tidak; config `Database` menyerahkan transaksi dari context kalau ada dan koneksi biasa kalau tidak. Tingkat B1 berubah dari Opsional menjadi Wajib sebagai DEV-2 (keputusan pemilik, 2026-11-22).

Seed dari prototipe ditiadakan (keputusan pemilik, 2026-12-05, `TEMUAN.md` bagian 35): bagian seed di DEV-23 dan di catatan di bawah ini tidak berlaku lagi dan tidak diganti aturan peralihan; DEV-23 hanya mengatur bentuk implementasi gateway. Gantinya tiga prinsip data di atas.

DEV-23 diubah (keputusan pemilik, 2026-12-04, `TEMUAN.md` bagian 34): bentuk implementasi gateway, database sebenarnya atau memori, ditanyakan sekali per aplikasi sebelum gateway pertama dibangun, ditulis sebagai celah `// TechDebt` lalu `// Decision <id> (TechDebt)`, dan seed dari prototipe dipakai pada bentuk apa pun.

DEV-22 dan DEV-23 ditambahkan (keputusan pemilik, 2026-12-04, `TEMUAN.md` bagian 26): urutan pengerjaan use case menurut fase dan jenis, dan seed gateway memori dari data contoh prototipe; DEV-19 kini meminta `@Transaction` di kerangka.

DEV-5, DEV-6, DEV-9, dan DEV-11 diubah, dan DEV-15 sampai DEV-20 ditambahkan (keputusan pemilik, 2026-12-01): kode menjadi satu-satunya sumber kebenaran, `docs/CORE.md` tidak ada lagi, `docs/GLOSSARY.md` hanya memuat arti istilah yang tidak jelas dari kode, `docs/AREAS.md` memuat klasifikasi semua area dan keputusan lintas berkas, dan proses berjalan lewat draft, mockup, titik jenuh, kerangka, dan arsip draft.

DEV-5 diubah lagi (keputusan pemilik, 2026-12-04): klasifikasi area dan alasannya tidak lagi di `docs/AREAS.md`, tetapi di berkas area di kode, `src/usecase/<area>/<area>.ts`, hanya komentar; keputusan pemilik tentang area ditulis di sana sebagai `// Decision`, dan `docs/AREAS.md` tidak ada lagi. Penanda `@Area {"class": ...}` di dalamnya dipakai sementara atas keberatan pemilik terhadap penanda baru, dan bukan penanda Skeleto.

Riwayat, sudah digantikan oleh paragraf di bawah: DEV-10 pernah diubah (keputusan pemilik, 2026-11-25, atas permintaan nukitu): nama berkas peta boleh berawalan indeks urutan `NN-` yang bukan bagian dari nama proses, dan id celah tetap seumur hidupnya, unik di seluruh aplikasi, dan dipertahankan ketika celah pindah ke peta lain; nama proses hanya membentuk id saat celah dibuat.

DEV-10, UTG-1, UTG-2, dan UTG-3 diubah, dan ENT-10 sampai ENT-15, UC-17 sampai UC-20, GW-16, KOM-13, KOM-14, serta UTG-6 sampai UTG-9 ditambahkan (keputusan pemilik, 2026-12-01, `TEMUAN.md` bagian 21): celah tidak lagi didefinisikan sebagai id di peta skenario, dan peta JSON bukan sumber lagi. Celah terbuka `// TechDebt <id>`, dijawab `// Decision <id>` di tempat yang sama, asumsi dan rekomendasi ditulis di kode, id 6 karakter acak dari alat (keputusan pemilik, 2026-12-02), dan alur serta konsep dibaca dari penanda JSON, `@Entity`, `@State`, `@Ref`, judul dari baris pertama JSDoc, dan `// Step:`. UTG-2 tetap, dengan id 6 karakter. Peta uang dibuang tanpa aturan pengganti, dan urutan kotak di diagram adalah urusan explorer, bukan aturan. DEV-10 sebelumnya mengatur peta skenario; nomornya tidak dipakai ulang dan isinya diganti.

DEV-16, DEV-17, dan DEV-19 diubah (keputusan pemilik, 2026-12-02, `TEMUAN.md` bagian 21): Skeleto dimulai dari entity dan use case, dan prototipe di luar Skeleto hanya dikenai batasan minimal (DEV-16); DEV-17 yang dulu mewajibkan `import type` kini menyatakan bahwa batas HTTP ditulis sebagai kerangka controller (`TEMUAN.md` bagian 28 dan 32); prototipe bebas bahasa dan tidak diperlakukan khusus menurut bahasanya. Aturan kedua puluh satu dari awalan DEV, yang pernah mewajibkan `import type` untuk prototipe webapp TypeScript, dihapus karena backend menyimpulkan tipenya dari prototipe; nomornya tidak dipakai ulang.

UC-21 ditambahkan (keputusan pemilik, 2026-12-01 dan 2026-12-02): Request dan Response hanya memuat data murni, dan tanggal ditulis teks berformat ISO. Himpunan yang sah disetujui pemilik pada 2026-12-02; `check` di explorer menjaganya.

UC-22 ditambahkan (keputusan pemilik, 2026-12-02, `TEMUAN.md` bagian 21 butir 7): use case berisiko ditandai `"risk": true` di `@UseCase`, dan tes perpindahannya memakai pembantu tes explorer yang menulis hasil ke berkas yang dibaca `build`. UC-19 tetap, nomornya tidak berubah.

UC-23 ditambahkan (keputusan pemilik, 2026-12-04, `TEMUAN.md` bagian 31): sebelum kode use case ditulis, agent menulis satu `test.todo` untuk setiap transisi di berkas tes yang mencerminkannya, dan menggantinya dengan tes `assertTransition` saat use case dibangun.

DEV-16 diubah (keputusan pemilik, 2026-12-03, `TEMUAN.md` bagian 23): repository dummy prototipe boleh menjalankan logika bisnis, dan logika yang ada saat titik jenuh adalah aturan yang disepakati dengan client, bukan dugaan; agent modeler membacanya sebagai sumber aturan dengan bukti berkas dan baris. Yang tidak dijalankan dan tidak tampak tetap menjadi celah. Satu metode repository sama dengan satu use case tidak berubah.

KOM-15 sampai KOM-19 dan DEV-24 ditambahkan, dan UC-14 serta UTG-6 diperluas, atas permintaan pemilik (2026-12-06) supaya pelajaran tentang tes, penanda keputusan, dan hasil `check` dari pekerjaan aplikasi menjadi aturan umum: tes yang berdiri sendiri, tidak bergantung pada jam dinding, penjaga yang memeriksa sendiri, cabang yang tesnya terbukti bisa gagal, pembanding yang tidak disamakan, `Decision` yang hanya memuat jawaban pemilik, dan `check` tanpa peringatan baru. Aturan yang hanya berlaku untuk satu aplikasi ditulis di `CLAUDE.md` aplikasi itu (DEV-24).

DEV-16 diperketat dan DEV-25 sampai DEV-31 ditambahkan (keputusan pemilik, 2026-12-07), dari studi kasus satu aplikasi yang kode prototipenya diteruskan menjadi frontend: di awal prototipe pemilik memutuskan apakah kodenya diteruskan, dan jawabannya ditulis di `CLAUDE.md` aplikasi (DEV-25). Hanya kalau diteruskan, prototipe terbagi empat tempat (layar, kontrak, dummy dalam satu folder yang dibuang utuh, API) dan yang tetap dipakai tidak tinggal di folder dummy (DEV-26), layar hanya mengenal kontrak dan dummy dipilih di satu titik perakitan (DEV-27), tes penjaga impor ada sejak hari pertama (DEV-28), aturan dummy ditulis sebagai keputusan pada titik jenuh dan backend dites dari tulisan itu, tidak pernah dibandingkan dengan dummy (DEV-29), aplikasi tidak membawa mode demo dan demo ditandai di git (DEV-30), dan integrasi selesai ketika menghapus folder dummy dan mengubah titik perakitan sudah cukup dengan semua tes hijau (DEV-31). Mockup yang dibuang hanya dikenai DEV-16. Aturannya berlaku untuk aplikasi dan bahasa frontend apa pun; tidak ada aplikasi yang disebut di `docs/`.

CTL-2 diperluas dan CTL-7 serta CTL-8 ditambahkan (keputusan pemilik, 2026-12-07), untuk setiap aplikasi, apa pun nasib prototipenya: frontend memegang logika untuk menjalankan dirinya sendiri (state layar, navigasi, penyajian data) dan semua validasi sederhana (CTL-7); proses bisnis hanya ada di backend (CTL-8); backend tidak mempercayai frontend dan memeriksa input lagi, karena jalan masuknya bisa dipanggil langsung (CTL-2). Pemilik menolak rumusan "layar tidak memutuskan dan tidak menghitung aturan bisnis; ia menampilkan yang dikembalikan backend": frontend jelas boleh punya logika sendiri.

DEV-29, DEV-31, dan UTG-7 diubah (keputusan pemilik, 2026-12-07): folder dummy tidak boleh dihapus sebelum setiap `Recommendation` yang diambil darinya dijawab pemilik dan setiap yang dikonfirmasi punya tes backend. Jawaban "aturan itu tidak dipakai" sah dan ikut dicatat. Tanpa syarat ini, aturan yang belum dikonfirmasi tidak punya tes, dan buktinya hilang bersama kode dummy.

DEV-26 sampai DEV-29 dan DEV-31 diubah (keputusan pemilik, 2026-12-26): aturan bisnis yang dijalankan dummy tinggal di berkasnya sendiri sebagai fungsi murni, tempat kelima di samping layar, kontrak, dummy, dan API; dummy hanya mengambil, menanyakan aturan, dan menyimpan. Sebabnya satu aplikasi yang aturannya tercampur dengan data contoh di berkas dummy, karena tidak ada tempat lain yang disediakan. Folder dummy boleh satu per area.

KOM-17 dilonggarkan untuk prototipe yang diteruskan (keputusan pemilik, 2026-12-26): sebelum integrasi, kontrak, mock, dan layar mengikuti takaran tes di skill `frontend`; aturan bisnis dan tes penjaga tetap penuh.

Titik jenuh per tahap (DEV-18) dan integrasi per area (DEV-31) diusulkan dan **ditolak pemilik** (2026-12-26): "Karena saya tidak ingin bolak-balik development backend dan frontend lagi. Saya mau menyelesaikan semua frontend, kemudian baru membuat backend." Kedua aturan tetap seperti semula; jangan diusulkan lagi tanpa alasan baru.

## 37. Catatan terbuka yang dipindahkan dari `docs/`, 2026-12-06

Dokumen di `docs/` dibaca di repo aplikasi, tempat TEMUAN.md dan tiket tidak ada, dan hanya memuat yang mengikat. Catatan berikut dulu ada di dokumen aturan dan belum diputuskan pemilik:

- **Kontrak dengan alat luar** (dulu di `docs/teknis/komponen.md` dan `use-case-gateway-bawaan.md`): bagian mana dari kebutuhan penjejak yang diformalkan di sisi Skeleto (`ctx.data.transaction`, `ctx.data.afterCommit`, bentuk `BusinessError`, pola teks penanda utang, alias `ActionHandler<Input, Output>`). Lihat temuan 14.
- **Wrapper siap pakai dari Skeleto** (dulu di `docs/teknis/wrapper.md`): belum diputuskan; sekarang tetap kode contoh di README. Lihat temuan 12.
- **Controller** (dulu di `docs/konsep/controller.md`): apakah Skeleto kelak mengenal controller, consumer event, OpenAPI, dan kerangka kerja HTTP lain; daftar controller di explorer ditunda.
- **Ubiquitous language per bounded context** (dulu di `docs/proses/tahap-depan.md`): aturan "satu kata untuk satu hal" berlaku untuk seluruh aplikasi, lebih ketat dari DDD; belum diputuskan. Lihat temuan 16.
- **Identitas dan otorisasi** (dulu di `docs/proses/tahap-depan.md`): belum punya aturan. Lihat temuan 15.
- **Ukuran inti** (dulu di `docs/teknis/use-case-gateway-bawaan.md`): pemilik minta diingatkan. Lihat temuan 1.
- **Bentuk penanda `@Area`** (dulu di `docs/proses/tahap-depan.md`, DEV-5): dipakai sementara; pemilik menolaknya sebagai bentuk final dan bentuk pengganti belum ditetapkan. Lihat bagian 29 (butir "Penanda `@Area` sementara"). Sampai ada penggantinya, docs/ menyatakan bentuk ini tanpa catatan sementara.
- Tanda "Usulan, belum diputuskan pemilik" dihapus dari `docs/README.md`: tidak ada aturan yang memakainya.

## 38. Tes kombinasi dan halamannya dihapus, 2026-12-08

Keputusan pemilik 2026-12-08 membalik keputusan 2026-12-02 yang menambahkan tes kombinasi (arah awalnya di bagian 21 butir 10): pembantu `assertCombination`, halaman Combinations di viewer, dan semua penyebutannya di aturan dan alat dihapus (tiket 261208233601). Alasannya: audit pemakaian menemukan tidak satu pun tes kombinasi ditulis di aplikasi mana pun (`audit/AUDIT_PEMAKAIAN.md`). Tes perpindahan (`assertTransition`, UC-22) tetap dan perilakunya tidak berubah.

## 38. Pemangkasan pertama aturan bernomor, 2026-12-08

- **Keputusan pemilik (2026-12-08, tiket 261208220201):** aturan dipangkas bertahap, mulai dari yang tidak punya jejak pemakaian (`audit/AUDIT_PEMAKAIAN.md`).
- **Dihapus:** WRP-6 (opsional), beserta contoh wrapper pengamat gateway di README. Fitur `@Wrapper`, wrapper transaksi, dan wrapper audit tetap. Catatan lama yang menyebut wrapper itu (temuan 12) adalah riwayat.
- **Digabung:** UC-15 ke dalam KOM-15; DEV-15 ke dalam DEV-20.
- **Tetap:** DEV-20, ENT-9, GW-14, DEV-19.
- Nomor WRP-6, UC-15, dan DEV-15 tidak dipakai ulang. Penyebutannya di catatan yang lebih lama adalah riwayat.

## 39. Code labels pindah ke agent-tickets, 2026-12-13

- **Keputusan pemilik (2026-12-13, catatan proses pengembangan §112 butir 8):** label yang sudah diadopsi agent-tickets tidak didobel di Skeleto. Aturan dan dokumen label Skeleto diganti rujukan ke spesifikasi agent-tickets, bab "Code labels" (aturan LBL-...), dan alatnya `agt labels`; pemeriksaan label dan tampilan antrean label di explorer dicabut. Komentar label di kode dibiarkan dan dibaca `agt labels`.
- **Dicabut:** UTG-3, UTG-4, UTG-6, UTG-7, UTG-8, dan UTG-9. UTG-1 kini hanya meminta label agent-tickets di tempat yang bersangkutan. Nomor yang dicabut tidak dipakai ulang; penyebutannya di catatan yang lebih lama adalah riwayat.
- **Tetap milik Skeleto:** UTG-2 (penolakan `tech_debt` yang membawa id celah), UTG-5 (kerangka `Planned` dan pemeriksaannya di explorer `check`), Entity, UseCase, Gateway, explorer `read` dan `build`.
- **Explorer:** pemeriksaan bentuk, id, rujukan, dan nomor tiket di label (`check/id.ts`, `check/ticket.ts`), hitungan antrean di keluaran `check` (`check/queue.ts`), perintah `skeleto-explorer id`, dan halaman Queue dihapus. Daftar use case berisiko yang belum terbukti, yang dulu satu tab halaman Queue, kini halaman sendiri, `unproven.html` (Not proven).

## Keputusan pemilik 2026-12-24 (penilaian rules)

- Gateway memori tidak lagi diwajibkan: gateway langsung ke database sebenarnya, pengganti sementaranya SQLite (DEV-23, GW-14). Karena itu nama SQLite boleh disebut di `docs/`.
- Semua use case yang mengubah keadaan punya tes perpindahan, tidak hanya yang berisiko (UC-19).
- Identitas pelaku diatur sekarang (CTL-9).
- Tidak boleh ada aturan yang saling bertentangan: penyaringan status turunan (ENT-7), aturan frontend (docs/README.md), nama use case (DEV-16, KOM-7).
- Penyederhanaan: field tanpa judul tidak lagi diperingatkan; bukti bisa gagal (KOM-17) hanya untuk penolakan bisnis, use case berisiko, dan tes penjaga; `SKILL.md` satu baris per pengingat.
