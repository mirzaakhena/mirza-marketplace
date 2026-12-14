import type { ActionHandler } from "skeleto";
import type { Fine } from "../entity/fine.js";

/** Mencari denda menurut id; tidak ada denda itu berarti `undefined`. */
export type FindFine = ActionHandler<string, Fine | undefined>;

/** Menyimpan denda: yang belum ada dibuat, yang sudah ada ditimpa. */
export type SaveFine = ActionHandler<Fine, void>;

/** Mencari denda atas satu peminjaman; belum ditagih berarti `undefined`. */
export type FineOfLoan = ActionHandler<string, Fine | undefined>;
