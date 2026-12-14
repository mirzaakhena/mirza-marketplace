import type { ActionHandler } from "skeleto";
import { reservationStageOf, type ReservationStage } from "../../entity/reservation.js";
import type { FindReservation, SaveReservation } from "../../gateway/reservation.js";

export type CancelReservationRequest = { readonly reservationId: string; readonly now: string };
export type CancelReservationResponse = { readonly reservationId: string; readonly stage: ReservationStage };
export type CancelReservation = ActionHandler<CancelReservationRequest, CancelReservationResponse>;

/**
 * Anggota membatalkan reservasi
 *
 * Berlaku selama masih menunggu atau siap diambil.
 *
 * @UseCase {"actor": "Anggota", "risk": true, "transitions": [{"state": "ReservationStage", "from": ["Waiting", "Ready"], "to": "Cancelled"}]}
 * @Transaction
 */
export function implCancelReservation(findReservation: FindReservation, saveReservation: SaveReservation): CancelReservation {
  return async (ctx, { reservationId, now: nowText }) => {
    const now = new Date(nowText);
    const reservation = await findReservation(ctx, reservationId);
    const stage = reservation === undefined ? undefined : reservationStageOf(reservation, now);
    if (reservation === undefined || (stage !== "Waiting" && stage !== "Ready")) throw new Error(`reservation ${reservationId} cannot be cancelled`);
    const cancelled = { ...reservation, closedAt: now, closedAs: "Cancelled" as const };
    await saveReservation(ctx, cancelled);
    return { reservationId, stage: reservationStageOf(cancelled, now) };
  };
}
