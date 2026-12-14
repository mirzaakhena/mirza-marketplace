import type { Book } from "../entity/book.js";
import type { Fine } from "../entity/fine.js";
import type { Loan } from "../entity/loan.js";
import type { Reservation } from "../entity/reservation.js";

export type LibraryStore = {
  readonly books: Map<string, Book>;
  readonly loans: Map<string, Loan>;
  readonly fines: Map<string, Fine>;
  readonly reservations: Map<string, Reservation>;
  readonly reminders: { loanId: string; at: Date }[];
};

/**
 * Penyimpanan perpustakaan di memori
 *
 * Satu penyimpanan yang dipakai bersama oleh semua gateway di memori, supaya yang ditulis satu gateway terbaca oleh yang lain.
 *
 * @Config
 */
export function implLibraryStore(): LibraryStore {
  return { books: new Map(), loans: new Map(), fines: new Map(), reservations: new Map(), reminders: [] };
}
