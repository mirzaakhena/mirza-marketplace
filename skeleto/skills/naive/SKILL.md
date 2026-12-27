---
name: naive
description: Write, change or review the backend of a Skeleto application the naive way, one use case at a time with the main flow only. Use it only in a repository whose CLAUDE.md says that its backend is written the naive way. There it is the one text to follow for backend code, instead of the skeleto skill, which is not loaded beside it.
---

# The naive way

Naive means that **few cases are handled**: the main flow works, end to end, on the real database. It does not mean leaving the structure. This text is complete: read no other rule document. The two examples below are the only ones you need.

**You are done when** the main flow of your one use case is written, its one test is green, and the typecheck and `check` give no errors in your files. Then commit and stop. Another case you can think of is not a reason to go on: see *"What if...?"*. If you review instead, judge by this text alone: a case it tells the writer to skip is not a finding.

## Structure

```text
Controller -> UseCase -> Gateway -> Postgres
                 |
               Entity (business rules, pure functions)
```

| Part | Holds | Never |
| --- | --- | --- |
| Controller, `src/controller/<area>.ts` | takes the caller's identity from the session, builds the Request | a business rule |
| Use case, `src/usecase/<area>/<use_case>.ts` | the order of the steps: fetch, decide, store, answer | SQL, another use case, the system clock, `ctx.data` |
| Entity, `src/entity/<entity>.ts` | the data type and every business decision | the database, the clock, a random value, an import from outside `src/entity/` |
| Gateway, contract `src/gateway/<entity>.ts`, implementation `src/gateway/postgres/<entity>.ts` | fetches or stores | deciding a rule, another gateway |

- A use case or a gateway is a function `impl<Name>` that takes its dependencies as parameters and returns `<Name>`, a named alias of `ActionHandler<Request, Response>`: `(ctx, request) => Promise<response>`. A use case depends on gateway contracts only, a gateway on `Database` only.
- Skeleto wires the functions by their markers and type names when the application starts. There is no registration to edit.
- The Request already carries the caller's id (`memberId` in the examples); trust it. Leave the controller alone unless your task names it.
- Request and Response hold plain data: dates are ISO text, and an entity is never returned as it is.

**Use cases are independent.** None calls or imports another; they share only tables, gateways and entity functions. Never wait for another one: if yours needs data it creates, your test inserts that through the `Insert` gateway.

## One use case in nine steps

Start with these commands, not with opening files:

```sh
npx skeleto-explorer query usecase <Name>       # Request, Response, transitions, refusals, file
npx skeleto-explorer query entity <Entity>      # fields, rules, states, functions, file
npx skeleto-explorer query find gateway <word>  # the gateways that exist
```

**Do not open another use case, nor its test**, not by `cat` on a folder and not through git. The tests to follow are in *The test* below. How a shared function is called is in its signature, in the entity file. In a merge, look at the conflicting file only.

| # | Do | Stop when |
| --- | --- | --- |
| 1 | **Understand the task**: `query usecase`; the refusals are in the description | you know what goes in, what comes out and what is refused |
| 2 | **See what exists**: `query entity` and `query find gateway`, for each entity it touches | you know what you can use |
| 3 | **Read the rules**: the comments in the use case file and the entity file, and the files those comments point to | the rules of the main flow are clear |
| 4 | **Write the flow** in the planned file, as if every gateway existed. Keep the names, the types and the markers; replace the `throw` and remove the `TechDebt Planned` line | it reads like the business telling the story |
| 5 | **Complete the entity**: use the function that exists, or write a pure one | every decision is in the entity |
| 6 | **Complete the gateways**: use the one that exists, or write contract and implementation | every dependency exists |
| 7 | **Write one test**, the main flow on a real Postgres, and run that file: `npx tsx --test <file>` | it is green |
| 8 | **Check**: `npx tsc --noEmit` and `npx skeleto-explorer check src` | no errors; warnings do not hold you |
| 9 | **Commit your files and stop** | no tidying, no extending |

In step 3, `Decision` is the owner's answer and `Recommendation` a proposal: follow both. `Gap` is a question nobody has answered: treat it as a *"What if...?"*. Leave all three lines where they are.

A problem outside your task is not yours to fix: write one line `// TechDebt Shortcut release: <problem>` at the place, and go on.

## Five shapes

| Shape | Flow | `@Transaction` |
| --- | --- | --- |
| Read | `find` -> check the owner -> shape the answer. A list by another id than the caller's: check the owner of what that id names -> `find...By` | no |
| Add | `newId`, `now` -> check the owner of what it hangs on -> `new<Entity>` -> `insert` | yes |
| Change | `find` -> check the owner -> entity function -> `save` | yes |
| Remove | `find` -> check the owner -> `remove` | yes |
| Move a state | `now`, `find` -> check the owner -> entity function that checks the state -> `save` -> record the event or the movement of money | yes |

- `now` and `newId` come from gateways, once, at the start.
- **Check the owner** of everything an id in the Request names, except the caller's own id and what is open to everybody (a book). If it stores its owner, compare that with the caller's id. If it does not (a fine of a loan), fetch its parent by the id **it stores**, not one from the Request, and compare there. No match is `not_found`.
- A gateway `Find...By<Relation>` only filters. That it exists does not mean the caller may see what it returns.
- An actor who may act on everybody's data (a librarian) has no owner check.
- Refuse with `new BusinessError(kind, message, undefined, code)`. `kind` is `validation` (the input breaks a rule), `not_found`, or `conflict` (the current state does not allow it); `code` is the one the planned use case names. If the Response has a shape of its own for refusals, return that instead.
- Write the refusals the planned use case names, the owner check and the entity's check of the state, and no others. A refusal without a planned `code` gets a short snake_case name.

### Example: read

```ts
// src/usecase/loan/get_loan_for_member.ts
import type { ActionHandler } from "skeleto";
import { BusinessError } from "../../entity/error.js";
import { loanStageOf, type LoanStage } from "../../entity/loan.js";
import type { Now } from "../../gateway/clock.js";
import type { FindLoan } from "../../gateway/loan.js";

export type GetLoanForMemberRequest = { readonly loanId: string; readonly memberId: string };
export type GetLoanForMemberResponse = { readonly loanId: string; readonly stage: LoanStage; readonly dueAt?: string };
export type GetLoanForMember = ActionHandler<GetLoanForMemberRequest, GetLoanForMemberResponse>;

/**
 * Member views their loan
 *
 * @UseCase {"actor": "Member"}
 */
export function implGetLoanForMember(getNow: Now, findLoan: FindLoan): GetLoanForMember {
  return async (ctx, { loanId, memberId }) => {
    const now = await getNow(ctx);
    const loan = await findLoan(ctx, loanId);
    if (loan === undefined || loan.memberId !== memberId) throw new BusinessError("not_found", "loan does not exist", undefined, "loan_not_found");
    return { loanId, stage: loanStageOf(loan, now), dueAt: loan.dueAt?.toISOString() };
  };
}
```

### Example: move a state

```ts
// src/usecase/loan/approve_loan.ts
import type { ActionHandler } from "skeleto";
import { BusinessError } from "../../entity/error.js";
import { approve, loanStageOf, type LoanStage } from "../../entity/loan.js";
import type { Now } from "../../gateway/clock.js";
import type { FindLoan, SaveLoan } from "../../gateway/loan.js";

export type ApproveLoanRequest = { readonly loanId: string };
export type ApproveLoanResponse = { readonly loanId: string; readonly stage: LoanStage };
export type ApproveLoan = ActionHandler<ApproveLoanRequest, ApproveLoanResponse>;

/**
 * Librarian approves a loan
 *
 * @UseCase {"actor": "Librarian", "transitions": [{"state": "LoanStage", "from": "Requested", "to": "Borrowed", "main": true}]}
 * @Transaction
 */
export function implApproveLoan(getNow: Now, findLoan: FindLoan, saveLoan: SaveLoan): ApproveLoan {
  return async (ctx, { loanId }) => {
    const now = await getNow(ctx);
    const loan = await findLoan(ctx, loanId);
    if (loan === undefined) throw new BusinessError("not_found", "loan does not exist", undefined, "loan_not_found");
    const approved = approve(loan, now);
    await saveLoan(ctx, approved);
    return { loanId, stage: loanStageOf(approved, now) };
  };
}
```

The rule is in the entity, as a function that returns a changed copy:

```ts
// src/entity/loan.ts (excerpt)
/** The loan after the librarian approved it at the time `now`. */
export function approve(loan: Loan, now: Date): Loan {
  if (loanStageOf(loan, now) !== "Requested") throw new BusinessError("conflict", "loan is not waiting for approval", undefined, "loan_not_requested");
  return { ...loan, approvedAt: now, dueAt: new Date(now.getTime() + LOAN_DAYS * 24 * 3600 * 1000) };
}
```

### A gateway: contract and implementation

```ts
// src/gateway/loan.ts (excerpt)
/** Finds one loan by its id; `undefined` when there is none. */
export type FindLoan = ActionHandler<string, Loan | undefined>;
```

```ts
// src/gateway/postgres/loan.ts (excerpt)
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
```

In the same file, `LoanRow` is the type of a table row and `loanOf` turns it into the entity, deciding nothing. `Database` comes from `src/config.ts`, `BusinessError` from `src/entity/error.ts`.

- `kind` is `read`, `write` (changes the database) or `effect` (reaches outside it). A use case with a `write` or an `effect` carries `@Transaction`; `check` refuses it otherwise. Use the `system` name the other gateways use.
- The first line of a JSDoc block is a title: one line, at most 40 characters, no full stop, in the language of the other titles of its kind (a gateway follows the gateways). Markers come last, with nothing after them.
- **A gateway that returns many has a mandatory filter**, and its name says which: `FindLoansByMember`. Never an optional one: left empty, it returns everybody's data.
- **A full list, `FindAllLoans`, returns everybody's data.** Take it only when the actor of your use case may see all of it (an administrator, a scheduled job) or it is open to all. Never filter the caller's rows out of it: use the `Find...By...` gateway, or write the one with the right filter.

### Something is missing in the database

- **A column**: a new migration with `ALTER TABLE ... ADD COLUMN`, nullable or with a default, so that what others insert still works. Then the entity field, the row type, both directions between row and entity, and the `Insert` and `Save` statements.
- **A table**: a new migration with `CREATE TABLE`, then the entity (its markers and `@Ref` written as in the other entities, a set of fixed values as a named type), the contract and the implementation. A table that records movements of money gets the unique key described below.

A migration is a new file `src/migration/<YYYYMMDDHHMM>_<use_case>.sql` (UTC); files are applied in the order of their names. Never edit one that exists.

## "What if...?"

Ask in this order and stop at the first yes:

1. Is it one of the three things below? **Do it.**
2. Does the prototype or a comment in the code answer it? **Follow that.**
3. Has the business not decided it, and can the main flow not work without it? **Choose what is sensible** and write one `Assumption` line there.
4. Anything else: **skip it.** Write one `TechDebt` line only when it is special to this use case and is about money or signing in.

Decide each question once and do not come back to it. Two people acting at the same moment, input the screen would not send, a slow or failing database: all are number 4, already written down once for the whole application.

```text
// Assumption K7M2QX: a fine is rounded up to a whole day, because the rules name only days
// TechDebt Shortcut release: two different withdrawals at the same moment can both pass the balance check
```

A label is one comment line at the place it is about. The id of an `Assumption` is 6 random capitals and digits (without I, L, O and U), unique in the code (if the project has the command `agt label-id`, it makes one). `release` is a fixed word: the debt is due before release. `TechDebt Planned <layer>: <reason>` marks what is not built yet, so it never stays in a use case you built.

## Three things that are never postponed

1. **Ownership.** Somebody else's data is answered exactly like data that does not exist: same kind, same code, one condition, as in the first example. Lists and data that does not store its owner are no exception (see *Five shapes*). This comparison with the caller's id is the only decision a use case makes itself.
2. **Transaction.** A use case that writes carries `@Transaction`, so everything it writes is stored together or not at all.
3. **Paying twice.** The same payment, however often it arrives, moves money once. Two guards, and no locks:
   - The entity function gets the movements already stored and checks whether this payment was processed; if so it refuses with a `conflict`, unless the planned use case says what to answer. This handles the ordinary repeat.
   - A unique key on the table that records the movements handles two requests at the same moment: the second insert fails, and its whole transaction is undone.

```sql
-- src/migration/202612270000_fine_movement.sql (excerpt)
CREATE TABLE fine_movement (
  id text PRIMARY KEY,
  loan_id text NOT NULL,
  kind text NOT NULL,
  amount bigint NOT NULL,
  UNIQUE (loan_id, kind)
);
```

Money is a whole number in a `bigint`, which the driver returns as text: the row type says `string`, and the entity gets `Number(row.amount)`.

The key is the source of the event and the kind of movement. When one source may rightly cause several movements of one kind, use the id of the event instead. A row in which a field of the key is empty is not guarded: a movement that can come from different sources gets one key per source. The gateway must throw when the key keeps the row out; a duplicate that is quietly ignored lets the second transaction store the rest of its work:

```ts
// src/gateway/postgres/fine_movement.ts (excerpt)
export function implInsertFineMovement(database: Database): InsertFineMovement {
  return async (ctx, { id, loanId, kind, amount }) => {
    const { rows } = await database(ctx).query("INSERT INTO fine_movement (id, loan_id, kind, amount) VALUES ($1, $2, $3, $4) ON CONFLICT DO NOTHING RETURNING id", [id, loanId, kind, amount]);
    // The unique key kept it out: throwing undoes everything else this transaction wrote.
    if (rows.length === 0) throw new BusinessError("conflict", "this money already moved", undefined, "fine_movement_already_exists");
  };
}
```

**What the key does not catch:** two *different* withdrawals at the same moment can both pass the balance check. Do not solve it; a use case that takes money from a balance gets the `TechDebt` line shown above.

## The test

One test per use case, of its main flow, in `test/` at the path of the use case. It calls the `impl` function directly, with the Postgres gateways; nothing is started and no gateway is faked. The test fixes only the time, new ids and outside services. It inserts its own data. `migratedDatabase` gives it an empty database of its own, with every migration applied, at the address in `TEST_DATABASE_URL`.

```ts
// test/usecase/loan/approve_loan.test.ts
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
```

- `check` demands `assertTransition` for every use case with `transitions`; it is the test of the main flow. Prove the transition marked `main`. For a birth (no `from`), `observe` returns `undefined` before `act`.
- Without `transitions`: prepare the same way, then compare the whole answer with `assert.deepEqual` (import `assert` from `node:assert/strict`). When the use case writes, also read back what it stored:

```ts
// test/usecase/loan/get_loan_for_member.test.ts (excerpt)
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
```

- These two tests are the pattern for every use case; do not open the test of another one.
- Do not write: a test per refusal or per wrong input, a test of two requests at once, a deliberately broken version to see the test fail. `@Transaction` does nothing in this test; it is proven once, with the foundation.
- If you start the application to try it, give it a database or schema of its own and remove that afterwards; never use the shared one.

## Outside services

A payment provider, a map or an e-mail service never holds up the main flow. If the provider is not chosen yet, write a stand-in behind the final contract. It answers success and refuses to start in production:

```ts
// src/gateway/stand_in/payment.ts (excerpt)
/**
 * Open a payment page (stand-in)
 *
 * @Gateway {"system": "Payment provider", "kind": "effect"}
 */
export function implOpenPaymentPage(): OpenPaymentPage {
  // TechDebt Planned Gateway: no payment provider is chosen yet, so every page opens and nothing is paid
  if (process.env["NODE_ENV"] === "production") throw new Error("the payment provider is a stand-in, which must not run in production");
  return async (ctx, { reference }) => ({ url: `https://payment.invalid/${reference}` });
}
```

Telling somebody something (e-mail, push) is an outside service too: when the planned use case mentions it, call an `effect` gateway after the save, with a stand-in if there is no sender. A real sender pushes its work on `ctx.data.afterCommit`, an array of functions that run once the transaction is stored.

## Once per application

For whoever prepares the application **before** the first use case. If you build a use case, all of this exists: skip this section.

1. `CLAUDE.md` of the application chooses this way of working:

   > The backend is written the naive way: for backend code follow the skill `skeleto:naive` only, and do not load `skeleto:skeleto`.

2. `sh <this skill folder>/../skeleto/scripts/install.sh`, run from the root of the application, installs the packages (run it; the skill it belongs to stays closed). Then install `pg` and `@types/pg`.
3. The planned use cases, the entities with their `@Ref` relations, and the business errors are in the code. Every `@State` has the function that computes it (like `loanStageOf`), and every rule that more than one use case names has its entity function; otherwise each use case writes its own.
4. `npx skeleto-explorer gateways src` writes, once, a migration, the contracts and the Postgres implementations of the standard gateways of every stored entity: `Find<Entity>`, `Find<Entity>sBy<Relation>`, `FindAll<Entity>s`, `Insert<Entity>`, `Save<Entity>`, `Remove<Entity>`. An entity that holds secrets (credentials, sessions, reset or verification codes) gets no full list: `--no-full-list Session,ResetCode`.
5. Every table that records movements of money gets its unique key (`--unique FineMovement:loanId,kind` on that command writes it), and one test with two transactions at once.
6. The connection, `Database`, the transaction wrapper, `Now`, `NewId`, something that applies the migrations, the test helper `migratedDatabase`, and `main.test.ts`, the one test that starts the application, exist. Take what is missing from [example/](example/), the running application the code above comes from.
7. The general debt (requests at the same moment are not kept apart) is written once, in `src/config.ts`.
8. `npx skeleto-explorer gateway-use src --full-list-actor Librarian --open Book` is among the checks of the project, with its own actors that may see everybody's data and its own entities that are open to all. It fails when any other use case asks for a full list. It also lists the gateways that no use case asks for: once nothing is planned any more, remove those, except what a test needs.
