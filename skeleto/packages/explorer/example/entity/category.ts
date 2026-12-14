/**
 * Kategori
 *
 * Pengelompokan buku menurut bidangnya.
 *
 * @Entity
 */
export type Category = {
  readonly id: string;
  /** Nama kategori */
  readonly name: string;
};
