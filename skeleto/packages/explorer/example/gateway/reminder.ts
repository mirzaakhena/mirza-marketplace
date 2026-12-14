import type { ActionHandler } from "skeleto";

/** Menjadwalkan pengingat jatuh tempo untuk satu peminjaman pada waktu yang diberikan. */
export type ScheduleReminder = ActionHandler<{ readonly loanId: string; readonly at: Date }, void>;
