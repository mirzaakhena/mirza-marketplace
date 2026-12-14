import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { readApp } from "../src/read.js";
import type { Shape } from "../src/type.js";
import { checkFiles, messages } from "./check_fixture.js";

const ENTITY = `/**\n * Loan\n *\n * @Entity\n */\nexport type Loan = {\n  /** Id */\n  id: string;\n};\n`;
const GATEWAY = `import type { ActionHandler } from "skeleto";\n/**\n * Find a loan\n *\n * @Gateway {"kind": "read"}\n */\nexport function implFindLoan(): FindLoan {\n  return async () => undefined;\n}\nexport type FindLoan = ActionHandler<string, undefined>;\n`;
const KIND = `/** Kind */\nexport type Kind =\n  /** Short */\n  | "short"\n  /** Long */\n  | "long";\n`;

/** A use case file with the given lines above it (types of the contract) and a Response of `response`. */
function usecase(response: string, extra = ""): Record<string, string> {
  const text = `${extra}export type DoItRequest = { readonly id: string };\nexport type DoItResponse = ${response};\nexport type DoIt = ActionHandler<DoItRequest, DoItResponse>;\n\n/**\n * Do it\n *\n * @UseCase {"actor": "Ann"}\n */\nexport function implDoIt(): DoIt {\n  return () => {};\n}\n`;
  return { "usecase/do_it.ts": text, "entity/loan.ts": ENTITY, "gateway/loan.ts": GATEWAY, "entity/kind.ts": KIND, "entity/thing.ts": `export class Thing {}\n` };
}

function contractErrors(response: string, extra = ""): string[] {
  return messages(checkFiles(usecase(response, extra)), "error").filter((message) => message.includes("UC-21"));
}

test("each form that is not plain is an error naming the use case, the type, the field, the line and what it is", () => {
  const cases: [string, string, string][] = [
    ["an entity", "{ loan: Loan }", "Loan, an entity"],
    ["a gateway", "{ loans: FindLoan }", "FindLoan, a gateway"],
    ["a Date", "{ dueAt: Date }", "Date, a built-in object"],
    ["a Map", "{ byId: Map<string, string> }", "Map, a built-in object"],
    ["a Set", "{ ids: Set<string> }", "Set, a built-in object"],
    ["a class", "{ thing: Thing }", "Thing, a class"],
    ["a function", "{ done: (id: string) => void }", "a function"],
    ["a method", "{ done(id: string): void }", "a function"],
  ];
  for (const [what, response, expected] of cases) {
    const errors = contractErrors(response);
    assert.equal(errors.length, 1, what);
    const field = /\{ (\w+)/.exec(response)?.[1] ?? "";
    assert.ok(errors[0]?.startsWith(`implDoIt: DoItResponse.${field} (line 2) holds ${expected}`), `${what}: ${errors[0]}`);
  }
});

test("a Request is judged like a Response", () => {
  const files = usecase("{ ok: boolean }");
  files["usecase/do_it.ts"] = (files["usecase/do_it.ts"] ?? "").replace("{ readonly id: string }", "{ readonly at: Date }");
  const errors = messages(checkFiles(files), "error");
  assert.ok(errors.some((message) => message.startsWith("implDoIt: DoItRequest.at (line 1) holds Date")), errors.join("\n"));
});

test("a violation inside a list, a nested object, a union or a named plain type is found with its path", () => {
  assert.ok(contractErrors("{ lines: { at: Date }[] }")[0]?.includes("DoItResponse.lines[].at"));
  assert.ok(contractErrors("{ a: { b: { c: Set<string> } } }")[0]?.includes("DoItResponse.a.b.c"));
  assert.ok(contractErrors("{ at: string | Date }")[0]?.includes("DoItResponse.at"));
  assert.ok(contractErrors("{ lines: readonly Line[] }", "export type Line = { readonly at: Date };\n")[0]?.includes("DoItResponse.lines[].at"));
  assert.ok(contractErrors("Line", "export type Line = { readonly loan: Loan };\n")[0]?.includes("DoItResponse.loan"));
});

test("every violation is reported, one line each", () => {
  assert.equal(contractErrors("{ a: Date; b: Map<string, string>; c: Loan }").length, 3);
});

test("the plain forms pass: text, number, boolean, lists, nested objects, optional fields, named and inline string unions, a recursive type", () => {
  const plain = [
    "{ a: string; b: number; c: boolean; d?: string; e: string | null; f: undefined }",
    "{ list: string[]; other: Array<number>; read: readonly string[]; pair: [string, number] }",
    "{ nested: { deeper: { ok: boolean }[] }; index: Record<string, number>; open: { [key: string]: string } }",
    `{ kind: Kind; inline: "a" | "b"; one: 1 }`,
    "{ line: Line; again: Line[] }",
    "{ tree: Tree }",
  ];
  const extra = "export type Line = { readonly text: string; readonly at: string };\nexport type Tree = { readonly children: Tree[] };\n";
  for (const response of plain) assert.deepEqual(contractErrors(response, extra), [], response);
});

test("a type no use case takes as its Request or Response is not judged, and a use case with inline arguments is fine", () => {
  const files = usecase("{ ok: boolean }", "export type Helper = { at: Date };\n");
  assert.deepEqual(messages(checkFiles(files), "error").filter((message) => message.includes("UC-21")), []);
  files["usecase/do_it.ts"] = (files["usecase/do_it.ts"] ?? "").replace("ActionHandler<DoItRequest, DoItResponse>", "ActionHandler<{ id: string }, boolean>");
  assert.deepEqual(messages(checkFiles(files), "error"), []);
});

/** A use case whose Request and Response have free names, with no `<UseCase>Request` or `<UseCase>Response` anywhere. */
function freeNames(input: string, output: string): Record<string, string> {
  const text = `export type FooInput = ${input};\nexport type FooOutput = ${output};\nexport type Foo = ActionHandler<FooInput, FooOutput>;\n\n/**\n * Foo it\n *\n * @UseCase {"actor": "Ann"}\n */\nexport function implFoo(): Foo {\n  return () => {};\n}\n`;
  return { "usecase/foo.ts": text, "entity/loan.ts": ENTITY };
}

test("the Request and the Response are the two arguments of the ActionHandler, whatever they are named", () => {
  const errors = messages(checkFiles(freeNames("{ at: Date }", "{ loan: Loan }")), "error").filter((message) => message.includes("UC-21"));
  assert.equal(errors.length, 2, errors.join("\n"));
  assert.ok(errors.some((message) => message.startsWith("implFoo: FooInput.at (line 1) holds Date")), errors.join("\n"));
  assert.ok(errors.some((message) => message.startsWith("implFoo: FooOutput.loan (line 2) holds Loan, an entity")), errors.join("\n"));
  assert.deepEqual(messages(checkFiles(freeNames("{ id: string }", "{ ok: boolean }")), "error"), []);
});

test("an argument that is not a name is judged too, under the alias and its role", () => {
  const files = freeNames("string", "string");
  files["usecase/foo.ts"] = (files["usecase/foo.ts"] ?? "").replace("ActionHandler<FooInput, FooOutput>", "ActionHandler<{ at: Date }, Map<string, string>>");
  const errors = messages(checkFiles(files), "error").filter((message) => message.includes("UC-21"));
  assert.ok(errors.some((message) => message.startsWith("implFoo: Foo Request.at") && message.includes("Date")), errors.join("\n"));
  assert.ok(errors.some((message) => message.startsWith("implFoo: Foo Response") && message.includes("Map")), errors.join("\n"));
});

test("a plain type used twice in a contract is written out at its first use and named at the next; its violation is reported once", () => {
  const extra = "export type Line = { readonly at: Date };\n";
  assert.deepEqual(contractErrors("{ a: Line; b: Line; c: Line[] }", extra).map((message) => message.split(" holds")[0]), ["implDoIt: DoItResponse.a.at (line 1)"]);
  const files = usecase("{ a: Line; b: Line }", extra);
  files["usecase/do_it.ts"] = (files["usecase/do_it.ts"] ?? "").replace("{ readonly id: string }", "{ readonly line: Line }");
  // Each contract writes it out again, so the Request and the Response each report it.
  const errors = messages(checkFiles(files), "error").filter((message) => message.includes("UC-21"));
  assert.deepEqual(errors.map((message) => message.split(" holds")[0]), ["implDoIt: DoItRequest.line.at (line 1)", "implDoIt: DoItResponse.a.at (line 1)"]);
  const root = mkdtempSync(join(tmpdir(), "explorer-contract-"));
  try {
    for (const [path, text] of Object.entries(files)) {
      mkdirSync(dirname(join(root, path)), { recursive: true });
      writeFileSync(join(root, path), text);
    }
    const response = readApp(root).contracts.find((contract) => contract.role === "Response")?.shape;
    const fields = response?.kind === "object" ? response.fields.map((field) => field.shape) : [];
    assert.equal(fields[0]?.kind === "alias" && fields[0].name === "Line" && fields[0].shape.kind, "object");
    assert.deepEqual(fields[1], { kind: "name", line: 3, name: "Line", declared: "written" } satisfies Shape);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("types that refer to each other many times are read, checked and built on a small heap", () => {
  const here = dirname(fileURLToPath(import.meta.url));
  const base = mkdtempSync(join(tmpdir(), "explorer-contract-heap-"));
  const head = `/**\n * Run it\n *\n * @UseCase {"actor": "Ann"}\n */\nexport function implRun(): Run {\n  return () => {};\n}\nexport type Run = ActionHandler<T0, void>;\n`;
  // Written out at every use, a chain where each type holds the next twice grows as 2^25, and 15 types that each hold all the others grow as 14!.
  const chain = Array.from({ length: 25 }, (_, i) => `export type T${i} = ${i === 24 ? "{ end: Date }" : `{ a: T${i + 1}; b: T${i + 1} }`};`);
  const mesh = Array.from({ length: 15 }, (_, i) => `export type T${i} = { ${Array.from({ length: 15 }, (_, j) => j).filter((j) => j !== i).map((j) => `f${j}: T${j}`).join("; ")}; at: Date };`);
  try {
    for (const [name, types, found] of [["chain", chain, 1], ["mesh", mesh, 15]] as const) {
      const root = join(base, name);
      mkdirSync(root);
      writeFileSync(join(root, "run.ts"), `${head}\n${types.join("\n")}\n`);
      const env = { ...process.env };
      delete env.NODE_TEST_CONTEXT;
      for (const args of [["read", root, "--json"], ["check", root], ["build", root, join(base, `${name}-out`)]]) {
        // A heap far below the default: the old reader fills it in seconds, so it fails here quickly instead of after minutes at 4 GB.
        const child = spawnSync(process.execPath, ["--max-old-space-size=128", "--import", "tsx", join(here, "..", "src", "cli.ts"), ...args], { cwd: join(here, ".."), env, encoding: "utf8", timeout: 120_000 });
        assert.equal(child.status, args[0] === "check" ? 1 : 0, `${name} ${args[0]}: ${child.stderr.slice(0, 2000)}`);
        if (args[0] === "check") assert.equal(child.stdout.split("\n").filter((line) => line.includes("UC-21")).length, found, child.stdout);
      }
    }
  } finally {
    rmSync(base, { recursive: true, force: true });
  }
});
