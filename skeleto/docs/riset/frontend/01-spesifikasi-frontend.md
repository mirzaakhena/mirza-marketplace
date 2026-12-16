# Draft: spesifikasi frontend yang siap dimodelkan

Status: draft dari pilot area `payout` Nukitu (2 modeler + 2 reviewer independen). Belum diuji balik.

Tidak terikat bahasa atau framework. "Interface backend" berarti interface, protocol, trait, atau abstract class, menurut bahasanya. Semua aturan dipenuhi di kode; tidak ada file dokumentasi tambahan.

## Ukuran

Modeler harus bisa menjawab lima pertanyaan hanya dengan membaca interface backend, tanpa menelusuri mock: apa yang bisa dilakukan, oleh siapa, data apa yang kembali, bagaimana ia bisa gagal, dan bagaimana layar tahu datanya berubah.

## Aturan

### FE-1. Satu interface backend per aktor, terpisah dari mock
Semua akses data dari layar lewat interface itu. Interface dan tipenya tinggal di tempat yang tidak ikut terhapus saat mock dibuang. Satu method = satu use case.
- Bukti pilot: interface yang rapi adalah faktor terbesar bagi kedua modeler. Tetapi tipenya tinggal sefolder dengan mock (`world/`), jadi menghapus mock akan menghapus kontraknya.

### FE-2. Setiap method menyebut penolakannya di tipenya
Union `code` per method, lengkap dengan `field` dan `fill`, ditulis dalam urutan pemeriksaan. Bukan `code: string`.
- Bukti: kedua modeler harus menelusuri 4-5 lapis file untuk satu method (`rules.ts:5683` sampai `partner_balance.ts`).

### FE-3. Satu bentuk kegagalan untuk semua method
Satu amplop hasil, satu bentuk penolakan. `null`, `undefined`, atau daftar kosong tidak dipakai untuk menyatakan "tidak ditemukan".
- Bukti: empat bentuk di satu area (`errors`, `refused`, `reason`, `undefined`); kedua modeler terpaksa meminjam kode `partner_not_found`.

### FE-4. Interface membawa fakta, layar menyusun kalimat
Tidak ada judul, detail, label waktu ("Kemarin"), atau alasan tombol terkunci yang datang sebagai teks jadi. Yang datang adalah nilai dan kode.
- Uji: setiap variabel di dalam kalimat yang tampil harus ada sebagai field di hasil method.
- Bukti: jam dan tarif di riwayat Saldo tersembunyi di dalam kalimat buatan mock (`partner_ledger.ts`).

### FE-5. Nilai enum adalah kode, label tampil lewat mapping
Layar tidak mencetak nilai status langsung. Ada satu mapping nilai ke label di frontend, seperti mapping `code` ke kalimat.
- Bukti: status penarikan `"Diajukan"` sekaligus nilai state dan teks layar (`{w.status}`). Tidak satu pun dari empat agent mengangkatnya; ketemu hanya lewat kunci jawaban. Karena itu harus eksplisit.

### FE-6. Setiap perubahan data punya operasi bernama, dan query murni
Termasuk yang dipicu sistem, waktu, atau kejadian di area lain. Membaca tidak pernah mengubah data, juga di mock.
- Bukti: "uang masuk ke Saldo" tidak punya method; terjadi di `settle()` yang ikut jalan saat Saldo dibaca.

### FE-7. Cara layar menjadi segar adalah bagian dari kontrak
Setiap command menyatakan bacaan mana yang basi sesudahnya, dan setiap data yang bisa diubah aktor lain menyatakan bagaimana layar mengetahuinya.
- Bukti: tombol Batalkan tidak memuat ulang apa pun dan hanya bergantung pada `subscribe` milik mock. Dengan REST, kartu akan tetap "Diajukan" sesudah sukses.

### FE-8. Setiap method menyebut siapa yang boleh memanggil
Termasuk mode lihat-sebagai, preview, dan hanya-baca. Identitas pemanggil datang dari sesi; id milik orang lain adalah argumen yang eksplisit.
- Bukti: Admin memanggil `saldo()` milik Mitra lewat tab "Tampilan aplikasi". Tidak terlihat dari interface Mitra.

### FE-9. Data area lain di sebuah layar dinyatakan
Bacaan gabungan (daftar, beranda, laporan, lencana) menyebut field mana yang berasal dari area mana.
- Bukti: kolom "Saldo tersedia" di Daftar Mitra adalah data `payout`, tetapi tidak muncul kalau orang hanya membaca method `payout`.
