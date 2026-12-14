import type { LibraryStore } from "../../config/library_store.js";
import type { FindReservation, SaveReservation } from "../reservation.js";

/**
 * Cari reservasi
 *
 * Membaca satu reservasi dari penyimpanan.
 *
 * @Gateway {"system": "database", "kind": "read"}
 */
export function implFindReservation(store: LibraryStore): FindReservation {
  return async (ctx, id) => store.reservations.get(id);
}

/**
 * Simpan reservasi
 *
 * Menulis satu reservasi ke penyimpanan.
 *
 * @Gateway {"system": "database", "kind": "write"}
 */
export function implSaveReservation(store: LibraryStore): SaveReservation {
  return async (ctx, reservation) => {
    store.reservations.set(reservation.id, reservation);
  };
}
