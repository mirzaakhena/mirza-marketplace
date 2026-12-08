# Use case

## Definisi

**Use case** adalah satu operasi bisnis yang bisa diminta pengguna, job, atau sistem lain, misalnya "pindahkan stok". Ia punya Request (apa yang dibutuhkan operasi) dan Response (apa yang diputuskan operasi).

Use case adalah **orkestrator**: ia mengambil data lewat gateway, memanggil fungsi entity, lalu menyimpan lewat gateway. Ia sendiri tidak memegang aturan bisnis.

Secara teknis use case adalah sebuah action di Skeleto, dengan struktur kode yang sama persis dengan gateway. Yang membedakan keduanya adalah konsepnya, bukan bentuknya (lihat [action.md](../teknis/action.md), bagian "Use case dan gateway: struktur sama, konsep berbeda").

## Kenapa ada

- Use case adalah satuan yang menampung semua hal di bawah permukaan aplikasi: aturan bisnis, validasi, error, permintaan yang datang bersamaan, transaksi yang gagal di tengah, efek yang harus menunggu commit, dan nilai tak terduga. Satu screen hanya puncaknya.
- Satu use case bisa dipanggil banyak controller (HTTP, job, tes). Membangun dari use case membangun seluruh gunung es, bukan hanya puncaknya. Pemanggil kedua menemukan aplikasi sudah lengkap.
- Begitu Request dan Response sebuah use case disepakati, frontend dan backend bisa dikerjakan bersamaan: frontend memakai kontrak itu dengan data buatan, backend memakai kontrak yang sama dengan aturan sungguhan.

## Tempatnya dalam pemisahan logika dan infrastruktur

Logika di aplikasi ada dua jenis, dan use case hanya memegang satu:

| Jenis logika | Contoh | Tempat |
| --- | --- | --- |
| **Aturan bisnis** | stok tidak boleh minus; gudang tidak boleh mengirim ke dirinya sendiri | entity |
| **Keputusan alur** | gateway mana dipanggil lebih dulu; langkah mana dijalankan menurut hasil entity atau gateway | use case |

Use case tidak menyentuh I/O secara langsung dan tidak membuat nilai tak terduga sendiri. Keduanya lewat gateway.

## Struktur

```ts
// src/usecase/stock/stock_transfer.ts (excerpt)
export type StockTransferRequest = { from: string; to: string; units: number };
export type StockTransferResponse = { fromUnits: number; toUnits: number };
export type StockTransfer = ActionHandler<StockTransferRequest, StockTransferResponse>;
```

```ts
// src/usecase/stock/stock_transfer.ts (excerpt)
import type { ActionHandler } from "skeleto";
import * as Warehouse from "../../entity/warehouse.js";
import type { LockWarehouses, NotifyWarehouses, SaveWarehouses } from "../../gateway/warehouse.js";
```

```ts
// src/usecase/stock/stock_transfer.ts (excerpt)
/**
 * Moves units of stock from one warehouse to another.
 *
 * @UseCase
 * @Transaction
 * @Audit {"level": "info"}
 */
```

```ts
// src/usecase/stock/stock_transfer.ts (excerpt)
export function implStockTransfer(lockWarehouses: LockWarehouses, saveWarehouses: SaveWarehouses, notifyWarehouses: NotifyWarehouses): StockTransfer {
```

```ts
// src/usecase/stock/stock_transfer.ts (excerpt)
  return async (ctx, { from, to, units }) => {
    const [source, target] = await lockWarehouses(ctx, [from, to]);
    const moved = Warehouse.transfer(source, target, units);
    await saveWarehouses(ctx, moved);
    await notifyWarehouses(ctx, moved);
    return { fromUnits: moved[0].units, toUnits: moved[1].units };
  };
```

Use case di atas tidak memutuskan apa pun tentang stok. Yang memutuskan adalah `Warehouse.transfer`.

## Nama dan berkas

| Apa | Nama | Contoh |
| --- | --- | --- |
| Use case | `<Area><Verb>`: area bisnis, lalu operasinya | `StockTransfer` |
| Input dan output-nya | `<UseCase>Request` dan `<UseCase>Response` | `StockTransferRequest`, `StockTransferResponse` |
| Fungsinya | `impl<UseCase>` | `implStockTransfer` |
| Berkasnya | `src/usecase/<area>/<use case snake>.ts`, dengan `<area>` kata pertama namanya | `src/usecase/stock/stock_transfer.ts` |
| Tesnya | `test/usecase/<area>/<use case snake>.test.ts`, di folder tes yang mencerminkan `src/` | `test/usecase/stock/stock_transfer.test.ts` |

Cara memecah nama menjadi nama berkas:
1. Pisahkan nama sebelum setiap huruf besar: `StockTransfer` menjadi `Stock`, `Transfer`.
2. Tulis huruf kecil, sambung dengan `_`, tambahkan `.ts`: `stock_transfer.ts`.
3. Singkatan ditulis sebagai kata (`SendSmsCode`, bukan `SendSMSCode`), sehingga menjadi `send_sms_code.ts`.

Aturan nama umum (alias tipe, nama parameter) ada di [komponen.md](../teknis/komponen.md).

## Aturan wajib

### UC-1. Setiap use case ditandai sebagai use case

Use case ditulis dengan penanda utama `@UseCase`, tanpa penanda utama lain di sampingnya, dan tidak didaftarkan di `MARKERS`: ia penanda utama, bukan penanda tambahan ([use-case-gateway-bawaan.md](../teknis/use-case-gateway-bawaan.md)). Hanya ada dua jenis action, jadi setiap action aplikasi adalah use case atau gateway.

Use case dan gateway jangan pernah dibedakan dari namanya (`...Gateway`, `Find...`) atau dari letak berkasnya. Nama dan folder adalah kebiasaan yang bisa bergeser, sedangkan penanda utama adalah data yang diperiksa Skeleto dan dibaca wrapper.

### UC-2. Setiap use case berada di berkasnya sendiri, dinamai menurut use case itu

Tidak ada yang bisa memastikan di mana operasi "sederhana" berakhir dan operasi "rumit" dimulai. Aturan tanpa pengecualian diterapkan sama oleh semua orang, dan use case yang tumbuh tidak perlu dipindah. Satu berkas per use case juga membuat daftar berkas menjadi daftar apa yang bisa dilakukan aplikasi. Aturan ini juga berlaku untuk operasi create, read, update, delete biasa: `UserCreate`, `UserGet`, `UserList` masing-masing punya berkas sendiri di `usecase/user/`.

### UC-3. Use case hanya mengatur alur: mengambil lewat gateway, memanggil fungsi entity, dan menyimpan lewat gateway

Aturan bisnis yang ditulis di use case hanya dipatuhi use case itu (lihat [entity.md](entity.md)). Use case boleh berisi keputusan alur, tidak boleh berisi aturan bisnis.

### UC-4. Use case tidak pernah bergantung pada use case lain, dan hanya bergantung pada gateway

Use case adalah satu operasi bisnis dengan transaksinya sendiri, audit-nya sendiri, dan error-nya sendiri. Memanggil use case lain menyeret semua itu, menyatukan dua operasi yang berubah karena alasan berbeda, dan lama-lama membentuk rantai yang tidak bisa diikuti. Kalau dua use case berbagi satu langkah, aturan bersamanya masuk fungsi entity dan akses bersamanya masuk gateway, dan logika bersama yang bukan aturan bisnis masuk fungsi biasa tanpa penanda. Memanggil use case lain, lewat dependency maupun lewat mengimpor fungsinya, sama salahnya; hanya yang pertama ditolak mesin.

Skeleto menolak pelanggaran ini saat startup, sebelum berkas aplikasi diimpor, bersama kesalahan lain dan dengan pesan yang menyebut kedua use case. Use case juga tidak boleh bergantung pada config. Strukturnya satu garis lurus: controller -> use case -> gateway -> config. Akibatnya, parameter bisnis (batas, tarif, feature flag) sampai ke use case lewat gateway yang membacanya, atau menjadi konstanta entity, tidak pernah lewat config.

### UC-5. Use case punya tipe Request dan Response sendiri dan tidak mengembalikan entity

Entity adalah bentuk internal bisnis dan berubah ketika aturan berubah. Use case yang mengembalikannya menyerahkan bentuk itu ke setiap pemanggil, sehingga perubahan internal merusak pemanggil, dan field yang tidak boleh dilihat pemanggil ikut terkirim.

### UC-6. Request dan Response dinamai dan dibentuk menurut operasi bisnis, bukan menurut screen

Request atau Response yang dibentuk menurut screen berubah ketika screen berubah, dan setiap pemanggil lain ikut menanggungnya. Field yang ada hanya karena satu screen menampilkannya (label, kolom yang sudah diformat, penanda bagian halaman yang dibuka) adalah urusan screen dan berada di sisi controller. Request berisi apa yang dibutuhkan operasi, dan Response berisi apa yang diputuskan operasi.

### UC-7. Query tidak pernah menulis: ia hanya bergantung pada gateway yang kontraknya membaca

Query adalah use case yang tidak mengubah keadaan. Use case yang menulis lewat gateway penulis bukan query, dan yang menyebut dirinya query tidak boleh bergantung pada gateway yang menulis. Gateway menyatakan apakah ia membaca atau menulis, di kontraknya (GW-3) dan di `kind`-nya (GW-17), jadi reviewer cukup membaca parameter dan kontraknya untuk yakin bahwa query tidak berefek. Mesin menjaga sebagian: gateway menyatakan `kind` (GW-17), dan use case tanpa `@Transaction` yang bergantung pada gateway `write` atau `effect` ditolak (UC-16), jadi query yang diam-diam menulis tidak lolos `check`. Pembaca bisa mempercayai bahwa memanggil query aman diulang dan tidak meninggalkan perubahan setengah jalan.

### UC-16. Use case yang menulis ditandai `@Transaction`; query tidak

Use case yang menulis, yaitu bergantung pada sedikitnya satu gateway berjenis `write` atau `effect` (GW-17), ditandai `@Transaction`; query (UC-7) tidak. Transaksi melindungi tiga hal: beberapa penulisan yang harus berhasil atau gagal bersama, kunci dari baca-putuskan-tulis (UC-12, GW-6 sampai GW-8) yang dipegang sampai commit, dan efek yang menunggu commit (GW-9). Query tidak punya satu pun dari ketiganya, jadi ia membaca langsung dari sumber datanya. Gateway yang membaca di dalam use case penulis tetap membaca di dalam transaksi use case itu, karena config menyerahkan transaksi dari context kalau ada (GW-5, CFG-2). Use case penulis yang lupa `@Transaction` tidak gagal saat startup maupun di panggilan gateway pertamanya: gateway-nya diam-diam menulis tanpa transaksi. Karena itu `check` di explorer melaporkan sebagai error setiap use case tanpa `@Transaction` yang punya parameter berupa gateway `write` atau `effect`, dengan menyebut use case dan gateway-nya. `@Transaction` pada use case yang hanya bergantung pada gateway `read` dilaporkan `check` sebagai peringatan: tanda itu tidak menjadikannya command. Sejak kerangka, tanda ini juga pembeda query dan command (DEV-22), karena kerangka belum punya gateway. Skeleto sendiri tidak membaca `kind`; pemeriksaannya hanya di explorer.

### UC-8. Use case tidak pernah menulis literal entity

Literal objek entity di use case adalah entity baru atau yang diubah tanpa lewat `new<Entity>` (ENT-2) maupun fungsi entity (ENT-3), sehingga melewati semua aturan. Use case mendapat entity dari gateway dan dari fungsi entity, bukan dari tempat lain.

### UC-9. Use case mengenal gateway hanya lewat tipe kontraknya

Use case yang mengimpor implementasi gateway bergantung pada teknologinya, sehingga mengganti penyimpanan, atau memakai pengganti untuk tes, berarti mengubah use case. Dengan `import type`, kontrak adalah satu-satunya yang ia tahu, dan Skeleto memberinya implementasi mana pun yang mengembalikan tipe itu.

### UC-10. Setiap nilai tak terduga diminta dari gateway sekali, di awal use case

Waktu sekarang, id baru, token acak, dan hash bergaram berbeda di setiap panggilan. Use case yang membuatnya sendiri tidak bisa dites dengan hasil pasti, dan use case yang meminta dua kali bisa mendapat dua "sekarang" yang berbeda dalam satu operasi. Diminta sekali di awal lalu diberikan ke fungsi entity sebagai nilai biasa, nilai-nilai itu membuat setiap fungsi sesudahnya deterministik. Gateway-nya dijelaskan di [gateway.md](gateway.md) (GW-2). Gateway lain yang butuh nilai itu menerimanya di inputnya, karena gateway tidak boleh memanggil gateway lain (GW-12).

### UC-11. Use case meneruskan context tanpa pernah membacanya

Context membawa kebutuhan lapis teknis (transaksi yang terbuka, efek yang menunggu commit, trace id), bukan input bisnis. Use case yang membacanya bergantung pada wrapper mana yang berjalan, dan pada data yang tidak dinyatakan tipe Request-nya. Semua yang dibutuhkan bisnis datang lewat Request atau dari gateway, dan tidak ada data bisnis yang dititipkan di context (ACT-3). Siapa boleh memakai context dan untuk apa ada di [action.md](../teknis/action.md).

### UC-12. Use case yang membaca, memutuskan, lalu menulis dilindungi gateway-nya dari perubahan yang terjadi bersamaan

Keputusan hanya sebaik data yang menjadi dasarnya. Kalau permintaan lain mengubah data itu di antara baca dan tulis, keputusannya salah. Transaksi saja tidak memberi perlindungan ini. Mekanismenya milik gateway, dan contoh kedua bentuk masalahnya (cek-lalu-sisip dan baca-ubah-simpan) ada di [gateway.md](gateway.md) (GW-6 sampai GW-8).

### UC-13. Use case dites dengan memanggil fungsi `impl`-nya bersama fake buatan tangan yang bertipe kontrak gateway, tanpa menyalakan Skeleto dan tanpa pustaka mock

```ts
// test/usecase/stock/stock_transfer.test.ts
import assert from "node:assert/strict";
import { test } from "node:test";
import { newContext } from "skeleto";
import type { Warehouse } from "../../../src/entity/warehouse.js";
import type { LockWarehouses, NotifyWarehouses, SaveWarehouses } from "../../../src/gateway/warehouse.js";
import { implStockTransfer } from "../../../src/usecase/stock/stock_transfer.js";

/** Fakes of the three gateways. What the store holds is fixed here, and what the use case saves and reports is recorded. */
function fakeGateways(stored: Warehouse[]) {
  const saved: Warehouse[][] = [];
  const notified: Warehouse[][] = [];
  const lockWarehouses: LockWarehouses = async (ctx, ids) => ids.map((id) => stored.find((warehouse) => warehouse.id === id)!);
  const saveWarehouses: SaveWarehouses = async (ctx, warehouses) => {
    saved.push(warehouses);
  };
  const notifyWarehouses: NotifyWarehouses = async (ctx, warehouses) => {
    notified.push(warehouses);
  };
  return { stockTransfer: implStockTransfer(lockWarehouses, saveWarehouses, notifyWarehouses), saved, notified };
}

test("a transfer saves and reports both warehouses, and answers with what they hold", async () => {
  const { stockTransfer, saved, notified } = fakeGateways([{ id: "north", units: 10 }, { id: "south", units: 0 }]);

  const response = await stockTransfer(newContext(), { from: "north", to: "south", units: 3 });

  assert.deepEqual(response, { fromUnits: 7, toUnits: 3 });
  const moved = [{ id: "north", units: 7 }, { id: "south", units: 3 }];
  assert.deepEqual(saved, [moved]);
  assert.deepEqual(notified, [moved]);
});

test("a transfer beyond the stock is a conflict, and saves and reports nothing", async () => {
  const { stockTransfer, saved, notified } = fakeGateways([{ id: "north", units: 10 }, { id: "south", units: 3 }]);

  await assert.rejects(stockTransfer(newContext(), { from: "south", to: "north", units: 50 }), { kind: "conflict", message: "warehouse south holds 3 units, not 50" });

  assert.deepEqual(saved, []);
  assert.deepEqual(notified, []);
});
```

Karena komponen ditulis dua tahap (lihat [komponen.md](../teknis/komponen.md)), use case adalah fungsi biasa dari gateway-nya, sehingga tes membuatnya langsung. Fake yang bertipe kontrak diperiksa compiler: ketika kontrak berubah, fake berhenti dikompilasi alih-alih diam-diam lulus, dan itu tidak bisa dijanjikan pustaka mock. Ditulis tangan, fake tetap semudah use case untuk dibaca. Tes membandingkan objek utuh, sama seperti ENT-8.

### UC-14. Tes menetapkan setiap nilai tak terduga, termasuk waktu sekarang; tidak ada tes yang bergantung pada jam dinding

Isi penyimpanan, waktu sekarang, id yang dibuat, token acak: tes menentukan semuanya, dan tidak pernah membaca jam atau sumber acak sendiri. Aturan ini berlaku untuk setiap tes aplikasi, bukan hanya tes use case. Di tes use case, nilainya ditetapkan lewat fake gateway-nya (UC-13). Di tes entity, waktu adalah argumen biasa (ENT-6). Tes yang menyalakan aplikasi atau backend menetapkan waktu lewat implementasi gateway jam yang bisa diatur tesnya (GW-2), bukan lewat jam sistem, dan memajukannya sendiri kalau perlu melewati batas waktu.

Contoh: tes "pengajuan kedaluwarsa setelah 24 jam" yang membuat pengajuan pada waktu sekarang lalu memeriksa tanggal jatuh temponya lulus pada siang hari dan gagal menjelang tengah malam, ketika jatuh temponya melewati pergantian hari. Dengan waktu tetap dari fake, misalnya `2026-01-15T10:00:00Z`, hasilnya sama setiap kali, dan kasus menjelang tengah malam ditulis sebagai tes tersendiri dengan waktu `2026-01-15T23:30:00Z`.

Tes yang inputnya berubah dari jalan ke jalan tidak bisa menyatakan output yang diharapkan secara persis. Tes yang lulus pada siang hari dan gagal pada malam hari adalah cacat, bukan nasib buruk: kegagalannya muncul tanpa perubahan kode yang bisa disalahkan.

### UC-15. Setiap use case bisa dijalankan sendirian

Use case mendapat data yang dibutuhkannya dari tesnya (lewat fake) atau dari gateway dummy (GW-14). Ia tidak pernah butuh use case lain dijalankan lebih dulu untuk menyiapkan data. Use case yang baru jalan setelah use case lain menyembunyikan ketergantungan yang tidak dinyatakan kontrak mana pun, dan tidak bisa dicoba, dites, atau diubah sendirian. Use case yang berjalan sendiri bisa dipahami dari gateway-nya saja, dan tes yang gagal menunjuk ke use case itu, bukan ke use case yang seharusnya berjalan sebelumnya.

### UC-17. Setiap use case menyatakan satu aktor, dengan `@UseCase {"actor": "..."}`

Data `@UseCase` adalah satu objek JSON, dan `actor` adalah satu teks: nama aktor yang dibaca manusia, seperti "Anggota" atau "Pustakawan", tanpa kamus label, berkas konfigurasi, atau penanda baru (keputusan pemilik, 2026-12-01). Use case yang tidak membedakan peran memakai `"anyone"`, satu-satunya nilai khusus (ditampilkan "Siapa saja"). Aktor bukan daftar. Use case yang melayani beberapa aktor dipecah per aktor (`ContractGet` menjadi satu use case untuk setiap aktor), dan logika bersamanya pindah ke fungsi biasa tanpa penanda atau ke gateway (UC-4). Nama aktor ditulis sama di semua use case: dua ejaan (huruf besar-kecil atau spasi berbeda) untuk satu nama adalah salah, dan aktor yang hanya dipakai satu use case, kalau ada lebih dari satu aktor, kemungkinan salah ketik. Mengganti nama aktor berarti cari-ganti di semua use case yang memakainya.

Use case dengan beberapa aktor membuat tampilan "siapa boleh apa" dan penolakan per peran tidak terbaca dari kode. Satu aktor membuat setiap use case punya satu jawaban.

### UC-18. Use case yang mengubah keadaan menulis transisinya di `transitions`, dan tidak menulis keadaan turunan

Perpindahan yang dilakukan use case ditulis di datanya: `"transitions": [{"state": "<union keadaan>", "from": "a" atau ["a", "b"], "to": "b", "main": true, "when": "<teks>"}]`. Union itu ada (ENT-11), `from` dan `to` adalah anggotanya, transisi kelahiran memakai `from` kosong, `main` menandai jalur utama, dan `when` menyatakan syaratnya dengan kata-kata bisnis. Penolakan tidak ditulis di JSON: cukup JSDoc dan `BusinessError` (ENT-5). Use case yang menulis transisi pada keadaan turunan (ENT-13) salah, karena transisinya dihitung dari sumber; ia hanya menulis transisi sumber.

Tidak ada penugasan status di kode (ENT-7), jadi perpindahan tidak bisa dibaca dari badan fungsi. Tanpa transisi tertulis, diagram keadaan tidak punya tepi dan keadaan yatim atau buntu tidak terlihat.

### UC-19. Use case berisiko punya tes perpindahan; yang lain cukup dibaca reviewer

Use case yang menyentuh uang, saldo, pembayaran, atau pembatalan wajib punya tes yang membuktikan perpindahan keadaan dan nilainya: keadaan sebelum, apa yang boleh dan ditolak, dan nasib uangnya, dengan objek utuh (ENT-8) dan fake yang menetapkan nilai tak terduga (UC-14). Penjagaan transisi bertahap (keputusan pemilik, 2026-12-01): pemeriksaan statis di explorer lebih dulu; tes perpindahan untuk use case berisiko; sisanya reviewer. Penanda transisi tidak bisa dicek statis sepenuhnya karena tidak ada penugasan status di kode, dan itulah yang ditutup tes ini.

Transisi yang salah ditulis tidak terlihat oleh `check`, dan di use case berisiko akibatnya uang.

### UC-20. Langkah bisnis di dalam use case dijelaskan dengan `// Step: <kata-kata>`, tepat di atas pernyataannya

Struktur alur di dalam use case dibaca dari kodenya: panggilan ke dependency, `if`/`else`, `for`/`while`, `throw`, `try`/`catch`, `switch`, dan `continue`/`break`/`return` dini. Komentar `// Step: <kata-kata bisnis>` hanya memberi nama pada pernyataan di bawahnya: judul bingkai, label panggilan, label `throw`, atau catatan pada lifeline kalau pernyataannya tidak memanggil apa pun. Komentarnya harus tepat di atas pernyataan; komentar lain seperti `Decision` boleh berada di antaranya, baris kosong tidak. `Step` yang tidak melekat pada pernyataan adalah salah. Tanpa `Step`, alat memakai teks kodenya, jadi `Step` ditulis untuk langkah yang kodenya tidak menjelaskan bisnisnya. Contohnya ada di berkas use case contoh perpustakaan.

Contoh: setiap `Step` tepat di atas pernyataannya, dengan komentar utang di antara pernyataan:

```ts
// packages/explorer/example/usecase/loan/approve_loan.ts (excerpt)
    // Step: Peminjaman harus ada
    if (loan === undefined) throw new Error(`loan ${loanId} does not exist`);
    // Recommendation 62R30M: Batasi 3 buku per anggota sekaligus, sama seperti perpustakaan umum lain. Menunggu keputusan pemilik atas (:MHE4PG).
    // TechDebt MHE4PG: Bolehkah satu anggota meminjam lebih dari 3 buku sekaligus? Belum diputuskan; sekarang tanpa batas.
    // Step: Mulai masa pinjam dan hitung jatuh tempo
    const approved = approve(loan, now);
```

Struktur selalu dari kode sehingga tidak bisa basi, dan `Step` hanya kata-kata; komentar yang melayang tidak punya pernyataan untuk dijelaskan dan menipu pembaca.

### UC-21. Request dan Response hanya memuat data murni: teks, angka, boolean, daftar, objek sederhana, dan nilai bernama; tanggal ditulis teks berformat ISO

Request dan Response adalah kontrak antara use case dan semua yang memanggilnya, dan pemanggil itu bisa ditulis dalam bahasa apa pun. Kontrak yang hanya memakai bahasa primitif dikenali dan dipahami kedua belah pihak tanpa menerjemahkan apa pun. Yang sah: teks, angka, boolean, daftar, objek sederhana yang bersarang dari yang sah, dan nilai bernama berupa gabungan teks tertentu (union keadaan atau tipe nilai, ENT-11, ENT-15). Bidang boleh opsional atau kosong. Yang tidak sah: entity, kontrak gateway, objek bawaan bahasa seperti `Date`, `Map`, dan `Set`, kelas apa pun, dan fungsi. Entity adalah bentuk internal bisnis (UC-5) dan gateway adalah urusan infrastruktur; objek bawaan dan kelas tidak punya padanan di bahasa lain, dan fungsi tidak bisa dikirim.

Tanggal dan waktu ditulis sebagai teks berformat ISO 8601, misalnya `2026-12-02T09:30:00Z`. Use case yang butuh tanggal sungguhan mengubah teks itu di dalamnya sebelum memberikannya ke fungsi entity, dan mengubah tanggal hasilnya kembali menjadi teks sebelum menjawab. Perubahan itu ada di satu tempat, use case, bukan di setiap pemanggil.

Mesin memeriksanya: `check` di explorer melaporkan setiap Request atau Response, yaitu dua argumen `ActionHandler` yang dikembalikan use case (ACT-4, apa pun namanya), yang memuat bentuk tidak sah, dengan menyebut use case, tipe dan jalur field-nya, berkas, dan barisnya. Tipe biasa buatan aplikasi yang dipakai di dalamnya ikut diperiksa isinya.

Kontrak yang membawa entity atau `Date` hanya bisa dipakai pemanggil yang memakai bahasa dan model data yang sama, dan setiap perubahan internal merambat ke pemanggil.

### UC-22. Use case berisiko ditandai `"risk": true`, dan tes perpindahannya memakai pembantu tes explorer

Use case yang termasuk UC-19 (uang, saldo, pembayaran, pembatalan) menulis `"risk": true` di datanya: `@UseCase {"actor": "Anggota", "risk": true, "transitions": [...]}` (keputusan pemilik, 2026-12-02). Nilainya `true` atau `false`; nilai lain salah. Tidak ada penanda baru dan tidak ada daftar di tempat lain, jadi `check` bisa menghitung use case berisiko. Tes perpindahannya memanggil `assertTransition` dari `skeleto-explorer/transition`: pembantu itu membaca keadaan sebelum, menjalankan use case pada gateway di memori yang disiapkan tesnya (UC-13, UC-14), membaca keadaan sesudah, dan menegaskan bahwa perpindahannya adalah salah satu yang ditulis `transitions`, termasuk keadaan turunan lewat `derivedFrom` (ENT-13). Setiap transisi di penanda perlu sedikitnya satu kasus yang lolos. Hasilnya ditulis ke berkas terstruktur yang dibaca `build`; tes dijalankan sebelum `build`, dan `build` menandai use case berisiko yang tidak punya hasil lolos di halaman Queue. `check` hanya memeriksa kuncinya dan tidak membaca hasil tes.

Use case berisiko yang tidak ditandai lolos dari UC-19 tanpa terlihat, dan penanda transisi yang berbohong di use case berisiko berakibat uang.

### UC-23. Sebelum kode use case ditulis, tiap transisinya punya satu `test.todo` di berkas tes yang mencerminkannya; saat use case dibangun, `test.todo` diganti tes `assertTransition`

Agent menulis kerangka tes dari `transitions` di `@UseCase` sebelum menulis kode use case (keputusan pemilik, 2026-12-04). Kerangka ditulis agent yang dipandu skill `skeleto`. Letaknya di berkas tes yang mencerminkan berkas use case, `test/usecase/<area>/<use case snake>.test.ts` (DEV-19). Setiap entri `transitions` menjadi tepat satu `test.todo` bernama `<UseCase>: <State> <from> -> <to>`: `<UseCase>` nama tipe action, kelahiran (`from` kosong) ditulis `(none)`, dan entri yang `from`-nya beberapa nilai tetap satu `test.todo` dengan nilai-nilai itu digabung `|`, sama seperti pesan `assertTransition`. `node:test` melaporkan `test.todo` sebagai todo, bukan gagal, sehingga larinya tetap hijau dan halaman rencana serta viewer tes langsung menampilkannya sebagai pekerjaan yang belum selesai. Saat use case dibangun, setiap `test.todo` diganti tes `assertTransition` (UC-22) untuk transisi yang sama, dan todo yang tersisa berarti transisi itu belum terbukti.

Contoh: kerangka `RequestLoan`, yang transisinya satu kelahiran, dan kerangka `ReturnBook`, yang `from`-nya dua nilai; masing-masing cocok dengan `transitions` use case contoh perpustakaan di jalur cerminannya:

```ts
// test/usecase/loan/request_loan.test.ts
import { test } from "node:test";

// Skeleton written from the transitions of the @UseCase marker of RequestLoan, before its code exists.
test.todo("RequestLoan: LoanStage (none) -> Requested");
```

```ts
// test/usecase/loan/return_book.test.ts
import { test } from "node:test";

// Skeleton written from the transitions of the @UseCase marker of ReturnBook, before its code exists.
test.todo("ReturnBook: LoanStage Borrowed|Overdue -> Returned");
```

Tanpa kerangka, transisi yang tidak punya tes tidak terlihat sampai tinjauan, dan tes yang ditulis sesudah kodenya cenderung mengikuti kodenya, bukan yang dijanjikan `transitions`.

## Hubungan dengan komponen lain

| Dengan | Hubungannya |
| --- | --- |
| Entity | memanggil `new<Entity>` dan fungsi entity; tidak menulis aturan bisnis sendiri |
| Gateway | bergantung padanya lewat tipe kontrak; meneruskan context ke setiap panggilan |
| Gateway `effect` untuk notifikasi | use case yang kelak memicu notifikasi memanggilnya sejak awal, walaupun implementasi pertamanya kosong dan bertanda utang (GW-18) |
| Use case lain | tidak pernah, lewat dependency maupun lewat impor fungsinya (UC-4) |
| Controller | dipanggil olehnya; tidak tahu siapa yang memanggil |
| Config | tidak pernah: sumber daya dipakai gateway, dan parameter bisnis datang lewat gateway yang membacanya atau menjadi konstanta entity |
| Wrapper | dibungkus semua wrapper; penanda tambahan (`@Transaction`, `@Audit`) memilih wrapper mana yang bekerja |

## Status implementasi

| Bagian | Status |
| --- | --- |
| `@UseCase` sebagai jenis bawaan | terealisasi |
| Penolakan use case yang bergantung pada use case, saat startup | terealisasi, dijaga Skeleto |
| Penanda JSON dan `Step` (UC-17, UC-18, UC-20) | dibaca dan diperiksa explorer lewat `check`; Skeleto hanya memeriksa bahwa datanya satu objek JSON |
| Kontrak murni (UC-21) | diperiksa explorer lewat `check` |
| Kunci `risk` dan tes perpindahan (UC-22) | `check` memeriksa kuncinya; pembantu tes explorer menjalankan dan mencatat tesnya, dan `build` menandai yang belum lolos |
| Aturan lain di dokumen ini | dijaga reviewer |
