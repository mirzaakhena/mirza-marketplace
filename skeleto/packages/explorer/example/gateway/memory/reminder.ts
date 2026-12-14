import type { LibraryStore } from "../../config/library_store.js";
import type { ScheduleReminder } from "../reminder.js";

/**
 * Jadwalkan pengingat
 *
 * Mengirim pengingat jatuh tempo ke anggota lewat surel.
 *
 * @Gateway {"system": "email", "kind": "effect"}
 */
export function implScheduleReminder(store: LibraryStore): ScheduleReminder {
  return async (ctx, { loanId, at }) => {
    store.reminders.push({ loanId, at });
  };
}
