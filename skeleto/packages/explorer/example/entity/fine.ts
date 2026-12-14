/**
 * Denda
 *
 * Tagihan karena buku dikembalikan setelah jatuh tempo.
 *
 * @Entity {"invariants": ["Satu peminjaman paling banyak punya satu denda"]}
 */
export type Fine = {
  readonly id: string;

  /**
   * Peminjaman yang terlambat
   * @Ref {"entity": "Loan"}
   */
  readonly loanId: string;

  /**
   * Anggota yang ditagih
   * @Ref {"entity": "Member"}
   */
  readonly memberId: string;

  /** Jumlah denda dalam rupiah */
  readonly amount: number;

  readonly issuedAt: Date;
  readonly paidAt?: Date;
  readonly waivedAt?: Date;
};

/**
 * Status denda
 *
 * Dihitung dari tanggal bayar dan tanggal dibebaskan, tidak disimpan.
 *
 * @State {"entity": "Fine"}
 */
export type FineStatus =
  /** Belum dibayar */
  | "Unpaid"

  /** Lunas */
  | "Paid"

  /**
   * Dibebaskan
   *
   * Pustakawan menghapus tagihan tanpa pembayaran.
   */
  | "Waived";

export function fineStatusOf(fine: Fine): FineStatus {
  if (fine.paidAt !== undefined) return "Paid";
  if (fine.waivedAt !== undefined) return "Waived";
  return "Unpaid";
}
