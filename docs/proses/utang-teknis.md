# Utang teknis

Cara menandai, menghitung, dan melunasi pekerjaan yang belum selesai, supaya tidak ada yang diam-diam terlupa.

## Label milik agent-tickets

Penanda utang, celah, asumsi, rekomendasi, dan keputusan di kode (`TechDebt Planned <layer>`, `TechDebt Shortcut <milestone>`, `Gap`, `Assumption`, `Recommendation`, `Decision <id> (<asal>)`), id 6 karakternya, rujukan `(:<id>)`, dan antrean pemilik (label yang masih terbuka) adalah **code labels** milik agent-tickets. Bentuk, arti, dan aturannya, termasuk kapan label dihapus atau diganti `Decision`, hanya didefinisikan di spesifikasi agent-tickets, bab "Code labels" (aturan LBL-...), dan diperiksa alatnya, `agt labels`, yang juga membuat id dan menampilkan antrean pemilik. Dokumen ini tidak mengulangnya, supaya aturannya tidak ditulis dua kali (keputusan pemilik, 2026-12-13). Label yang sudah tertulis di kode dibiarkan dan dibaca `agt labels`.

Yang tetap milik Skeleto ada di bawah: di mana Skeleto meminta label (UTG-1), penolakan `tech_debt` di cabang celah (UTG-2), dan kerangka use case `Planned` (UTG-5).

## Kenapa ada

Pekerjaan yang belum selesai harus terlihat dan terhitung di kode, di tempat yang bersangkutan, bukan di percakapan atau daftar kedua. Skeleto menambahkan dua hal yang hanya ia kenal: use case yang menolak dengan jujur bahwa ini utang, dan kerangka use case yang boleh ditulis lebih dulu asal terhitung.

## Aturan wajib

### UTG-1. Utang, celah, asumsi, rekomendasi, dan keputusan ditandai di kode dengan code labels agent-tickets, di tempat yang bersangkutan

Setiap kali sebuah aturan Skeleto meminta pekerjaan yang belum selesai ditandai (kerangka use case, UTG-5; cabang celah, UTG-2; implementasi gateway yang masih kosong, GW-18; aturan tahap depan dan pengembangan di `docs/proses/`), tandanya adalah code label agent-tickets, dengan bentuk dan aturan dari bab "Code labels" spesifikasinya. Skeleto tidak menetapkan bentuk label sendiri dan explorer `check` tidak memeriksanya; `agt labels` yang memeriksa bentuk, id ganda, dan rujukan yang menggantung.

### UTG-2. Cabang tempat celah tercapai menolak dengan `tech_debt` yang membawa id celahnya

Use case boleh dipanggil, dan menolak dengan jujur bahwa ini utang, bukan aturan. Error-nya `BusinessError` berjenis `tech_debt` dengan field `gap` berisi id celah yang 6 karakter, yaitu id label celahnya (UTG-1; ENT-5 di [entity.md](../konsep/entity.md)). Dengan begitu utangnya terhitung di dua tempat: oleh id celah saat aplikasi berjalan, dan oleh label di kode.

### UTG-5. Kerangka use case boleh ada di area mana pun, asal bertanda `Planned` dan terhitung

Kerangka use case, yang fungsi hasilnya hanya berisi satu pernyataan `throw new BusinessError("tech_debt", ...)` tanpa argumen `gap`, boleh ditulis di area bisnis mana pun, termasuk yang belum dikerjakan (keputusan pemilik, 2026-12-01). Setiap kerangka wajib bertanda `// TechDebt Planned <layer>: <reason>`, label agent-tickets (UTG-1), dan jumlahnya terlihat di halaman Plan viewer explorer dan lewat pencarian atas label itu, misalnya "52 use case belum dibangun". Kerangka tanpa penanda adalah pelanggaran, dan `check` melaporkannya sebagai error; ia mengenali kerangka dari nama kelas dan jenisnya, bukan dari teks pesan. Kerangka menjawab "belum tersedia" lewat controller (ENT-5), tanpa kelas error baru. Celah bukan kerangka: celah hidup di dalam cabang sebuah use case, sebagai label dan penolakan `tech_debt` yang membawa `gap` (UTG-2), bukan di badan yang kosong.

Aturan ini menggantikan larangan lama yang membatasi kerangka pada area yang sedang dikerjakan. Larangan itu menjaga daftar pendek dan mencegah kerangka yang kelak ditulis ulang setelah Core dikenal. Pemilik memilih mengganti larangan dengan keterlihatan: rencana boleh hidup sebagai kode, bukan sebagai daftar kedua di markdown, dan besarnya utang selalu terlihat sebagai angka. Risiko yang diterima: sebagian kerangka bisa ditulis ulang setelah Core dikenal (kode usang dihapus bersama labelnya, aturan agent-tickets).

## Hubungan dengan alat lain

| Alat | Yang dibacanya |
| --- | --- |
| `agt labels` (agent-tickets) | semua code labels di kode: bentuk, id ganda, rujukan `(:<id>)` yang menggantung, dan antrean pemilik |
| Explorer, perintah `check` | kerangka use case tanpa label `Planned` (UTG-5) |
| Explorer, perintah `build` | label `Planned` di use case, untuk status "belum dibangun" di viewer |
| Penjejak runtime | `kind` dan `gap` dari error `tech_debt` yang dilempar |

## Status implementasi

Tidak ada yang diperiksa Skeleto. Kerangka tanpa `Planned` (UTG-5) adalah error explorer `check`. Bentuk dan isi label (UTG-1) diperiksa `agt labels` milik agent-tickets. Aturan lain dijaga reviewer.
