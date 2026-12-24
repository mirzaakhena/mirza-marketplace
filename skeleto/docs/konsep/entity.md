# Entity

## Definisi

**Entity** adalah objek bisnis, misalnya gudang (`Warehouse`), beserta aturan yang berlaku padanya: apa yang dibutuhkan untuk membuatnya, perubahan apa yang boleh, dan keadaan apa yang tidak boleh terjadi (invariant).

Entity bukan komponen Skeleto. Ia tidak berpenanda utama, tidak masuk container, dan tidak dirangkai. Ia hanya tipe biasa dan fungsi murni yang diimpor langsung oleh use case. Tipenya boleh membawa penanda tipe (`@Entity`, `@State`, `@Ref`, ENT-10 sampai ENT-14) yang dibaca explorer, bukan Skeleto: penanda itu ada di JSDoc tipe, bukan di JSDoc fungsi, dan tidak masuk `MARKERS` (KOM-10).

## Kenapa ada

Aturan bisnis yang ditulis di use case hanya dipatuhi use case itu. Use case berikutnya yang menyentuh entity yang sama bisa lupa aturannya, dan keduanya jadi tidak sepakat. Kalau aturan disimpan di entity, aturan itu berlaku di mana pun entity berubah dan cukup dites sekali, tanpa gateway.

Entity adalah bagian aplikasi yang paling stabil dan paling layak dites sendirian. Karena itu ia tidak boleh bergantung pada apa pun yang teknis.

## Tempatnya dalam pemisahan logika dan infrastruktur

Entity berisi **aturan bisnis**: perhitungan, keputusan "boleh atau tidak", dan invariant. Ia tidak menyentuh I/O dan tidak membaca nilai tak terduga (jam, angka acak). Semua yang ia butuhkan datang sebagai argumen.

## Struktur

```ts
// src/entity/warehouse.ts (excerpt)
export type Warehouse = { readonly id: string; readonly units: number };
```

```ts
// src/entity/warehouse.ts (excerpt)
/** The only way to bring a new warehouse into being: it needs an id, and it starts empty. */
export function newWarehouse(id: string): Warehouse {
  if (id === "") throw new BusinessError("validation", "a warehouse needs an id");
  return { id, units: 0 };
}
```

```ts
// src/entity/warehouse.ts (excerpt)
export function transfer(from: Warehouse, to: Warehouse, units: number): [Warehouse, Warehouse] {
  if (from.id === to.id) throw new BusinessError("validation", `warehouse ${from.id} cannot send stock to itself`);
  if (!Number.isInteger(units) || units <= 0) throw new BusinessError("validation", `cannot move ${units} units`);
  if (from.units < units) throw new BusinessError("conflict", `warehouse ${from.id} holds ${from.units} units, not ${units}`);
  return [{ ...from, units: from.units - units }, { ...to, units: to.units + units }];
}
```

Use case mengimpor berkas entity sebagai namespace (`import * as Warehouse from "../../entity/warehouse.js"`, lalu `Warehouse.transfer(...)`). Dengan begitu fungsinya mudah ditemukan seperti method: ketik `Warehouse.` dan editor menampilkan daftarnya.

## Nama dan berkas

| Apa | Nama | Berkas |
| --- | --- | --- |
| Entity | kata bisnis pemilik (arti istilah yang tidak jelas dari kode ada di `docs/GLOSSARY.md` aplikasi), satu kata atau lebih dengan huruf besar di awal setiap kata | `src/entity/<entity snake>.ts`, misalnya `src/entity/warehouse.ts` |
| Fungsi pembuat | `new<Entity>` | berkas entity-nya |
| Fungsi perubahan | kata kerja bisnis (`transfer`, `receive`) | berkas entity-nya |
| Error bisnis | `BusinessError`, `BusinessErrorKind` | `src/entity/error.ts` |

`<snake>` adalah nama dengan kata-katanya ditulis huruf kecil dan disambung `_`.

## Aturan wajib

### ENT-1. Entity adalah tipe biasa dengan fungsi murni yang mengembalikan salinan baru

- Data dari penyimpanan atau dari controller sudah berupa objek biasa. Tipe biasa menerimanya apa adanya; class mengharuskan setiap gateway mengubahnya menjadi instance lebih dulu.
- Perubahan yang mengembalikan salinan baru membiarkan keadaan lama utuh. Kalau penyimpanan gagal dan transaksi dibatalkan, entity yang dipegang sebelum perubahan masih sama dengan yang tersimpan.
- Fungsi murni dites hanya dengan input dan output: tanpa gateway, tanpa container, tanpa pengganti apa pun.

### ENT-2. Entity baru hanya dibuat lewat `new<Entity>`, yang memegang aturan pembuatan dan nilai awalnya

Aturan untuk sesuatu yang belum ada (apa yang dibutuhkan, dimulai dengan nilai apa) harus berada di satu tempat. Dengan satu fungsi pembuat, hanya ada satu jawaban untuk "seperti apa gudang baru", dan tidak ada pemanggil yang bisa membuat entity yang melewati aturan.

"Dibuat" artinya dibuat oleh bisnis untuk pertama kali. Membaca gudang yang sudah tersimpan bukan membuat, dan tidak lewat `newWarehouse` (lihat GW-4 di [gateway.md](gateway.md)).

### ENT-3. Entity yang sudah ada hanya diubah lewat fungsi entity, yang memeriksa invariant-nya

Invariant (stok tidak pernah di bawah nol, gudang tidak pernah mengirim ke dirinya sendiri) hanya terjaga kalau setiap perubahan lewat kode yang memeriksanya. Fungsi perubahan mengembalikan salinan yang sudah diubah secara langsung, tidak lewat `new<Entity>`, karena nilai awal hanya untuk entity baru.

### ENT-4. Entity tidak mengimpor apa pun di luar entity

Impor ke luar mengikat aturan bisnis ke teknologi dan menghalangi tes murni; explorer `check` menolaknya.

### ENT-5. Error bisnis dibedakan menurut jenisnya: `validation`, `not_found`, `conflict`, `tech_debt`

Controller harus bisa membedakan "input kamu melanggar aturan", "itu tidak ada", "keadaan sekarang tidak mengizinkan", dan "bisnis belum memutuskan apa yang harus terjadi", supaya bisa menjawab dengan tepat. Jenis error melakukannya tanpa controller membaca pesan, dan tanpa bisnis tahu apa pun tentang controller.

| Jenis | Arti | Contoh |
| --- | --- | --- |
| `validation` | input melanggar aturan | pemindahan nol unit, atau unit negatif |
| `not_found` | yang disebut input tidak ada | pemindahan dari id gudang yang tidak tersimpan |
| `conflict` | input benar, tetapi keadaan sekarang tidak mengizinkan | memindahkan 50 unit dari gudang yang berisi 3 |
| `tech_debt` | kondisinya mungkin terjadi, tetapi bisnis belum memutuskan apa yang harus terjadi | pemindahan antargudang beda negara, yang perlakuan bea dan pajaknya belum diputuskan |

Batas `tech_debt`:
- Jangan dipakai untuk aturan yang melarang. Kalau bisnis sudah memutuskan operasinya ditolak, penolakannya `validation`, `not_found`, atau `conflict`.
- Jangan dipakai untuk menghindari memilih di antara tiga jenis lainnya. `tech_debt` untuk keputusan yang belum dibuat, bukan keputusan yang belum ditulis.
- Penolakan `tech_debt` yang berasal dari celah (UTG-1) membawa id celahnya yang 6 karakter di field tersendiri (`gap`), bukan di dalam pesan. Field ini hanya diisi untuk jenis ini, jadi tetap ada satu tipe error dan satu pemeriksaan `instanceof`. Lihat [utang-teknis.md](../proses/utang-teknis.md).

```ts
// src/entity/error.ts (excerpt)
export type BusinessErrorKind = "validation" | "not_found" | "conflict" | "tech_debt";
```

Jenis saja tidak cukup untuk menyusun kalimat bagi pemakai: dua `conflict` bisa butuh dua kalimat yang berbeda, dan `message` ditulis untuk pengembang. Karena itu penolakan juga boleh membawa tiga data, masing-masing di field tersendiri dan hanya ada bila diisi (keputusan pemilik, 2026-12-16):

| Field | Isi | Contoh |
| --- | --- | --- |
| `code` | nama tetap penolakan itu dalam snake_case; pemanggil memilih kalimatnya dari sini, tidak dari `message` | `units_over_stock` |
| `field` | nama isian input yang ditolak, hanya bila penolakannya tentang satu isian | `units` |
| `fill` | nilai bertipe yang dibutuhkan kalimatnya: teks, bilangan, boolean, atau daftar teks | `{ available: 3 }` |

Bisnis hanya memberi datanya. Kalimatnya, bahasanya, dan cara bilangannya ditulis milik pemanggil. Ketiganya dimaksudkan sampai ke pemanggil, jadi tidak diisi dengan hal yang tidak boleh dilihat pemanggil. Penolakan yang membawa `code` tanpa berasal dari celah menulis `undefined` di tempat `gap`.

```ts
// src/entity/error.ts (excerpt)
export type BusinessErrorFill = Readonly<Record<string, string | number | boolean | readonly string[]>>;
```

```ts
// src/entity/error.ts (excerpt)
  constructor(kind: BusinessErrorKind, message: string, gap?: string, code?: string, field?: string, fill?: BusinessErrorFill) {
    super(message);
    this.name = "BusinessError";
    this.kind = kind;
    if (gap !== undefined) this.gap = gap;
    if (code !== undefined) this.code = code;
    if (field !== undefined) this.field = field;
    if (fill !== undefined) this.fill = fill;
  }
```

Cara controller menerjemahkan setiap jenis ada di [controller.md](controller.md) (CTL-3).

### ENT-6. Keadaan yang bergantung pada waktu diturunkan dari keadaan tersimpan, waktunya, dan waktu sekarang; tidak ada penjadwal yang mengubah keadaan tersimpan

Job yang menulis ulang keadaan tersimpan ketika waktu berlalu membuat keadaannya salah di antara dua jalannya job, butuh tempat kedua untuk aturan bisnis, dan tidak bisa dites tanpa menunggu. Keadaan yang dihitung dari yang tersimpan dan jam selalu benar, tidak butuh job latar, dan dites dengan jam yang ditetapkan.

- Contoh: pemindahan dikirim dan harus diterima dalam 48 jam. Yang disimpan adalah aksi terakhirnya, "dikirim", dan kapan itu terjadi. Apakah ia "terlambat" adalah fungsi entity: `transferStatus(transfer, now)`.
- Waktu sekarang datang dari gateway jam, diminta sekali di awal use case (UC-10), lalu diberikan ke fungsi entity. Fungsi entity tidak pernah membaca jam sendiri.
- Penjadwal hanya boleh sebagai infrastruktur, misalnya untuk mengingatkan orang tentang pemindahan yang terlambat. Ia memulai use case lewat controller seperti pemanggil lain dan tidak memegang aturan bisnis.

### ENT-7. Status turunan tidak pernah disimpan: simpan hasil aksi terakhir dan waktunya, lalu hitung status efektifnya dengan fungsi entity

Status tersimpan yang sebenarnya bisa dihitung adalah salinan kedua dari kebenaran. Ia bergeser dari data asalnya, dan siapa pun yang lupa memperbaruinya membuat aplikasi bertentangan dengan dirinya sendiri.

- Contoh: simpan bahwa pemindahan dikirim dan kapan; jangan simpan field "status: terlambat".
- Status yang tidak bisa dihasilkan dari fakta tersimpan, misalnya yang dipilih seseorang, bukan status turunan dan boleh disimpan.
- Query yang harus menyaring menurut status turunan menghitung batas faktanya dengan fungsi entity di use case (misalnya "dikirim sebelum kapan berarti terlambat pada `now`"), lalu meminta gateway menyaring fakta tersimpan dengan batas itu. Dengan begitu batas jumlah hasil (GW-15) berlaku pada baris yang sudah tersaring, dan gateway tetap hanya membandingkan fakta, tidak memegang aturannya (GW-4). Tesnya memastikan batas itu sejalan dengan fungsi status.

- Query itu tidak menambah kolom status supaya lebih cepat. Pengecualiannya hanya optimisasi yang diputuskan pemilik (GW-13 di [gateway.md](gateway.md)): optimisasi dipimpin manusia, tidak dilakukan AI sendiri.

### ENT-8. Tes entity membandingkan objek utuh, bukan field yang dipilih

Objek yang dikembalikan `new<Entity>` atau fungsi entity dibandingkan utuh dengan objek yang diharapkan (`assert.deepEqual`). Pemeriksaan satu field tetap lulus ketika field lain salah atau ada field yang tidak sengaja bertambah. Tes yang hanya membaca `.units` sebuah gudang membiarkan `id`-nya tidak diperiksa.

### ENT-10. Entity ditandai `@Entity`, dan invariant-nya ditulis di entity yang menjaganya

Tipe entity ditandai `@Entity` di JSDoc-nya, dengan data JSON opsional `{"invariants": ["..."]}`: daftar aturan yang selalu benar bagi entity itu, masing-masing satu kalimat bisnis. Aturan ditaruh di entity yang menjaganya (ENT-3), tidak di entity lain dan tidak di dokumen. Judulnya adalah baris pertama JSDoc (KOM-13). Penanda ini hanya untuk tipe; Skeleto tidak membacanya.

Contoh, dari contoh perpustakaan:

```ts
// packages/explorer/example/entity/loan.ts (excerpt)
/**
 * Peminjaman
 *
 * Satu anggota meminjam satu buku, dari pengajuan sampai buku kembali.
 *
 * @Entity {"invariants": ["Masa pinjam 14 hari sejak disetujui", "Pengembalian hanya untuk peminjaman yang sedang berjalan"]}
 */
```

Tanpa penanda, pembaca dan alat tidak tahu mana tipe yang entity. Invariant yang ditulis di dokumen bergeser dari fungsi yang menjaganya, sedangkan yang ditulis di entity terbaca bersama fungsinya.

### ENT-11. Keadaan sebuah entity ditulis sebagai union bernama yang ditandai `@State`

Union keadaan ditandai `@State {"entity": "<Entity>"}`, dan setiap anggotanya adalah literal string dengan JSDoc sendiri (judulnya, KOM-13). Kunci `entity` wajib: sebuah keadaan selalu punya pemilik, tetapi pemiliknya tidak harus entity yang menyimpannya (disimpan seperti status pembayaran, atau turunan seperti tahap kontrak). Satu entity boleh punya banyak union keadaan. Perubahan karena waktu ditulis di `@State` sebagai `"timed": [{"from": "...", "to": "...", "when": "..."}]`, karena tidak ada use case yang memilikinya (ENT-6). Perpindahan karena use case ditulis di `@UseCase` (UC-18), bukan di sini.

Contoh, keadaan yang dihitung dari tanggal dan bergerak karena waktu:

```ts
// packages/explorer/example/entity/loan.ts (excerpt)
  readonly requestedAt: Date;
  readonly approvedAt?: Date;
  readonly dueAt?: Date;
  readonly returnedAt?: Date;
};

/**
 * Tahap peminjaman
 *
 * Dihitung dari tanggal-tanggal pada peminjaman dan jam sekarang, tidak disimpan.
 *
 * @State {
 *   "entity": "Loan",
 *   "phases": [
 *     {"title": "Pengajuan", "members": ["Requested"]},
 *     {"title": "Masa pinjam", "members": ["Borrowed", "Overdue"]},
 *     {"title": "Selesai", "members": ["Returned"]}
 *   ],
 *   "timed": [{"from": "Borrowed", "to": "Overdue", "when": "tanggal jatuh tempo terlewat tanpa pengembalian"}]
 * }
 */
export type LoanStage =
  /** Diajukan */
  | "Requested"

  /** Dipinjam */
  | "Borrowed"

  /**
   * Terlambat
   *
   * Lewat jatuh tempo dan buku belum kembali.
   */
  | "Overdue"

```

Tanpa union bernama, "keadaan" hanya kesepakatan lisan: tidak ada yang bisa menanyakan keadaan apa yang ada, mana yang tidak pernah dicapai, dan mana yang buntu.

### ENT-12. Keadaan dikelompokkan dengan `phases`, yang berjudul, dan setiap anggotanya masuk tepat satu fase

Kunci opsional `"phases": [{"title": "...", "members": ["...", "..."]}]` di `@State` mengelompokkan keadaan menjadi kolom yang berjudul di diagram. Setiap fase punya `title`, setiap anggota ada di union, tidak ada anggota di dua fase, dan kalau `phases` ditulis, tidak ada anggota yang tertinggal di luar semua fase. Tanpa kunci itu, kelompoknya dihitung dari jarak dari keadaan awal.

Fase yang tidak berjudul tidak bisa dibaca, dan anggota yang tertinggal membuat diagram diam-diam tidak lengkap.

### ENT-13. Keadaan yang bisa dihitung dari keadaan lain ditulis dengan `derivedFrom`, dan tidak ditulis ulang oleh use case

`@State` boleh berisi `"derivedFrom": {"state": "<union sumber>", "map": {"<anggota sumber>": "<anggota ini>", "...": "..."}}`. Transisi keadaan turunan dihitung dari transisi sumber: setiap transisi sumber menjadi transisi antara anggota yang dipetakan, dan dibuang bila kedua ujungnya terpetakan ke anggota yang sama. Kelahiran sumber tidak menggerakkan keadaan turunan. Setiap anggota sumber dipetakan, setiap tujuan ada di union ini, dan union sumber ada. Use case yang tetap menulis transisi pada keadaan turunan salah (UC-18). Peta hanya menyatakan akibat: tidak ada yang memeriksa bahwa kode benar-benar menghitungnya begitu, dan itu urusan tes perpindahan (UC-19).

Contoh, ketersediaan buku diturunkan dari tahap peminjaman:

```ts
// packages/explorer/example/entity/book.ts (excerpt)
 *
 * @State {
 *   "entity": "Book",
 *   "derivedFrom": {
 *     "state": "LoanStage",
 *     "map": {"Requested": "Available", "Borrowed": "OnLoan", "Overdue": "OnLoan", "Returned": "Available"}
 *   }
 * }
 */
export type BookAvailability =
  /** Tersedia */
  | "Available"

  /** Sedang dipinjam */
  | "OnLoan";
```

Ini bentuk tertulis ENT-7: keadaan turunan tidak disimpan dan tidak ditulis dua kali, sehingga tidak ada use case yang bisa lupa menggerakkannya.

### ENT-14. Relasi antar entity ditulis `@Ref {"entity": "<Entity>"}` di field id

Field yang menyimpan id entity lain ditandai `@Ref {"entity": "<Entity>"}` di JSDoc field itu, dan entity yang disebut ada. Hubungan entity di diagram dibaca dari penanda ini saja; nama field (`...Id`) tidak ditebak.

Contoh:

```ts
// packages/explorer/example/entity/loan.ts (excerpt)
  readonly id: string;

  /**
   * Buku yang dipinjam
   * @Ref {"entity": "Book"}
   */
  readonly bookId: string;

  /**
   * Anggota yang meminjam
   * @Ref {"entity": "Member"}
   */
  readonly memberId: string;
```

Tanpa penanda, relasi hanya terbaca dari nama field dan salah ketika namanya tidak mengikuti kebiasaan.

### ENT-15. Gabungan nilai literal tidak ditulis langsung sebagai tipe field: beri nama sebagai tipe nilai

Field yang hanya boleh berisi beberapa nilai tetap memakai alias bernama untuk gabungannya (`"A" | "B"` diberi nama sendiri, lalu field memakai nama itu), dan tidak pernah gabungan yang ditulis di tempat. Alias gabungan literal tanpa `@State` dibaca sebagai **tipe nilai**, dan setiap nilainya berjudul dari baris pertama JSDoc-nya seperti anggota keadaan (KOM-13). Nama tipe nilai unik. Kalau nilai-nilainya sama dengan anggota sebuah keadaan, field itu sebaiknya diturunkan dari keadaan (ENT-7, ENT-13), bukan disimpan sebagai tipe nilai kedua.

Contoh, field memakai tipe nilai bernama, bukan gabungan yang ditulis di tempat:

```ts
// packages/explorer/example/entity/reservation.ts (excerpt)
  /** Cara reservasi ditutup */
  readonly closedAs?: ClosedAs;
};

/**
 * Cara reservasi ditutup
 *
 * Nilai yang disimpan ketika reservasi selesai, sebelum atau tanpa kedaluwarsa.
 */
export type ClosedAs =
  /** Dibatalkan */
  | "Cancelled"

  /** Sudah diambil */
  | "Fulfilled";

```

Gabungan yang ditulis di field tidak punya nama untuk dirujuk, tidak punya judul untuk ditampilkan, dan salinannya di field lain bergeser sendiri.

## Aturan opsional

### ENT-9. Biarkan penyimpanan ikut menjaga invariant terpenting

Constraint di penyimpanan (nilai tidak boleh negatif, id harus unik) menangkap yang lolos dari kode: skrip yang dijalankan manual, bug, atau versi lama yang masih berjalan. Constraint ini mencerminkan aturan yang sudah dipegang entity; ia tidak pernah menggantikannya, dan pemeriksaan entity tetap yang memberi error bisnis yang jelas. Tidak semua penyimpanan bisa menyatakan setiap aturan, jadi ini dipilih per invariant.

## Hubungan dengan komponen lain

| Dengan | Hubungannya |
| --- | --- |
| Use case | memanggil `new<Entity>` dan fungsi entity; tidak pernah menulis literal entity sendiri (UC-8) |
| Gateway | membaca dan menyimpan entity; gateway pembaca memetakan data tersimpan ke tipe entity tanpa aturan bisnis (GW-4) |
| Controller | tidak pernah menyentuh entity secara langsung; menerima Response use case |
| Context | entity tidak pernah menerima context |
| Skeleto | tidak mengenal entity sama sekali |

## Status implementasi

Tidak ada yang bergantung pada jenis bawaan `@UseCase` dan `@Gateway` (lihat [use-case-gateway-bawaan.md](../teknis/use-case-gateway-bawaan.md)). Skeleto tidak memeriksa aturan di sini. Impor entity (ENT-4) dan penanda tipe (ENT-10 sampai ENT-15) diperiksa explorer lewat `check`; selebihnya dijaga reviewer.
