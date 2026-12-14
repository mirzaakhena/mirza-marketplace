import type { ActionHandler } from "skeleto";
import { bookAvailabilityOf } from "../../entity/book.js";
import { reservationStageOf, type ReservationStage } from "../../entity/reservation.js";
import type { FindBook } from "../../gateway/book.js";
import type { LoansOfBook } from "../../gateway/loan.js";
import type { SaveReservation } from "../../gateway/reservation.js";

export type ReserveBookRequest = { readonly reservationId: string; readonly bookId: string; readonly memberId: string; readonly now: string };
export type ReserveBookResponse = { readonly reservationId: string; readonly stage: ReservationStage };
export type ReserveBook = ActionHandler<ReserveBookRequest, ReserveBookResponse>;

/**
 * Anggota mereservasi buku
 *
 * Anggota mengantre untuk buku yang sedang dipinjam orang lain.
 *
 * @UseCase {"actor": "Anggota", "transitions": [{"state": "ReservationStage", "from": null, "to": "Waiting", "main": true}]}
 * @Transaction
 */
export function implReserveBook(findBook: FindBook, loansOfBook: LoansOfBook, saveReservation: SaveReservation): ReserveBook {
  return async (ctx, { reservationId, bookId, memberId, now: nowText }) => {
    const now = new Date(nowText);
    const book = await findBook(ctx, bookId);
    if (book === undefined) throw new Error(`book ${bookId} does not exist`);
    // Decision Z8ZGV1 (Recommendation): Buku yang tersedia sebaiknya tidak direservasi, tetapi langsung diajukan peminjamannya. => Hanya buku yang sedang dipinjam yang bisa direservasi; buku yang tersedia langsung diajukan peminjamannya. Diputuskan pemilik 2026-12-01.
    if (bookAvailabilityOf(book, await loansOfBook(ctx, bookId)) === "Available") throw new Error(`book ${bookId} is available, request a loan instead`);
    const reservation = { id: reservationId, bookId, memberId, requestedAt: now };
    await saveReservation(ctx, reservation);
    return { reservationId, stage: reservationStageOf(reservation, now) };
  };
}
