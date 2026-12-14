/**
 * Reservasi
 *
 * Anggota mengantre untuk buku yang sedang dipinjam orang lain.
 *
 * @Entity {"invariants": ["Reservasi hanya untuk buku yang sedang dipinjam"]}
 */
export type Reservation = {
  readonly id: string;

  /**
   * Buku yang diantre
   * @Ref {"entity": "Book"}
   */
  readonly bookId: string;

  /**
   * Anggota yang mengantre
   * @Ref {"entity": "Member"}
   */
  readonly memberId: string;

  readonly requestedAt: Date;
  readonly readyAt?: Date;
  readonly closedAt?: Date;
  /** Cara reservasi ditutup */
  readonly closedAs?: ClosedAs;
};

/**
 * Cara reservasi ditutup
 *
 * Nilai yang disimpan ketika reservasi selesai, sebelum atau tanpa kedaluwarsa.
 */
export type ClosedAs =
  /** Dibatalkan */
  | "Cancelled"

  /** Sudah diambil */
  | "Fulfilled";

/**
 * Tahap reservasi
 *
 * Dihitung dari tanggal-tanggal pada reservasi dan jam sekarang, tidak disimpan.
 *
 * @State {
 *   "entity": "Reservation",
 *   "phases": [
 *     {"title": "Mengantre", "members": ["Waiting"]},
 *     {"title": "Siap diambil", "members": ["Ready", "Expired"]},
 *     {"title": "Ditutup", "members": ["Fulfilled", "Cancelled"]}
 *   ],
 *   "timed": [{"from": "Ready", "to": "Expired", "when": "dua hari sejak siap diambil dan belum diambil"}]
 * }
 */
export type ReservationStage =
  /** Menunggu */
  | "Waiting"

  /** Siap diambil */
  | "Ready"

  /** Sudah diambil */
  | "Fulfilled"

  /** Dibatalkan */
  | "Cancelled"

  /**
   * Kedaluwarsa
   *
   * Siap diambil tetapi tidak diambil dalam dua hari.
   */
  | "Expired";

export const HOLD_DAYS = 2;

export function reservationStageOf(reservation: Reservation, now: Date): ReservationStage {
  if (reservation.closedAs !== undefined) return reservation.closedAs;
  if (reservation.readyAt === undefined) return "Waiting";
  return now.getTime() > reservation.readyAt.getTime() + HOLD_DAYS * 24 * 3600 * 1000 ? "Expired" : "Ready";
}
