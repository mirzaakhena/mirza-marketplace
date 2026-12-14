import type { LibraryStore } from "../../config/library_store.js";
import type { FindFine, FineOfLoan, SaveFine } from "../fine.js";

/**
 * Cari denda
 *
 * Membaca satu denda dari penyimpanan.
 *
 * @Gateway {"system": "database", "kind": "read"}
 */
export function implFindFine(store: LibraryStore): FindFine {
  return async (ctx, id) => store.fines.get(id);
}

/**
 * Simpan denda
 *
 * Menulis satu denda ke penyimpanan.
 *
 * @Gateway {"system": "database", "kind": "write"}
 */
export function implSaveFine(store: LibraryStore): SaveFine {
  return async (ctx, fine) => {
    store.fines.set(fine.id, fine);
  };
}

/**
 * Cari denda satu peminjaman
 *
 * Membaca denda yang sudah ditagih atas satu peminjaman.
 *
 * @Gateway {"system": "database", "kind": "read"}
 */
export function implFineOfLoan(store: LibraryStore): FineOfLoan {
  return async (ctx, loanId) => [...store.fines.values()].find((fine) => fine.loanId === loanId);
}
