import type { ActionHandler } from "skeleto";
import { BusinessError } from "../../entity/error.js";
import { loanStageOf, type LoanStage } from "../../entity/loan.js";
import type { Now } from "../../gateway/clock.js";
import type { FindLoan } from "../../gateway/loan.js";

export type GetLoanForMemberRequest = { readonly loanId: string; readonly memberId: string };
export type GetLoanForMemberResponse = { readonly loanId: string; readonly stage: LoanStage; readonly dueAt?: string };
export type GetLoanForMember = ActionHandler<GetLoanForMemberRequest, GetLoanForMemberResponse>;

/**
 * Member views their loan
 *
 * @UseCase {"actor": "Member"}
 */
export function implGetLoanForMember(getNow: Now, findLoan: FindLoan): GetLoanForMember {
  return async (ctx, { loanId, memberId }) => {
    const now = await getNow(ctx);
    const loan = await findLoan(ctx, loanId);
    if (loan === undefined || loan.memberId !== memberId) throw new BusinessError("not_found", "loan does not exist", undefined, "loan_not_found");
    return { loanId, stage: loanStageOf(loan, now), dueAt: loan.dueAt?.toISOString() };
  };
}
