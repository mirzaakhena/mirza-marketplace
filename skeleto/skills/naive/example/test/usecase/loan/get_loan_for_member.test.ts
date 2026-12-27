import assert from "node:assert/strict";
import { test } from "node:test";
import { newContext } from "skeleto";
import { implDatabase } from "../../../src/config.js";
import { implFindLoan, implInsertLoan } from "../../../src/gateway/postgres/loan.js";
import { implGetLoanForMember } from "../../../src/usecase/loan/get_loan_for_member.js";
import { migratedDatabase } from "../../postgres.js";

test("GetLoanForMember: a member sees the stage and the due date of their loan", async (t) => {
  const { pool } = await migratedDatabase(t);
  const database = implDatabase(pool);
  const now = new Date("2040-01-10T00:00:00.000Z");
  const dueAt = new Date("2040-01-24T00:00:00.000Z");
  const ctx = newContext();
  await implInsertLoan(database)(ctx, { id: "loan-1", bookId: "book-1", memberId: "member-1", requestedAt: now, approvedAt: now, dueAt });

  const getLoanForMember = implGetLoanForMember(async () => now, implFindLoan(database));

  assert.deepEqual(await getLoanForMember(ctx, { loanId: "loan-1", memberId: "member-1" }), { loanId: "loan-1", stage: "Borrowed", dueAt: "2040-01-24T00:00:00.000Z" });
});
