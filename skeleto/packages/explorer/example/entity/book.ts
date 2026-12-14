import type { Loan } from "./loan.js";

/**
 * Buku
 *
 * Satu eksemplar fisik di rak perpustakaan.
 *
 * @Entity {"invariants": ["Satu buku hanya dipinjam satu orang pada satu waktu (:N7FR0Z)"]}
 */
export type Book = {
  readonly id: string;
  /** Judul buku */
  readonly title: string;

  /**
   * Kategori buku
   * @Ref {"entity": "Category"}
   */
  readonly categoryId: string;

  /**
   * Cabang tempat buku disimpan
   * @Ref {"entity": "Branch"}
   */
  readonly branchId: string;
};

/**
 * Ketersediaan buku
 *
 * Dihitung dari peminjaman yang sedang berjalan, tidak disimpan.
 *
 * @State {
 *   "entity": "Book",
 *   "derivedFrom": {
 *     "state": "LoanStage",
 *     "map": {"Requested": "Available", "Borrowed": "OnLoan", "Overdue": "OnLoan", "Returned": "Available"}
 *   }
 * }
 */
export type BookAvailability =
  /** Tersedia */
  | "Available"

  /** Sedang dipinjam */
  | "OnLoan";

/** Ketersediaan sebuah buku menurut peminjaman yang diberikan: sedang dipinjam selama ada peminjaman yang belum dikembalikan. */
export function bookAvailabilityOf(book: Book, loans: readonly Loan[]): BookAvailability {
  return loans.some((loan) => loan.bookId === book.id && loan.returnedAt === undefined && loan.approvedAt !== undefined) ? "OnLoan" : "Available";
}
