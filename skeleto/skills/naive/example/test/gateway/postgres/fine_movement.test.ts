import assert from "node:assert/strict";
import { test } from "node:test";
import { newContext } from "skeleto";
import { implDatabase } from "../../../src/config.js";
import { implFindFineMovementsByLoan, implInsertFineMovement } from "../../../src/gateway/postgres/fine_movement.js";
import { implInsertLoan } from "../../../src/gateway/postgres/loan.js";
import { implTransactionWrapper } from "../../../src/wrappers.js";
import { migratedDatabase } from "../../postgres.js";

test("two transactions at once from the same source move the money once, and the second leaves nothing behind", async (t) => {
  const { pool } = await migratedDatabase(t);
  const database = implDatabase(pool);
  const insertLoan = implInsertLoan(database);
  const insertFineMovement = implInsertFineMovement(database);
  // More than an integer column holds, so that the read below also proves the bigint.
  const amount = 3_000_000_000;
  const requestedAt = new Date("2040-01-10T00:00:00.000Z");

  // Both transactions are open, and have written, before either of them moves money.
  let arrived = 0;
  let open = () => {};
  const bothOpen = new Promise<void>((resolve) => (open = resolve));
  const pay = implTransactionWrapper(pool)(
    async (ctx, attempt: string) => {
      await insertLoan(ctx, { id: `written-by-${attempt}`, bookId: "book-1", memberId: "member-1", requestedAt });
      arrived += 1;
      if (arrived === 2) open();
      await bothOpen;
      await insertFineMovement(ctx, { id: `movement-${attempt}`, loanId: "loan-1", kind: "Paid", amount });
    },
    { name: "Pay", dependencies: [], mainDecorator: { name: "UseCase", data: undefined }, additionalDecorators: [{ name: "Transaction", data: undefined }] },
  );

  const outcomes = await Promise.allSettled([pay(newContext(), "a"), pay(newContext(), "b")]);

  const refused = outcomes.filter((outcome) => outcome.status === "rejected");
  assert.deepEqual(refused.map(({ reason }) => [reason.kind, reason.code]), [["conflict", "fine_movement_already_exists"]]);
  const winner = outcomes[0]?.status === "fulfilled" ? "a" : "b";
  assert.deepEqual(await implFindFineMovementsByLoan(database)(newContext(), "loan-1"), [{ id: `movement-${winner}`, loanId: "loan-1", kind: "Paid", amount }]);
  assert.deepEqual((await pool.query("SELECT id FROM loan")).rows, [{ id: `written-by-${winner}` }]);
});
