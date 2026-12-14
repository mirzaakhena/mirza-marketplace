import type { ActionHandler } from "skeleto";
import { reservationStageOf, type ReservationStage } from "../../entity/reservation.js";
import type { FindReservation, SaveReservation } from "../../gateway/reservation.js";

export type PickUpReservationRequest = { readonly reservationId: string; readonly now: string };
export type PickUpReservationResponse = { readonly reservationId: string; readonly stage: ReservationStage };
export type PickUpReservation = ActionHandler<PickUpReservationRequest, PickUpReservationResponse>;

/**
 * Anggota mengambil reservasi
 *
 * Buku yang disisihkan diambil sebelum kedaluwarsa.
 *
 * @UseCase {"actor": "Anggota", "transitions": [{"state": "ReservationStage", "from": "Ready", "to": "Fulfilled", "main": true}]}
 * @Transaction
 */
export function implPickUpReservation(findReservation: FindReservation, saveReservation: SaveReservation): PickUpReservation {
  return async (ctx, { reservationId, now: nowText }) => {
    const now = new Date(nowText);
    const reservation = await findReservation(ctx, reservationId);
    if (reservation === undefined || reservationStageOf(reservation, now) !== "Ready") throw new Error(`reservation ${reservationId} is not ready`);
    const fulfilled = { ...reservation, closedAt: now, closedAs: "Fulfilled" as const };
    await saveReservation(ctx, fulfilled);
    return { reservationId, stage: reservationStageOf(fulfilled, now) };
  };
}
