import type { ActionHandler } from "skeleto";
import type { ReturnedLateLoans } from "../../gateway/loan.js";
import type { FineOfLoan, SaveFine } from "../../gateway/fine.js";

export type AssessOverdueFinesRequest = { readonly now: string };
export type AssessOverdueFinesResponse = { readonly assessed: number };
export type AssessOverdueFines = ActionHandler<AssessOverdueFinesRequest, AssessOverdueFinesResponse>;

/**
 * Sistem menagih semua denda yang tertunda
 *
 * Dijalankan penjadwal tiap malam untuk semua peminjaman yang dikembalikan terlambat dan belum ditagih.
 *
 * @UseCase {"actor": "Sistem", "transitions": [{"state": "FineStatus", "from": null, "to": "Unpaid", "main": true}]}
 * @Transaction
 */
export function implAssessOverdueFines(returnedLateLoans: ReturnedLateLoans, fineOfLoan: FineOfLoan, saveFine: SaveFine): AssessOverdueFines {
  return async (ctx, { now: nowText }) => {
    const now = new Date(nowText);
    // Step: Ambil peminjaman yang dikembalikan terlambat
    const late = await returnedLateLoans(ctx);
    let assessed = 0;
    // Step: Untuk tiap peminjaman terlambat
    for (const loan of late) {
      // Step: Lewati yang sudah ditagih
      if ((await fineOfLoan(ctx, loan.id)) !== undefined) continue;
      // Step: Tagih denda keterlambatan
      await saveFine(ctx, { id: `fine-${loan.id}`, loanId: loan.id, memberId: loan.memberId, amount: 1000, issuedAt: now });
      assessed++;
    }
    return { assessed };
  };
}
