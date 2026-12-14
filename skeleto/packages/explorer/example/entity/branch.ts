/**
 * Cabang
 *
 * Gedung perpustakaan tempat buku disimpan.
 *
 * @Entity
 */
export type Branch = {
  readonly id: string;
  /** Nama cabang */
  readonly name: string;
  /** Alamat cabang */
  readonly address: string;
};
