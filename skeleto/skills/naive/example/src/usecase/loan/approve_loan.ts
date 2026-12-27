import type { ActionHandler } from "skeleto";
import { BusinessError } from "../../entity/error.js";
import { approve, loanStageOf, type LoanStage } from "../../entity/loan.js";
import type { Now } from "../../gateway/clock.js";
import type { FindLoan, SaveLoan } from "../../gateway/loan.js";

export type ApproveLoanRequest = { readonly loanId: string };
export type ApproveLoanResponse = { readonly loanId: string; readonly stage: LoanStage };
export type ApproveLoan = ActionHandler<ApproveLoanRequest, ApproveLoanResponse>;

/**
 * Librarian approves a loan
 *
 * @UseCase {"actor": "Librarian", "transitions": [{"state": "LoanStage", "from": "Requested", "to": "Borrowed", "main": true}]}
 * @Transaction
 */
export function implApproveLoan(getNow: Now, findLoan: FindLoan, saveLoan: SaveLoan): ApproveLoan {
  return async (ctx, { loanId }) => {
    const now = await getNow(ctx);
    const loan = await findLoan(ctx, loanId);
    if (loan === undefined) throw new BusinessError("not_found", "loan does not exist", undefined, "loan_not_found");
    const approved = approve(loan, now);
    await saveLoan(ctx, approved);
    return { loanId, stage: loanStageOf(approved, now) };
  };
}
