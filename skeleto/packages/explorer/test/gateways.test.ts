import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, readlinkSync, symlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { run } from "../src/command.js";
import { badName, plural, relation, snake, sql } from "../src/gateways/name.js";
import { makeLibrary, makeProject, SHOP_OPTIONS, SHOP_USE_CASE, shopFiles, typeErrors, writeFiles } from "./gateways_app.js";

const entity = (name: string, fields: string, more = ""): string => `/**\n * ${name}\n *\n * @Entity\n */\nexport type ${name} = {\n${fields}\n};\n${more}`;
const REF = '/** @Ref {"entity": "User"} */';

/** Every file under a folder with its text, to show that a refused run changed nothing. */
function contents(folder: string): Record<string, string> {
  const paths = readdirSync(folder, { recursive: true, withFileTypes: true }).filter((entry) => entry.isFile()).map((entry) => join(entry.parentPath, entry.name));
  return Object.fromEntries(paths.sort().map((path) => [path, readFileSync(path, "utf8")]));
}

/** Runs the command on `files` and expects it to refuse with every one of `messages`, having written nothing. */
function refuses(files: Record<string, string>, args: string[], ...messages: (string | RegExp)[]): void {
  const { src, remove } = makeProject(files);
  try {
    const before = contents(src);
    const outcome = run(["gateways", src, ...args]);
    assert.equal(outcome.code, 1, outcome.out);
    assert.equal(outcome.out, "");
    for (const message of ["nothing was written", ...messages]) typeof message === "string" ? assert.ok(outcome.err.includes(message), `${message}\n--- in ---\n${outcome.err}`) : assert.match(outcome.err, message);
    assert.deepEqual(contents(src), before);
  } finally {
    remove();
  }
}

/** The text of the generated files of one entity `User`, by kind. */
function generated(files: Record<string, string>, table: string, args: string[] = []): { out: string; sql: string; contract: string; postgres: string } {
  const { src, remove } = makeProject(files);
  try {
    const outcome = run(["gateways", src, ...args]);
    assert.equal(outcome.code, 0, outcome.err);
    const migration = readdirSync(join(src, "migration")).find((name) => new RegExp(`^\\d{12}_${table}\\.sql$`).test(name)) ?? "";
    const read = (path: string): string => readFileSync(join(src, path), "utf8");
    return { out: outcome.out, sql: read(`migration/${migration}`), contract: read(`gateway/${table}.ts`), postgres: read(`gateway/postgres/${table}.ts`) };
  } finally {
    remove();
  }
}

test("names: snake case, plurals, relations, and quotes only for the words SQL reserves", () => {
  assert.deepEqual(["Loan", "FineMovement", "dueAt", "SMSMessage", "memberID", "address1"].map(snake), ["loan", "fine_movement", "due_at", "sms_message", "member_id", "address1"]);
  assert.deepEqual(["Loan", "Category", "Day", "Box", "Class", "Branch", "Dish"].map(plural), ["Loans", "Categories", "Days", "Boxes", "Classes", "Branches", "Dishes"]);
  assert.deepEqual(["memberId", "fromAccountId", "memberID", "owner", "id"].map(relation), ["Member", "FromAccount", "Member", "Owner", "Id"]);
  assert.deepEqual(["order", "user", "loan"].map(sql), ['"order"', '"user"', "loan"]);
  assert.match(badName("a".repeat(64), "table") ?? "", /63/);
  assert.match(badName("ctid", "column") ?? "", /for itself/);
  assert.match(badName("größe", "column") ?? "", /plain column name/);
});

for (const [name, make, args, useCase] of [
  ["a made-up shop", () => makeProject(shopFiles()), SHOP_OPTIONS, SHOP_USE_CASE],
  ["the entities of the example", makeLibrary, ["--unique", "Fine:loanId"], {}],
] as const) {
  test(`what is generated for ${name} passes tsc, and check with no error and no new warning`, () => {
    const { project, src, remove } = make();
    try {
      const before = run(["check", src]);
      const outcome = run(["gateways", src, ...args]);
      assert.equal(outcome.code, 0, outcome.err);
      assert.deepEqual(run(["check", src]), before);
      writeFiles(project, useCase);
      if (Object.keys(useCase).length > 0) assert.equal(run(["check", src]).out, "0 error(s), 0 warning(s)\n");
      assert.equal(typeErrors(project), "");
      for (const file of readdirSync(join(src, "migration"))) assert.doesNotMatch(readFileSync(join(src, "migration", file), "utf8"), /\b(BEGIN|COMMIT)\b/i);
    } finally {
      remove();
    }
  });
}

test("less usual types that still have one certain column are read through the type checker", () => {
  const more = `type Brand<T> = T & { readonly brand: "x" };\nexport enum Size { Small = 1, Large = 2 }\nexport enum Colour { Red = "red" }\ninterface Point { x: number }\ntype Node = { value: string; next?: Node };\n`;
  const fields = ["id: Brand<string>", "cents: Brand<number>", "maybe?: Brand<number>", "size: Size", "colour?: Colour", "point: Point", "node: Node", "part: Pick<Point, 'x'> & { y: string }", "either: Point | { z: boolean }", "pair: [string, number | null]", "code: `A-${string}`", "yes: true", "class: string", "extra?: string | undefined"];
  const files = { ...shopFiles(), "src/entity/class.ts": entity("Class", fields.map((field) => `  ${field};`).join("\n"), more), "src/entity/sms.ts": entity("SMSMessage", "  id: string;") };
  const { project, src, remove } = makeProject(files);
  try {
    const outcome = run(["gateways", src]);
    assert.equal(outcome.code, 0, outcome.err);
    assert.equal(typeErrors(project), "");
    const table = readFileSync(join(src, "migration", readdirSync(join(src, "migration")).find((name) => name.endsWith("_class.sql")) ?? ""), "utf8");
    const types = [...table.matchAll(/^ {2}(\w+) (text|bigint|jsonb|boolean)/gm)].map((match) => `${match[1]} ${match[2]}`);
    assert.deepEqual(types, ["id text", "cents bigint", "maybe bigint", "size bigint", "colour text", "point jsonb", "node jsonb", "part jsonb", "either jsonb", "pair jsonb", "code text", "yes boolean", "class text", "extra text"]);
  } finally {
    remove();
  }
});

test("the summary names what was assumed and left out", () => {
  const { out } = generated(shopFiles(), "order", SHOP_OPTIONS);
  assert.match(out, /Taken as whole numbers[^\n]*\n {2}Order\.total\n {2}Order\.lines\[\]\.price\n/);
  assert.match(out, /May be fractions:\n {2}Order\.weight\n {2}User\.address\.point\.latitude\n {2}User\.address\.point\.longitude\n/);
  assert.match(out, /WalletMovement: orderId, kind \(does not guard a row without orderId/);
  assert.match(out, /Full lists[^\n]*secrets[^\n]*\n {2}Order: FindAllOrders\n {2}User: FindAllUsers\n {2}WalletMovement: FindAllWalletMovements\n\n/);
  assert.match(out, /FindAllCategories: --no-full-list/);
  assert.match(out, /Address: it has no `id`/);
  assert.doesNotMatch(out, /Still to write/);
  const bare = generated({ "src/entity/user.ts": entity("User", "  id: string;") }, "user");
  assert.match(bare.out, /No unique key was given/);
  assert.match(bare.out, /config\.ts: export type Database/);
  assert.match(bare.out, /entity\/error\.ts: export class BusinessError/);
});

test("every gateway that finds many takes one required id, except the one named after finding all", () => {
  const { contract, postgres } = generated(shopFiles(), "order", SHOP_OPTIONS);
  assert.deepEqual([...contract.matchAll(/type (Find\w+) = ActionHandler<(.*?), /g)].map((match) => [match[1], match[2]]), [["FindOrder", "string"], ["FindOrdersByBuyer", "string"], ["FindOrdersBySeller", "string"], ["FindOrdersByApprover", "string"], ["FindAllOrders", "void"]]);
  const selects = [...postgres.matchAll(/SELECT[^`"]*(?:"[^"`]*"[^"`]*)*/g)].map((match) => match[0]);
  assert.equal(selects.length, 5);
  assert.deepEqual(selects.filter((select) => !/WHERE \w+ = \$1/.test(select)), ['SELECT * FROM "order" ORDER BY id']);
  assert.match(contract, /Finds all orders, ordered by id: everybody's data\. For an administrator or a scheduled job[^\n]*\nexport type FindAllOrders/);
});

test("an id and a @Ref cannot be stored empty, so an empty filter never has a row to find", () => {
  const { sql: table } = generated(shopFiles(), "order", SHOP_OPTIONS);
  for (const column of ["id", "buyer_id", "seller_id", "approver_id"]) assert.ok(table.includes(`CHECK (${column} <> '')`), column);
  assert.match(table, /approver_id text CHECK/);
});

test("a field whose type has no certain column stops the command, with the entity and the field named, all at once", () => {
  const types = ["Map<string, string>", "unknown", "any", "bigint", "Missing", "string | number", "Date | null", "string | undefined", "() => void", "{ at: Date }", "{ at: Date }[]", "Set<string>[]", "(string | undefined)[]", "{}", "Uint8Array"];
  const fields = types.map((type, at) => `  f${at}: ${type};`).join("\n");
  refuses({ "src/entity/user.ts": entity("User", `  id: string;\n${fields}`) }, [], ...types.map((_, at) => `User (entity/user.ts): f${at}: `), "f6?", "f9.at is a Date inside", "f10[].at is a Date inside");
});

test("an entity that cannot be read whole stops the command instead of losing fields", () => {
  refuses({ "src/entity/user.ts": '/** @Entity */\nexport type User = { id: string } | { id: string; more: string };\n/** @Entity */\nexport interface Shop { id: string }\n/** @Entity */\nexport type Box<T> = { id: string; item: T };\n' }, [], "User (entity/user.ts): it is not written as one object type", "Shop (entity/user.ts): an entity is a type alias", "Box (entity/user.ts)");
  refuses({ "src/entity/user.ts": entity("User", "  id: number;") + entity("Shop", "  id?: string;") }, [], "User (entity/user.ts): id: the id must be text", "Shop (entity/user.ts): id: the id must be text");
  refuses({ "src/entity/user.ts": entity("User", '  id: string;\n  dueAt: Date;\n  due_at: Date;\n  xmax: string;\n  "a-b": string;') + entity("Date", "  id: string;") }, [], 'due_at: its column "due_at" is already the column of dueAt', "xmax", '"a-b"', "Date (entity/user.ts): the generated files use this name");
});

test("an entity with a table of its own is not copied into another one, unless it is left out", () => {
  const files = { "src/entity/user.ts": entity("User", "  id: string;\n  shops: Shop[];") + entity("Shop", "  id: string;") };
  refuses(files, [], "shops[] holds Shop, which has a table of its own");
  assert.match(generated(files, "user", ["--skip", "Shop"]).sql, /shops jsonb NOT NULL/);
});

test("a @Ref that holds several ids is stored, and reported as having no gateway", () => {
  const { out, contract } = generated({ "src/entity/user.ts": entity("User", `  id: string;\n  ${REF}\n  friendIds: string[];`) }, "user");
  assert.match(out, /FindUsersByFriendIds: User\.friendIds holds several ids/);
  assert.doesNotMatch(contract, /Friend/);
});

test("names given to an option must exist", () => {
  const files = { "src/entity/user.ts": entity("User", "  id: string;\n  tags: string[];\n  age: number;") + "/** @Entity */\nexport type Part = { size: number };\n" };
  refuses(files, ["--skip", "Usr"], "--skip Usr: there is no such @Entity");
  refuses(files, ["--only", "Part"], "--only Part: it has no `id`");
  refuses(files, ["--fractional", "User.tags,User.agee,age"], "--fractional User.tags:", "--fractional User.agee:", "--fractional age:");
  refuses(files, ["--unique", "User:tags", "--unique", "User", "--unique", "Usr:age", "--unique", "User:age,age"], '--unique User:tags: User has no plain field "tags"', "--unique User: ", '--unique Usr:age: no entity "Usr"', "a field is named twice");
  refuses({ "src/entity/part.ts": "/** @Entity */\nexport type Part = { size: number };\n" }, [], "no @Entity with an `id`");
});

test("wrong usage exits 2", () => {
  for (const args of [[], ["a", "b"], ["a", "--bogus"], ["a", "--only", "A", "--skip", "B"], ["a", "--unique"]]) assert.equal(run(["gateways", ...args]).code, 2, args.join(" "));
  assert.match(run([]).err, /gateways <dir>/);
});

test("an entity named in --no-full-list gets no full list, and the name must exist", () => {
  const files = { "src/entity/user.ts": entity("User", "  id: string;") + entity("Session", "  id: string;") + "/** @Entity */\nexport type Part = { size: number };\n" };
  const { contract, postgres } = generated(files, "session", ["--no-full-list", "Session"]);
  assert.doesNotMatch(contract + postgres, /FindAll|everybody/);
  assert.match(generated(files, "user", ["--no-full-list", "Session"]).contract, /FindAllUsers/);
  refuses(files, ["--no-full-list", "Sesion,Part"], "--no-full-list Sesion: no entity of that name is being generated", "--no-full-list Part:");
  refuses({ ...files, "src/gateway/admin.ts": "export type FindAllUsers = 1;\n" }, [], "User: the contract FindAllUsers (gateway/admin.ts:1)");
  generated({ ...files, "src/gateway/admin.ts": "export type FindAllUsers = 1;\n" }, "user", ["--no-full-list", "User"]);
});

test("a second run on the same application is refused, name by name, and changes nothing", () => {
  const { src, remove } = makeProject(shopFiles());
  try {
    assert.equal(run(["gateways", src, ...SHOP_OPTIONS]).code, 0);
    const before = contents(src);
    const again = run(["gateways", src, ...SHOP_OPTIONS]);
    assert.equal(again.code, 1);
    for (const text of ["Order: the table order (migration/", "Order: the contract FindOrdersByBuyer (gateway/order.ts:", "Order: the function implFindOrder (gateway/postgres/order.ts:", "Category: the file gateway/category.ts"]) assert.ok(again.err.includes(text), text);
    assert.deepEqual(contents(src), before);
  } finally {
    remove();
  }
});

test("a contract, a component or a function that exists under any file name is a clash, and the free entities are offered", () => {
  const files = { "src/entity/user.ts": entity("User", "  id: string;") + entity("Shop", "  id: string;") };
  refuses({ ...files, "src/gateway/people.ts": "export type FindUser = ActionHandler<string, string>;\n" }, [], "User: the contract FindUser (gateway/people.ts:1)", "--only Shop");
  refuses({ ...files, "src/other/x.ts": 'import type { SaveUser } from "elsewhere";\n/**\n * T\n *\n * @Gateway {"kind": "write"}\n */\nexport function implOther(): SaveUser {\n  return async () => {};\n}\n' }, [], "User: the contract SaveUser (other/x.ts:7)");
  refuses({ ...files, "src/deep/er/y.ts": "export const implRemoveUser = 1;\n" }, [], "User: the function implRemoveUser (deep/er/y.ts:1)");
  refuses({ ...files, "src/gateway/postgres/user.ts": "// mine\n" }, [], "User: the file gateway/postgres/user.ts");
  assert.match(generated({ ...files, "src/gateway/people.ts": "export type FindUser = ActionHandler<string, string>;\n" }, "shop", ["--only", "Shop"]).out, /User: not in --only/);
});

test("a table in the migrations is a clash however it is written, and one only spoken of is not", () => {
  const files = { "src/entity/user.ts": entity("User", "  id: string;") + entity("LoanItem", "  id: string;") };
  for (const statement of ["CREATE TABLE loan_item (id text);", "create table if not exists public.Loan_Item(id text);", 'CREATE UNLOGGED TABLE\n  "loan_item" (id text);', "ALTER TABLE old RENAME TO loan_item;", "CREATE MATERIALIZED VIEW loan_item AS SELECT 1;"]) {
    refuses({ ...files, "src/migration/200001010000_first.sql": statement }, [], "LoanItem: the table loan_item (migration/200001010000_first.sql)");
  }
  generated({ ...files, "src/migration/200001010000_first.sql": '-- CREATE TABLE loan_item\n/* CREATE TABLE loan_item */ CREATE TABLE loan_items (loan_item text); CREATE TABLE "Loan_item" (id text);' }, "loan_item");
});

test("two entities or two fields that would make the same name are a clash", () => {
  refuses({ "src/entity/a.ts": entity("LoanItem", "  id: string;"), "src/entity/b.ts": entity("Loan_Item", "  id: string;") }, [], "the table loan_item, which this run would make twice");
  refuses({ "src/entity/user.ts": entity("User", `  id: string;\n  ${REF}\n  bossId: string;\n  ${REF}\n  boss: string;`) }, [], "the contract FindUsersByBoss, which this run would make twice");
});

test("when one file cannot be written, the ones already written are taken away", () => {
  const { src, remove } = makeProject({ "src/entity/user.ts": entity("User", "  id: string;") });
  try {
    writeFiles(src, { "gateway/mine.ts": "// mine\n" });
    writeFileSync(join(src, "gateway", "postgres"), "a file where the folder should be");
    const before = contents(src);
    const outcome = run(["gateways", src]);
    assert.equal(outcome.code, 1);
    assert.match(outcome.err, /nothing was written: E/);
    assert.deepEqual(contents(src), before);
    assert.equal(existsSync(join(src, "migration")), false);
  } finally {
    remove();
  }
});

test("a file cut off halfway is taken away too, and what was there before stays", () => {
  const { src, remove } = makeProject({ "src/entity/big.ts": entity("Big", ["id", ...Array.from({ length: 150 }, (_, at) => `field${at}`)].map((name) => `  ${name}: string;`).join("\n")) });
  try {
    mkdirSync(join(src, "gateway", "postgres"), { recursive: true });
    writeFiles(src, { "gateway/postgres/mine.ts": "// mine\n" });
    const before = contents(src);
    const env: NodeJS.ProcessEnv = { ...process.env, TSX_DISABLE_CACHE: "1" };
    delete env.NODE_TEST_CONTEXT;
    // 12 blocks of 512 bytes: the migration and the contracts fit, the implementation does not.
    const child = spawnSync("sh", ["-c", 'ulimit -f 12 && exec "$@"', "sh", process.execPath, "--import", "tsx", join(import.meta.dirname, "..", "src", "cli.ts"), "gateways", src], { encoding: "utf8", env, cwd: join(import.meta.dirname, "..") });
    assert.equal(child.status, 1, child.stdout);
    assert.match(child.stderr, /nothing was written: EFBIG/);
    assert.deepEqual(contents(src), before);
    assert.equal(existsSync(join(src, "migration")), false);
    assert.equal(run(["gateways", src]).code, 0, "a second run is not in the way of the first");
  } finally {
    remove();
  }
});

test("a file someone else puts there while the command writes is left alone", () => {
  // A link to nowhere is not seen by the look beforehand, and refuses the write: as a file that appears in between would.
  const { src, remove } = makeProject({ "src/entity/user.ts": entity("User", "  id: string;") });
  try {
    mkdirSync(join(src, "gateway", "postgres"), { recursive: true });
    symlinkSync("nowhere", join(src, "gateway", "postgres", "user.ts"));
    const outcome = run(["gateways", src]);
    assert.match(outcome.err, /nothing was written: EEXIST/);
    assert.equal(readlinkSync(join(src, "gateway", "postgres", "user.ts")), "nowhere");
    assert.deepEqual([existsSync(join(src, "migration")), existsSync(join(src, "gateway", "user.ts"))], [false, false]);
  } finally {
    remove();
  }
});

test("a @Ref that belongs to no field stops the command, with its text and line", () => {
  const files = { "src/entity/user.ts": `/** @Entity */\nexport type User = {\n  readonly id: string; ${REF} readonly aId: string;\n  ${REF}\n  readonly bId: string;\n  cId: string; // @Ref {"entity": "C"}\n  part: {\n    /**\n     * D\n     * @Ref {"entity": "D"}\n     */\n    dId: string;\n  };\n};\n` };
  refuses(files, [], 'the @Ref {"entity": "User"} on line 3 belongs to no field', 'the @Ref {"entity": "C"} on line 6', 'the @Ref {"entity": "D"} on line 10');
  const { src, remove } = makeProject(files);
  try {
    assert.doesNotMatch(run(["gateways", src]).err, /on line 4/);
  } finally {
    remove();
  }
  generated({ "src/entity/user.ts": entity("User", `  id: string;\n  /** Not a @Ref {"entity": "User"} */\n  a: string;\n  ${REF}\n  bId: string;`) }, "user");
});

test("a type that is unknown because of an import names that import, wherever it is", () => {
  const files = {
    "src/entity/user.ts": `import type { Address } from "@/entity/address";\nimport type { Shop } from "./shop.js";\nimport type { Gone } from "./shop.js";\n${entity("User", "  id: string;\n  home: Address;\n  homes: Address[];\n  shop: Shop;\n  gone: Gone;\n  far: import('far').Far;\n  typo: Adress;")}`,
    "src/entity/shop.ts": 'import type * as Lib from "lib";\nexport type Shop = { size: { unit: Unit } };\ntype Unit = Lib.Unit;\n',
  };
  const at = (name: string, from: string, where: string): string => `, because the import of ${name} from ${from} (${where}) cannot be read`;
  refuses(files, [], `home: no column type is known for \`Address\`${at("Address", '"@/entity/address"', "user.ts:1")}`, `at homes[]${at("Address", '"@/entity/address"', "user.ts:1")}`, `at shop.size.unit${at("Lib.Unit", '"lib"', "shop.ts:1")}`, `gone: no column type is known for \`Gone\`${at("Gone", '"./shop.js"', "user.ts:3")}`, at("Far", "'far'", "user.ts:15"), /typo: no column type is known for `Adress`\n/);
});

test("the project folder instead of its src is refused, with the folder that was probably meant", () => {
  const { project, src, remove } = makeProject({ "src/entity/user.ts": entity("User", "  id: string;") });
  try {
    const outcome = run(["gateways", project]);
    assert.equal(outcome.code, 1);
    assert.ok(outcome.err.includes(`did you mean: gateways ${src}`), outcome.err);
    assert.deepEqual([existsSync(join(project, "migration")), existsSync(join(project, "gateway"))], [false, false]);
  } finally {
    remove();
  }
});
