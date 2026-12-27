import type { Database } from "../../config.js";
import { BusinessError } from "../../entity/error.js";
import type { Loan } from "../../entity/loan.js";
import type { FindLoan, InsertLoan, SaveLoan } from "../loan.js";

/** A row of the table `loan`. */
type LoanRow = {
  id: string;
  book_id: string;
  member_id: string;
  requested_at: Date;
  approved_at: Date | null;
  due_at: Date | null;
  returned_at: Date | null;
};

/** The loan a row holds. */
function loanOf(row: LoanRow): Loan {
  return {
    id: row.id,
    bookId: row.book_id,
    memberId: row.member_id,
    requestedAt: row.requested_at,
    ...(row.approved_at === null ? {} : { approvedAt: row.approved_at }),
    ...(row.due_at === null ? {} : { dueAt: row.due_at }),
    ...(row.returned_at === null ? {} : { returnedAt: row.returned_at }),
  };
}

/** The values of a row, in the order the statements below number them. */
function loanValues(loan: Loan): unknown[] {
  return [loan.id, loan.bookId, loan.memberId, loan.requestedAt, loan.approvedAt, loan.dueAt, loan.returnedAt];
}

/**
 * Find a loan
 *
 * @Gateway {"system": "Postgres", "kind": "read"}
 */
export function implFindLoan(database: Database): FindLoan {
  return async (ctx, id) => {
    const { rows } = await database(ctx).query<LoanRow>("SELECT * FROM loan WHERE id = $1", [id]);
    return rows[0] && loanOf(rows[0]);
  };
}

/**
 * Add a loan
 *
 * @Gateway {"system": "Postgres", "kind": "write"}
 */
export function implInsertLoan(database: Database): InsertLoan {
  return async (ctx, loan) => {
    const { rows } = await database(ctx).query(
      `INSERT INTO loan (id, book_id, member_id, requested_at, approved_at, due_at, returned_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       ON CONFLICT DO NOTHING
       RETURNING id`,
      loanValues(loan),
    );
    if (rows.length === 0) throw new BusinessError("conflict", `loan ${loan.id} already exists`, undefined, "loan_already_exists");
  };
}

/**
 * Save a loan
 *
 * @Gateway {"system": "Postgres", "kind": "write"}
 */
export function implSaveLoan(database: Database): SaveLoan {
  return async (ctx, loan) => {
    const { rows } = await database(ctx).query(
      `UPDATE loan
       SET book_id = $2, member_id = $3, requested_at = $4, approved_at = $5, due_at = $6, returned_at = $7
       WHERE id = $1
       RETURNING id`,
      loanValues(loan),
    );
    if (rows.length === 0) throw new BusinessError("not_found", `loan ${loan.id} does not exist`, undefined, "loan_not_found");
  };
}
