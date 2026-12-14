import type { ActionHandler } from "skeleto";
import type { Loan } from "../entity/loan.js";

/** Mencari peminjaman menurut id; tidak ada peminjaman itu berarti `undefined`. */
export type FindLoan = ActionHandler<string, Loan | undefined>;

/** Mengambil semua peminjaman satu buku, yang sudah dikembalikan maupun belum. */
export type LoansOfBook = ActionHandler<string, readonly Loan[]>;

/** Menyimpan peminjaman: yang belum ada dibuat, yang sudah ada ditimpa. */
export type SaveLoan = ActionHandler<Loan, void>;

/** Mengambil semua peminjaman yang dikembalikan setelah jatuh tempo. */
export type ReturnedLateLoans = ActionHandler<void, readonly Loan[]>;
