import type { ActionHandler } from "skeleto";
import { approve, loanStageOf, type LoanStage } from "../../entity/loan.js";
import type { FindLoan, SaveLoan } from "../../gateway/loan.js";
import type { ScheduleReminder } from "../../gateway/reminder.js";

export type ApproveLoanRequest = { readonly loanId: string; readonly now: string };
export type ApproveLoanResponse = { readonly loanId: string; readonly stage: LoanStage; readonly dueAt: string; readonly reminded: boolean };
export type ApproveLoan = ActionHandler<ApproveLoanRequest, ApproveLoanResponse>;

/**
 * Pustakawan menyetujui peminjaman
 *
 * Buku diserahkan, masa pinjam dimulai, dan pengingat jatuh tempo dijadwalkan.
 *
 * @UseCase {"actor": "Pustakawan", "transitions": [{"state": "LoanStage", "from": "Requested", "to": "Borrowed", "main": true}]}
 * @Transaction
 */
export function implApproveLoan(findLoan: FindLoan, saveLoan: SaveLoan, scheduleReminder: ScheduleReminder): ApproveLoan {
  return async (ctx, { loanId, now: nowText }) => {
    const now = new Date(nowText);
    const loan = await findLoan(ctx, loanId);
    // Step: Peminjaman harus ada
    if (loan === undefined) throw new Error(`loan ${loanId} does not exist`);
    // Recommendation 62R30M: Batasi 3 buku per anggota sekaligus, sama seperti perpustakaan umum lain. Menunggu keputusan pemilik atas (:MHE4PG).
    // TechDebt MHE4PG: Bolehkah satu anggota meminjam lebih dari 3 buku sekaligus? Belum diputuskan; sekarang tanpa batas.
    // Step: Mulai masa pinjam dan hitung jatuh tempo
    const approved = approve(loan, now);
    await saveLoan(ctx, approved);
    let reminded = true;
    try {
      // Step: Jadwalkan pengingat jatuh tempo
      await scheduleReminder(ctx, { loanId, at: approved.dueAt as Date });
    } catch {
      // Step: Pengingat gagal, persetujuan tetap berlaku
      reminded = false;
    }
    return { loanId, stage: loanStageOf(approved, now), dueAt: (approved.dueAt as Date).toISOString(), reminded };
  };
}
