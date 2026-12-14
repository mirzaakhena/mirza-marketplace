/**
 * Peminjaman
 *
 * Satu anggota meminjam satu buku, dari pengajuan sampai buku kembali.
 *
 * @Entity {"invariants": ["Masa pinjam 14 hari sejak disetujui", "Pengembalian hanya untuk peminjaman yang sedang berjalan"]}
 */
export type Loan = {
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

  /** Dikembalikan */
  | "Returned";

export const LOAN_DAYS = 14;

/** Tahap sebuah peminjaman pada saat `now`. */
export function loanStageOf(loan: Loan, now: Date): LoanStage {
  if (loan.returnedAt !== undefined) return "Returned";
  if (loan.approvedAt === undefined) return "Requested";
  if (loan.dueAt !== undefined && now.getTime() > loan.dueAt.getTime()) return "Overdue";
  return "Borrowed";
}

/** Peminjaman setelah pustakawan menyetujuinya pada saat `now`; jatuh tempo `LOAN_DAYS` hari kemudian. */
export function approve(loan: Loan, now: Date): Loan {
  if (loanStageOf(loan, now) !== "Requested") throw new Error(`loan ${loan.id} is not waiting for approval`);
  return { ...loan, approvedAt: now, dueAt: new Date(now.getTime() + LOAN_DAYS * 24 * 3600 * 1000) };
}

/** Peminjaman setelah bukunya kembali pada saat `now`. */
export function giveBack(loan: Loan, now: Date): Loan {
  const stage = loanStageOf(loan, now);
  if (stage !== "Borrowed" && stage !== "Overdue") throw new Error(`loan ${loan.id} is not in progress`);
  return { ...loan, returnedAt: now };
}
