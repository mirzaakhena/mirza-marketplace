import type { LibraryStore } from "../../config/library_store.js";
import type { FindLoan, LoansOfBook, ReturnedLateLoans, SaveLoan } from "../loan.js";

/**
 * Cari peminjaman
 *
 * Membaca satu peminjaman dari penyimpanan.
 *
 * @Gateway {"system": "database", "kind": "read"}
 */
export function implFindLoan(store: LibraryStore): FindLoan {
  return async (ctx, id) => store.loans.get(id);
}

/**
 * Daftar peminjaman satu buku
 *
 * Membaca semua peminjaman satu buku dari penyimpanan.
 *
 * @Gateway {"system": "database", "kind": "read"}
 */
export function implLoansOfBook(store: LibraryStore): LoansOfBook {
  return async (ctx, bookId) => [...store.loans.values()].filter((loan) => loan.bookId === bookId);
}

/**
 * Simpan peminjaman
 *
 * Menulis satu peminjaman ke penyimpanan.
 *
 * @Gateway {"system": "database", "kind": "write"}
 */
export function implSaveLoan(store: LibraryStore): SaveLoan {
  return async (ctx, loan) => {
    store.loans.set(loan.id, loan);
  };
}

/**
 * Daftar peminjaman terlambat
 *
 * Membaca peminjaman yang dikembalikan setelah jatuh tempo.
 *
 * @Gateway {"system": "database", "kind": "read"}
 */
export function implReturnedLateLoans(store: LibraryStore): ReturnedLateLoans {
  return async () => [...store.loans.values()].filter((loan) => loan.returnedAt !== undefined && loan.dueAt !== undefined && loan.returnedAt.getTime() > loan.dueAt.getTime());
}
