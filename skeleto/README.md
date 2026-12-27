# Skeleto

Most application code is now written by AI, and AI is not deterministic: two sessions given the same problem can arrange the code in two different ways, so every review starts by working out how this particular code is laid out. Skeleto gives that code **one standard structure that a machine enforces**, instead of relying on how careful the reviewer is. When every application has the same shape, a reviewer knows what to look for and where, and a broken structure is rejected at startup rather than caught, or missed, in review. The structure is not the point in itself; having one standard is.

Skeleto wires up an application made of plain functions. You mark a function with `@Config`, `@Wrapper`, `@UseCase` or `@Gateway` in its JSDoc comment; Skeleto reads the TypeScript sources, works out which function needs which, calls each one once with its dependencies, puts every wrapper around every action, and hands you the results in a container.

## What it does, and what it leaves out

It does **binding**, and it knows one structure for the actions of an application, use cases and gateways:

- It scans every `.ts` file below one directory for marked, exported, top-level functions, except the files and folders on its [exclusion list](#files-the-scan-leaves-out).
- The **name** of a component is its return type, exactly as written (`StockTransfer`, `winston.Logger`); a config written `Promise<Database>` is [asynchronous](#asynchronous-configs) and is named `Database`. Its **dependencies** are the types of its parameters, in order. Nothing else is read, with one narrow exception for use cases and gateways (next rule): Skeleto opens no type definition otherwise, and never reads what a request or a response contains.
- Every mistake (a missing dependency, a cycle, a misspelled marker, two functions returning the same type, ...) is reported at startup, all in one error, before any of your files is imported.

It deliberately does **not** know about HTTP, routing, validation, OpenAPI, databases or logging. Anything of that sort belongs to your application, usually as a wrapper or as code that reads the container. Its only runtime dependency is `ts-morph`.

## The kinds

| Marker | What the function returns | May depend on |
| --- | --- | --- |
| `@Config` | anything: settings, a client, a logger; or a promise of it, which startup waits for | `@Config` |
| `@Wrapper` | a function that takes an action and returns the action to use instead | `@Config` |
| `@Gateway` | an async function `(ctx, input) => result` that reaches something outside the application | `@Config` |
| `@UseCase` | an async function `(ctx, input) => result` that carries out one business operation | `@Gateway` |

`@UseCase` and `@Gateway` are the two kinds of action: each is wrapped by every wrapper, and what is injected into another component is the wrapped one. Every action of an application is one of the two, so no action escapes these rules. A function carries exactly one of the four markers. Any other dependency, and any circular one, stops startup, so the structure is one straight line, controller -> use case -> gateway -> config: a use case depends on gateways only (never on a config or another use case), and a gateway depends on configs only (never on another gateway or a use case). A business parameter (a limit, a fee rate, a feature flag) reaches a use case through a gateway that reads it, or is a constant of the entity. Code shared by several gateways is a config (an HTTP client) or a plain function that is not a component, never another gateway. A gateway that needs the current time or a new id gets it in its input, which the use case asks for once, at its start. One gateway cannot call another: the sender of an outbox is a separate process, a controller that calls a use case. Configs are created first, then wrappers, then all gateways, then all use cases; each is created after what it depends on.

## Why functions, not classes

Skeleto began from one property of closures: a function that returns a function is an object with exactly one method. The outer function plays the constructor, taking the dependencies as parameters; the function it returns is the only method, and the dependencies it captured cannot be swapped from outside. There is no `this`, no class and no decorator. Each action is written in this shape and returns an alias of `ActionHandler<Request, Response>`: one component, one operation. The aim is the single responsibility principle, made the default shape of the code rather than a guideline.

What this buys:

- **Binding without reflection.** The dependencies are written as parameter types, so Skeleto only has to read the source text to know who needs what. Nothing runs at load time to discover it.
- **Narrow dependencies.** A component that depends on a gateway sees one function, not a class with ten methods. In a test, a fake gateway is a single function.
- **One shape everywhere.** Every use case and gateway has the same signature, `(ctx, input) => result`, so a reader, a wrapper and a tool can treat all of them alike.
- **Complexity that can be measured.** Because a use case is one function that only orchestrates (its dependencies are gateways, its rules live in the entity), its weight shows in its own body: branches, loops, gateway calls, domain calls, rejections and open notes. `skeleto-explorer` counts these into a complexity score per use case. A use case whose score keeps growing is carrying too much and is a candidate for refactoring. Without a fixed structure, the same logic would be spread over methods and classes, and there would be no single place to count.

What it costs: operations that a class would group together (`find`, `save`, `lock` on one repository) become separate gateways, and whatever they share moves up into a config. An application has many small files. That price is accepted on purpose: each file has one role, and the reviewer knows which.

One function does not guarantee one responsibility on its own. The layer rules do the guarding (a use case only orchestrates, a gateway only reaches outside, dependencies run in one straight line), and the closure shape makes a breach visible: in its parameter list, and in its score.

## Example

The example moves stock from one warehouse to another. The rules for an application built on Skeleto (how to divide it, how to use Skeleto's mechanism well, in which order to build it, and how to review it) are in [docs/README.md](docs/README.md), the only rule set. They are written in Indonesian. [REVIEW_CHECKLIST.md](REVIEW_CHECKLIST.md) lists every rule with its level and whether a machine, a reviewer or the owner checks it, together with a gap test to copy, and the example follows the rules. An AI session building an application starts from the skill in [skills/skeleto/SKILL.md](skills/skeleto/SKILL.md), which only points to these rules; `skills/skeleto/scripts/install.sh` installs Skeleto and `skeleto-explorer` into the application. Every component function is named `impl` followed by its component's name: the type it returns is the contract, and the function implements it.

The entity. Plain types and pure functions, with no marker: Skeleto reads these files like any other, finds no marked function, and makes no component of them. Every failure the business knows of is a `BusinessError`, whose `kind` says why the business refused the operation.

```ts
// src/entity/error.ts
/** Why the business refused an operation: one of four kinds. The caller decides what each kind means to its own users. */
export type BusinessErrorKind = "validation" | "not_found" | "conflict" | "tech_debt";

/** The typed values the words of a refusal need, such as `{ available: 3 }`. */
export type BusinessErrorFill = Readonly<Record<string, string | number | boolean | readonly string[]>>;

/** The one error the business throws: entities, use cases and gateways name its kind and nothing about who called them. */
export class BusinessError extends Error {
  readonly kind: BusinessErrorKind;
  /** The id of the gap a `tech_debt` refusal reached, so that the debt can be counted at run time; used with that kind only. */
  declare readonly gap?: string;
  /** The fixed name of this refusal, by which the caller picks its own words. */
  declare readonly code?: string;
  /** The input that was refused, when the refusal is about one input. */
  declare readonly field?: string;
  /** The values the caller needs to put into those words. */
  declare readonly fill?: BusinessErrorFill;

  constructor(kind: BusinessErrorKind, message: string, gap?: string, code?: string, field?: string, fill?: BusinessErrorFill) {
    super(message);
    this.name = "BusinessError";
    this.kind = kind;
    if (gap !== undefined) this.gap = gap;
    if (code !== undefined) this.code = code;
    if (field !== undefined) this.field = field;
    if (fill !== undefined) this.fill = fill;
  }
}
```

A new warehouse comes into being only through `newWarehouse`. An existing one changes only through functions such as `transfer`, which check what the change must not break and return new copies.

```ts
// src/entity/warehouse.ts
import { BusinessError } from "./error.js";

export type Warehouse = { readonly id: string; readonly units: number };

/** The only way to bring a new warehouse into being: it needs an id, and it starts empty. */
export function newWarehouse(id: string): Warehouse {
  if (id === "") throw new BusinessError("validation", "a warehouse needs an id");
  return { id, units: 0 };
}

/** A rule over two warehouses. It checks what the move must not break and returns changed copies of both, leaving the ones it was given as they were. */
export function transfer(from: Warehouse, to: Warehouse, units: number): [Warehouse, Warehouse] {
  if (from.id === to.id) throw new BusinessError("validation", `warehouse ${from.id} cannot send stock to itself`);
  if (!Number.isInteger(units) || units <= 0) throw new BusinessError("validation", `cannot move ${units} units`);
  if (from.units < units) throw new BusinessError("conflict", `warehouse ${from.id} holds ${from.units} units, not ${units}`);
  return [{ ...from, units: from.units - units }, { ...to, units: to.units + units }];
}
```

Configs. Each is called once, and its result is passed to whoever asks for its type. `implConnection` is asynchronous: it is declared `Promise<Connection>`, so its component is `Connection`, startup waits for it, and whoever needs it receives the finished connection, not a promise. The store is kept in memory and its records are written as plain data, standing for what a real store already holds.

Gateways do not receive the connection. They receive `Database`, a function of the context that hands them the transaction the context carries when there is one, and the plain connection when there is none. A gateway that reads inside a writing use case therefore reads inside that use case's transaction, and a query, which carries no `@Transaction`, reads without one.

```ts
// src/config.ts
import type { Context } from "skeleto";

/** A warehouse as the store keeps it: plain data, valid when it was written. */
export type WarehouseRecord = { id: string; units: number };

/** One transaction on the store: it sees its own writes, and nobody else sees them before `commit`. */
export type Transaction = {
  lock(id: string): Promise<void>;
  read(id: string): WarehouseRecord | undefined;
  write(record: WarehouseRecord): void;
  commit(): void;
  rollback(): void;
};

/** The open connection to the store. The transaction wrapper begins transactions on it; used directly, it reads, and writes at once, with no transaction. */
export type Connection = Transaction & { begin(): Transaction };

/** What gateways receive: the transaction in the context when there is one, otherwise the plain connection. */
export type Database = (ctx: Context) => Transaction;

export type Logger = (line: string) => void;

/** @Config */
export async function implConnection(): Promise<Connection> {
  // Stands in for something slow: a connection that has to be opened first.
  await new Promise((resolve) => setTimeout(resolve, 10));
  // What the store already holds, as plain records.
  const records = new Map<string, WarehouseRecord>([
    ["north", { id: "north", units: 10 }],
    ["south", { id: "south", units: 0 }],
  ]);
  // The last holder of each lock, as a promise that settles when its transaction ends.
  const locks = new Map<string, Promise<void>>();
  const open = (direct: boolean): Transaction => {
    const writes = new Map<string, WarehouseRecord>();
    const releases: (() => void)[] = [];
    const end = () => releases.splice(0).forEach((release) => release());
    return {
      // Not re-entrant: a transaction that locks a warehouse it already holds waits for itself, and never ends.
      async lock(id) {
        // A lock is held until the end of a transaction; direct access has none to end.
        if (direct) return;
        const previous = locks.get(id) ?? Promise.resolve();
        let release = () => {};
        const mine = new Promise<void>((resolve) => (release = resolve));
        // The next transaction to lock this warehouse waits for this one to end.
        locks.set(id, previous.then(() => mine));
        releases.push(release);
        await previous;
      },
      read: (id) => writes.get(id) ?? records.get(id),
      write: (record) => (direct ? records : writes).set(record.id, record),
      commit() {
        writes.forEach((record, id) => records.set(id, record));
        end();
      },
      rollback: end,
    };
  };
  return { ...open(true), begin: () => open(false) };
}

/** @Config */
export function implDatabase(connection: Connection): Database {
  return (ctx) => ctx.data.transaction ?? connection;
}

/** @Config */
export function implLogger(): Logger {
  return (line) => console.log(line);
}
```

The additional markers the application allows, kept in one place:

```ts
// src/markers.ts
/** The additional markers this application allows. Startup refuses any other, so a misspelt marker cannot pass unnoticed. */
export const MARKERS = ["Transaction", "Audit"];
```

Gateways. Their contracts are types of their own, apart from the code that fulfils them, so that a use case depends on what a gateway promises and not on the technology behind it.

```ts
// src/gateway/warehouse.ts
import type { ActionHandler } from "skeleto";
import type { Warehouse } from "../entity/warehouse.js";

/**
 * Fetches the warehouses with the given ids, in that order, and keeps every other transaction from changing them until this one commits or rolls back.
 * It takes the locks sorted by id, so that two transactions locking the same warehouses never wait on each other for ever.
 * An id the store does not hold is a `not_found` error.
 */
export type LockWarehouses = ActionHandler<string[], Warehouse[]>;

/**
 * Writes back, as part of the open transaction, warehouses that the store already holds.
 * It never creates one: a warehouse the store does not hold is a `not_found` error.
 */
export type SaveWarehouses = ActionHandler<Warehouse[], void>;

/** Tells whoever follows the stock that these warehouses changed, once the transaction has committed. */
export type NotifyWarehouses = ActionHandler<Warehouse[], void>;
```

The implementations, one file per technology. A gateway carries `@Gateway`. It maps stored data to the type and applies no business rule; in particular it never calls `newWarehouse`, since what it reads already exists.

`LockWarehouses` is what protects the transfer against a concurrent one: the second transfer of the same warehouses waits until the first has committed or rolled back, and then reads what the first left. In a real database it stands for reading the rows with a lock held until the end of the transaction (in SQL, `SELECT ... FOR UPDATE`), taken in the same order by every transaction.

```ts
// src/gateway/memory/warehouse.ts
import type { Database } from "../../config.js";
import { BusinessError } from "../../entity/error.js";
import type { LockWarehouses, SaveWarehouses } from "../warehouse.js";

/**
 * Locks and reads warehouses in the store
 *
 * @Gateway {"system": "Warehouse store", "kind": "write"}
 */
export function implLockWarehouses(database: Database): LockWarehouses {
  return async (ctx, ids) => {
    const transaction = database(ctx);
    // Each warehouse once, and always in the same order.
    for (const id of [...new Set(ids)].sort()) await transaction.lock(id);
    return ids.map((id) => {
      const record = transaction.read(id);
      if (!record) throw new BusinessError("not_found", `no warehouse ${id}`);
      // Stored data is mapped to the type and nothing more: it was checked when it was written.
      return { id: record.id, units: record.units };
    });
  };
}

/**
 * Writes warehouses to the store
 *
 * @Gateway {"system": "Warehouse store", "kind": "write"}
 */
export function implSaveWarehouses(database: Database): SaveWarehouses {
  return async (ctx, warehouses) => {
    const transaction = database(ctx);
    // Save writes back what the store holds and never creates: a new warehouse would go through an insert, which the store can refuse.
    const missing = warehouses.find((warehouse) => !transaction.read(warehouse.id));
    if (missing) throw new BusinessError("not_found", `no warehouse ${missing.id}`);
    for (const warehouse of warehouses) transaction.write({ id: warehouse.id, units: warehouse.units });
  };
}
```

```ts
// src/gateway/log/warehouse.ts
import type { Logger } from "../../config.js";
import type { NotifyWarehouses } from "../warehouse.js";

/**
 * Reports changed warehouses on the log
 *
 * @Gateway {"system": "Notification log", "kind": "effect"}
 */
export function implNotifyWarehouses(logger: Logger): NotifyWarehouses {
  return async (ctx, warehouses) => {
    const line = `stock changed: ${warehouses.map((warehouse) => `${warehouse.id} ${warehouse.units}`).join(", ")}`;
    // A change that may still be rolled back must not be announced: the line waits for the commit.
    ctx.data.afterCommit.push(() => logger(line));
  };
}
```

The use case. It has its own file, in the folder of its business area, its own input and output types, and asks for the gateways simply by naming their types. It locks both warehouses, calls the entity's rule, saves and reports what the rule returned, and answers with its own type rather than with the entities; the rule itself is not in it.

It carries the main marker `@UseCase` and two **additional markers**, `@Transaction` and `@Audit`. Skeleto gives the additional markers no meaning, it only records them, with their data, for wrappers and for your own code to read. The main marker tells a use case from a gateway: a wrapper reads it from `metadata.mainDecorator.name`.

```ts
// src/usecase/stock/stock.ts
/**
 * Stock
 *
 * Moving stock between warehouses is what this application is for.
 *
 * @Area {"class": "Core"}
 */
```

```ts
// src/usecase/stock/stock_transfer.ts
import type { ActionHandler } from "skeleto";
import * as Warehouse from "../../entity/warehouse.js";
import type { LockWarehouses, NotifyWarehouses, SaveWarehouses } from "../../gateway/warehouse.js";

export type StockTransferRequest = { from: string; to: string; units: number };
export type StockTransferResponse = { fromUnits: number; toUnits: number };
export type StockTransfer = ActionHandler<StockTransferRequest, StockTransferResponse>;

/**
 * Moves units of stock from one warehouse to another
 *
 * @UseCase {"actor": "Warehouse clerk"}
 * @Transaction
 * @Audit {"level": "info"}
 */
export function implStockTransfer(lockWarehouses: LockWarehouses, saveWarehouses: SaveWarehouses, notifyWarehouses: NotifyWarehouses): StockTransfer {
  return async (ctx, { from, to, units }) => {
    const [source, target] = await lockWarehouses(ctx, [from, to]);
    const moved = Warehouse.transfer(source, target, units);
    await saveWarehouses(ctx, moved);
    await notifyWarehouses(ctx, moved);
    return { fromUnits: moved[0].units, toUnits: moved[1].units };
  };
}
```

Wrappers. **Every** wrapper is offered **every** action, together with the action's metadata. A wrapper that returns the handler it was given leaves that action alone. The order in which wrappers are written is the layering, like the skin of an onion: the wrapper written **first** is the **innermost** layer, so the file reads from the core outward, and the wrapper written last is the outermost and runs first on a call. Wrappers in several files follow the order of the scan (files in sorted path order, functions as written). Keeping all wrappers in one `src/wrappers.ts` is an optional default that makes the order easy to read; Skeleto does not require it.

The transaction wrapper keeps the open transaction at `ctx.data.transaction`, and an action called inside it joins that transaction instead of opening a second one. Effects queued at `ctx.data.afterCommit` run only after a successful commit; when the transaction fails they are dropped.

```ts
// src/wrappers.ts
import type { FuncMetadata, WrapperHandler } from "skeleto";
import type { Connection, Logger } from "./config.js";

export type AuditWrapper = WrapperHandler;
export type TransactionWrapper = WrapperHandler;

function marked(metadata: FuncMetadata, marker: string): boolean {
  return metadata.additionalDecorators.some((decorator) => decorator.name === marker);
}

/** @Wrapper */
export function implTransactionWrapper(connection: Connection, logger: Logger): TransactionWrapper {
  return (handler, metadata) => {
    if (!marked(metadata, "Transaction")) return handler;
    return async (ctx, input) => {
      // Already inside a transaction: join it rather than open a second one.
      if (ctx.data.transaction) return handler(ctx, input);
      const transaction = connection.begin();
      const afterCommit: (() => void | Promise<void>)[] = [];
      ctx.data.transaction = transaction;
      ctx.data.afterCommit = afterCommit;
      logger("begin");
      let result;
      try {
        result = await handler(ctx, input);
        transaction.commit();
        logger("commit");
      } catch (error) {
        transaction.rollback();
        logger("rollback");
        throw error;
      } finally {
        delete ctx.data.transaction;
        delete ctx.data.afterCommit;
      }
      // Effects run only once the change is stored; on a rollback they are dropped with the rest of the context.
      for (const effect of afterCommit) {
        try {
          await effect();
        } catch (error) {
          logger(`effect failed: ${error}`);
        }
      }
      return result;
    };
  };
}

/** @Wrapper */
export function implAuditWrapper(logger: Logger): AuditWrapper {
  return (handler, metadata) => {
    // Only what is marked @Audit: the gateways a use case calls are details of it.
    if (!marked(metadata, "Audit")) return handler;
    return async (ctx, input) => {
      logger(`enter ${metadata.name}`);
      try {
        return await handler(ctx, input);
      } finally {
        logger(`leave ${metadata.name}`);
      }
    };
  };
}
```

Starting it and reading the container. `decorators` lists the additional markers you allow, so that a typo such as `@Transction` stops startup instead of silently doing nothing; leave it out and every additional marker is accepted. The second transfer fails, and the caller translates the kind of its error into an answer of its own.

```ts
// main.ts
import { Skeleto, newContext } from "skeleto";
import { BusinessError, type BusinessErrorKind } from "./src/entity/error.js";
import { MARKERS } from "./src/markers.js";
import type { StockTransfer } from "./src/usecase/stock/stock_transfer.js";

const skeleto = await Skeleto.start("src", { decorators: MARKERS });
const container = skeleto.getContainer();

const stockTransfer: StockTransfer = container.get("StockTransfer")!.getInstance();
console.log(await stockTransfer(newContext(), { from: "north", to: "south", units: 3 }));

// The caller translates the kind of a business error into what its own users understand.
const answers = { validation: "rejected", not_found: "unknown", conflict: "refused", tech_debt: "not available yet" } satisfies Record<BusinessErrorKind, string>;
try {
  await stockTransfer(newContext(), { from: "south", to: "north", units: 50 });
} catch (error) {
  if (!(error instanceof BusinessError)) throw error;
  console.log(`${answers[error.kind]}: ${error.message}`);
}

for (const [name, component] of container) {
  const { mainDecorator, dependencies, additionalDecorators } = component.getMetadata();
  console.log(`${name}: @${mainDecorator.name}`, JSON.stringify({ dependencies, additionalDecorators }));
}
```

```sh
npx tsx main.ts
```

```text
enter StockTransfer
begin
commit
stock changed: north 7, south 3
leave StockTransfer
{ fromUnits: 7, toUnits: 3 }
enter StockTransfer
begin
rollback
leave StockTransfer
refused: warehouse south holds 3 units, not 50
Connection: @Config {"dependencies":[],"additionalDecorators":[]}
Database: @Config {"dependencies":["Connection"],"additionalDecorators":[]}
Logger: @Config {"dependencies":[],"additionalDecorators":[]}
TransactionWrapper: @Wrapper {"dependencies":["Connection","Logger"],"additionalDecorators":[]}
AuditWrapper: @Wrapper {"dependencies":["Logger"],"additionalDecorators":[]}
NotifyWarehouses: @Gateway {"dependencies":["Logger"],"additionalDecorators":[]}
LockWarehouses: @Gateway {"dependencies":["Database"],"additionalDecorators":[]}
SaveWarehouses: @Gateway {"dependencies":["Database"],"additionalDecorators":[]}
StockTransfer: @UseCase {"dependencies":["LockWarehouses","SaveWarehouses","NotifyWarehouses"],"additionalDecorators":[{"name":"Transaction"},{"name":"Audit","data":{"level":"info"}}]}
```

The output shows the layering: `TransactionWrapper` is written first and is innermost, and `AuditWrapper`, written last, is outside it. `AuditWrapper` wraps only the use case marked `@Audit`, so the gateways do not appear in its log. The report of the changed stock comes after the commit, and the failed transfer rolls back without one. The entity's functions are not in the container.

## Rules worth knowing

- A component must be an exported top-level `function` declaration with a return type annotation, and every parameter needs a type annotation. Arrow functions and methods are not picked up. A marked function that is a default export is a mistake, not something skipped: only a named `export` counts, and startup says so.
- **Use cases and gateways return an alias of `ActionHandler<Request, Response>`, and nothing else.** The return type of a `@UseCase` or `@Gateway` function must be a named type alias declared as `ActionHandler` with exactly two type arguments, as `StockTransfer` and `LockWarehouses` are above. This is the one type declaration Skeleto opens, and only to check the top of that alias: what the Request and the Response are, their fields and any marker in them are never read. An alias imported from another file is followed through its relative import (`./x.js` for `x.ts`, or an `index.ts`). Anything else stops startup with a line such as `implSaveStock (stock.ts): is marked @UseCase and returns SaveStock, which is an alias of an object type, not of ActionHandler; it must be a type alias of ActionHandler<Request, Response>`. It names the function and the return type, and says what the declaration is: an alias of a function type, an object type or another alias, an interface, a class, `ActionHandler` written directly with no alias, a type written inline, an alias with other than two type arguments, or a type that cannot be found (not declared in its file, or imported from a package or from a file that is not there). A `@Config` and a `@Wrapper` may return any type.
- One component per type name. To offer two things of the same shape, give each its own type alias, as `AuditWrapper` and `TransactionWrapper` do above.
- A marker starts its line inside the JSDoc block. Text after it is its data: JSON when it starts with `{`, otherwise plain text. `@Config` and `@Wrapper` take no data. `@UseCase` and `@Gateway` take no data or one JSON object, kept in the component's metadata (`mainDecorator.data`); the core checks only that it is an object, and what its keys mean is left to tools such as the explorer, which also flags leftover keys of removed features like `readTypeArguments`. Any tag that starts with a lowercase letter (`@param`, `@returns`, `@example`, ...) is a standard JSDoc tag and is ignored.
- **Where markers go.** Write the description first, then the markers, one per line, with nothing after a marker but its data. Data runs on to the next marker, so a sentence written after a marker becomes that marker's data: after `@UseCase` that stops startup (it takes no data or one JSON object), and after an additional marker such as `@Audit` it silently becomes the data of that marker. For the same reason a line inside an `@example` body that starts with a main marker is read as a real marker and turns that function into a component; do not begin an example line with `@Config`, `@Wrapper`, `@UseCase` or `@Gateway`.
- Pass `decorators` to catch markers that are misspelt or misplaced. Without it, a function with no main marker is not looked at, so a wrapper marked `@Wraper` is skipped and every action runs without it. With it, these stop startup, each naming the function or constant, its file and the marker:
  - a top-level function whose JSDoc block has markers but no main marker (`@Wraper`, `@Gatway`, or only `@Transaction`);
  - a lowercase tag on any top-level function that equals a main marker or one of your markers when letter case is ignored (`@transaction`, `@usecase`, `@wrapper`);
  - a main marker on an exported top-level constant or on a function inside a namespace: only top-level function declarations can be components.
- `Skeleto.start(directory)` defaults to `"src"` and gives one instance per directory: a second call for the same directory returns the first instance, and its options are ignored. A failed start is not remembered.
- **In tests, one folder means one shared container.** Within one process, every `Skeleto.start` for the same folder returns the same container, with the same stores, schedulers and clocks that its configs hold, so tests that start the application influence each other even when each prepares its own data. The Node test runner gives each test file its own process, so this is about tests in one file. A test that starts the application therefore starts a fresh one through a small helper in its test file: make a temporary folder, put a symbolic link to the source folder in it, and start Skeleto on the link (`const folder = await mkdtemp(join(tmpdir(), "app-")); await symlink(resolve("src"), join(folder, "src"), "dir"); return Skeleto.start(join(folder, "src"), options);`). A different path is a new instance, so every component is created again. Application modules are still loaded once per process, so a variable at module level stays shared; keep state in what configs return. The notes on a failed start below still apply: each fresh start creates its configs again and does not close the earlier ones, so give a config that opens a connection a way to be closed. There is no need to run tests one at a time for this.
- **Retrying a failed start.** A failed start does not undo what it already did: configs created before the failure stay alive, and their connections stay open. The next `Skeleto.start` scans again and creates those configs again. A loop that retries `start` can therefore leak connections; give a config that opens something a way to be closed, or restart the process instead of retrying.
- **Type names are matched exactly as written.** `Map<string,number>` and `Map<string, number>` are two different names, so a dependency spelt one way does not find a component spelt the other way; it is reported as a missing dependency. Copy the spelling, or give the type an alias and use that.
- The container holds every component, configs and wrappers included, under its type name.

## Asynchronous configs

Some things are usable only after an asynchronous start: a database connection, a cache client, a secret kept elsewhere. Write such a config with the return type `Promise<X>`, as `implConnection` does above:

- Its component is `X`. Whoever needs it names the plain type `X` and receives the finished value; nobody gets a promise. The container lists it under `X` as well, with the finished value as its instance.
- Startup waits for it before it creates anything that depends on it. It is still called once only, however many components need it, and they all receive the same instance. Configs are waited for one after another, not side by side.
- A config that fails (its promise is rejected) stops startup, exactly as a config that throws does: the error names the component and its function and carries the original error as its `cause`. Nothing after it is created.
- **Startup sets no time limit.** It waits for as long as the config does, so a config that never finishes keeps `Skeleto.start` pending for ever. Give the config its own timeout, usually the connect timeout of the client it creates.
- Only a `@Config` may be asynchronous. A `@Wrapper`, `@UseCase` or `@Gateway` whose return type is `Promise<...>` is a mistake, reported at startup with the others. (An action's *handler* is asynchronous as always; the function that creates it is not.)
- The rule goes by what is written, like every other: only a return type spelled `Promise<...>` counts. A config declared with an alias of a promise, or `PromiseLike<X>`, keeps that name and its result is stored as it is.
- `X` and `Promise<X>` are the same name, so two configs returning them are two functions returning the same type.

## Files the scan leaves out

Without further word, the scan skips what `DEFAULT_EXCLUDE` lists:

| Entry | What it leaves out |
| --- | --- |
| `node_modules` | every folder of that name, with all it holds |
| `*.d.ts` | declaration files, whose functions have no body to call |
| `*.test.ts` | test files |
| `*.spec.ts` | test files |

The `exclude` option **replaces** that list; it is not added to it. Import `DEFAULT_EXCLUDE` from `skeleto` to keep the defaults and add your own, as in `Skeleto.start("src", { exclude: [...DEFAULT_EXCLUDE, "generated"] })`. Pass `exclude: []` to scan everything.

An entry takes one of two forms:

- **A name**, such as `generated` or `legacy.ts`: a folder or a file of exactly that name, at any depth. An excluded folder is not entered at all.
- **`*` and an ending**, such as `*.gen.ts`: every file whose name ends that way. It never matches a folder.

Names are compared exactly, upper and lower case included, and only below the directory you start: that directory itself is always scanned, even when its own path contains an excluded name, as in `Skeleto.start("node_modules/some-package/src")`.

Anything else is a mistake that stops startup like the others, naming the entry: a path (`generated/models`), a `*` that is not the first character (`foo*`, `*.test.*`, `**/x`), a lone `*`, and an empty string. Full glob syntax is not supported.

A directory in which every `.ts` file is excluded is reported like a directory without `.ts` files.

## Runtime

Skeleto imports your `.ts` files as they are; it does not compile them. The application therefore has to run under something that can load TypeScript, such as [`tsx`](https://tsx.is), in development and in production alike. Pointing Skeleto at compiled `.js` output does not work: it looks for `.ts` files only.

Node keeps a module that failed to load for as long as the process lives, so after fixing a file that threw while being imported, restart the process instead of calling `start` again.

## Claude Code plugin

Skeleto is also a [Claude Code](https://claude.com/claude-code) plugin that carries the skills and the agent for building applications on Skeleto. It lives in the `skeleto/` folder of the [mirza-marketplace](https://github.com/mirzaakhena/mirza-marketplace) repository. Install it from GitHub, without copying any file, with two commands in Claude Code: `/plugin marketplace add mirzaakhena/mirza-marketplace`, then `/plugin install skeleto@mirza-marketplace`. The plugin is the whole `skeleto/` folder, so the practice documents in `docs/`, this README and `REVIEW_CHECKLIST.md` come with it, and the skills reach them through relative links.

It adds the skills `skeleto:skeleto` (build and review an application), `skeleto:naive` (the same for an application whose `CLAUDE.md` says that its backend is written the naive way: the main flow only, in one self-contained text) and `skeleto:discovery` (the front stage, before any code), and the agent `skeleto:modeler` (infers entities and use cases from prototype code). `skeleto` is a working name; if the project is renamed, the plugin name and these full names change with it.

What outside users do not have yet:

- The skills use the `skeleto-explorer` commands (`check`, `build`, `affected`). That package is still private: it is not on npm, and it is installed only by `skills/skeleto/scripts/install.sh` run from a clone of the marketplace repository, which also installs Skeleto itself. The script works from the installed plugin folder too (it builds inside it), but then the build is lost when the plugin is updated.
- The practice documents in `docs/` and `REVIEW_CHECKLIST.md` are written in Indonesian; the skills, the agent and this README are in English.
