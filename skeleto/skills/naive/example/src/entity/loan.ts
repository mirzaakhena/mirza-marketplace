import { BusinessError } from "./error.js";

/**
 * Loan
 *
 * One member borrows one book, from the request until the book is back.
 *
 * @Entity {"invariants": ["A loan lasts 14 days from its approval", "Only a requested loan can be approved"]}
 */
export type Loan = {
  /** Id */
  readonly id: string;

  /**
   * The book that is borrowed
   * @Ref {"entity": "Book"}
   */
  readonly bookId: string;

  /**
   * The member who borrows
   * @Ref {"entity": "Member"}
   */
  readonly memberId: string;

  /** When it was requested */
  readonly requestedAt: Date;

  /** When the librarian approved it */
  readonly approvedAt?: Date;

  /** When the book must be back */
  readonly dueAt?: Date;

  /** When the book came back */
  readonly returnedAt?: Date;
};

/**
 * Loan stage
 *
 * Computed from the dates of the loan and the current time, never stored.
 *
 * @State {"entity": "Loan", "timed": [{"from": "Borrowed", "to": "Overdue", "when": "the due date passes and the book is not back"}]}
 */
export type LoanStage =
  /** Requested */
  | "Requested"

  /** Borrowed */
  | "Borrowed"

  /** Overdue */
  | "Overdue"

  /** Returned */
  | "Returned";

export const LOAN_DAYS = 14;

/** The stage of a loan at the time `now`. */
export function loanStageOf(loan: Loan, now: Date): LoanStage {
  if (loan.returnedAt !== undefined) return "Returned";
  if (loan.approvedAt === undefined) return "Requested";
  if (loan.dueAt !== undefined && now.getTime() > loan.dueAt.getTime()) return "Overdue";
  return "Borrowed";
}

/** The loan after the librarian approved it at the time `now`. */
export function approve(loan: Loan, now: Date): Loan {
  if (loanStageOf(loan, now) !== "Requested") throw new BusinessError("conflict", "loan is not waiting for approval", undefined, "loan_not_requested");
  return { ...loan, approvedAt: now, dueAt: new Date(now.getTime() + LOAN_DAYS * 24 * 3600 * 1000) };
}
