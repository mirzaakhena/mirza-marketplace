import type { ActionHandler } from "skeleto";
import { BusinessError } from "../../entity/error.js";

export type ExtendLoanRequest = { readonly loanId: string; readonly now: string };
export type ExtendLoanResponse = { readonly loanId: string; readonly dueAt: string };
export type ExtendLoan = ActionHandler<ExtendLoanRequest, ExtendLoanResponse>;

/**
 * Anggota memperpanjang peminjaman
 *
 * Menambah masa pinjam sekali sebelum jatuh tempo.
 *
 * @UseCase {"actor": "Anggota", "transitions": [{"state": "LoanStage", "from": "Borrowed", "to": "Borrowed"}]}
 */
export function implExtendLoan(): ExtendLoan {
  // TechDebt Planned Loans: perpanjangan belum dibangun; aturan berapa kali dan berapa hari belum diputuskan.
  return async (ctx) => {
    throw new BusinessError("tech_debt", "extending a loan is not built yet");
  };
}
