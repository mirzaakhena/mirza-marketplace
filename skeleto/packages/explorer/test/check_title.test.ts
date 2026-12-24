import assert from "node:assert/strict";
import { test } from "node:test";
import { actionAlias, checkFiles, messages } from "./check_fixture.js";

function entity(name: string, doc: string): string {
  return `/**\n${doc}\n *\n * @Entity\n */\nexport type ${name} = {\n  /** Id */\n  id: string;\n};\n`;
}
function useCase(name: string, doc: string): string {
  return `/**\n${doc}\n *\n * @UseCase {\"actor\": \"Ann\"}\n */\nexport function ${name}(): ${name}Action {\n  return () => {};\n}\n${actionAlias(name)}`;
}
function gateway(name: string, doc: string): string {
  return `/**\n${doc}\n *\n * @Gateway\n */\nexport function ${name}(): ${name}Action {\n  return () => {};\n}\n${actionAlias(name)}`;
}
function state(members: [string, string][]): string {
  return `/**\n * Stage\n *\n * @State {"entity": "Loan"}\n */\nexport type Stage =\n${members.map(([name, doc]) => `  ${doc === "" ? "" : `/** ${doc} */\n  `}| "${name}"`).join("\n")};\n`;
}
const errorsOf = (files: Record<string, string>): string[] => messages(checkFiles(files), "error");
const warningsOf = (files: Record<string, string>): string[] => messages(checkFiles(files), "warning");

test("a clean title in every kind gives no title finding", () => {
  const files = { "a.ts": entity("Loan", " * A loan") + useCase("implGo", " * Go on") + gateway("implGw", " * Reach it") + state([["A", "First"], ["B", "Second"]]) };
  assert.deepEqual(errorsOf(files).filter((message) => /title/.test(message)), []);
});

test("an entity, use case, gateway and state member without a title is an error naming it", () => {
  const files = { "a.ts": entity("Loan", "") + useCase("implGo", " *") + gateway("implGw", " * ") + state([["A", ""], ["B", "Second"]]) };
  const errors = errorsOf(files);
  for (const start of ["Loan:", "implGo:", "implGw:", "Stage:"]) assert.ok(errors.some((message) => message.startsWith(start) && message.includes("no title")), start);
  assert.ok(errors.some((message) => message.includes(`member "A"`)));
});

test("a title that ends with a full stop is an error, in each of the four kinds", () => {
  const files = { "a.ts": entity("Loan", " * A loan.") + useCase("implGo", " * Go on.") + gateway("implGw", " * Reach it.") + state([["A", "First."], ["B", "Second"]]) };
  const errors = errorsOf(files).filter((message) => message.includes("full stop"));
  for (const start of ["Loan:", "implGo:", "implGw:", "Stage:"]) assert.ok(errors.some((message) => message.startsWith(start)), start);
  assert.equal(errors.length, 4);
});

test("a title over more than one line is an error; a title, a blank line and an explanation is not", () => {
  const long = { "a.ts": useCase("implGo", " * A title that goes\n * on to a second line") + entity("Loan", " * A loan\n *\n * Explained at length\n * over two lines") };
  const errors = errorsOf(long).filter((message) => message.includes("more than one line"));
  assert.equal(errors.length, 1);
  assert.ok(errors[0]?.startsWith("implGo:"));
  const members = `/**\n * Stage\n *\n * @State {"entity": "Loan"}\n */\nexport type Stage =\n  /**\n   * First\n   * runs on\n   */\n  | "A"\n  /** Second */\n  | "B";\n`;
  assert.ok(errorsOf({ "a.ts": members }).some((message) => message.startsWith("Stage:") && message.includes("more than one line")));
});

test("two members of one state with the same title is an error; the same title in two states is not", () => {
  const dup = errorsOf({ "a.ts": state([["A", "Same"], ["B", "Same"], ["C", "Other"]]) });
  assert.ok(dup.some((message) => message.startsWith("Stage:") && message.includes(`"Same"`)));
  const other = state([["A", "Same"]]).replace("Stage", "Other");
  assert.deepEqual(errorsOf({ "a.ts": state([["A", "Same"]]), "b.ts": other }).filter((message) => message.includes("more than one member")), []);
});

test("a value type and a value without a title are warnings, not errors; a field without one is not reported", () => {
  const files = { "a.ts": `/**\n * Loan\n *\n * @Entity\n */\nexport type Loan = {\n  id: string;\n  /** Kind */\n  kind: Kind;\n};\n\nexport type Kind =\n  /** Short */\n  | "short"\n  | "long";\n` };
  const result = checkFiles(files);
  const warnings = messages(result, "warning");
  assert.ok(!warnings.some((message) => message.startsWith("Loan.id:")));
  assert.ok(warnings.some((message) => message.startsWith("Kind:") && message.includes("value type")));
  assert.ok(warnings.some((message) => message.startsWith("Kind:") && message.includes(`"long"`)));
  assert.ok(!warnings.some((message) => message.includes(`"short"`)));
  assert.ok(!warnings.some((message) => message.startsWith("Loan.kind:")));
  assert.deepEqual(messages(result, "error"), []);
});

// One fixture per kind the viewer shows as a name; each puts `title` on that thing only.
const NAMED: [string, string, (title: string) => string][] = [
  ["an entity", "Loan: the title of the entity ", (title) => entity("Loan", ` * ${title}`)],
  ["a use case", "implGo: the title of the use case ", (title) => useCase("implGo", ` * ${title}`)],
  ["a gateway", "implGw: the title of the gateway ", (title) => gateway("implGw", ` * ${title}`)],
  ["a state", "Stage: the title of the state ", (title) => state([["A", "First"]]).replace(" * Stage\n", ` * ${title}\n`)],
  ["a state member", `Stage: the title of member "A" `, (title) => state([["A", title]])],
  ["a field", "Loan.id: the title of the field ", (title) => entity("Loan", " * A loan").replace("/** Id */", `/** ${title} */`)],
  ["a value type", "Kind: the title of the value type ", (title) => `/** ${title} */\nexport type Kind = "a" | "b";\n`],
  ["a value", `Kind: the title of value "a" `, (title) => `/** Kind */\nexport type Kind =\n  /** ${title} */\n  | "a"\n  /** Second */\n  | "b";\n`],
];
const tooLong = (files: Record<string, string>): string[] => warningsOf(files).filter((message) => message.includes("characters"));

for (const [kind, start, source] of NAMED) {
  test(`a title of 40 characters on ${kind} is fine, 41 is a warning`, () => {
    assert.deepEqual(tooLong({ "a.ts": source("x".repeat(40)) }), []);
    assert.deepEqual(tooLong({ "a.ts": source("x".repeat(41)) }), [`${start}has 41 characters; 40 is the most`]);
  });
}

test("the title of a function without a marker is not measured, in an entity file or anywhere else", () => {
  const long = "x".repeat(41);
  const files = {
    "loan.ts": `${entity("Loan", " * A loan")}/** ${long} */\nexport function newLoan(): Loan {\n  return { id: "1" };\n}\n/** ${long} */\nfunction helper(): void {}\n`,
    "util.ts": `/** ${long} */\nexport function plain(): void {}\n`,
  };
  assert.deepEqual(warningsOf(files), []);
});
