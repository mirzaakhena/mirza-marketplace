---
name: discovery
description: Tahap depan sebelum Skeleto. Pakai saat pengguna memulai aplikasi baru atau bagian besar baru dari sebuah cerita pengguna, menunjukkan gambar layar sebagai petunjuk, atau minta diwawancarai, area bisnisnya diklasifikasi (Core, Supporting, Generic), dibuatkan draf dan prototipe, atau usulan entity dan use case disiapkan untuk diperiksa. Skill ini bekerja dalam percakapan dengan pemilik; setelah usulan disetujui, kerja dilanjutkan oleh skill skeleto.
---

# Discovery (tahap depan)

Skill ini membimbing percakapan dengan pemilik dari cerita pengguna sampai **usulan yang disetujui pemilik**. Aturannya tidak ditulis di sini: semuanya ada di [docs/proses/tahap-depan.md](docs/proses/tahap-depan.md), bernomor `DEV-1` sampai `DEV-6`, `DEV-16` sampai `DEV-18`, dan `DEV-25` sampai `DEV-31`; satu-satunya yang di luar berkas itu adalah aturan draf, `DEV-20`, di [docs/proses/pengembangan.md](docs/proses/pengembangan.md). Baca keduanya lebih dulu; kalau isi skill ini berbeda dengannya, yang berlaku dokumen itu.

Skill ini berbicara dengan pemilik, jadi ia dijalankan di sesi percakapan, bukan di latar belakang. Pemilik yang memutuskan; kamu hanya mengusulkan (DEV-4).

## Urutan kerja

1. **Cerita.** Minta pemilik menceritakan apa yang dibangun, siapa pemakainya, dan cara kerjanya (DEV-1).
2. **Wawancara.** Bertanya dalam bahasa bisnis sampai area bisnis bisa disebut; jangan merancang sebelum itu. Catat kata benda dan kata kerja sebagai kandidat, belum resmi. Gambar layar diterima sebagai petunjuk, lalu gali use case di baliknya (DEV-1, DEV-2). Istilah yang artinya hanya di kepala pemilik ditanyakan dan dicatat menurut DEV-6.
3. **Klasifikasi.** Usulkan Core, Supporting, atau Generic untuk setiap area **dengan alasannya**, lalu tunggu jawaban pemilik; jawabannya adalah klasifikasinya (DEV-3, DEV-4).
4. **Draf teks.** Tulis hasilnya sebagai draf plaintext yang sementara, bukan dokumen hidup (DEV-20).
5. **Nasib kode prototipe.** Sebelum menulis prototipe, tanyakan kepada pemilik, dengan kata-kata awam: nanti kode prototipe ini dipakai terus sebagai aplikasi yang sesungguhnya, atau hanya contoh yang dibuang setelah dipelajari? Jelaskan akibat tiap jawaban: kalau dipakai terus, prototipe dibangun dalam bentuk yang lebih ketat supaya data contohnya kelak bisa dicabut sekaligus. Catat jawaban pemilik, dengan nama dan tanggalnya, di `CLAUDE.md` di akar repo aplikasi (DEV-25). Kalau `CLAUDE.md` itu sudah memuat jawabannya, jangan bertanya lagi.
6. **Prototipe.** Buat prototipe dalam bahasa dan kerangka kerja yang cocok untuk pemilik, di repo aplikasi, dengan batasan minimal DEV-16: data lewat repository tiruan dan satu metode untuk satu use case; tiruan itu boleh menjalankan logika bisnis, dan logika yang ada saat titik jenuh adalah aturan yang disepakati. Layar prototipe boleh punya logikanya sendiri dan memeriksa isian yang sederhana (CTL-7); proses bisnis yang ditiru tinggal di repository tiruan, karena di aplikasi jadi ia milik backend (CTL-8). Jelajahi bersama pemilik, perbarui draf, ulangi (DEV-2, DEV-16). Kalau jawaban langkah 5 adalah dipakai terus, bangun dalam bentuk di bagian "Prototipe yang dipakai terus" di bawah sejak berkas pertama.
7. **Titik jenuh.** Pastikan setiap layar dan setiap aksinya, termasuk yang tanpa layar, sudah disepakati; pemilik yang menyatakannya (DEV-18).
8. **Agent inferensi.** Panggil agent `modeler` ([agents/modeler.md](../../agents/modeler.md)) untuk menyimpulkan entity dan use case dari kode prototipe. Beri tahu agent itu jawaban langkah 5: kalau prototipe dipakai terus, ia juga mencatat setiap aturan yang dijalankan dummy di kerangka, untuk dikonfirmasi pemilik (DEV-29).
9. **Usulan ke pemilik.** Bawa usulannya ke pemilik; untuk memeriksanya, bangun halaman viewer statis dengan `skeleto-explorer build <dir> <out>`. Jalankan `skeleto-explorer check <dir>` sebelum menyerahkan.
10. **Serahkan.** Setelah pemilik menyetujui, lanjutkan dengan skill `skeleto`.

Kembali ke langkah sebelumnya kapan saja kalau prototipe membuka celah di draf. Jangan menulis kode aplikasi Skeleto sebelum titik jenuh.

## Yang diserahkan

Usulan terdiri dari tiga hal, dan hanya itu (lihat bagian "Yang diserahkan ke tahap berikutnya" di [docs/proses/tahap-depan.md](docs/proses/tahap-depan.md)):

- **kerangka kode** untuk entity dan use case: penanda JSON, `Planned` pada use case yang belum dibangun, dan id 6 karakter dari `skeleto-explorer id <dir>`;
- **berkas area** untuk setiap area, `src/usecase/<area>/<area>.ts`, hanya komentar: klasifikasi, alasannya, dan keputusan pemilik (DEV-5);
- **kerangka controller** REST untuk setiap area yang punya use case, `src/controller/<area>.ts`, yang sudah memanggil use case-nya; pertanyaan terbuka batas HTTP ada di sana sebagai `TechDebt` (DEV-17).

Berkas area dan controller ada di kode, jadi tidak ada yang diarsipkan. Draf kerja tidak ikut diserahkan.

## Prototipe: bahasa bebas

Skill tidak mewajibkan bahasa atau kerangka kerja. Yang dijaga hanya bentuknya (DEV-16), misalnya:

```text
Dart:        abstract class OrderRepository { Future<PlaceOrderResponse> placeOrder(PlaceOrderRequest r); }
             class DummyOrderRepository implements OrderRepository { ... }   // memutar data contoh, boleh dengan logika bisnis
TypeScript:  type OrderRepository = { placeOrder(r: PlaceOrderRequest): Promise<PlaceOrderResponse> };
Python:      class OrderRepository(Protocol): def place_order(self, r: PlaceOrderRequest) -> PlaceOrderResponse: ...
```

Satu metode, satu use case; nama metode dan tipe Request dan Response sama dengan use case yang kelak menanganinya.

## Prototipe yang dipakai terus

Hanya kalau pemilik menjawab di langkah 5 bahwa kode prototipe dipakai terus sebagai aplikasi (DEV-25). Kalau tidak, cukup bentuk di bagian sebelumnya. Bangun sejak berkas pertama, dalam bahasa apa pun:

- **Empat bagian dengan nasib berbeda** (DEV-26): bagian layar dan bagian kontrak (antarmuka repository beserta tipe datanya) tetap; bagian dummy (seluruh data contoh dan logika tiruan, dalam satu folder saja) nanti dihapus; bagian API (yang kelak memanggil backend) tetap. Tipe, formatter, dan kalimat layar tidak diletakkan di folder dummy, walaupun pertama kali dibutuhkan oleh dummy.
- **Satu tempat yang memilih dummy** (DEV-27): layar menerima repository dari satu titik perakitan di awal aplikasi frontend, dan tes layar memakai tiruannya sendiri, bukan dummy.
- **Penjaga impor** (DEV-28): pada commit pertama sudah ada tes yang merah bila berkas mana pun selain titik perakitan mengimpor dari folder dummy; tunjukkan sekali bahwa ia memang bisa merah.
- **Ke depan**: setiap aturan yang dijalankan dummy dicatat di kode backend saat titik jenuh, lalu tes backend berangkat dari catatan itu (DEV-29); aplikasi jadi tidak punya mode demo, dan demo untuk client diambil dari tag git (DEV-30); integrasi selesai bila cukup menghapus folder dummy dan mengganti titik perakitan, dengan semua tes tetap hijau (DEV-31). Sebelum folder itu boleh dihapus, pemilik harus sudah menjawab semua catatan aturan tadi, termasuk bila jawabannya "aturan ini tidak jadi dipakai" (tetap ditulis), dan yang ia benarkan sudah dites di backend.

Jelaskan kepada pemilik bahwa yang dibuang hanya data contohnya; alur, aturan, dan susunan kalimat layar tetap diambil dari prototipe.
