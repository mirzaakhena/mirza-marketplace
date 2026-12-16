# Uji balik: frontend payout yang sudah dirapikan

Dijalankan 16 Desember 2026, sesudah [pilot baseline](04-pilot-payout.md).

## Cara

1. Satu agent merapikan frontend `payout` di salinan Nukitu mengikuti [FE-1 sampai FE-9](01-spesifikasi-frontend.md). 23 menit, 53 file (+1308/−553), typecheck lulus, 1992/1992 tes (1987 lama + 5 baru).
2. Dua modeler (C, D) dan dua reviewer pada hasilnya, dengan brief, `modeler.md`, dan cara isolasi yang **sama persis** dengan baseline. Satu-satunya yang berubah: frontendnya. Folder `riset/` tidak ikut disalin ke `panduan/`.

## Hasil

| | Sebelum (A, B) | Sesudah (C, D) |
| --- | --- | --- |
| Mode Admin "lihat sebagai Mitra" dimodelkan oleh modeler | 0 dari 2 | **2 dari 2** (3 use case masing-masing) |
| `status` tersimpan di entity `Withdrawal` | 1 dari 2 | 2 dari 2 |
| "Uang masuk ke Saldo" | disimpulkan dari efek samping mock | terbaca dari kontrak (`system.ts`) |
| `partner_not_found` di bacaan Admin | kode dipinjam dari tempat lain | terbaca dari kontrak |
| Daftar penolakan | lengkap, tetapi ditelusuri lewat 3-5 lapis | lengkap, "tinggal diverifikasi" |
| Gap yang dibuat | 20, 26 | 23, 22 |
| Durasi modeler (detik) | 287, 335 | 324, 264 |
| Token modeler (ribu) | 299, 336 | 335, 272 |
| Temuan reviewer | 5, 5 | 7, 6 |

Jumlah temuan reviewer tidak turun. Jenisnya yang bergeser, lihat di bawah.

## Temuan reviewer sesudah dirapikan, menurut penyebabnya

| Penyebab | Temuan | Obatnya |
| --- | --- | --- |
| Skeleto | `BusinessError` tidak bisa membawa `code`, `field`, `fill` | ubah Skeleto; frontend dan modeler tidak bisa menutupnya |
| Modeler | route Sistem yang menambah uang ter-mount dengan body mentah (C) | aturan di `modeler.md` |
| Modeler | dua use case baca Admin tanpa `adminId`, jadi `admin_not_found` tidak bisa diputuskan (D) | aturan di `modeler.md`: setiap penolakan punya input yang memungkinkannya |
| Modeler | Gap yang sudah dijawab kode (C, D) | aturan di `modeler.md` |
| Modeler | konversi di kawat tidak dicatat: waktu ms vs ISO, kapitalisasi filter (C, D) | aturan di `modeler.md` |
| Frontend | `read_only` ada di kontrak, tetapi cara backend tahu sesi itu hanya-baca tidak dinyatakan (C, D) | pertegas FE-8 |
| Frontend | data payout yang dibaca area lain tetap tidak termodelkan (C, D, juga A, B) | FE-9 sebagai komentar **tidak bekerja**; butuh sapuan antar area atau daftar terstruktur |

## Kesimpulan

Spesifikasi frontend bekerja. Kesalahan yang berasal dari "modeler tidak bisa melihat" hilang dengan modeler yang sama persis. Yang tersisa terbagi jelas ke tiga tempat: satu perubahan Skeleto, beberapa aturan modeler, dan dua aturan FE yang perlu dipertegas.

## Revisi usulan untuk aturan FE

Belum dibahas dengan pemilik.

| Aturan | Status sesudah uji | Revisi |
| --- | --- | --- |
| FE-1 interface per aktor | terbukti | sebut aktor Sistem sebagai interface sendiri; satu pintu per area, pintu lama dihapus |
| FE-2 kode error di tipe | terbukti | tipe harus dibuktikan compiler, tanpa cast |
| FE-3 satu bentuk kegagalan | terbukti | kegagalan transport adalah Promise reject, bukan penolakan |
| FE-4 fakta, bukan kalimat | membantu, paling mahal dikerjakan | sebut sumber waktu acuan ("Hari ini") dan zona waktu |
| FE-5 enum adalah kode | kurang tegas | satu kosakata dari mock sampai kontrak, termasuk di `fill` dan riwayat |
| FE-6 query murni | terbukti | berlaku per data, bukan per area: bacaan area lain juga tidak boleh menulis |
| FE-7 refresh di kontrak | sebagian | pisahkan basi karena command sendiri (wajib baca ulang) dan basi karena aktor lain (push atau polling) |
| FE-8 siapa boleh memanggil | terbukti, dampak terbesar | nyatakan juga masukan identitas: peran, id, dan mode hanya-baca |
| FE-9 data area lain | **tidak terbukti** | pindahkan dari aturan per area menjadi satu langkah sapuan antar area |

Tambahan untuk skill: **membandingkan layar sebelum dan sesudah di browser adalah langkah wajib** saat merapikan frontend yang sudah ada. Saat FE-5 diterapkan, satu layar sempat mencetak `processing` sementara typecheck dan semua tes hijau.

## Batas

Satu area, dua sampel per kondisi, dan kesembilan aturan diterapkan sekaligus, jadi dampak per aturan adalah inferensi dari laporan agent, bukan pengukuran terpisah.
