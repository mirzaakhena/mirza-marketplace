import type { ActionHandler } from "skeleto";
import { giveBack, loanStageOf, type LoanStage } from "../../entity/loan.js";
import type { FindLoan, SaveLoan } from "../../gateway/loan.js";

export type ReturnBookRequest = { readonly loanId: string; readonly now: string };
export type ReturnBookResponse = { readonly loanId: string; readonly stage: LoanStage };
export type ReturnBook = ActionHandler<ReturnBookRequest, ReturnBookResponse>;

/**
 * Anggota mengembalikan buku
 *
 * Berlaku juga untuk peminjaman yang sudah terlambat; keterlambatan tidak menolak pengembalian.
 *
 * @UseCase {"actor": "Anggota", "risk": true, "transitions": [{"state": "LoanStage", "from": ["Borrowed", "Overdue"], "to": "Returned", "main": true}]}
 * @Transaction
 */
export function implReturnBook(findLoan: FindLoan, saveLoan: SaveLoan): ReturnBook {
  return async (ctx, { loanId, now: nowText }) => {
    const now = new Date(nowText);
    const loan = await findLoan(ctx, loanId);
    if (loan === undefined) throw new Error(`loan ${loanId} does not exist`);
    const returned = giveBack(loan, now);
    await saveLoan(ctx, returned);
    return { loanId, stage: loanStageOf(returned, now) };
  };
}
