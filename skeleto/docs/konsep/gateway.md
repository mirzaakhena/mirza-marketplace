# Gateway

## Definisi

**Gateway** adalah jalan keluar dari proses: setiap hal yang dijangkau use case di luar dirinya. Contohnya penyimpanan (database, file), layanan pihak ketiga (HTTP keluar, pembayaran), antrean, cache, dan pembuat nilai tak terduga (jam, id baru, token acak).

Gateway terdiri dari dua bagian:
- **Kontrak**: tipe yang menyatakan apa yang dijanjikan gateway. Inilah yang dikenal use case.
- **Implementasi**: kode untuk satu teknologi yang memenuhi kontrak itu.

Secara teknis gateway adalah sebuah action di Skeleto, dengan struktur kode yang sama persis dengan use case. Yang membedakan keduanya adalah konsepnya, bukan bentuknya (lihat [action.md](../teknis/action.md), bagian "Use case dan gateway: struktur sama, konsep berbeda").

Gateway adalah jalan **keluar**. Jalan **masuk** (server HTTP yang menerima permintaan, job, konsumen antrean) bukan gateway, melainkan controller (lihat [controller.md](controller.md)).

## Kenapa ada

Antrean, cache, layanan pihak ketiga, sistem berkas, dan pembuat nilai tak terduga tidak bisa dites, diulang, atau diganti kalau dijangkau use case secara langsung. Di balik kontrak, masing-masing bisa ditukar dengan pengganti, dan use case tetap hanya mengatur alur.

## Tempatnya dalam pemisahan logika dan infrastruktur

Gateway adalah tempat **kode infrastruktur**: I/O, database, file, HTTP keluar, dan semua yang tidak deterministik.

Gateway boleh punya **logika teknis**: query, pemetaan data tersimpan ke tipe entity, penguncian, percobaan ulang, dan optimisasi. Yang tidak boleh ada di gateway adalah **aturan bisnis**.

## Struktur

Kontrak, di berkasnya sendiri:

```ts
// src/gateway/warehouse.ts (excerpt)
/**
 * Fetches the warehouses with the given ids, in that order, and keeps every other transaction from changing them until this one commits or rolls back.
 * It takes the locks sorted by id, so that two transactions locking the same warehouses never wait on each other for ever.
 * An id the store does not hold is a `not_found` error.
 */
export type LockWarehouses = ActionHandler<string[], Warehouse[]>;
```

Implementasi, satu berkas per teknologi:

```ts
// src/gateway/memory/warehouse.ts (excerpt)
/**
 * Locks and reads warehouses in the store
 *
 * @Gateway {"system": "Warehouse store", "kind": "write"}
 */
export function implLockWarehouses(database: Database): LockWarehouses {
```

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

## Nama dan berkas

| Apa | Nama atau berkas | Contoh |
| --- | --- | --- |
| Gateway | `<Verb><Entity>`, dengan entity berbentuk jamak kalau menangani beberapa | `LockWarehouses`, `SaveWarehouses` |
| Fungsinya | `impl<Gateway>` | `implLockWarehouses` |
| Kontrak gateway satu entity | `src/gateway/<entity snake>.ts` | `src/gateway/warehouse.ts` |
| Implementasinya dalam satu teknologi | `src/gateway/<technology>/<entity snake>.ts` | `src/gateway/memory/warehouse.ts` |

Semua gateway satu teknologi untuk satu entity boleh berbagi satu berkas.

## Aturan wajib

### GW-1. Setiap gateway ditandai sebagai gateway

Gateway ditulis dengan penanda utama `@Gateway`, tanpa penanda utama lain di sampingnya, dan tidak didaftarkan di `MARKERS` ([use-case-gateway-bawaan.md](../teknis/use-case-gateway-bawaan.md)).

### GW-2. Semua yang di luar proses dijangkau lewat gateway, termasuk nilai tak terduga

Bukan hanya penyimpanan. Setiap nilai tak terduga punya gateway sendiri:

| Nilai tak terduga | Kontrak gateway, misalnya |
| --- | --- |
| Waktu sekarang | `Now = ActionHandler<void, Date>` |
| Id baru | `NewId = ActionHandler<void, string>` |
| Token acak | `NewToken = ActionHandler<void, string>` |
| Hash bergaram | `HashSecret = ActionHandler<string, string>` |

Use case memintanya sekali, di awal (UC-10). Gateway lain yang membutuhkannya menerimanya di inputnya, tidak memanggil gateway ini.

### GW-3. Kontrak gateway dipisahkan dari implementasinya

Kontrak adalah yang diandalkan use case (UC-9) dan yang dibaca reviewer untuk tahu apa yang dijanjikan gateway: apa yang dibaca atau ditulis, apa yang dijaganya dari perubahan bersamaan (GW-6), dan error apa yang diberikannya. Di berkas sendiri, kontrak bertahan lebih lama dari implementasi mana pun, dan dua implementasi satu kontrak bisa hidup berdampingan.

### GW-4. Gateway pembaca memetakan data tersimpan ke tipe tanpa menerapkan aturan bisnis: validasi saat menulis, bukan saat membaca

Aturan berubah, dan data yang tersimpan dengan aturan lama harus tetap bisa dibaca setelah aturannya diperketat. Gateway yang memeriksa aturan terkini saat membaca akan menolak gudang yang sah ketika ditulis, dan bisnis tidak bisa lagi melihatnya, apalagi memperbaikinya. Yang tersimpan sudah diperiksa saat ditulis (ENT-2, ENT-3).

```ts
// src/gateway/memory/warehouse.ts (excerpt)
      if (!record) throw new BusinessError("not_found", `no warehouse ${id}`);
      // Stored data is mapped to the type and nothing more: it was checked when it was written.
      return { id: record.id, units: record.units };
```

Literal ini boleh: ini gateway yang memetakan data tersimpan, bukan use case yang membuat entity (UC-8).

### GW-5. Gateway menjangkau sumber dayanya hanya lewat fungsi dari context

Gateway tidak bergantung pada koneksi. Ia bergantung pada config yang, jika diberi context, menyerahkan transaksi yang dibawa context kalau ada, dan koneksi biasa kalau tidak.

```ts
// src/gateway/memory/warehouse.ts (excerpt)
    const transaction = database(ctx);
```

Gateway yang memegang koneksi bisa membaca atau menulis di samping transaksi use case-nya, dan tidak ada yang menunjukkannya sampai dua panggilan saling mengganggu. Lewat context, gateway di dalam use case penulis selalu bekerja di dalam transaksinya, dan gateway di query (tanpa `@Transaction`, UC-16) membaca tanpa transaksi. Use case penulis yang lupa `@Transaction` tidak gagal saat berjalan: gateway-nya menulis tanpa transaksi. Yang menangkapnya `check` di explorer, lewat `kind` gateway (GW-17, UC-16). Config-nya ada di [config.md](../teknis/config.md) (CFG-2).

### GW-6. Perlindungan dari perubahan bersamaan milik gateway dan teknologinya, dan terlihat di kontraknya

**Transaksi saja tidak memberi perlindungan ini.** Transaksi membuat perubahan semua-atau-tidak-sama-sekali dan menyembunyikannya dari yang lain sampai commit. Ia tidak mencegah dua transaksi membaca keadaan yang sama, masing-masing memutuskan berdasarkan itu, lalu keduanya commit. Kebanyakan penyimpanan, secara bawaan, membiarkan setiap transaksi melihat apa yang sudah di-commit saat ia membaca, dan tidak melihat apa pun yang belum di-commit transaksi lain; tidak ada yang melihat keputusan pihak lain. Masalahnya punya dua bentuk.

**Cek-lalu-sisip.** Use case membuat gudang `east` hanya kalau belum ada.

| Langkah | Permintaan A | Permintaan B |
| --- | --- | --- |
| 1 | mulai transaksi | mulai transaksi |
| 2 | mencari `east`: tidak ada | |
| 3 | | mencari `east`: tidak ada, karena A belum commit |
| 4 | menyisipkan `east` | |
| 5 | | menyisipkan `east` |
| 6 | commit | |
| 7 | | commit: sekarang ada dua gudang `east` |

Setiap pemeriksaan benar saat dibuat. Tidak ada yang bisa dikunci, karena yang diperiksa keduanya belum ada.

**Baca-ubah-simpan.** Gudang `north` berisi 10 unit, dan dua pemindahan 6 unit dimulai bersamaan. Aturannya: stok tidak pernah di bawah nol.

| Langkah | Pemindahan A | Pemindahan B |
| --- | --- | --- |
| 1 | mulai, membaca `north`: 10 | |
| 2 | | mulai, membaca `north`: 10, karena A belum commit |
| 3 | memeriksa 10 ≥ 6: boleh, menghitung 4 | |
| 4 | | memeriksa 10 ≥ 6: boleh, menghitung 4 |
| 5 | menyimpan `north`: 4, commit | |
| 6 | | menyimpan `north`: 4, commit |

Dua belas unit keluar dari gudang yang berisi sepuluh, dan penyimpanan menunjukkan 4: perubahan satu pemindahan hilang, dan aturannya dilanggar tanpa satu pun pemindahan melihatnya.

Perlindungannya harus mencegah B memutuskan berdasarkan apa yang akan diubah A: B menunggu A, atau tulisan B gagal karena tulisan A lebih dulu. Dalam contoh, `LockWarehouses` membuat B menunggu di langkah 2 sampai A commit; B lalu membaca 4 dan ditolak dengan error `conflict`. Caranya bergantung pada teknologi:

| Penyimpanan | Mekanisme, misalnya |
| --- | --- |
| Database | constraint keunikan (GW-8); kunci yang diambil saat membaca dan dipegang sampai transaksi selesai; versi yang dibaca bersama entity dan diperiksa saat menyimpan |
| Layanan pihak ketiga | permintaan bersyarat: ubah hanya kalau sumber dayanya masih berversi yang dibaca |
| Cache | compare-and-set: tulis hanya kalau nilainya masih yang dibaca |
| Antrean | idempotency key di setiap pesan, sehingga pesan yang diproses dua kali hanya mengubah sekali |

Versi yang diperiksa saat menyimpan mengubah perubahan yang hilang menjadi error `conflict` untuk penyimpanan yang datang belakangan, dan pemanggilnya boleh mengulang dari awal.

Ditulis di kontrak, perlindungannya bisa dilihat reviewer dan wajib dipertahankan implementasi kedua. Gateway yang kontraknya tidak menyebut apa pun tentang perubahan bersamaan tidak memberi perlindungan, apa pun yang kebetulan dilakukan implementasinya.

### GW-7. Entity yang diubah sebuah use case dikunci sekali, oleh satu gateway, dengan urutan kunci yang tetap

Dua pemindahan antara dua gudang yang sama, satu ke setiap arah, yang masing-masing mengunci satu gudang lalu menunggu gudang lainnya, akan saling menunggu selamanya. Satu panggilan gateway untuk semuanya, dengan urutan yang tidak bergantung pada permintaan (misalnya diurutkan menurut id), membuat setiap transaksi mengambil kunci dengan cara yang sama.

Mengunci lagi apa yang sudah dipegang transaksi yang sama tidak boleh, apa pun penyimpanannya. Kunci yang tidak re-entrant menunggu dirinya sendiri dan transaksinya macet. Kunci yang re-entrant membiarkannya lewat, tetapi menyembunyikan pengambilan kedua dan pengambilan itu di luar urutan tetap.

### GW-8. Keunikan dijaga penyimpanan, bukan dengan memeriksa lebih dulu

Pemeriksaan sebelum menyisipkan adalah cek-lalu-sisip (GW-6), dan hanya benar pada saat pemeriksaan itu dibuat. Hanya penyimpanan yang melihat setiap penyisipan, jadi hanya constraint keunikan di penyimpanan yang bertahan. Gateway Insert mengubah penolakan penyimpanan menjadi error bisnis `conflict`, dan kontraknya menyatakannya. Pemeriksaan lebih dulu tetap boleh untuk pesan yang lebih ramah, selama constraint-nya yang diandalkan.

### GW-9. Tidak ada efek di luar penyimpanan transaksi yang terjadi sebelum commit

**Efek** adalah apa pun yang dilakukan di luar penyimpanan tempat transaksi berjalan: email, pesan di antrean, panggilan ke pihak ketiga, entri cache yang dihapus. Sebelum commit, perubahannya masih bisa dibatalkan, dan efek tidak bisa dibatalkan bersama transaksi. Email bisa mengonfirmasi pemindahan yang gagal, atau sistem lain mengambil stok yang tidak pernah berpindah.

### GW-10. Bentuk setiap efek dipilih menurut boleh tidaknya ia hilang: setelah commit kalau boleh, outbox kalau tidak boleh

| Efek | Boleh sesekali hilang? | Bentuk |
| --- | --- | --- |
| Email notifikasi, entri cache yang dihapus | ya | setelah commit |
| Event pembayaran, stok yang disinkronkan ke sistem lain | tidak | outbox |

**Setelah commit.** Gateway mengantrekan efeknya di context, dan efek itu berjalan setelah commit berhasil. Kalau rollback, efeknya dibuang. Yang menjalankan antreannya adalah wrapper transaksi (lihat [wrapper.md](../teknis/wrapper.md)).

```ts
// src/gateway/log/warehouse.ts (excerpt)
    // A change that may still be rolled back must not be announced: the line waits for the commit.
    ctx.data.afterCommit.push(() => logger(line));
```

Bentuk ini bisa kehilangan efek: kalau proses berhenti di antara commit dan efek, atau efeknya sendiri gagal, perubahannya tersimpan dan efeknya tidak pernah terjadi.

**Outbox.** Pesan tidak dikirim use case sama sekali:
1. Gateway use case menulis pesan sebagai rekaman di penyimpanan yang sama, dalam transaksi yang sama dengan perubahan yang dilaporkannya.
2. Transaksi commit: perubahan dan pesan tersimpan bersama, atau tidak sama sekali.
3. Proses lain, yaitu controller yang memanggil use case (bukan gateway yang memanggil gateway), membaca pesan tersimpan yang belum terkirim, lalu mengirim masing-masing.
4. Pesan baru ditandai terkirim setelah penerima menerimanya.

Kalau proses pengirim berhenti di antara langkah 3 dan 4, pesannya dikirim lagi ketika proses menyala kembali. Tidak ada yang hilang, tetapi pesan bisa tiba dua kali.

### GW-11. Penerima pesan yang dikirim lewat outbox tahan terhadap duplikat

Outbox menjamin setiap pesan terkirim setidaknya sekali, bukan tepat sekali. Penerima yang bertindak dua kali atas pesan yang sama membayar dua kali atau memindahkan stok dua kali. Setiap pesan membawa kuncinya sendiri, dan penerima mengabaikan kunci yang sudah pernah diprosesnya.

### GW-12. Gateway hanya bergantung pada config

Gateway hanya bergantung pada config: tidak pada gateway lain dan tidak pada use case. Gateway dipanggil dari dalam use case, sehingga use case di belakang gateway berarti use case yang dipanggil use case lain (UC-4). Akibatnya:

- Kode yang dipakai bersama beberapa gateway (klien HTTP, pemetaan) adalah config (kliennya) atau fungsi biasa yang bukan komponen, tidak pernah gateway lain.
- Gateway yang butuh waktu sekarang atau id baru menerimanya di inputnya; use case memintanya sekali, di awal (UC-10).
- Satu gateway tidak bisa memanggil gateway lain, misalnya gateway outbox yang memanggil gateway pembayaran. Pengirim outbox adalah proses terpisah: controller yang memanggil use case.

Skeleto menolak pelanggaran ini saat startup, sebelum berkas aplikasi diimpor.

### GW-16. Gateway menyatakan sistem luar yang dijangkaunya, dengan `@Gateway {"system": "..."}`

Data `@Gateway` adalah satu objek JSON, dan `system` adalah nama sistem di luar proses yang dijangkau gateway itu, dengan kata-kata bisnis atau nama sistemnya (misalnya "Penyimpanan gudang" atau "Pengirim notifikasi"). Gateway pengganti (GW-14) menyebut sistem yang digantikannya. Nama yang sama dipakai untuk sistem yang sama di semua gateway.

Gambaran sistem luar yang disentuh aplikasi, dan use case mana yang menyentuhnya, dibaca dari penanda ini. Tanpanya, pembaca harus membuka setiap implementasi untuk tahu ke mana gateway itu pergi.

### GW-17. Gateway menyatakan jenisnya, dengan `@Gateway {"kind": "..."}`

Setiap gateway menulis satu `kind` di data `@Gateway`-nya, di samping `system` (GW-16). Ada tiga nilai:

- `read`: tidak mengubah apa pun, misalnya mencari satu atau banyak entity.
- `write`: mengubah data di dalam transaksi use case, misalnya Insert, Save, dan Lock (GW-15).
- `effect`: mengubah sesuatu di luar transaksi, misalnya mengirim email, menerbitkan event, atau menagih pembayaran. Efek terjadi setelah commit atau lewat outbox (GW-9, GW-10).

Ke mana gateway pergi tetap dinyatakan `system` (GW-16). Cara mencapainya (HTTP, layanan lain) bukan jenis: gateway ke layanan pembayaran lewat HTTP yang menagih adalah `effect`, dan yang hanya menanyakan saldo adalah `read`.

`kind` wajib di setiap gateway. Gateway tanpa `kind` tidak memberi tahu pembaca maupun mesin apakah use case yang memakainya mengubah sesuatu, jadi use case yang menulis bisa lolos sebagai query. Mesin memeriksanya: `check` di explorer melaporkan sebagai error gateway tanpa `kind` dan nilai `kind` selain tiga di atas, dengan menyebut gateway-nya. Pemeriksaan yang memakainya ada di UC-16.

### GW-18. Use case yang kelak memicu notifikasi memanggil gateway `effect` sejak awal, dengan implementasi pertama kosong yang ditandai utang

Keputusan pemilik (2026-12-04). Notifikasi, misalnya "Mitra diberi tahu kontrak diterima", sebagian ada di Core, tetapi pengirimnya (push, kotak masuk, surel, SMS) belum tentu dibangun bersama use case-nya. Kalau use case baru diberi panggilan notifikasi setelah pengirimnya ada, setiap use case yang memicunya harus dibuka lagi, dan sampai saat itu agent yang menulis kodenya tidak tahu ada notifikasi yang harus dipanggil. Karena itu use case yang kelak memicu notifikasi menulis panggilannya sejak awal, ke gateway `effect` (GW-17), setelah perpindahan keadaan yang diberitahukan:

```ts
// packages/explorer/example/usecase/loan/approve_loan.ts (excerpt)
      // Step: Jadwalkan pengingat jatuh tempo
      await scheduleReminder(ctx, { loanId, at: approved.dueAt as Date });
```

Implementasi pertama gateway itu kosong: ia mengembalikan hasil kontraknya tanpa mengirim apa pun, dan bertanda `// TechDebt Planned Notifications: <apa yang belum dikirim>` tepat di atas isinya (UTG-1), misalnya `// TechDebt Planned Notifications: Mitra belum diberi tahu bahwa kontraknya diterima.` Layer yang melunasinya adalah notifikasi, jadi `Notifications` dipakai sebagai `<layer>`, dan jumlah notifikasi yang belum dikirim bisa dihitung dengan mencari penanda itu. Tanda yang sama ditulis modeler di kerangka use case; saat use case dibangun, agent yang membangunnya menulis panggilan gateway, menghapus tanda dari use case, dan memasangnya pada implementasi gateway yang masih kosong, sehingga use case yang selesai tidak lagi tampil sebagai belum dibangun dan utang notifikasinya tetap terhitung. Kalau belum diputuskan apakah suatu notifikasi dikirim sama sekali, yang ditulis bukan penanda ini, melainkan celah `// TechDebt <id>: <pertanyaan>` (UTG-1).

**Bentuk yang disarankan** (bukan keharusan, dan tidak diperiksa mesin; ini keputusan rancangan aplikasi yang boleh diubah saat pengembangan): satu gateway `effect` untuk setiap entity, bernama `Publish<Entity>Event` (misalnya `PublishContractEvent`), dengan request berisi nama peristiwa dan id entity. Use case memanggilnya sekali setelah setiap perpindahan keadaan yang memberi tahu seseorang. Satu gateway per entity menjaga daftar gateway pendek dan cocok dengan topik per entity di broker kelak.

**Jalur evolusinya.** Use case tidak berubah ketika notifikasi benar-benar dibangun, karena yang diganti hanya di belakang kontrak (GW-3, GW-14):
1. Implementasi gateway diganti menulis pesan sebagai rekaman outbox di transaksi use case itu (GW-10), atau menerbitkannya ke broker setelah commit kalau pesan boleh hilang. Penanda `Planned` dihapus.
2. Pengirim dan penerima menjadi controller pendengar (consumer) yang memanggil use case notifikasi (CTL-1). Use case notifikasi itu tidak bergantung pada use case pemicunya.
3. Penerima pesan tahan terhadap duplikat (GW-11).

Gateway `effect` membuat use case pemicunya ditandai `@Transaction` (UC-16) dan efeknya berjalan setelah commit (GW-9) sejak implementasi kosongnya, jadi tidak ada aturan yang berubah saat implementasi diganti.

### GW-19. Gateway yang mengunci atau menjaga keunikan dites pada database sebenarnya, dengan dua transaksi bersamaan

Keputusan pemilik (2026-12-24). Kunci (GW-6, GW-7) dan keunikan (GW-8) hanya berlaku sebagaimana dijalankan databasenya, jadi tesnya membuka dua transaksi bersamaan pada database yang dipakai aplikasi: transaksi kedua menunggu atau ditolak, lalu melihat hasil yang pertama. Fake, memori, dan database pengganti (GW-14) tidak membuktikannya. Selama database sebenarnya belum tersedia, tes ini ditulis sebagai `test.todo`.

### GW-14. Selama sistem di belakangnya belum siap, gateway boleh berupa pengganti sementara di balik kontrak yang sama; untuk penyimpanan, penggantinya SQLite

Pengganti sementara adalah komponen sungguhan: ia berpenanda gateway, mengembalikan tipe kontraknya, dan dinyalakan Skeleto seperti yang lain. Untuk penyimpanan, ia memakai SQLite, bukan data di memori buatan sendiri atau nilai hardcode, supaya transaksi, batasan unik, dan query sudah diuji sejak awal. Untuk layanan di luar penyimpanan (pembayaran, pengirim pesan) ia boleh dummy yang menjawab sesuai kontraknya. Ia diganti implementasi asli ketika sistem di belakangnya siap, tanpa mengubah use case mana pun. Fake di tes use case (UC-13) adalah hal lain: ditulis tangan di dalam tes dan tidak pernah dinyalakan Skeleto.

Pengembangan Core lebih dulu (lihat [pengembangan.md](../proses/pengembangan.md)) membangun use case sebelum sebagian layanan yang dibutuhkannya ada. Pengganti di balik kontrak final membuat aplikasi bisa menyala sekarang. Pengganti yang menunggu lapis berikutnya adalah utang terencana dan diberi penanda (lihat [utang-teknis.md](../proses/utang-teknis.md)).

## Aturan opsional

### GW-13. Pembaruan atomik atau optimisasi yang memindahkan aturan bisnis ke penyimpanan hanya boleh dengan alasan tertulis

Satu pembaruan bersyarat, misalnya "ambil 6 unit dari `north` hanya kalau isinya setidaknya 6", aman dari perubahan bersamaan dan tidak butuh kunci. Tetapi aturan "stok tidak pernah di bawah nol" kemudian hidup di penyimpanan, bukan di entity, dan UC-3 serta ENT-3 tidak lagi berlaku untuknya: fungsi entity dilewati, dan aturannya ada dua kali. Kalau kecepatannya sepadan, tulis alasannya di samping gateway, dan pertahankan aturan entity sebagai yang dideskripsikan tes.

**Optimisasi dipimpin manusia** (keputusan pemilik, 2026-11-22). Optimisasi tidak diserahkan langsung kepada AI: perkaranya besar, tidak punya pola khusus, dan harus melibatkan manusia. Yang berlaku:
- logika benar lebih dulu; optimisasi belakangan, tidak dini;
- AI boleh **menunjukkan** kandidat optimisasi beserta alasannya, tetapi tidak mengoptimasi tanpa keputusan pemilik;
- optimisasi yang diputuskan menuliskan alasannya di samping kodenya, dan aturan bisnis yang ikut terbawa ke penyimpanan tetap dipertahankan di entity dan dites di sana.

### GW-15. Gateway untuk menyisipkan, menyimpan, mencari satu, dan mencari banyak memakai bentuk standar

Empat operasi yang sama muncul untuk hampir setiap entity. Kalau bentuknya selalu sama, pembaca mengenalinya sekilas, dan use case tahu seperti apa entity yang tidak ada tanpa membaca gateway-nya.

| Operasi | Kontrak | Perilaku |
| --- | --- | --- |
| Insert | `InsertWarehouses = ActionHandler<Warehouse[], void>` | menambah entity baru dalam transaksi yang terbuka; error `conflict` untuk seluruh panggilan kalau penyimpanan sudah punya salah satu id-nya (GW-8); tidak mengembalikan apa pun |
| Save | `SaveWarehouses = ActionHandler<Warehouse[], void>` | menulis kembali entity yang sudah ada di penyimpanan, dalam transaksi yang terbuka; tidak pernah membuat: entity yang tidak ada adalah error `not_found` |
| Find one | `FindWarehouse = ActionHandler<string, Warehouse \| undefined>` | `undefined` kalau tidak ada; use case yang memutuskan apakah itu error `not_found` |
| Find many | `FindWarehouses = ActionHandler<WarehouseQuery, Warehouse[]>`, dengan query berisi filter dan batas | daftar kosong kalau tidak ada; selalu dibatasi |

Entity baru dari `new<Entity>` selalu lewat Insert, tidak pernah lewat Save. Save yang juga membuat akan diam-diam menimpa entity ber-id sama yang lebih dulu disimpan permintaan lain. Gateway yang menjaga dari perubahan bersamaan, seperti `LockWarehouses`, sengaja menyimpang dari bentuk ini dan menyatakannya di nama dan kontraknya.

## Hubungan dengan komponen lain

| Dengan | Hubungannya |
| --- | --- |
| Use case | dipanggil olehnya; use case hanya mengenal kontraknya |
| Gateway lain | tidak pernah (GW-12) |
| Use case sebagai dependency | tidak pernah (GW-12) |
| Entity | membaca dan menyimpan entity; tidak menerapkan aturan bisnis |
| Config | bergantung padanya untuk sumber daya (koneksi lewat context, logger) |
| Context | membaca apa yang dipasang wrapper (transaksi), dan mengantrekan efek setelah commit |
| Controller | tidak pernah memanggil gateway secara langsung (CTL-1) |

## Status implementasi

| Bagian | Status |
| --- | --- |
| `@Gateway` sebagai jenis bawaan | terealisasi |
| Penolakan gateway yang bergantung pada use case, saat startup | terealisasi, dijaga Skeleto |
| Optimisasi | dipimpin manusia (keputusan pemilik) |
| `kind` setiap gateway, dan `@Transaction` pada use case yang bergantung pada gateway `write` atau `effect` (GW-17, UC-16) | terealisasi, dijaga `check` di explorer |
| Aturan lain di dokumen ini, termasuk GW-18 | dijaga reviewer |
