import type { ActionHandler } from "skeleto";
import type { LoanStage } from "../../entity/loan.js";
import { bookAvailabilityOf } from "../../entity/book.js";
import type { FindBook } from "../../gateway/book.js";
import type { LoansOfBook, SaveLoan } from "../../gateway/loan.js";

export type RequestLoanRequest = { readonly loanId: string; readonly bookId: string; readonly memberId: string; readonly now: string };
export type RequestLoanResponse = { readonly loanId: string; readonly stage: LoanStage };
export type RequestLoan = ActionHandler<RequestLoanRequest, RequestLoanResponse>;

/**
 * Anggota mengajukan peminjaman
 *
 * Anggota meminta sebuah buku yang sedang tersedia; pustakawan yang menyetujuinya kemudian.
 *
 * @UseCase {"actor": "Anggota", "transitions": [{"state": "LoanStage", "from": null, "to": "Requested", "main": true}]}
 * @Transaction
 */
export function implRequestLoan(findBook: FindBook, loansOfBook: LoansOfBook, saveLoan: SaveLoan): RequestLoan {
  return async (ctx, { loanId, bookId, memberId, now: nowText }) => {
    const now = new Date(nowText);
    const book = await findBook(ctx, bookId);
    // Step: Buku harus terdaftar
    if (book === undefined) throw new Error(`book ${bookId} does not exist`);
    // Decision N7FR0Z (TechDebt): Bolehkah buku yang sedang dipinjam diajukan peminjamannya? => Tidak bisa diajukan; anggota menunggu sampai buku dikembalikan. Diputuskan pemilik 2026-12-01.
    // Step: Buku yang sedang dipinjam tidak bisa diajukan
    if (bookAvailabilityOf(book, await loansOfBook(ctx, bookId)) === "OnLoan") throw new Error(`book ${bookId} is on loan`);
    // Assumption 6DFXYT: Waktu pengajuan diambil dari isi permintaan (Request), bukan dari konteks, karena use case hanya meneruskan konteks dan tidak membacanya (aturan UC-11). Mohon pemilik mengonfirmasi bahwa pemanggil memang boleh menentukan waktu pengajuan.
    // Step: Simpan pengajuan
    await saveLoan(ctx, { id: loanId, bookId, memberId, requestedAt: now });
    return { loanId, stage: "Requested" };
  };
}
