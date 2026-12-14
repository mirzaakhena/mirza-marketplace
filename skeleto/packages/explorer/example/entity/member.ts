/**
 * Anggota
 *
 * Orang yang terdaftar dan boleh meminjam buku.
 *
 * @Entity
 */
export type Member = {
  readonly id: string;
  /** Nama lengkap anggota */
  readonly name: string;
  /** Alamat email untuk pengingat jatuh tempo */
  readonly email: string;
};
