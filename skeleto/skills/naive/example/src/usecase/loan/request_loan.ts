import type { ActionHandler } from "skeleto";
import { BusinessError } from "../../entity/error.js";
import type { LoanStage } from "../../entity/loan.js";

export type RequestLoanRequest = { readonly bookId: string; readonly memberId: string };
export type RequestLoanResponse = { readonly loanId: string; readonly stage: LoanStage };
export type RequestLoan = ActionHandler<RequestLoanRequest, RequestLoanResponse>;

/**
 * Member requests a loan
 *
 * Refused as `book_not_found` when the book does not exist.
 *
 * @UseCase {"actor": "Member", "transitions": [{"state": "LoanStage", "to": "Requested", "main": true}]}
 * @Transaction
 */
export function implRequestLoan(): RequestLoan {
  // TechDebt Planned UseCase: not built yet
  return async () => {
    throw new BusinessError("tech_debt", "RequestLoan is not built yet");
  };
}
