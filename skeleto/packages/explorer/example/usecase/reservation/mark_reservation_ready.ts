import type { ActionHandler } from "skeleto";
import { reservationStageOf, type ReservationStage } from "../../entity/reservation.js";
import type { FindReservation, SaveReservation } from "../../gateway/reservation.js";

export type MarkReservationReadyRequest = { readonly reservationId: string; readonly now: string };
export type MarkReservationReadyResponse = { readonly reservationId: string; readonly stage: ReservationStage };
export type MarkReservationReady = ActionHandler<MarkReservationReadyRequest, MarkReservationReadyResponse>;

/**
 * Pustakawan menyiapkan reservasi
 *
 * Buku sudah kembali dan disisihkan untuk anggota pertama dalam antrean.
 *
 * @UseCase {"actor": "Pustakawan", "transitions": [{"state": "ReservationStage", "from": "Waiting", "to": "Ready", "main": true}]}
 * @Transaction
 */
export function implMarkReservationReady(findReservation: FindReservation, saveReservation: SaveReservation): MarkReservationReady {
  return async (ctx, { reservationId, now: nowText }) => {
    const now = new Date(nowText);
    const reservation = await findReservation(ctx, reservationId);
    if (reservation === undefined || reservationStageOf(reservation, now) !== "Waiting") throw new Error(`reservation ${reservationId} is not waiting`);
    // TechDebt YJ0W9V: Berapa lama reservasi yang siap boleh ditahan? Sekarang dua hari tanpa keputusan pemilik.
    const ready = { ...reservation, readyAt: now };
    await saveReservation(ctx, ready);
    return { reservationId, stage: reservationStageOf(ready, now) };
  };
}
