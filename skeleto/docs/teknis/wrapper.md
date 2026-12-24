# Wrapper

## Definisi

**Wrapper** adalah komponen Skeleto yang menghasilkan fungsi pembungkus: `(handler, metadata) => handler`. Fungsi itu menerima handler sebuah action beserta metadata-nya, lalu mengembalikan handler yang dipakai sebagai gantinya.

```ts
// src/type.ts (excerpt)
export type WrapperHandler = (actionHandler: ActionHandler, functionMetadata: FuncMetadata) => ActionHandler;
```

Wrapper ditandai `@Wrapper`, tanpa data, seperti `@Config`, `@UseCase`, dan `@Gateway`.

## Kenapa ada

Ada urusan yang berlaku untuk banyak action sekaligus: transaksi, audit, logging, pengukuran waktu. Kalau ditulis di setiap action, urusan itu bisa lupa dipasang di salah satunya. Skeleto menawarkan **setiap** action ke **setiap** wrapper, sehingga urusan lintas-action ditulis sekali, di satu tempat.

## Tempatnya dalam pemisahan logika dan infrastruktur

Wrapper adalah infrastruktur lintas-action. Ia tidak memegang aturan bisnis dan tidak tahu isi Request atau Response.

## Perilaku yang dijamin Skeleto

- Wrapper hanya boleh bergantung pada `@Config`.
- Semua wrapper dibuat sebelum action pertama dibuat.
- Setiap action dibungkus **semua** wrapper. Wrapper yang mengembalikan `handler` apa adanya berarti tidak membungkus.
- Urutan lapisan adalah urutan penulisan, seperti kulit bawang: wrapper yang ditulis **pertama** menjadi lapisan **terdalam**, yang ditulis terakhir menjadi lapisan terluar. Antarberkas, urutannya mengikuti urutan pemindaian: berkas menurut urutan path, fungsi menurut urutan tulisnya, sehingga memindah atau mengganti nama berkas wrapper dapat mengubah lapisan; wrapper yang urutannya penting karena itu ditulis di satu berkas (WRP-7). Wrapper tetap dibuat menurut urutan dependency-nya; hanya pelapisannya yang mengikuti urutan penulisan.
- Fungsi wrapper, dan setiap pembungkusan, harus menghasilkan fungsi. Hasil lain menghentikan startup dengan pesan yang menyebut wrapper dan action yang sedang dibungkus.

## Struktur

```ts
// src/wrappers.ts (excerpt)
/** @Wrapper */
export function implAuditWrapper(logger: Logger): AuditWrapper {
  return (handler, metadata) => {
    // Only what is marked @Audit: the gateways a use case calls are details of it.
    if (!marked(metadata, "Audit")) return handler;
```

## Nama dan berkas

| Apa | Nama atau berkas | Contoh |
| --- | --- | --- |
| Wrapper | `<Marker>Wrapper`, menurut satu penanda yang dibacanya, tambahan atau utama | `AuditWrapper`, `TransactionWrapper`, `GatewayWrapper` |
| Fungsinya | `impl<Wrapper>` | `implAuditWrapper` |
| Berkas | semua wrapper di `src/wrappers.ts`, sebagai bawaan opsional; yang urutannya penting di satu berkas (WRP-7) | |

## Aturan wajib

### WRP-1. Satu wrapper per penanda yang dibacanya, dinamai menurut penanda itu, dan langkah pertamanya mengembalikan handler apa adanya kalau penandanya tidak ada

Skeleto menawarkan setiap action ke setiap wrapper. Mengembalikan handler itu sendiri tidak menambahkan apa pun ke action yang tidak berpenanda, bahkan satu panggilan fungsi pun tidak. Dengan satu wrapper per penanda, arti sebuah penanda ditulis di satu tempat, dan menghapus penanda dari sebuah action menghapus tepat perilaku itu.

Penanda yang dibaca bisa penanda tambahan (`@Transaction`, `@Audit`) atau penanda utama (`@UseCase`, `@Gateway`). Wrapper yang perlu membedakan jenis action membaca `metadata.mainDecorator.name`, dan dinamai menurut penanda utama itu: `GatewayWrapper` membaca `Gateway`.

### WRP-2. Wrapper transaksi membuka transaksi dan menyimpannya di context

```ts
// src/wrappers.ts (excerpt)
      const transaction = connection.begin();
      const afterCommit: (() => void | Promise<void>)[] = [];
      ctx.data.transaction = transaction;
      ctx.data.afterCommit = afterCommit;
```

Ia commit ketika handler selesai, rollback ketika handler melempar error, dan menghapus kedua kunci dari context dalam kedua keadaan itu.

Transaksi milik satu panggilan, dan context satu-satunya yang ikut bersama panggilan melewati setiap action yang dicapainya. Use case cukup menulis `@Transaction`; ia tidak pernah memulai, commit, atau meneruskan transaksi sendiri.

### WRP-3. Transaksi yang sudah ada di context diikuti, tidak pernah digandakan

```ts
// src/wrappers.ts (excerpt)
      // Already inside a transaction: join it rather than open a second one.
      if (ctx.data.transaction) return handler(ctx, input);
```

Action ber-`@Transaction` yang dipanggil action lain di dalam transaksinya harus ikut serta. Transaksi kedua akan commit setengah bagiannya sendiri, sehingga kegagalan transaksi luar meninggalkan setengah perubahan tersimpan, dan ia akan menunggu kunci yang dipegang transaksi luar.

### WRP-4. Wrapper transaksi menjalankan efek yang diantrekan hanya setelah commit berhasil

```ts
// src/wrappers.ts (excerpt)
      let result;
      try {
        result = await handler(ctx, input);
        transaction.commit();
        logger("commit");
      } catch (error) {
        transaction.rollback();
        logger("rollback");
        throw error;
      } finally {
        delete ctx.data.transaction;
        delete ctx.data.afterCommit;
      }
      // Effects run only once the change is stored; on a rollback they are dropped with the rest of the context.
      for (const effect of afterCommit) {
        try {
          await effect();
        } catch (error) {
          logger(`effect failed: ${error}`);
        }
      }
      return result;
```

Keluaran contoh di README menunjukkannya: `stock changed: north 7, south 3` muncul setelah `commit`, dan pemindahan yang di-rollback tidak melaporkan apa pun.

Gateway mengantrekan efeknya di `ctx.data.afterCommit` (GW-10 di [gateway.md](../konsep/gateway.md)). Efek yang dikirim sebelum commit tidak bisa ditarik kembali ketika transaksinya kemudian di-rollback. Efek yang gagal setelah commit dicatat dan tidak menggagalkan panggilan: datanya sudah tersimpan, jadi error ke pemanggil membuatnya mengira aksinya gagal dan mengulanginya; efek berikutnya tetap jalan. Bentuk ini bisa kehilangan efek; untuk efek yang tidak boleh hilang, pakai outbox.

### WRP-5. Urutan lapisan wrapper adalah urutan penulisannya

Wrapper yang ditulis **pertama** adalah lapisan **terdalam**, dipasang paling dulu, sehingga berkas dibaca dari inti ke luar. Pada saat dipanggil, urutannya terbalik: lapisan terluar, yang ditulis terakhir, berjalan paling dulu. Dalam contoh README, `TransactionWrapper` ditulis pertama, lalu `AuditWrapper`; maka audit membungkus transaksi.

Skeleto sendiri yang menerapkannya saat startup, dan tidak punya aturan tentang berkas tempat wrapper ditulis (keputusan pemilik, 2026-11-22). Urutannya mengikuti pemindaian: berkas menurut urutan path, fungsi menurut urutan tulisnya. Karena itu memindah atau mengganti nama berkas wrapper bisa mengubah lapisan tanpa ada yang menyatakannya (lihat WRP-7). `@Wrapper` tidak membawa data: data apa pun menghentikan startup, dengan pesan yang sama seperti pada `@Config`, `@UseCase`, dan `@Gateway`.

### WRP-7. Wrapper yang urutannya penting ditulis di satu berkas

Wrapper yang saling membungkus dengan cara yang mengubah arti (misalnya audit di luar transaksi, atau sebaliknya) ditulis berdampingan di satu berkas, supaya urutan lapisannya terbaca di satu tempat. Skeleto tidak memaksanya: antarberkas, urutan lapisan mengikuti urutan path, sehingga memindah atau mengganti nama sebuah berkas wrapper dapat diam-diam menukar lapisannya, misalnya transaksi dan audit, dan tidak ada pesan error yang muncul. Satu berkas `src/wrappers.ts` untuk semua wrapper adalah bawaan opsional (KOM-8); aturan ini hanya meminta wrapper yang urutannya penting tidak dipisah.

## Yang bukan tugas wrapper

Wrapper bukan alat validasi struktur. Aturan antara use case dan gateway dijaga Skeleto sendiri saat startup, sebelum berkas aplikasi diimpor (lihat [use-case-gateway-bawaan.md](use-case-gateway-bawaan.md)), jadi tidak ada wrapper penjaga.

## Hubungan dengan komponen lain

| Dengan | Hubungannya |
| --- | --- |
| Config | satu-satunya dependency yang boleh |
| Action | membungkus semua jenis action (use case dan gateway); memilih yang dibungkus lewat penanda tambahan di `metadata.additionalDecorators`, atau lewat jenisnya di `metadata.mainDecorator.name` |
| Wrapper lain | tidak bergantung padanya; urutan antarwrapper adalah urutan penulisan (WRP-5), dan yang urutannya penting ditulis di satu berkas (WRP-7) |
| Context | menambah dan menghapus yang dikelolanya |

## Status implementasi

| Bagian | Status |
| --- | --- |
| `@Wrapper`, urutan penulisan sebagai urutan lapisan (WRP-5), dan pembungkusan | terealisasi |
| Wrapper transaksi, audit | kode contoh di `README.md`, disalin setiap aplikasi |
