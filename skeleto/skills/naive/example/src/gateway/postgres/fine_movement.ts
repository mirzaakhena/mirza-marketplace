import type { Database } from "../../config.js";
import { BusinessError } from "../../entity/error.js";
import type { FineMovement } from "../../entity/fine_movement.js";
import type { FindFineMovementsByLoan, InsertFineMovement } from "../fine_movement.js";

/** A row of the table `fine_movement`. */
type FineMovementRow = {
  id: string;
  loan_id: string;
  kind: FineMovement["kind"];
  amount: string; // the driver returns a bigint as text
};

/** The movement a row holds. */
function fineMovementOf(row: FineMovementRow): FineMovement {
  return { id: row.id, loanId: row.loan_id, kind: row.kind, amount: Number(row.amount) };
}

/**
 * Find the fine movements of a loan
 *
 * @Gateway {"system": "Postgres", "kind": "read"}
 */
export function implFindFineMovementsByLoan(database: Database): FindFineMovementsByLoan {
  return async (ctx, loanId) => {
    const { rows } = await database(ctx).query<FineMovementRow>("SELECT * FROM fine_movement WHERE loan_id = $1 ORDER BY id", [loanId]);
    return rows.map(fineMovementOf);
  };
}

/**
 * Add a fine movement
 *
 * @Gateway {"system": "Postgres", "kind": "write"}
 */
export function implInsertFineMovement(database: Database): InsertFineMovement {
  return async (ctx, { id, loanId, kind, amount }) => {
    const { rows } = await database(ctx).query("INSERT INTO fine_movement (id, loan_id, kind, amount) VALUES ($1, $2, $3, $4) ON CONFLICT DO NOTHING RETURNING id", [id, loanId, kind, amount]);
    // The unique key kept it out: throwing undoes everything else this transaction wrote.
    if (rows.length === 0) throw new BusinessError("conflict", "this money already moved", undefined, "fine_movement_already_exists");
  };
}
