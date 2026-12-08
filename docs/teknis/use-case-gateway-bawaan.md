# `@UseCase` dan `@Gateway` sebagai jenis bawaan

> **Sudah terealisasi di kode.** Jenis bawaan dan aturan dependency di antaranya adalah kontrak Skeleto di `README.md`; dokumen ini menjelaskan alasannya.

## Definisi

`@UseCase` dan `@Gateway` adalah **dua jenis action** yang dikenal langsung oleh Skeleto; tidak ada jenis action lain. Keduanya action, jadi semua perilaku action berlaku: tahap luar sinkron, menghasilkan handler, dan dibungkus semua wrapper. Bedanya, Skeleto juga menjaga aturan dependency keduanya.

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

## Data penanda

| Penanda | Data yang sah | Artinya |
| --- | --- | --- |
| `@UseCase` | kosong, atau satu objek JSON | `{"actor", "transitions", "risk"}`: satu aktor (UC-17), transisi keadaan (UC-18), dan penanda berisiko (UC-22) |
| `@Gateway` | kosong, atau satu objek JSON | `{"system", "kind"}`: sistem luar yang dijangkau (GW-16) dan jenisnya, `read`, `write`, atau `effect` (GW-17) |
| `@Config`, `@Wrapper` | tidak ada | |

Skeleto hanya memeriksa bentuk objeknya dan menyimpannya di `mainDecorator.data`; arti kunci di dalamnya dibaca dan diperiksa explorer (KOM-14). Data lain, termasuk data apa pun pada `@Config` dan `@Wrapper`, menghentikan startup.

## Kenapa ada

Aturan inti clean architecture yang hanya dijaga dokumen bergantung pada ketelitian reviewer, dan kode buatan AI tidak deterministik dalam mematuhi dokumen. Dengan jenis bawaan, aturan UC-4 dan GW-12 dijaga mesin: dilaporkan saat startup, sebelum berkas aplikasi diimpor, bersama kesalahan lain.

Pemilik memilih jenis bawaan, bukan preset, karena tujuan utama Skeleto adalah konsistensi (tujuan Skeleto: satu struktur standar yang dijaga mesin): satu cara saja, tanpa konfigurasi tambahan. Mekanisme jenis yang umum juga butuh kode lebih banyak daripada dua jenis tetap.

## Aturan dependency

| Jenis | Boleh bergantung pada |
| --- | --- |
| `@Config` | `@Config` |
| `@Wrapper` | `@Config` |
| `@UseCase` | `@Gateway` |
| `@Gateway` | `@Config` |

Keputusan pemilik (2026-11-22): strukturnya satu garis lurus, controller -> use case -> gateway -> config. Use case hanya bergantung pada gateway dan gateway hanya pada config. Parameter bisnis sampai ke use case lewat gateway yang membacanya atau menjadi konstanta entity; kode yang dipakai bersama beberapa gateway adalah config atau fungsi biasa yang bukan komponen; gateway yang butuh waktu atau id baru menerimanya di inputnya; pengirim outbox adalah proses terpisah (controller yang memanggil use case). Urutan pembuatan: semua gateway, lalu semua use case.

`Context` tetap di inti (keputusan pemilik, 2026-11-22).

## Cara Skeleto membacanya

- Jenis dibaca dari `metadata.mainDecorator.name` (`Config`, `Wrapper`, `UseCase`, `Gateway`), tanpa field baru. Wrapper membedakan use case dari gateway lewat nama itu.
- `UseCase` dan `Gateway` tidak ada di `MARKERS` aplikasi: keduanya penanda utama.
