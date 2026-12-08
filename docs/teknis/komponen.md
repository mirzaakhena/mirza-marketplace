# Dasar komponen

Aturan yang berlaku untuk keempat jenis komponen Skeleto: `@Config`, `@Wrapper`, `@UseCase`, dan `@Gateway`. Hal yang khusus satu jenis ada di [action.md](action.md), [wrapper.md](wrapper.md), dan [config.md](config.md). Dokumen ini juga memuat aturan yang berlaku untuk setiap tes aplikasi (KOM-15 sampai KOM-18) dan untuk hasil `check` (KOM-19); tes yang khusus use case ada di [use-case.md](../konsep/use-case.md).

## Definisi

**Komponen** adalah deklarasi fungsi tingkat atas yang di-`export` dan JSDoc-nya memuat tepat satu penanda utama: `@Config`, `@Wrapper`, `@UseCase`, atau `@Gateway`.

Skeleto hanya membaca dua hal dari setiap komponen:
- **Nama komponen:** teks return type-nya, persis seperti tertulis.
- **Dependency:** teks tipe setiap parameternya, menurut urutan parameter.

Skeleto tidak pernah membuka definisi tipe. Dependency dicocokkan dengan nama komponen sebagai teks.

## Cara kerja startup, singkatnya

1. **Pindai** semua berkas `.ts` di direktori sumber sebagai teks, tanpa menjalankannya.
2. **Periksa**: dependency yang tidak ada, jenis dependency yang dilarang, dependency melingkar, penanda yang salah tulis. Semua kesalahan dilaporkan sekaligus dalam satu `Error`, **sebelum** satu pun berkas aplikasi diimpor.
3. **Buat**: impor berkas, lalu panggil setiap fungsi tepat sekali dengan dependency-nya. Urutannya semua config, lalu semua wrapper, lalu semua gateway, lalu semua use case.
4. **Bungkus**: setiap action (use case dan gateway) dibungkus semua wrapper.
5. **Simpan** semuanya di container, dengan kunci nama komponen.

| Jenis | Boleh bergantung pada |
| --- | --- |
| `@Config` | `@Config` |
| `@Wrapper` | `@Config` |
| `@Gateway` | `@Config` |
| `@UseCase` | `@Gateway` |

Kontrak lengkap perilaku Skeleto ada di `README.md`.

## Aturan wajib

### KOM-1. Komponen adalah fungsi yang menerima dependency-nya dan mengembalikan apa yang disediakannya

Fungsi berpenanda bekerja dua tahap. Skeleto memanggilnya sekali saat startup dengan dependency-nya, dan yang dikembalikannya adalah komponennya: handler sebuah action, fungsi pembungkus sebuah wrapper, atau nilai sebuah config. Handler dipanggil di setiap pemakaian, hanya dengan context dan input.

```ts
// src/gateway/memory/warehouse.ts (excerpt)
export function implSaveWarehouses(database: Database): SaveWarehouses {
  return async (ctx, warehouses) => {
    const transaction = database(ctx);
    // Save writes back what the store holds and never creates: a new warehouse would go through an insert, which the store can refuse.
    const missing = warehouses.find((warehouse) => !transaction.read(warehouse.id));
    if (missing) throw new BusinessError("not_found", `no warehouse ${missing.id}`);
    for (const warehouse of warehouses) transaction.write({ id: warehouse.id, units: warehouse.units });
  };
}
```

Skeleto merangkai dengan memanggil fungsi luar, dan closure menyimpan dependency-nya. Signature handler hanya berisi yang berubah per panggilan, sehingga setiap pemanggil memanggilnya dengan cara yang sama, dan tes memanggil fungsi luarnya dengan fake pilihannya.

### KOM-2. Tahap luar hanya menyimpan dependency; pekerjaan sebuah panggilan terjadi di handler

Fungsi luar sebuah action atau wrapper tidak membaca penyimpanan, tidak mengirim apa pun, dan tidak memulai apa pun. Ia boleh menyiapkan yang tidak pernah berubah antarpanggilan, misalnya konstanta atau pola yang dikompilasi. Config adalah pengecualian: membangun nilainya adalah pekerjaannya.

Tahap luar berjalan sekali saat startup, sebelum ada context. Pekerjaan di sana berjalan di luar setiap transaksi, tidak bisa melihat context pemanggil, dan berjalan lagi setiap kali startup diulang.

### KOM-3. Setiap komponen punya alias tipe bernama, dan alias itulah nama komponennya

```ts
// src/wrappers.ts (excerpt)
export type AuditWrapper = WrapperHandler;
export type TransactionWrapper = WrapperHandler;
```

Nama komponen adalah teks return type-nya. Dua komponen dengan bentuk sama, misalnya dua wrapper, akan bernama sama tanpa alias, dan itu menghentikan startup. Alias juga kontrak yang diandalkan komponen lain, terpisah dari fungsi yang memenuhinya.

### KOM-4. Setiap tipe yang dipakai sebagai dependency adalah alias bernama, tidak pernah tipe inline atau generik

Parameter ditulis `Database`, tidak pernah `(ctx: Context) => Transaction`, `Map<string, number>`, atau `winston.Logger`. Beri tipe seperti itu alias, lalu bergantung pada aliasnya.

Skeleto mencocokkan dependency sebagai teks persis seperti tertulis, sehingga `Map<string,number>` dan `Map<string, number>` adalah dua nama. Alias hanya bisa dieja satu cara, memberi KOM-6 satu kata untuk dijadikan nama parameter, dan menyebut arti dependency, bukan bentuknya.

### KOM-5. Fungsi di balik komponen dinamai `impl` diikuti nama komponennya

`implStockTransfer` mengembalikan `StockTransfer`, `implAuditWrapper` mengembalikan `AuditWrapper`, dan `implConnection` yang asinkron mengembalikan `Promise<Connection>`, yang komponennya `Connection`.

Tipe adalah kontrak dan fungsinya mengimplementasikannya. Dengan nama yang sudah tetap, tidak ada kata kerja yang perlu dipilih, dan fungsi di balik komponen mana pun dalam pesan error atau container ditemukan dari namanya saja.

### KOM-6. Parameter dependency dinamai menurut tipenya, dengan huruf pertama kecil

`lockWarehouses: LockWarehouses`, `database: Database`, `connection: Connection`. Parameter pertama handler adalah context, dinamai `ctx`. Fungsi wrapper menerima `(handler, metadata)`.

Nama parameter jadi tidak mengatakan apa pun yang tidak dikatakan tipenya, sehingga tidak pernah dipilih, tidak pernah bergeser dari tipenya, dan terbaca sama di setiap berkas.

### KOM-7. Nama komponen disusun dari kata-kata di tabel berikut, dan tidak dari yang lain

| Komponen | Nama | Contoh |
| --- | --- | --- |
| Use case | `<Area><Verb>` | `StockTransfer` |
| Input dan output-nya | `<UseCase>Request`, `<UseCase>Response` | `StockTransferRequest` |
| Gateway | `<Verb><Entity>`, entity jamak kalau menangani beberapa | `LockWarehouses` |
| Wrapper | `<Marker>Wrapper`, menurut satu penanda yang dibacanya, tambahan atau utama | `AuditWrapper`, `GatewayWrapper` |
| Config | nama dari apa yang disediakannya | `Connection`, `Database`, `Logger` |

Setiap kata ditulis dengan huruf besar di awal dan disambung tanpa pemisah: `StockTransfer`, tidak pernah `Stock_Transfer` atau `stockTransfer`. Dua orang yang menamai operasi yang sama akan sampai pada nama yang sama, sehingga nama bisa ditebak dari operasinya, dan duplikat terlihat sebagai dua fungsi yang mengembalikan tipe yang sama.

### KOM-8. Path berkas mengikuti nama isinya

`<snake>` adalah nama dengan kata-katanya ditulis huruf kecil dan disambung `_`.

| Apa | Path |
| --- | --- |
| Entity | `src/entity/<entity snake>.ts` |
| Error bisnis | `src/entity/error.ts` |
| Use case, satu per berkas | `src/usecase/<area>/<use case snake>.ts` |
| Berkas area, satu per folder area, hanya komentar (DEV-5) | `src/usecase/<area>/<area>.ts` |
| Kontrak gateway satu entity | `src/gateway/<entity snake>.ts` |
| Implementasinya dalam satu teknologi | `src/gateway/<technology>/<entity snake>.ts`, dengan nama teknologinya sendiri dalam bentuk `<snake>` |
| Semua config | `src/config.ts` |
| Semua wrapper, satu berkas sebagai bawaan opsional; urutan penulisan adalah urutan lapisan (WRP-5), dan wrapper yang urutannya penting ditulis di satu berkas (WRP-7) | `src/wrappers.ts` |
| Daftar penanda yang sah | `src/markers.ts` |
| Awal aplikasi | `main.ts` di akar proyek |
| Tes satu berkas kode (use case, entity, gateway memori) | `test/<path di bawah src/>/<snake>.test.ts`, folder `test/` di akar proyek mencerminkan `src/` persis: `src/usecase/stock/stock_transfer.ts` dites oleh `test/usecase/stock/stock_transfer.test.ts` |
| Tes seluruh aplikasi (satu tes integrasi, tes celah) | `main.test.ts` dan `gaps.test.ts` di akar proyek |
| Berkas pembantu tes (pembangun data rekayasa, fixture bersama) | bebas di bawah `test/`, bukan `*.test.ts` |

Skeleto mengabaikan path, jadi hanya aturan ini yang membuatnya bisa ditebak. Dengan aturan ini, berkas komponen mana pun, dan tes use case mana pun, ditemukan dari namanya tanpa mencari. Tes tidak ditulis di sebelah kodenya, supaya folder sumber tidak berlipat jumlah berkasnya (keputusan pemilik, 2026-12-04). `skeleto-explorer check src` menolak `*.test.ts` yang masih di dalam `src/` dan `*.test.ts` di `test/` yang tidak punya berkas sumber di path cerminnya (tes yatim); berkas sumber tanpa tes tidak dilaporkan.

### KOM-9. Blok JSDoc berisi deskripsi lebih dulu, lalu penanda, satu per baris, tanpa apa pun setelah penanda selain datanya

```ts
// src/usecase/stock/stock_transfer.ts (excerpt)
/**
 * Moves units of stock from one warehouse to another
 *
 * @UseCase {"actor": "Warehouse clerk"}
 * @Transaction
 * @Audit {"level": "info"}
 */
```

Data penanda berjalan sampai penanda berikutnya, sehingga kalimat setelah penanda menjadi datanya. Setelah penanda utama, itu menghentikan startup. Setelah penanda tambahan, itu diam-diam mengubah apa yang dibaca wrapper.

### KOM-10. Penanda yang sah disimpan di satu konstanta yang diekspor, dan selalu diberikan ke `Skeleto.start`

Daftarnya memuat setiap penanda tambahan yang dibaca aplikasi, misalnya `Transaction`. `UseCase` dan `Gateway` adalah penanda utama dan tidak ikut di daftar.

```ts
// src/markers.ts (excerpt)
/** The additional markers this application allows. Startup refuses any other, so a misspelt marker cannot pass unnoticed. */
export const MARKERS = ["Transaction", "Audit"];
```

```ts
// main.ts (excerpt)
const skeleto = await Skeleto.start("src", { decorators: MARKERS });
```

Tanpa `decorators`, `@Transction` yang salah tulis diterima dan use case diam-diam berjalan tanpa transaksi, dan penanda utama yang salah tulis diam-diam membuang komponennya. Dengan daftar, keduanya menghentikan startup. Satu konstanta berarti awal aplikasi, tesnya, dan wrapper-nya membaca daftar yang sama.

### KOM-11. Satu tes integrasi menyalakan Skeleto dan membuktikan aplikasinya bisa menyala

```ts
// main.test.ts
import assert from "node:assert/strict";
import { test } from "node:test";
import { Skeleto } from "skeleto";
import { MARKERS } from "./src/markers.js";

test("the application starts, and its use cases are in the container", async () => {
  const container = (await Skeleto.start("src", { decorators: MARKERS })).getContainer();
  assert.equal(typeof container.get("StockTransfer")?.getInstance(), "function");
});
```

Tes use case tidak pernah menyalakan Skeleto, sehingga dependency yang hilang, siklus, penanda salah tulis, atau alias yang dieja dua cara baru terlihat saat aplikasi di-deploy. Startup melaporkan semua kesalahan itu sekaligus, jadi satu tes yang menyalakannya sudah cukup. Tes ini memakai `MARKERS` yang sama dengan aplikasi (KOM-10), sehingga memeriksa aturan yang sama.

### KOM-12. Berkas tes dan berkas hasil generator dikecualikan dari pemindaian

Berkas tes bernama `*.test.ts` sudah dikecualikan oleh `DEFAULT_EXCLUDE`. Folder kode hasil generator ditambahkan ke daftar, tidak menggantikannya: `Skeleto.start("src", { decorators: MARKERS, exclude: [...DEFAULT_EXCLUDE, "generated"] })`.

Skeleto mengimpor setiap berkas yang dipindainya. Berkas tes yang diimpor saat startup akan menjalankan tesnya di dalam aplikasi, dan fungsi berpenanda di fake atau kode hasil generator akan menjadi komponen atau bentrok nama dengan yang asli.

### KOM-13. Judul tampilan adalah baris pertama JSDoc, dan penjelasan menyusul sesudah satu baris kosong

Berlaku untuk entity, anggota union keadaan, tipe nilai, use case, dan gateway (keputusan pemilik, 2026-12-01). Baris pertama JSDoc adalah judul: tanpa titik di akhir, paling banyak sekitar 40 karakter, dan satu baris. Batas 40 karakter berlaku untuk judul yang ditampilkan viewer sebagai nama, yaitu entity, field, use case, gateway, union keadaan, anggotanya, tipe nilai, dan nilainya; judul fungsi biasa (tanpa penanda, misalnya `new<Entity>`) tidak diukur, karena hanya muncul sebagai catatan saat kursor diarahkan (keputusan pemilik, 2026-12-08). Penjelasan ditulis sesudah satu baris kosong, dan komentar satu baris berarti hanya judul. Judul boleh berbahasa Indonesia bisnis walaupun identifier berbahasa Inggris. Judul wajib untuk keempat jenis itu dan tipe nilai; untuk field hanya dianjurkan. Dua anggota satu union keadaan tidak boleh berjudul sama. Penanda tetap ditulis sesudah deskripsi (KOM-9).

Judul tidak butuh label di JSON atau kamus tersendiri: kode yang sama dibaca manusia dan alat, sehingga judul tidak bisa basi sendiri.

### KOM-14. Data penanda utama kosong atau satu objek JSON, dan setiap kuncinya dikenal

`@Config` dan `@Wrapper` tidak punya data. `@UseCase` dan `@Gateway` punya data kosong atau satu objek JSON (`{}` juga sah): `{"actor", "transitions", "risk"}` untuk use case (UC-17, UC-18, UC-22) dan `{"system", "kind"}` untuk gateway (GW-16, GW-17). Skeleto hanya memeriksa bentuk objeknya saat startup; arti kuncinya dibaca explorer, yang melaporkan kunci yang tidak dikenal, termasuk sisa `{"readTypeArguments": true}` dari versi lama. Data yang bukan objek JSON (teks, daftar, bilangan, `null`) menghentikan startup. Penanda tambahan (KOM-10) tidak diatur di sini.

Kunci yang salah eja dalam objek JSON valid tidak terlihat oleh Skeleto, dan tanpa pemeriksaan kunci aktor atau transisi yang salah tulis diam-diam hilang dari gambaran aplikasi.

### KOM-15. Setiap tes menyiapkan keadaannya sendiri dan lulus saat dijalankan sendirian, dan setiap use case bisa dijalankan dan dites sendirian; tes tidak berbagi penyimpanan atau backend

Aturan KOM-15 sampai KOM-18 berlaku untuk setiap tes aplikasi, tes komponen mana pun maupun tes yang menyalakan aplikasi. Setiap tes membuat sendiri penyimpanan, gateway memori, atau backend yang dipakainya, dan mengisinya dengan data rekayasanya sendiri (prinsip data ketiga di [docs/README.md](../README.md)). Tidak ada penyimpanan di tingkat modul yang dipakai beberapa tes, dan tidak ada tes yang memakai keadaan yang ditinggalkan tes sebelumnya. Tes yang melewati beberapa use case sekaligus dipecah per area, satu berkas per area, dan setiap tes di dalamnya menyalakan backend atau penyimpanannya sendiri. Ukurannya: setiap tes lulus ketika dijalankan sendirian (satu berkas, atau satu tes dengan `--test-name-pattern`), dan lulus dalam urutan apa pun.

Contoh: sebuah berkas tes membuat satu gateway memori di tingkat modul, lalu tes "anggota meminjam buku" dan tes "daftar pinjaman anggota berisi satu buku" memakainya bersama. Tes kedua hanya lulus kalau yang pertama berjalan lebih dulu, dan komentar seperti "taruh tes ini paling akhir" adalah tanda pelanggaran. Gantinya, tes kedua membuat gateway memorinya sendiri dan mengisinya dengan satu pinjaman.

Tes yang menyalakan aplikasi juga terkena aturan ini, lewat container-nya. `Skeleto.start` menyimpan satu instance per folder di dalam satu proses: memanggilnya dua kali untuk folder yang sama mengembalikan container yang sama, dengan penyimpanan, penjadwal, dan jam yang sama. Container itu keadaan bersama, walaupun setiap tes menyiapkan datanya sendiri. Pelari tes Node menjalankan setiap berkas di prosesnya sendiri, jadi yang berbagi container adalah tes-tes di satu berkas. Karena itu setiap tes yang menyalakan aplikasi menyalakan container baru untuk dirinya sendiri, lewat satu fungsi bantu di berkas tesnya: fungsi itu membuat folder sementara, memasang tautan simbolik ke folder sumber di dalamnya, lalu memanggil `Skeleto.start` dengan path tautan itu. Path yang berbeda berarti instance baru, dan setiap config, wrapper, gateway, dan use case dipanggil lagi. Yang tidak ikut baru adalah modul aplikasi: Node memuat setiap berkas sekali per proses, sehingga variabel di tingkat modul tetap dipakai bersama, dan keadaan disimpan di hasil config, bukan di modul. Catatan README tentang startup yang gagal tetap berlaku: setiap start membuat config-nya lagi tanpa menutup yang lama, jadi config yang membuka koneksi perlu cara untuk ditutup. Tes KOM-11, yang hanya membuktikan aplikasi bisa menyala, boleh memanggil `Skeleto.start("src")` langsung. Tes tidak perlu dipaksa berjalan satu per satu untuk menghindari hal ini; container baru per tes sudah cukup.

Contoh: dua tes di satu berkas, "anggota meminjam buku" dan "anggota baru belum punya pinjaman", sama-sama memanggil `Skeleto.start("src", { decorators: MARKERS })`. Keduanya mendapat container yang sama, sehingga tes kedua melihat pinjaman dari tes pertama dan hanya lulus kalau ia berjalan lebih dulu. Gantinya, keduanya memanggil fungsi bantu `startFresh()` yang berisi `const folder = await mkdtemp(join(tmpdir(), "app-"));`, `await symlink(resolve("src"), join(folder, "src"), "dir");`, dan `return Skeleto.start(join(folder, "src"), { decorators: MARKERS });`, sehingga masing-masing mendapat penyimpanan kosong.

Tes yang bergantung pada urutan gagal begitu satu tes ditambah, dihapus, atau dijalankan sendirian, dan kegagalannya menunjuk ke tes yang tidak salah.

Hal yang sama berlaku untuk use case: setiap use case bisa dijalankan dan dites sendirian, tanpa use case lain dijalankan lebih dulu. Use case mendapat data yang dibutuhkannya dari tesnya (lewat fake) atau dari gateway dummy (GW-14). Use case yang baru jalan setelah use case lain menyembunyikan ketergantungan yang tidak dinyatakan kontrak mana pun, dan tidak bisa dicoba, dites, atau diubah sendirian. Use case yang berjalan sendiri bisa dipahami dari gateway-nya saja, dan tes yang gagal menunjuk ke use case itu, bukan ke use case yang seharusnya berjalan sebelumnya.

### KOM-16. Tes penjaga memanggil sendiri yang dijaganya, dan tidak membaca hasil tes lain

Tes penjaga memastikan sebuah aturan berlaku di seluruh aplikasi, misalnya bahwa `check` bersih atau bahwa setiap transisi punya tes. Ia menjalankan pemeriksaannya sendiri: memanggil fungsinya, menjalankan perintahnya, atau membaca kode yang diperiksanya. Ia tidak membaca berkas hasil, log, atau keadaan yang ditinggalkan tes lain.

Contoh: tes celah di `REVIEW_CHECKLIST.md` menjalankan `skeleto-explorer check src` sendiri. Sebaliknya, tes yang memeriksa "setiap transisi punya hasil lolos" dengan membaca berkas hasil yang ditulis tes perpindahan (UC-22) kosong ketika dijalankan sendirian: berkas itu belum ada atau berisi hasil jalan sebelumnya, dan tesnya tetap lulus.

Tes penjaga yang hanya membaca hasil tes lain tidak bisa gagal saat dijalankan sendirian, dan lulus dengan data basi; penjagaannya hanya tampak ada.

### KOM-17. Setiap cabang baru punya tes yang terbukti bisa gagal, termasuk cabang di sisi pemanggil

Cabang adalah setiap jalan berbeda di kode: `if`, penolakan, nilai bawaan, pilihan tampilan. Setiap cabang yang ditambahkan sebuah perubahan punya tes yang melewatinya dan memeriksa hasilnya, dan penulisnya membuktikan tes itu bisa gagal: cabangnya dirusak sementara (syaratnya dibalik atau barisnya dihapus), tesnya dijalankan dan gagal, lalu kerusakannya dikembalikan, dan penulis menyebut kerusakan itu di catatan perubahannya. Aturan ini juga berlaku untuk cabang di sisi pemanggil, yaitu controller dan, kalau aplikasi punya layar di repo yang sama, kode layar: tes use case tidak melewati cabang itu, dan membaca kodenya bukan tes. Cabang layar dites di tingkat layar. DEV-14 meminta setiap cabang Core punya tes; aturan ini meminta tes itu terbukti, untuk setiap cabang baru, bukan hanya di Core.

Contoh: use case menolak pengembalian buku yang sudah dikembalikan. Tesnya menyiapkan pinjaman yang sudah kembali dan menegaskan penolakan itu; penulis menghapus sementara baris penolakannya, melihat tesnya gagal, lalu mengembalikannya. Kalau layar menyembunyikan tombol "Kembalikan" untuk pinjaman yang sudah kembali, cabang itu dites di tes layar, dan tidak dianggap terbukti oleh tes use case tadi.

Tes yang tidak pernah terlihat gagal bisa lulus karena alasan yang salah: ia tidak melewati cabangnya, atau tegasannya tidak memeriksa apa pun.

### KOM-18. Tes pembanding membandingkan kedua sisi apa adanya, dan tidak menyamakannya sampai perbedaannya hilang

Tes pembanding menegaskan bahwa dua hasil sama, misalnya gateway memori dan gateway sungguhan di balik kontrak yang sama (GW-14), atau implementasi lama dan penggantinya. Kalau keduanya berbeda, yang diperbaiki adalah kodenya, atau perbedaannya dilaporkan; tesnya tidak diubah sampai perbedaan itu hilang: tidak mengurutkan ulang salah satu sisi, tidak membuang kolom atau field, tidak membulatkan, dan tidak membandingkan sebagian saja. Penyamaan hanya boleh kalau aturannya memang menyatakan bagian itu tidak penting (misalnya kontrak gateway menyatakan urutan hasilnya bebas), dan alasannya ditulis di tes, di samping penyamaan itu.

Contoh: daftar dari gateway sungguhan terurut menurut waktu, dan daftar dari gateway memori menurut id. Menambahkan pengurutan di kedua sisi membuat tesnya hijau dan menyembunyikan bahwa kedua implementasi memenuhi kontrak dengan cara berbeda. Yang benar: kontrak menyatakan urutannya, dan implementasi yang menyimpang diperbaiki.

Tes yang disamakan sampai lulus tidak lagi membandingkan apa pun, sama seperti tes yang hanya membaca field pilihan (ENT-8).

### KOM-19. Perubahan tidak menambah peringatan `check`: `check` bersih berarti tanpa error dan tanpa peringatan baru

`skeleto-explorer check src` melaporkan error dan peringatan, dan tes celah hanya gagal karena error. Perubahan yang membuat `check` mengeluarkan peringatan yang belum ada sebelumnya belum bersih: peringatan itu diperbaiki dalam perubahan yang sama. Peringatan yang tidak bisa dihilangkan karena kodenya memang benar boleh tetap ada, asal alasannya ditulis sebagai komentar di tempatnya dan dilaporkan kepada pemilik.

Contoh: perubahan menambah judul yang lebih dari 40 karakter (KOM-13), atau anggota keadaan yang tidak masuk fase mana pun (ENT-12). Keduanya hanya peringatan, dan keduanya diperbaiki sebelum perubahan diserahkan.

Peringatan yang dibiarkan menumpuk membuat peringatan baru tidak terlihat di antara yang lama, dan menjadikan `check` penjaga error saja.

## Yang boleh diandalkan alat di luar aplikasi

Alat yang membaca atau memeriksa aplikasi dari luar (explorer) boleh mengandalkan hal berikut, setelah `Skeleto.start` dengan `MARKERS` aplikasi:

- `getContainer()` mendaftar setiap komponen, dari keempat jenis, dengan namanya.
- `getMetadata()` sebuah komponen memberi `dependencies` (nama komponen yang dimintanya, menurut urutan parameter) dan `additionalDecorators` (penanda tambahan beserta datanya).
- `mainDecorator.data` sebuah use case atau gateway memberi objek JSON penandanya (KOM-14), kalau ada.
- Nama komponen adalah nama tipenya, sehingga alat menemukan tipe sebuah komponen dari namanya.
- Use case dibedakan dari gateway lewat nama penanda utamanya (`mainDecorator.name`), dan wrapper dinamai menurut penanda yang dibacanya.

Alat tidak mengambil apa pun selain itu dari aplikasi, dan container dibaca sekali, saat alat itu mulai (CTL-5).
