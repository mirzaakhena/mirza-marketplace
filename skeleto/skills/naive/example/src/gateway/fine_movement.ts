import type { ActionHandler } from "skeleto";
import type { FineMovement } from "../entity/fine_movement.js";

/** Adds a movement of money. A second one of the same loan and kind is a `conflict`, also when both are added at the same moment. */
export type InsertFineMovement = ActionHandler<FineMovement, void>;

/** Finds the movements of money of one loan, ordered by id; an empty list when there are none. */
export type FindFineMovementsByLoan = ActionHandler<string, FineMovement[]>;
