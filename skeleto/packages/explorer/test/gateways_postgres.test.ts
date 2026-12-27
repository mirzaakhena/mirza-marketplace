import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { test, type TestContext } from "node:test";
import { pathToFileURL } from "node:url";
import pg from "pg";
import { newContext, Skeleto, type ActionHandler, type Context } from "skeleto";
import { run } from "../src/command.js";
import { QUOTED } from "../src/gateways/name.js";
import { makeLibrary, makeProject, SHOP_OPTIONS, SHOP_USE_CASE, shopFiles, writeFiles } from "./gateways_app.js";

// Needs an empty Postgres 17 (the README says how to start one). Without the variable every test here is shown as skipped.
const DATABASE = process.env.TEST_DATABASE_URL;
const skip = DATABASE === undefined && "TEST_DATABASE_URL is not set";
// A zone whose offset had seconds in it before 1924, so an old date that goes through local time shows it.
process.env.TZ = "Asia/Jakarta";

type Any = Record<string, unknown> & { id: string };
type App = { pool: pg.Pool; url: string; src: string; gateway: (name: string) => ActionHandler; ctx: () => Context };

/** Generates the gateways of a project, applies its migrations to a schema of its own, and gives the gateways as plain functions on that schema. */
async function application(t: TestContext, made: ReturnType<typeof makeProject>, args: string[]): Promise<App> {
  t.after(made.remove);
  const outcome = run(["gateways", made.src, ...args]);
  assert.equal(outcome.code, 0, outcome.err);
  const schema = `t_${randomUUID().replaceAll("-", "")}`;
  const url = `${DATABASE}?options=-c%20search_path%3D${schema}`;
  const pool = new pg.Pool({ connectionString: url });
  t.after(async () => {
    await pool.query(`DROP SCHEMA ${schema} CASCADE`);
    await pool.end();
  });
  await pool.query(`CREATE SCHEMA ${schema}`);
  for (const file of readdirSync(join(made.src, "migration")).sort()) await pool.query(readFileSync(join(made.src, "migration", file), "utf8"));
  const functions: Record<string, (database: unknown) => ActionHandler> = {};
  for (const file of readdirSync(join(made.src, "gateway", "postgres"))) Object.assign(functions, await import(pathToFileURL(join(made.src, "gateway", "postgres", file)).href));
  const database = (ctx: Context): unknown => ctx.data.transaction ?? pool;
  return { pool, url, src: made.src, ctx: newContext, gateway: (name) => (functions[`impl${name}`] ?? assert.fail(`no ${name}`))(database) };
}

const shop = (t: TestContext): Promise<App> => application(t, makeProject({ ...shopFiles(), ...SHOP_USE_CASE }), SHOP_OPTIONS);

/** Insert, find, save something else over it, find, remove, find: each time the whole row must come back equal. */
async function roundTrip(app: App, entity: string, first: Any, second: Any): Promise<void> {
  const [find, insert, save, remove] = [`Find${entity}`, `Insert${entity}`, `Save${entity}`, `Remove${entity}`].map(app.gateway) as [ActionHandler, ActionHandler, ActionHandler, ActionHandler];
  const ctx = app.ctx();
  assert.equal(await find(ctx, first.id), undefined);
  await assert.rejects(save(ctx, first), { name: "BusinessError", kind: "not_found" });
  assert.equal(await find(ctx, first.id), undefined, "a save never creates");
  await insert(ctx, first);
  assert.deepEqual(await find(ctx, first.id), first);
  await assert.rejects(insert(ctx, { ...second, id: first.id }), { name: "BusinessError", kind: "conflict" });
  assert.deepEqual(await find(ctx, first.id), first, "a refused insert leaves the first one");
  await save(ctx, { ...second, id: first.id });
  assert.deepEqual(await find(ctx, first.id), { ...second, id: first.id });
  await save(ctx, first);
  assert.deepEqual(await find(ctx, first.id), first);
  for (const nothing of ["", undefined, null, "another"]) await remove(ctx, nothing);
  assert.deepEqual(await find(ctx, first.id), first, "removing nothing removes nothing");
  await remove(ctx, first.id);
  assert.equal(await find(ctx, first.id), undefined);
}

const AWKWARD = `O'Brien "x" \\ $1 ; -- 漢字 🙂 é\n\t{a,b}`;
const line = (price: number, parts?: unknown[]): unknown => ({ title: AWKWARD, price, ...(parts === undefined ? {} : { parts }) });
const FULL: Any = {
  id: "o1", total: Number.MAX_SAFE_INTEGER, buyerId: "u1", sellerId: "u2", approverId: "u3", status: "Open", lines: [line(-5_000_000_000, [line(0)]), line(7)], limit: -3_000_000_000, weight: 0.1 + 0.2,
  gift: false, channel: "Web", select: AWKWARD, placedAt: new Date("2040-02-29T23:59:59.999Z"), closedAt: new Date("1890-05-05T01:02:03.004Z"),
};
const BARE: Any = { id: "o2", total: Number.MIN_SAFE_INTEGER, buyerId: "u2", sellerId: "u1", status: "Closed", lines: [], select: "", placedAt: new Date(0) };
const USER: Any = { id: AWKWARD, name: AWKWARD, active: true, level: 2, address: { street: AWKWARD, postcode: "1", point: { latitude: -6.200000000000001, longitude: 1e-7 } }, tags: ["a,b", "{}", '"', ""], settings: { "a.b": "1", c: false, d: null } };

test("every entity of the shop goes in and comes back equal", { skip }, async (t) => {
  const app = await shop(t);
  await roundTrip(app, "Order", FULL, BARE);
  await roundTrip(app, "Order", BARE, FULL);
  await roundTrip(app, "User", USER, { id: "u", name: "", active: false, level: 3, tags: [], settings: {} });
  await roundTrip(app, "WalletMovement", { id: "m", userId: "u1", orderId: "o1", kind: "Payment", amount: -1 }, { id: "m", userId: "u1", kind: "TopUp", amount: 2 ** 40 });
  await roundTrip(app, "Category", { id: "c" }, { id: "c" });
});

test("every entity of the example goes in and comes back equal", { skip }, async (t) => {
  const app = await application(t, makeLibrary(), ["--unique", "Fine:loanId"]);
  const at = (day: number): Date => new Date(Date.UTC(2040, 0, day, 1, 2, 3, 4));
  await roundTrip(app, "Book", { id: "b", title: AWKWARD, categoryId: "c", branchId: "r" }, { id: "b", title: "", categoryId: "c2", branchId: "r2" });
  await roundTrip(app, "Branch", { id: "r", name: "n", address: "a" }, { id: "r", name: "m", address: "" });
  await roundTrip(app, "Category", { id: "c", name: "n" }, { id: "c", name: "m" });
  await roundTrip(app, "Member", { id: "m", name: "n", email: "e" }, { id: "m", name: "o", email: "f" });
  await roundTrip(app, "Loan", { id: "l", bookId: "b", memberId: "m", requestedAt: at(1) }, { id: "l", bookId: "b", memberId: "m", requestedAt: at(1), approvedAt: at(2), dueAt: at(16), returnedAt: at(3) });
  await roundTrip(app, "Fine", { id: "f", loanId: "l", memberId: "m", amount: 5000, issuedAt: at(1), paidAt: at(2) }, { id: "f", loanId: "l", memberId: "m", amount: 0, issuedAt: at(1), waivedAt: at(2) });
  await roundTrip(app, "Reservation", { id: "s", bookId: "b", memberId: "m", requestedAt: at(1), readyAt: at(2), closedAt: at(3), closedAs: "Fulfilled" }, { id: "s", bookId: "b", memberId: "m", requestedAt: at(1) });
});

test("a find by relation returns its own rows only, and nothing at all for an empty filter", { skip }, async (t) => {
  const app = await shop(t);
  const ctx = app.ctx();
  const insert = app.gateway("InsertOrder");
  for (const order of [{ ...BARE, id: "3", buyerId: "u1", sellerId: "u2" }, { ...BARE, id: "1", buyerId: "u1", sellerId: "u3", approverId: "u2" }, { ...BARE, id: "2", buyerId: "u2", sellerId: "u1" }]) await insert(ctx, order);
  const ids = async (name: string, filter: unknown): Promise<string[]> => (await app.gateway(name)(ctx, filter)).map((row: Any) => row.id);
  assert.deepEqual(await ids("FindOrdersByBuyer", "u1"), ["1", "3"]);
  assert.deepEqual(await ids("FindOrdersBySeller", "u1"), ["2"]);
  assert.deepEqual(await ids("FindOrdersByApprover", "u2"), ["1"]);
  // Two orders have no approver: an absent filter must not find them, and must not find everyone's.
  for (const name of ["FindOrdersByBuyer", "FindOrdersBySeller", "FindOrdersByApprover"]) for (const empty of ["", undefined, null, "%", "' OR '1'='1", [], ["u1"], {}]) assert.deepEqual(await ids(name, empty), [], `${name} ${JSON.stringify(empty)}`);
  for (const empty of ["", undefined, null]) assert.equal(await app.gateway("FindOrder")(ctx, empty), undefined);
  // The empty text cannot become the owner of a row either, which "" would then find.
  for (const field of ["id", "buyerId", "sellerId", "approverId"]) await assert.rejects(insert(ctx, { ...BARE, id: "9", [field]: "" }), /check constraint/, field);
});

test("a full list returns every row, whole and ordered by id, and an empty list when there are none", { skip }, async (t) => {
  const app = await shop(t);
  const ctx = app.ctx();
  for (const [entity, rows] of [["Order", [{ ...FULL, id: "2" }, { ...BARE, id: "3" }, { ...BARE, id: "1" }]], ["User", [USER]]] as const) {
    const findAll = app.gateway(`FindAll${entity}s`);
    assert.deepEqual(await findAll(ctx, undefined), []);
    for (const row of rows) await app.gateway(`Insert${entity}`)(ctx, row);
    assert.deepEqual(await findAll(ctx, undefined), [...rows].sort((a, b) => (a.id < b.id ? -1 : 1)));
  }
});

test("a number that is not whole, or that JavaScript does not hold exactly, is refused and never rounded; so is a date Postgres cannot read", { skip }, async (t) => {
  const app = await shop(t);
  const [ctx, insert, save, find] = [app.ctx(), app.gateway("InsertOrder"), app.gateway("SaveOrder"), app.gateway("FindOrder")];
  await insert(ctx, BARE);
  for (const wrong of [1.5, 0.1, -2.000001, 2 ** 53, 1e21, NaN, Infinity]) {
    for (const change of [{ total: wrong }, { limit: wrong }, { lines: [line(1, [line(wrong)])] }]) {
      await assert.rejects(insert(ctx, { ...BARE, id: "x", ...change }), Error, `${wrong}`);
      await assert.rejects(save(ctx, { ...BARE, ...change }), Error, `${wrong}`);
    }
  }
  for (const wrong of [NaN, Infinity]) await assert.rejects(app.gateway("InsertUser")(ctx, { ...USER, address: { street: "", point: { latitude: wrong, longitude: 0 } } }), /cannot be stored/);
  for (const wrong of [NaN, Date.UTC(10_000, 0, 1), Date.UTC(-1, 0, 1)]) await assert.rejects(insert(ctx, { ...BARE, id: "x", placedAt: new Date(wrong) }), Error, `${wrong}`);
  assert.deepEqual(await find(ctx, BARE.id), BARE);
  assert.equal(await find(ctx, "x"), undefined);
  // A sum made in SQL cannot pass what a number holds either.
  await assert.rejects(app.pool.query('UPDATE "order" SET total = 9007199254740993'), /check constraint/);
});

test("two transactions at once insert a movement of the same order: exactly one stays; movements of no order do not clash", { skip }, async (t) => {
  const app = await shop(t);
  const insert = app.gateway("InsertWalletMovement");
  const movement = (id: string): Any => ({ id, userId: "u1", kind: "Payment", amount: -5, orderId: "o1" });
  const begin = async (): Promise<{ client: pg.Client; ctx: Context }> => {
    const client = new pg.Client({ connectionString: app.url });
    await client.connect();
    await client.query("BEGIN");
    return { client, ctx: { ...app.ctx(), data: { transaction: client } } };
  };
  for (const [end, kept] of [["ROLLBACK", "b"], ["COMMIT", "a"]] as const) {
    await app.pool.query("DELETE FROM wallet_movement");
    const [a, b] = [await begin(), await begin()];
    try {
      await insert(a.ctx, movement("a"));
      let settled = false;
      const second = insert(b.ctx, movement("b")).then(() => undefined, (error: unknown) => error).finally(() => (settled = true));
      await new Promise((resolve) => setTimeout(resolve, 200));
      assert.equal(settled, false, "the second waits for the first to end");
      await a.client.query(end);
      const error = await second;
      if (end === "COMMIT") assert.equal((error as { kind?: string } | undefined)?.kind, "conflict");
      else assert.equal(error, undefined);
      await b.client.query(error === undefined ? "COMMIT" : "ROLLBACK");
    } finally {
      await a.client.end();
      await b.client.end();
    }
    assert.deepEqual((await app.pool.query("SELECT id FROM wallet_movement")).rows, [{ id: kept }]);
  }
  await insert(app.ctx(), { ...movement("c"), kind: "TopUp" }); // another kind of the same source is another movement
  // The key is about the order: two movements that come from something else are two movements.
  for (const id of ["d", "e"]) await insert(app.ctx(), { id, userId: "u1", kind: "Payment", amount: -5 });
  assert.equal((await app.pool.query("SELECT id FROM wallet_movement")).rowCount, 4);
});

test("the application starts under Skeleto, and a use case that fails leaves nothing", { skip }, async (t) => {
  const app = await shop(t);
  process.env.APP_DATABASE_URL = app.url;
  const container = (await Skeleto.start(app.src, { decorators: ["Transaction"] })).getContainer();
  t.after(() => (container.get("Pool")?.getInstance() as pg.Pool).end());
  const placeOrder = container.get("PlaceOrder")?.getInstance() as ActionHandler;
  const count = async (): Promise<unknown> => (await app.pool.query('SELECT (SELECT count(*)::int FROM "order") AS orders, (SELECT count(*)::int FROM wallet_movement) AS movements')).rows[0];
  await assert.rejects(placeOrder(newContext(), { id: "o1", total: 5, fail: true }), /the use case failed/);
  assert.deepEqual(await count(), { orders: 0, movements: 0 });
  assert.deepEqual(await placeOrder(newContext(), { id: "o1", total: 5, fail: false }), { id: "o1", total: 5 });
  assert.deepEqual(await count(), { orders: 1, movements: 1 });
  await assert.rejects(placeOrder(newContext(), { id: "o1", total: 5, fail: false }), { kind: "conflict" });
  assert.deepEqual(await count(), { orders: 1, movements: 1 });
});

test("the words put in quotes are the ones this Postgres needs quotes for", { skip }, async (t) => {
  const client = new pg.Client({ connectionString: DATABASE });
  await client.connect();
  t.after(() => client.end());
  const { rows } = await client.query<{ word: string; catcode: string }>("SELECT word, catcode FROM pg_get_keywords()");
  for (const { word } of rows.filter((row) => ["R", "T"].includes(row.catcode))) assert.ok(QUOTED.has(word), word);
  for (const { word } of rows.filter((row) => !QUOTED.has(row.word))) {
    await client.query("BEGIN");
    await client.query(`CREATE TABLE ${word} (id text, ${word} text NOT NULL CHECK (${word} <> ''), UNIQUE (${word}, id)); CREATE INDEX ON ${word} (${word}); INSERT INTO ${word} (id, ${word}) VALUES ('1', 'a')`);
    assert.equal((await client.query(`UPDATE ${word} SET ${word} = $2 WHERE id = $1 RETURNING id`, ["1", "b"])).rows.length, 1);
    assert.equal((await client.query(`SELECT * FROM ${word} WHERE ${word} = $1 ORDER BY id`, ["b"])).rows.length, 1);
    await client.query("ROLLBACK");
  }
});

test("a save that takes the unique key of another row is a conflict, and the transaction goes on", { skip }, async (t) => {
  const app = await shop(t);
  const [insert, save, find] = ["InsertWalletMovement", "SaveWalletMovement", "FindWalletMovement"].map(app.gateway) as [ActionHandler, ActionHandler, ActionHandler];
  const movement = (id: string, orderId?: string): Any => ({ id, userId: "u1", kind: "Payment", amount: 1, ...(orderId === undefined ? {} : { orderId }) });
  const client = new pg.Client({ connectionString: app.url });
  await client.connect();
  try {
    const ctx: Context = { ...app.ctx(), data: { transaction: client } };
    await client.query("BEGIN");
    for (const row of [movement("a", "o1"), movement("b", "o2"), movement("c"), movement("d")]) await insert(ctx, row);
    await assert.rejects(save(ctx, movement("b", "o1")), { name: "BusinessError", kind: "conflict", code: "wallet_movement_already_exists" });
    await assert.rejects(save(ctx, movement("none", "o1")), { name: "BusinessError", kind: "not_found" });
    await save(ctx, { ...movement("a", "o1"), amount: 2 }); // its own key is not another one's
    await save(ctx, { ...movement("c"), amount: 3 }); // an absent source is nobody's key
    await client.query("COMMIT");
    assert.deepEqual([await find(app.ctx(), "a"), await find(app.ctx(), "b"), await find(app.ctx(), "c")], [{ ...movement("a", "o1"), amount: 2 }, movement("b", "o2"), { ...movement("c"), amount: 3 }]);
  } finally {
    await client.end();
  }
});

test("two transactions at once save the same unique key: exactly one keeps it, the later gets the error of Postgres", { skip }, async (t) => {
  const app = await shop(t);
  const [insert, save, find] = ["InsertWalletMovement", "SaveWalletMovement", "FindWalletMovement"].map(app.gateway) as [ActionHandler, ActionHandler, ActionHandler];
  const movement = (id: string, orderId: string): Any => ({ id, userId: "u1", kind: "Payment", amount: 1, orderId });
  for (const id of ["a", "b"]) await insert(app.ctx(), movement(id, id));
  const clients = [new pg.Client({ connectionString: app.url }), new pg.Client({ connectionString: app.url })] as const;
  try {
    for (const client of clients) {
      await client.connect();
      await client.query("BEGIN");
    }
    const [first, second] = clients.map((client): Context => ({ ...app.ctx(), data: { transaction: client } })) as [Context, Context];
    await save(first, movement("a", "o1"));
    const later = save(second, movement("b", "o1")).then(() => undefined, (error: unknown) => error);
    await new Promise((resolve) => setTimeout(resolve, 200));
    await clients[0].query("COMMIT");
    assert.equal(((await later) as { code?: string } | undefined)?.code, "23505");
    await clients[1].query("ROLLBACK");
    assert.deepEqual([await find(app.ctx(), "a"), await find(app.ctx(), "b")], [movement("a", "o1"), movement("b", "b")]);
  } finally {
    for (const client of clients) await client.end();
  }
});
