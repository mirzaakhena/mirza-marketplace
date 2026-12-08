# Utang teknis

Cara menandai, menghitung, dan melunasi pekerjaan yang belum selesai, supaya tidak ada yang diam-diam terlupa.

## Definisi

Ada tiga jenis utang, dan tidak ada jenis keempat:

| Jenis | Artinya | Yang disebutnya |
| --- | --- | --- |
| **Celah** (gap) | pertanyaan terbuka di kode: kondisi yang mungkin terjadi, tetapi bisnis belum memutuskan apa yang harus terjadi | id celahnya (UTG-8) |
| **Planned** | stub yang menunggu lapis berikutnya | lapis yang melunasinya |
| **Shortcut** | jalan pintas atau versi sederhana yang disengaja | alasannya |

Kode yang sudah digantikan keputusan berikutnya adalah **usang**, dan kode usang dilarang. Ia bukan utang.

Celah, asumsi, rekomendasi, dan keputusan hidup di kode, di tempat yang bersangkutan. Tidak ada berkas peta atau daftar di luar kode yang mendefinisikannya (keputusan pemilik, 2026-12-01): kode adalah satu-satunya sumber.

## Kenapa ada

Penanda utang yang tidak pernah dihapus menjadi janji palsu. Penanda yang ditulis sebelum keputusan berikutnya menggantikan kodenya tertinggal, dan lama-lama sebagian besar penanda tidak menggambarkan apa-apa. Tiga jenis dengan aturan masing-masing membuat penanda tetap sedikit dan benar.

## Aturan wajib

### UTG-1. Utang ditandai di kode, di baris tepat di atas yang bersangkutan, dengan salah satu dari tiga bentuk tetap, dan tidak ada penanda yang merujuk nomor tiket

| Utang | Penanda |
| --- | --- |
| Celah | `// TechDebt <id>: <question>` |
| Planned | `// TechDebt Planned <layer>: <reason>` |
| Shortcut | `// TechDebt Shortcut: <reason>` |

- `<id>` adalah id celah, 6 karakter acak yang dibuat alat (UTG-8), misalnya `K7M2QX`. Id tetap seumur hidup celahnya, juga ketika celah dijawab (UTG-6), dan unik di seluruh aplikasi. Penandanya berada di use case yang bersangkutan, di cabang tempat celah itu tercapai. Celah tidak lagi didefinisikan di peta mana pun.

Contoh, rekomendasi yang merujuk celah dengan `(:<id>)`, dan celahnya:

```ts
// packages/explorer/example/usecase/loan/approve_loan.ts (excerpt)
    // Recommendation 62R30M: Batasi 3 buku per anggota sekaligus, sama seperti perpustakaan umum lain. Menunggu keputusan pemilik atas (:MHE4PG).
    // TechDebt MHE4PG: Bolehkah satu anggota meminjam lebih dari 3 buku sekaligus? Belum diputuskan; sekarang tanpa batas.
```
- `<question>` adalah pertanyaan terbukanya dalam satu baris, dengan kata-kata bisnis.
- `<layer>` adalah lapis yang melunasi utangnya, misalnya `Notifications`. `Planned` dan `Shortcut` adalah kata khusus, supaya id celah tidak pernah tertukar dengan jenis.
- `<reason>` menyatakan dalam satu baris apa yang hilang atau disederhanakan.
- Tidak ada penanda yang menyebut tiket, issue, atau rujukan lain di luar repo, karena pembaca kode tidak bisa memeriksanya di repo; explorer `check` menolak nomor tiket.

Bentuk yang tetap bisa ditemukan dan dihitung oleh pencarian atau alat.

### UTG-2. Cabang tempat celah tercapai menolak dengan `tech_debt` yang membawa id celahnya

Use case boleh dipanggil, dan menolak dengan jujur bahwa ini utang, bukan aturan. Error-nya `BusinessError` berjenis `tech_debt` dengan field `gap` berisi id celah yang 6 karakter (ENT-5 di [entity.md](../konsep/entity.md)). Dengan begitu utangnya terhitung di dua tempat: oleh id celah saat aplikasi berjalan, dan oleh penanda di kode. Aturan ini tidak berubah ketika celah pindah ke kode: hanya bentuk id yang baru.

### UTG-3. Setiap id celah, keputusan, asumsi, dan rekomendasi unik, dan setiap rujukan `(:<id>)` menunjuk id yang ada

Id yang sama di dua tempat berarti dua pertanyaan memakai satu nama, dan rujukan tidak bisa lagi menunjuk satu pun. Rujukan ke id yang tidak pernah ada adalah utang yang tidak bisa ditelusuri ke pertanyaan mana pun. Yang dihitung sebagai pasangan adalah penanda `TechDebt`, `Decision`, `Assumption`, dan `Recommendation` (UTG-6, UTG-7); satu id muncul di satu penanda dan boleh dirujuk dari mana saja (UTG-9). Penanda `Planned` dan `Shortcut` tidak punya id dan dibiarkan.

Pemeriksaannya dikerjakan explorer lewat `check`, bukan lagi tes salinan yang membaca peta: id ganda, rujukan menggantung, dan penanda yang bentuknya salah dilaporkan sekaligus dengan tempatnya. Id penanda yang ditulis sebagai `(<id>)` tanpa titik dua dilaporkan sebagai peringatan, karena tampak seperti rujukan. Aplikasi menjalankannya lewat tes celah, satu berkas yang hanya menjalankan `check` dan gagal bila ada error (REVIEW_CHECKLIST.md); tes itu tidak memuat pemeriksaan sendiri.

### UTG-4. Kode usang dihapus dalam perubahan yang menggantikannya, bersama penandanya

Kode usang tidak disimpan dengan tenggat dan tidak ditandai. Perubahan yang menggantikannya juga menghapusnya. Begitu pula penanda: penanda `Planned` dan `Shortcut` dihapus dalam perubahan yang melunasi utangnya. Celah yang dijawab tidak dihapus, tetapi menjadi `Decision` (UTG-6).

### UTG-5. Kerangka use case boleh ada di area mana pun, asal bertanda `Planned` dan terhitung

Kerangka use case, yang fungsi hasilnya hanya berisi satu pernyataan `throw new BusinessError("tech_debt", ...)` tanpa argumen `gap`, boleh ditulis di area bisnis mana pun, termasuk yang belum dikerjakan (keputusan pemilik, 2026-12-01). Setiap kerangka wajib bertanda `// TechDebt Planned <layer>: <reason>` (UTG-1), dan jumlahnya dilaporkan lewat pencarian atas penanda itu, misalnya "52 use case belum dibangun". Kerangka tanpa penanda adalah pelanggaran, dan `check` melaporkannya sebagai error; ia mengenali kerangka dari nama kelas dan jenisnya, bukan dari teks pesan. Kerangka menjawab "belum tersedia" lewat controller (ENT-5), tanpa kelas error baru. Celah bukan kerangka: celah hidup di dalam cabang sebuah use case, sebagai penanda dan penolakan `tech_debt` yang membawa `gap` (UTG-2), bukan di badan yang kosong.

Aturan ini menggantikan larangan lama yang membatasi kerangka pada area yang sedang dikerjakan. Larangan itu menjaga daftar pendek dan mencegah kerangka yang kelak ditulis ulang setelah Core dikenal. Pemilik memilih mengganti larangan dengan keterlihatan: rencana boleh hidup sebagai kode, bukan sebagai daftar kedua di markdown, dan besarnya utang selalu terlihat sebagai angka. Risiko yang diterima: sebagian kerangka bisa ditulis ulang setelah Core dikenal (UTG-4 menghapus yang usang).

### UTG-6. Celah yang dijawab menjadi `// Decision <id> (<asal>): <pertanyaan> => <keputusan>` di tempat yang sama, dan tidak dihapus; `Decision` hanya memuat jawaban pemilik

Ketika pemilik menjawab celah, baris `// TechDebt <id>: <question>` diganti `// Decision <id> (<asal>): <pertanyaan atau pernyataan asal> => <keputusan>. <siapa dan kapan>`, dengan id yang sama dan di tempat yang sama (UTG-1), lalu kodenya mengikuti keputusan itu. Contoh: `// Decision K7M2QX (TechDebt): Bolehkah buku yang sedang dipinjam diajukan? => Tidak; anggota menunggu. Diputuskan pemilik 2026-12-01.`

Contoh dari contoh perpustakaan, dengan asal `TechDebt`:

```ts
// packages/explorer/example/usecase/loan/request_loan.ts (excerpt)
    // Decision N7FR0Z (TechDebt): Bolehkah buku yang sedang dipinjam diajukan peminjamannya? => Tidak bisa diajukan; anggota menunggu sampai buku dikembalikan. Diputuskan pemilik 2026-12-01.
```

- `<asal>` adalah salah satu dari `TechDebt`, `Assumption`, atau `Recommendation`: penanda yang dijawab. Nama penandanya tetap `Decision <id>`, jadi pola penanda berid tetap satu.
- Teks sebelum `=>` adalah pertanyaan atau pernyataan asal, disalin dari penanda yang diganti, supaya pembaca kelak tahu keputusan ini menjawab apa. Teks sesudahnya adalah keputusannya. Keduanya wajib terisi. Penanda `Decision` tidak dihapus ketika utangnya lunas: ia adalah catatan mengapa kodenya begini, dengan pertanyaannya, dan rujukan (UTG-9) tetap menunjuk padanya. Yang dihapus hanya penanda `Planned` dan `Shortcut` yang sudah lunas (UTG-4). Keputusan ditulis dengan tanggal jawaban pemilik.

`Decision` hanya memuat jawaban pemilik, dengan kata-katanya, dan hanya ditulis setelah pemilik menjawab. Pilihan yang masih terbuka, juga pilihan yang menurut agent sudah jelas, ditulis sebagai `Assumption` atau `Recommendation` (UTG-7), tidak pernah sebagai `Decision`, dan tidak pernah dengan kata-kata seperti "diputuskan pemilik". Begitu pula asumsi yang mempersempit apa yang diminta, misalnya yang mengecilkan syarat selesai sebuah pekerjaan supaya pekerjaan itu bisa dinyatakan selesai: ia tetap `Assumption` sampai pemilik menyetujuinya. Contoh: yang diminta pencarian menurut judul dan pengarang, dan agent hanya membangun pencarian menurut judul. Yang ditulis `// Assumption <id>: Pencarian hanya menurut judul; pengarang menyusul.`, bukan `// Decision <id> (Assumption): ... => Hanya judul. Diputuskan pemilik.`

Celah yang dijawab dengan dihapus, bukan diganti, membuat rujukan menggantung dan menghilangkan alasan kode. Celah yang dibiarkan terbuka setelah dijawab membuat penghitungan utang salah. Keputusan yang dikarang membuat pertanyaan terbuka tampak sudah dijawab: ia hilang dari antrean yang menunggu pemilik, dan pembaca kelak mengira pemilik menyetujui sesuatu yang tidak pernah ditanyakan kepadanya.

### UTG-7. Asumsi dan rekomendasi ditulis di kode sebagai `// Assumption <id>: ...` dan `// Recommendation <id>: ...`

Agent yang harus memilih tanpa jawaban pemilik menulis pilihannya di tempat yang bersangkutan, di baris tepat di atasnya (keputusan pemilik, 2026-12-01):

| Penanda | Artinya |
| --- | --- |
| `// Assumption <id>: <pilihan>` | pilihan yang diambil agent atas bagian yang belum dijawab pemilik |
| `// Recommendation <id>: <usulan>` | usulan agent yang menunggu pemilik; kodenya belum bergantung padanya |

Tidak ada decorator baru dan tidak ada daftar di luar kode. Alurnya sama dengan celah: yang dikonfirmasi atau diterima pemilik menjadi `// Decision <id> (Assumption): ... => ...` atau `(Recommendation)` di tempat yang sama dengan id yang sama (UTG-6); yang dibantah atau ditolak dihapus, karena kodenya tidak lagi bergantung padanya, dan rujukannya ikut diperbaiki (UTG-9). Satu pengecualian: rekomendasi yang berisi aturan dari dummy prototipe yang diteruskan (DEV-29) tidak dihapus ketika ditolak, tetapi menjadi `Decision` yang menyatakan aturannya tidak dipakai, supaya terbaca bahwa aturan itu sudah ditanyakan. Asumsi dan rekomendasi yang masih terbuka dihitung sebagai antrean menunggu pemilik, bersama celah terbuka.

Pilihan yang disimpan dalam percakapan hilang bersamanya, dan reviewer tidak tahu mana yang sudah disetujui. Pilihan yang ditulis di tempatnya bisa dibaca, dihitung, dan ditanyakan.

### UTG-8. Id adalah 6 karakter acak dari alfabet 32 karakter, dibuat oleh alat, bukan ditulis tangan, dan unik di kode aplikasi

Id adalah 6 karakter acak dari alfabet 32 karakter `0123456789ABCDEFGHJKMNPQRSTVWXYZ` (angka dan huruf besar, tanpa `I`, `L`, `O`, dan `U` yang mudah tertukar), misalnya `K7M2QX`. Satu bentuk berlaku untuk celah, keputusan, asumsi, dan rekomendasi. Alat pembuat id memeriksa kode aplikasi dan mengundi ulang bila id sudah dipakai, jadi id unik di kode aplikasi; id lama dengan bentuk lain (misalnya `contract-11`) tidak boleh tersisa. Data contoh di tes, yang kebetulan mirip id, bukan id penanda dan tidak disentuh.

Id yang ditulis tangan bisa bentrok, salah ketik, atau memakai bentuk lain, dan rujukan memutus semuanya. Id acak tidak butuh nama proses, penghitung, atau berkas status, dan tidak berubah ketika celah pindah.

### UTG-9. Rujukan antarbagian ditulis `(:<id>)` di JSDoc, dalam teks biasa

Bagian kode yang bergantung pada celah, keputusan, asumsi, atau rekomendasi merujuknya dengan `(:<id>)` di dalam JSDoc-nya, misalnya "refunds follow the cancellation rule (:K7M2QX)". Titik dua adalah bagian dari bentuknya: tanpa titik dua, `f(K7M2QX)` atau `(K7M2QX)` bukan rujukan. Tidak ada penanda baru: rujukan adalah teks biasa, dan id yang dirujuk harus ada di penanda `TechDebt`, `Decision`, `Assumption`, atau `Recommendation` (UTG-3). Explorer melaporkan rujukan yang menggantung dan id yang ganda.

Teks bebas dengan id tetap cukup untuk ditelusuri alat, dan tidak menambah kosakata penanda yang harus dihafal. Awalan titik dua membuat rujukan tegas, sehingga alat dan viewer dapat menjadikannya tautan tanpa salah mengira panggilan fungsi.

## Hubungan dengan alat lain

| Alat | Yang dibacanya |
| --- | --- |
| Explorer, perintah `check` | penanda UTG-1, UTG-6, dan UTG-7 serta rujukan UTG-9 di kode: id ganda, rujukan menggantung, bentuk salah, nomor tiket di penanda, antrean menunggu pemilik, dan jumlah kerangka `Planned` |
| Penjejak runtime | `kind` dan `gap` dari error `tech_debt` yang dilempar |

## Status implementasi

Tidak ada yang diperiksa Skeleto. Pemeriksaan id, rujukan, bentuk penanda, dan nomor tiket di penanda (UTG-1, UTG-3, UTG-8, UTG-9) dikerjakan explorer `check`, dan reviewer memeriksa yang tidak dijangkaunya. Aturan lain dijaga reviewer. Kerangka tanpa `Planned` (UTG-5) adalah error `check`, dan jumlah kerangka `Planned` dilaporkan `check`.
