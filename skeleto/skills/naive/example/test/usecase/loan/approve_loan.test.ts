import { test } from "node:test";
import { newContext } from "skeleto";
import { assertTransition } from "skeleto-explorer/transition";
import { implDatabase } from "../../../src/config.js";
import { loanStageOf } from "../../../src/entity/loan.js";
import { implFindLoan, implInsertLoan, implSaveLoan } from "../../../src/gateway/postgres/loan.js";
import { implApproveLoan } from "../../../src/usecase/loan/approve_loan.js";
import { migratedDatabase } from "../../postgres.js";

test("ApproveLoan: LoanStage Requested -> Borrowed", async (t) => {
  const { pool } = await migratedDatabase(t);
  const database = implDatabase(pool);
  const findLoan = implFindLoan(database);
  const now = new Date("2040-01-10T00:00:00.000Z");
  const ctx = newContext();
  await implInsertLoan(database)(ctx, { id: "loan-1", bookId: "book-1", memberId: "member-1", requestedAt: now });

  const approveLoan = implApproveLoan(async () => now, findLoan, implSaveLoan(database));

  await assertTransition({
    root: "src",
    useCase: "implApproveLoan",
    name: "a requested loan",
    state: "LoanStage",
    observe: async () => {
      const loan = await findLoan(ctx, "loan-1");
      return loan && loanStageOf(loan, now);
    },
    act: () => approveLoan(ctx, { loanId: "loan-1" }),
  });
});
