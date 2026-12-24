import type { ActionHandler } from "skeleto";
import { fineStatusOf, type FineStatus } from "../../entity/fine.js";
import type { FindLoan } from "../../gateway/loan.js";
import type { SaveFine } from "../../gateway/fine.js";

export type AssessFineRequest = { readonly fineId: string; readonly loanId: string; readonly now: string };
export type AssessFineResponse = { readonly fineId: string; readonly status: FineStatus; readonly amount: number };
export type AssessFine = ActionHandler<AssessFineRequest, AssessFineResponse>;

/**
 * Sistem menagih denda keterlambatan
 *
 * Dijalankan penjadwal untuk peminjaman yang dikembalikan lewat jatuh tempo.
 *
 * @UseCase {"actor": "Sistem", "transitions": [{"state": "FineStatus", "from": null, "to": "Unpaid", "main": true}]}
 * @Transaction
 */
export function implAssessFine(findLoan: FindLoan, saveFine: SaveFine): AssessFine {
  return async (ctx, { fineId, loanId, now: nowText }) => {
    const now = new Date(nowText);
    const loan = await findLoan(ctx, loanId);
    // Step: Peminjaman harus sudah dikembalikan
    if (loan === undefined || loan.returnedAt === undefined || loan.dueAt === undefined) throw new Error(`loan ${loanId} was not returned`);
    // Step: Hitung hari keterlambatan
    const lateDays = Math.ceil((loan.returnedAt.getTime() - loan.dueAt.getTime()) / (24 * 3600 * 1000));
    // Step: Yang dikembalikan tepat waktu tidak didenda
    if (lateDays <= 0) throw new Error(`loan ${loanId} was returned on time`);
    // TechDebt Shortcut MS-261204000001: tarif denda tetap Rp1.000 per hari untuk semua buku.
    const fine = { id: fineId, loanId, memberId: loan.memberId, amount: lateDays * 1000, issuedAt: now };
    // Step: Simpan denda
    await saveFine(ctx, fine);
    return { fineId, status: fineStatusOf(fine), amount: fine.amount };
  };
}
