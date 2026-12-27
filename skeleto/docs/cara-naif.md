# Cara naif: aturan yang dikecualikan

Dokumen ini untuk **reviewer dan pemilik**. Agent yang menulis use case dengan cara naif tidak membacanya: petunjuknya lengkap di [skill `naive`](../skills/naive/SKILL.md), yang menyatakan aturannya sendiri tanpa merujuk folder ini.

## Definisi

**Cara naif** adalah cara menulis backend yang menangani sedikit kasus: alur utama jalan dari ujung ke ujung di database sebenarnya, dan kasus lain ditunda. Struktur Skeleto tidak berubah: controller -> use case -> gateway -> config, dengan aturan bisnis di entity.

## Kapan berlaku

Hanya di aplikasi yang `CLAUDE.md`-nya menyatakan backendnya ditulis dengan cara naif (DEV-24). Kalimatnya ada di bagian akhir skill. Tanpa kalimat itu, seluruh aturan di folder ini berlaku apa adanya. Satu aplikasi memakai satu cara, tidak keduanya.

## Aturan yang dikecualikan

Isi asli setiap aturan ada di dokumennya; kolom kedua hanya menyebut bagian yang dilanggar.

| Aturan | Bagian yang dilanggar | Selama cara naif |
| --- | --- | --- |
| UC-13 | Tes use case memakai fake buatan tangan | Tes memanggil `impl` dengan gateway Postgres; yang ditetapkan tes hanya waktu, id baru, dan layanan luar |
| UC-12, GW-6, GW-7 | Baca-putuskan-tulis dilindungi dari perubahan bersamaan, dan entity yang diubah dikunci | Tidak ada kunci; penulis terakhir menang. Utangnya ditulis sekali di `src/config.ts` |
| GW-8 | Setiap keunikan dijaga penyimpanan | Hanya id dan gerakan uang. Keunikan lain dari aturan bisnis baru dijaga kalau alur utama membutuhkannya |
| GW-19 | Setiap gateway penjaga keunikan dites dengan dua transaksi bersamaan | Hanya untuk tabel gerakan uang, sekali di fondasi |
| KOM-17 | Setiap cabang baru punya tes, dan penolakan serta use case berisiko dibuktikan bisa gagal | Satu tes alur utama per use case |
| UC-19, UC-22, UC-23 | Setiap transisi terbukti, nilai uang use case berisiko terbukti, dan `test.todo` ditulis sebelum kode | Satu `assertTransition` untuk transisi utama; `check` tetap menuntutnya. Tanpa kerangka tes |
| DEV-14 | Core selesai ketika setiap cabangnya punya tes | Selesai berarti alur utamanya jalan dan satu tesnya hijau |
| DEV-29, DEV-31 | Setiap aturan prototipe yang dikonfirmasi punya tes backend, dan sebelum itu folder dummy tidak dihapus | Tesnya ditunda. Larangan menghapus folder dummy tetap berlaku sampai tesnya ada |
| CTL-9 | Kepemilikan diputuskan fungsi entity, dan ada tesnya | Dibandingkan langsung di use case, dalam satu syarat dengan "tidak ada". Kodenya wajib, tesnya ditunda |
| UC-3 | Use case tidak memegang satu pun aturan bisnis | Satu-satunya yang boleh: perbandingan pemilik di atas |
| KOM-19 | Perubahan tidak menambah peringatan `check` | `check` cukup tanpa error |
| DEV-10, UTG-2 | Yang belum diputuskan ditulis sebagai celah, dan cabangnya menolak dengan `tech_debt` | Pilih yang masuk akal dan tulis `Assumption`, kalau alur utama membutuhkannya; selain itu dilewati |
| UTG-1 | Setiap utang ditandai di tempatnya | Yang ditandai per use case hanya yang khusus use case itu dan menyangkut uang atau login; utang umum ditulis sekali |
| DEV-8 | Pemilik menyetujui cara menangani kebutuhan dari area lain | Agent langsung membuat pengganti di balik kontrak, bertanda `TechDebt Planned Gateway`, yang menolak menyala di produksi |
| DEV-7, DEV-11, DEV-13, DEV-22 | Core dulu sampai tuntas, satu use case setiap kali, satu area satu sesi, menurut fase | Banyak use case sekaligus, lintas area |
| DEV-32 | Hanya sesi pemilik yang mengubah entity dan kontrak gateway bersama | Setiap agent boleh menambah fungsi entity, field, dan gateway yang belum ada, sesudah mencarinya. Yang berarti sama disatukan belakangan |

Dua hal kecil di contoh skill juga menyimpang, bukan karena caranya naif, melainkan mengikuti rancangan yang disetujui dan contoh explorer: parameter `getNow` untuk tipe `Now` (KOM-6), supaya hasilnya bisa dinamai `now`; dan nama use case kata kerja lebih dulu, seperti `ApproveLoan` (KOM-7). Agent memakai nama yang sudah ada di kerangka.

GW-15 bersifat opsional: gateway standar di sini menangani satu entity per panggilan, dan gateway yang mengambil banyak tidak membatasi jumlah hasilnya. Penyaringnya yang wajib. Daftar penuh (`FindAll<Entity>s`) juga dibuat generator, kecuali untuk entity berisi rahasia. Use case hanya memakainya kalau aktornya boleh melihat data semua orang atau datanya terbuka untuk umum, dan tidak pernah untuk menyaring sendiri data milik pemanggil. `skeleto-explorer gateway-use` menjaganya, dan mendaftar gateway yang tidak dipakai use case mana pun supaya bisa dibersihkan di akhir.

## Yang tetap berlaku

Semua aturan lain tetap berlaku. Yang paling mudah disangka ikut ditunda, padahal tidak:

- **kepemilikan** di kode: data orang lain dijawab sama seperti data yang tidak ada (CTL-9). Ini juga berlaku untuk daftar yang disaring dengan id dari Request, dan untuk data yang tidak menyimpan pemiliknya: yang diperiksa pemilik induknya;
- **transaksi** pada setiap use case yang menulis (UC-16, WRP-2 sampai WRP-4);
- **bayar ganda**: kunci unik di tabel gerakan uang (GW-8);
- efek di luar database yang menunggu commit (GW-9), dan gateway `effect` yang dipanggil sejak awal untuk notifikasi (GW-18);
- waktu dan id dari gateway (UC-10), dan ditetapkan di tes (UC-14);
- satu tes yang menyalakan aplikasi (KOM-11).

## Yang harus lunas sebelum rilis

Kunci unik hanya menangkap gerakan uang dari sumber yang **sama**. Dua penarikan berbeda yang datang bersamaan bisa sama-sama lolos pemeriksaan saldo. Use case seperti itu bertanda `TechDebt Shortcut release: <isi>` (`release` kata tetap, bukan nama milestone), dan UC-12 serta GW-6 berlaku lagi untuknya sebelum aplikasi dipakai pengguna sungguhan.

## Cara mereview

Temuan dinilai terhadap skill `naive`. Kasus yang menurut skill dilewati bukan temuan. Pelanggaran atas aturan yang tidak ada di tabel di atas tetap temuan.
