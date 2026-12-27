import assert from "node:assert/strict";
import { dirname, join } from "node:path";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { test } from "node:test";
import { run } from "../src/command.js";
import type { GatewayUse } from "../src/gateways/use.js";

const EXAMPLE = join(import.meta.dirname, "..", "example");
const upper = (name: string): string => name.charAt(0).toUpperCase() + name.slice(1);

const useCase = (name: string, actor: string, gateways: string[], planned = false): string =>
  `/**\n * T\n *\n * @UseCase {"actor": "${actor}"}\n */\nexport function impl${name}(${gateways.map((gateway) => `${gateway}: ${upper(gateway)}`).join(", ")}): ${name} {\n${planned ? "  // TechDebt Planned UseCase: not yet\n" : ""}  return async () => {};\n}\nexport type ${name} = ActionHandler<void, void>;\n`;
const gateway = (name: string, request: string, response: string, kind = "read"): string =>
  `export type ${name} = ActionHandler<${request}, ${response}>;\n/**\n * T\n *\n * @Gateway {"system": "Postgres", "kind": "${kind}"}\n */\nexport function impl${name}(): ${name} {\n  return async () => 0 as never;\n}\n`;
const ENTITIES = "/** @Entity */\nexport type Loan = { id: string; notes: string[] };\n/** @Entity */\nexport type Region = { id: string };\n";
const IMPORT = 'import type { Loan, Region } from "../entity/all.js";\n';

/** Runs the command on a project with these files, and gives its exit code and what it says as data. */
function use(files: Record<string, string>, ...args: string[]): { code: number; use: GatewayUse; text: string } {
  const project = mkdtempSync(join(tmpdir(), "explorer-use-"));
  try {
    for (const [path, text] of Object.entries({ "src/entity/all.ts": ENTITIES, ...files })) {
      mkdirSync(dirname(join(project, path)), { recursive: true });
      writeFileSync(join(project, path), text);
    }
    const src = join(project, "src");
    const [json, text] = [run(["gateway-use", src, ...args, "--json"]), run(["gateway-use", src, ...args])];
    assert.equal(json.code, text.code);
    assert.equal(json.err, "");
    return { code: json.code, use: JSON.parse(json.out) as GatewayUse, text: text.out };
  } finally {
    rmSync(project, { recursive: true, force: true });
  }
}

/** The gateways of `declared` that the command takes for a full list when a use case asks for all of them. */
function fullLists(declared: string, extra: Record<string, string> = {}): string[] {
  const names = [...declared.matchAll(/export function impl(\w+)/g)].map((match) => (match[1] ?? "").replace(/^\w/, (letter) => letter.toLowerCase()));
  return use({ "src/gateway/all.ts": IMPORT + declared, "src/usecase/a/a.ts": useCase("A", "Member", names), ...extra }).use.fullLists.map((item) => `${item.gateway}${item.certain ? "" : "?"}`);
}

test("a gateway no built use case asks for is listed, with who still names it; that alone is exit 0", () => {
  const files = {
    "src/gateway/loan.ts": `${IMPORT}${["FindLoan", "SaveLoan", "InsertLoan", "RemoveLoan", "PingLoan"].map((name) => gateway(name, "string", "Loan")).join("")}`,
    "src/usecase/a/a.ts": useCase("A", "Member", ["findLoan"]),
    "src/usecase/a/b.ts": useCase("B", "Member", ["findLoan", "saveLoan"], true),
    "src/controller/a.ts": 'container.get("PingLoan");\n',
    "test/a.test.ts": "implInsertLoan(database);\nInsertLoans;\n",
    "scripts/x.mjs": "implInsertLoan(database);\n",
    "node_modules/x/x.js": "RemoveLoan;\n",
    "dist/x.js": "RemoveLoan;\n",
  };
  const { code, use: found, text } = use(files);
  assert.equal(code, 0);
  assert.deepEqual(found.unused, [
    { gateway: "SaveLoan", files: ["gateway/loan.ts"], plannedBy: ["B"], mentionedIn: [] },
    { gateway: "InsertLoan", files: ["gateway/loan.ts"], plannedBy: [], mentionedIn: ["scripts/x.mjs", "test/a.test.ts"] },
    { gateway: "RemoveLoan", files: ["gateway/loan.ts"], plannedBy: [], mentionedIn: [] },
    { gateway: "PingLoan", files: ["gateway/loan.ts"], plannedBy: [], mentionedIn: ["src/controller/a.ts"] },
  ]);
  assert.match(text, /asks for \(4 of 5\)\nNot final: 1 use case\(s\) still planned \(B\)\n/);
  assert.doesNotMatch(use({ ...files, "src/usecase/a/b.ts": useCase("B", "Member", ["saveLoan"]) }).text, /Not final/);
});

test("a full list whose implementation is not recognised is still reported", () => {
  const files = {
    "src/gateway/all.ts": `${IMPORT}export type FindAllLoans = ActionHandler<void, Loan[]>;\n${gateway("FindLoan", "string", "Loan")}`,
    "src/usecase/a/a.ts": useCase("MyLoans", "Member", ["findAllLoans", "findLoan"]),
  };
  const { code, use: found } = use(files);
  assert.equal(code, 1);
  assert.deepEqual(found.fullLists.map((item) => item.gateway), ["FindAllLoans"]);
});

test("a use case that asks for a full list needs an allowed actor, or entities that are open", () => {
  const files = {
    "src/gateway/all.ts": IMPORT + gateway("FindAllLoans", "void", "Loan[]") + gateway("EveryRegion", "void", "readonly Region[]") + gateway("Pairs", "void", "{ loan: Loan; region: Region }[]") + gateway("Names", "void", "string[]"),
    "src/usecase/a/a.ts": useCase("MyLoans", "Member", ["findAllLoans", "everyRegion", "pairs", "names"]),
    "src/usecase/a/b.ts": useCase("AllLoans", "Admin", ["findAllLoans"]),
  };
  const asked = (...args: string[]): string[] => use(files, ...args).use.fullLists.map((item) => `${item.useCase} ${item.gateway} ${item.entities.join("+")}`);
  assert.deepEqual(asked(), ["MyLoans FindAllLoans Loan", "MyLoans EveryRegion Region", "MyLoans Pairs Loan+Region", "MyLoans Names ", "AllLoans FindAllLoans Loan"]);
  assert.deepEqual(asked("--full-list-actor", "Admin", "--open", "Region"), ["MyLoans FindAllLoans Loan", "MyLoans Pairs Loan+Region", "MyLoans Names "]);
  assert.deepEqual(asked("--full-list-actor", "Admin", "--open", "Region,Names,Loan"), []);
  assert.deepEqual(asked("--full-list-actor", "admin", "--open", "Region,Names,Loan"), []);
  const refused = use(files, "--full-list-actor", "Admin,Scheduler", "--open", "Region,Regoin");
  assert.equal(refused.code, 1);
  assert.match(refused.text, /MyLoans \[Member\] {2}usecase\/a\/a\.ts {2}asks for FindAllLoans \(Loan\)/);
  assert.deepEqual(refused.use.unknown, ["--full-list-actor Scheduler: no use case has this actor", "--open Regoin: there is no such entity or gateway"]);
  assert.equal(use(files, "--full-list-actor", "Admin,Member").code, 0);
});

test("a full list is known by its request and its answer, not by its name", () => {
  const lists = [["Late", "void", "readonly Loan[]"], ["Opt", "{ memberId?: string }", "Loan[]"], ["Maybe", "string | undefined", "Loan[]"], ["Undef", "undefined", "Loan[] | undefined"], ["Arr", "void", "ReadonlyArray<Loan>"], ["ByKey", "void", "Map<string, Loan>"], ["Page", "void", "{ items: Loan[]; total: number }"], ["Alias", "Nothing", "Loans"]] as const;
  const others = [["FindAllLoansByMember", "string", "Loan[]"], ["ByRequest", "{ memberId: string }", "Loan[]"], ["One", "void", "Loan"], ["Now", "void", "Date"], ["Text", "void", "string"], ["Numbers", "void", "{ holidays: string[] }"]] as const;
  const declared = [...lists, ...others].map(([name, request, response]) => gateway(name, request, response)).join("");
  assert.deepEqual(fullLists(`type Nothing = void;\ntype Loans = Loan[];\n${declared}`), lists.map(([name]) => name));
});

test("a gateway that writes is no list to read, and one that cannot be read may be a full list", () => {
  assert.deepEqual(fullLists(gateway("Drain", "void", "Loan[]", "write") + gateway("Send", "void", "Loan[]", "effect")), []);
  assert.deepEqual(fullLists(gateway("Gone", "void", "Gone1[]") + gateway("Odd", "void", "Missing") + gateway("Any", "Missing", "Loan[]") + gateway("Fine", "string", "Missing")), ["Gone", "Odd?", "Any?"]);
});

test("the example: a job that reads all late loans is found though the gateway is not named FindAll", () => {
  const outcome = run(["gateway-use", EXAMPLE]);
  assert.equal(outcome.code, 1);
  assert.match(outcome.out, /AssessOverdueFines \[Sistem\] .*ReturnedLateLoans \(Loan\)/);
  assert.match(outcome.out, /Not seen: a gateway that takes a filter and does not use it/);
  assert.equal(run(["gateway-use", EXAMPLE, "--full-list-actor", "Sistem"]).code, 0);
});

test("a folder without use cases and gateways is an error, and wrong usage exits 2", () => {
  const empty = mkdtempSync(join(tmpdir(), "explorer-use-"));
  try {
    const outcome = run(["gateway-use", empty]);
    assert.equal(outcome.code, 1);
    assert.match(outcome.err, /no use case and no gateway/);
  } finally {
    rmSync(empty, { recursive: true, force: true });
  }
  for (const args of [[], ["a", "b"], ["a", "--opne", "X"], ["a", "--open"]]) assert.equal(run(["gateway-use", ...args]).code, 2, args.join(" "));
  assert.match(run([]).err, /gateway-use <dir>/);
});
