import type { ActionHandler } from "skeleto";
import { loanStageOf, type LoanStage } from "../../entity/loan.js";
import type { FindLoan } from "../../gateway/loan.js";

export type GetLoanForMemberRequest = { readonly loanId: string; readonly memberId: string; readonly now: string };
export type GetLoanForMemberResponse = { readonly loanId: string; readonly stage: LoanStage; readonly dueAt?: string };
export type GetLoanForMember = ActionHandler<GetLoanForMemberRequest, GetLoanForMemberResponse>;

/**
 * Anggota melihat peminjamannya
 *
 * Anggota hanya melihat tahap dan jatuh tempo peminjamannya sendiri.
 *
 * @UseCase {"actor": "Anggota"}
 */
export function implGetLoanForMember(findLoan: FindLoan): GetLoanForMember {
  return async (ctx, { loanId, memberId, now: nowText }) => {
    const now = new Date(nowText);
    const loan = await findLoan(ctx, loanId);
    if (loan === undefined || loan.memberId !== memberId) throw new Error(`loan ${loanId} does not exist`);
    return { loanId, stage: loanStageOf(loan, now), dueAt: loan.dueAt?.toISOString() };
  };
}
