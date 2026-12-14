import type { ActionHandler } from "skeleto";
import { loanStageOf } from "../../entity/loan.js";
import type { FindLoan } from "../../gateway/loan.js";

export type GetLoanAdviceRequest = { readonly loanId: string; readonly now: string };
export type GetLoanAdviceResponse = { readonly loanId: string; readonly advice: string };
export type GetLoanAdvice = ActionHandler<GetLoanAdviceRequest, GetLoanAdviceResponse>;

/**
 * Pustakawan meminta saran tindak lanjut
 *
 * Saran yang diberikan bergantung pada tahap peminjaman saat ini.
 *
 * @UseCase {"actor": "Pustakawan"}
 */
export function implGetLoanAdvice(findLoan: FindLoan): GetLoanAdvice {
  return async (ctx, { loanId, now: nowText }) => {
    const now = new Date(nowText);
    const loan = await findLoan(ctx, loanId);
    // Step: Peminjaman harus ada
    if (loan === undefined) throw new Error(`loan ${loanId} does not exist`);
    let advice: string;
    switch (loanStageOf(loan, now)) {
      case "Requested":
        // Step: Menunggu persetujuan pustakawan
        advice = "Setujui atau tolak pengajuan";
        break;
      case "Borrowed":
        // Step: Tunggu buku dikembalikan
        advice = "Tidak ada tindakan";
        break;
      case "Overdue":
        // Step: Hubungi anggota, denda akan ditagih saat dikembalikan
        advice = "Hubungi anggota";
        break;
      default:
        // Step: Tidak ada tindak lanjut
        advice = "Selesai";
    }
    return { loanId, advice };
  };
}
