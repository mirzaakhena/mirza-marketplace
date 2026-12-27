import type { ActionHandler } from "skeleto";
import { BusinessError } from "../../entity/error.js";
import type { LoanStage } from "../../entity/loan.js";

export type ReturnBookRequest = { readonly loanId: string; readonly memberId: string };
export type ReturnBookResponse = { readonly loanId: string; readonly stage: LoanStage };
export type ReturnBook = ActionHandler<ReturnBookRequest, ReturnBookResponse>;

/**
 * Member returns a book
 *
 * Refused as `loan_not_found` when the loan is not theirs, and as `loan_not_borrowed` when it is not in progress.
 *
 * @UseCase {"actor": "Member", "transitions": [{"state": "LoanStage", "from": ["Borrowed", "Overdue"], "to": "Returned", "main": true}]}
 * @Transaction
 */
export function implReturnBook(): ReturnBook {
  // TechDebt Planned UseCase: not built yet
  return async () => {
    throw new BusinessError("tech_debt", "ReturnBook is not built yet");
  };
}
