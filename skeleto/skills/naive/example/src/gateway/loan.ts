import type { ActionHandler } from "skeleto";
import type { Loan } from "../entity/loan.js";

/** Finds one loan by its id; `undefined` when there is none. */
export type FindLoan = ActionHandler<string, Loan | undefined>;

/** Adds a new loan; an id that is already stored is a `conflict`. */
export type InsertLoan = ActionHandler<Loan, void>;

/** Writes back a loan that is already stored; one that is not is `not_found`. */
export type SaveLoan = ActionHandler<Loan, void>;
