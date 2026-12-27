/**
 * Fine movement
 *
 * One movement of money because of a loan that came back late. It is only ever added, never changed.
 *
 * @Entity {"invariants": ["One loan moves money at most once per kind of movement"]}
 */
export type FineMovement = {
  /** Id */
  readonly id: string;

  /**
   * The loan it comes from
   * @Ref {"entity": "Loan"}
   */
  readonly loanId: string;

  /** Kind of movement */
  readonly kind: FineMovementKind;

  /** Amount in the smallest unit of money */
  readonly amount: number;
};

/** Kind of fine movement */
export type FineMovementKind =
  /** Charged to the member */
  | "Charged"

  /** Paid by the member */
  | "Paid";
