import type { ActionHandler } from "skeleto";
import type { Reservation } from "../entity/reservation.js";

/** Mencari reservasi menurut id; tidak ada reservasi itu berarti `undefined`. */
export type FindReservation = ActionHandler<string, Reservation | undefined>;

/** Menyimpan reservasi: yang belum ada dibuat, yang sudah ada ditimpa. */
export type SaveReservation = ActionHandler<Reservation, void>;
