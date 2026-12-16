import assert from "node:assert/strict";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { run } from "../src/command.js";

const example = join(dirname(fileURLToPath(import.meta.url)), "..", "example");
const ask = (...args: string[]) => run(["query", ...args, "--dir", example]);

test("overview names the entities, the states and what to ask next", () => {
  const { code, out } = ask("overview");
  assert.equal(code, 0);
  assert.match(out, /^16 use cases, 7 entities, 11 gateways, 4 states\n/);
  assert.match(out, /LoanStage: .*Requested/);
  assert.match(out, /Next: query find/);
});

test("find matches business words, and every word must match", () => {
  assert.match(ask("find", "menyetujui", "peminjaman").out, /usecase +ApproveLoan: Pustakawan menyetujui peminjaman/);
  assert.match(ask("find", "menyetujui", "zzzz").out, /^nothing matches/);
});

test("usecase shows the contract, the transitions and the flow, by name with or without impl", () => {
  const { code, out } = ask("usecase", "approveloan");
  assert.equal(code, 0);
  assert.equal(out, ask("usecase", "implApproveLoan").out);
  for (const part of ["ApproveLoan: Pustakawan menyetujui peminjaman", "Request ", "Response ", "LoanStage: Requested -> Borrowed (main)", "Depends on", "Flow"]) assert.ok(out.includes(part), part);
});

test("an unknown or ambiguous name exits 1 and suggests what to ask", () => {
  const ambiguous = ask("usecase", "Loan");
  assert.equal(ambiguous.code, 1);
  assert.match(ambiguous.err, /Did you mean: .*ApproveLoan/);
  assert.match(ask("entity", "Nonexistent").err, /no entity named "Nonexistent"\. Try: query find/);
});

test("entity shows fields, its states and the use cases that touch it", () => {
  const { code, out } = ask("entity", "Loan");
  assert.equal(code, 0);
  for (const part of ["Fields", "LoanStage", "Use cases that touch it", "ApproveLoan"]) assert.ok(out.includes(part), part);
});

test("impact answers for a state and for an entity", () => {
  assert.match(ask("impact", "LoanStage").out, /Use cases that change it\n[\s\S]*ApproveLoan: LoanStage: Requested -> Borrowed \(main\)/);
  assert.match(ask("impact", "Loan").out, /^Use cases that touch Loan\n/);
});

test("rejections lists the rules that refuse, filtered by use case and by actor", () => {
  assert.match(ask("rejections").out, /^\d+ rules that refuse/);
  const one = ask("rejections", "--usecase", "ApproveLoan");
  assert.equal(one.code, 0);
  assert.ok(!one.out.includes("PayFine"));
  assert.match(ask("rejections", "--actor", "Nobody").err, /no actor named "Nobody"\. Actors: /);
});

test("a query that is not one of the questions prints the usage", () => {
  for (const args of [[], ["dance"], ["usecase"], ["overview", "extra"], ["entity", "Loan", "--actor", "x"], ["find", "x", "--nope", "y"]]) assert.equal(run(["query", ...args]).code, 2, args.join(" "));
});
