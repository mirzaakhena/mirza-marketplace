import assert from "node:assert/strict";
import { test } from "node:test";
import { checkFiles, messages, useCase } from "./check_fixture.js";

const ENTITY = `/**\n * Loan\n *\n * @Entity\n */\nexport type Loan = {\n  /** Id */\n  id: string;\n};\n`;

function state(name: string, data: string, members: string[]): string {
  return `/**\n * Title of ${name}\n *\n * @State ${data}\n */\nexport type ${name} =\n${members.map((member) => `  /** ${member} */\n  | "${member}"`).join("\n")};\n`;
}

function run(stateText: string, extra: Record<string, string> = {}): { errors: string[]; warnings: string[] } {
  const findings = checkFiles({ "loan.ts": ENTITY + stateText, ...extra });
  return { errors: messages(findings, "error"), warnings: messages(findings, "warning") };
}

const ADV = useCase("implAdvance", `{"actor": "Ann", "transitions": [{"state": "Stage", "from": null, "to": "A"}, {"state": "Stage", "from": "A", "to": "B"}]}`);

test("a clean state has no findings; a state nothing leaves is not reported", () => {
  const result = run(state("Stage", `{"entity": "Loan", "phases": [{"title": "All", "members": ["A", "B"]}]}`, ["A", "B"]), { "a.ts": ADV });
  assert.deepEqual(result, { errors: [], warnings: [] });
});

test("a state of an entity that does not exist is an error", () => {
  const { errors } = run(state("Stage", `{"entity": "Ghost"}`, ["A", "B"]), { "a.ts": ADV });
  assert.ok(errors.some((message) => message.startsWith("Stage:") && message.includes("Ghost")));
});

test("a phase without title, with a member that does not exist, or with a member twice is an error", () => {
  const { errors } = run(state("Stage", `{"entity": "Loan", "phases": [{"members": ["A"]}, {"title": "Two", "members": ["B", "Nope"]}, {"title": "Three", "members": ["B"]}]}`, ["A", "B"]), { "a.ts": ADV });
  assert.ok(errors.some((message) => message.includes("no title")));
  assert.ok(errors.some((message) => message.includes(`"Nope"`) && message.includes("Two")));
  assert.ok(errors.some((message) => message.includes(`"B"`) && message.includes("twice")));
});

test("a state member in no phase is a warning", () => {
  const { errors, warnings } = run(state("Stage", `{"entity": "Loan", "phases": [{"title": "One", "members": ["A"]}]}`, ["A", "B"]), { "a.ts": ADV });
  assert.deepEqual(errors, []);
  assert.equal(warnings.length, 1);
  assert.ok(warnings[0]?.includes(`"B"`) && warnings[0].startsWith("Stage:"));
});

test("derivedFrom: a map to a member that does not exist, an unmapped source member, and a source state that does not exist are errors", () => {
  const source = state("Stage", `{"entity": "Loan"}`, ["A", "B"]);
  const derived = (map: string, from = "Stage"): string => state("Shelf", `{"entity": "Loan", "derivedFrom": {"state": "${from}", "map": ${map}}}`, ["In", "Out"]);
  const wrongTarget = run(source + derived(`{"A": "In", "B": "Gone"}`), { "a.ts": ADV }).errors;
  assert.ok(wrongTarget.some((message) => message.startsWith("Shelf:") && message.includes(`"Gone"`)));
  const unmapped = run(source + derived(`{"A": "In"}`), { "a.ts": ADV }).errors;
  assert.ok(unmapped.some((message) => message.startsWith("Shelf:") && message.includes(`"B"`)));
  const wrongKey = run(source + derived(`{"A": "In", "B": "Out", "Z": "Out"}`), { "a.ts": ADV }).errors;
  assert.ok(wrongKey.some((message) => message.includes(`"Z"`)));
  const noSource = run(source + derived(`{"A": "In"}`, "Missing"), { "a.ts": ADV }).errors;
  assert.ok(noSource.some((message) => message.startsWith("Shelf:") && message.includes("Missing")));
  assert.deepEqual(run(source + derived(`{"A": "In", "B": "Out"}`), { "a.ts": ADV }).errors, []);
});

test("a transition that names a state or a member that does not exist is an error naming the use case", () => {
  const bad = useCase("implBad", `{"actor": "Ann", "transitions": [{"state": "Nowhere", "to": "A"}, {"state": "Stage", "from": "Q", "to": "B"}]}`);
  const { errors } = run(state("Stage", `{"entity": "Loan"}`, ["A", "B"]), { "a.ts": ADV, "b.ts": bad });
  assert.ok(errors.some((message) => message.startsWith("implBad:") && message.includes("Nowhere")));
  assert.ok(errors.some((message) => message.startsWith("implBad:") && message.includes(`"Q"`)));
});

test("a member that is never reached is an error; reaching it by a timed rule or a transition counts", () => {
  const { errors } = run(state("Stage", `{"entity": "Loan", "timed": [{"from": "A", "to": "B", "when": "later"}]}`, ["A", "B", "C"]), { "a.ts": useCase("implA", `{"actor": "Ann", "transitions": [{"state": "Stage", "from": null, "to": "A"}]}`) });
  assert.deepEqual(errors.map((message) => message.replace(/^.*member "(\w+)".*$/, "$1")), ["C"]);
  assert.ok(errors[0]?.startsWith("Stage:"));
});

test("a use case that writes a transition on a derived state is a warning", () => {
  const source = state("Stage", `{"entity": "Loan"}`, ["A", "B"]);
  const derived = state("Shelf", `{"entity": "Loan", "derivedFrom": {"state": "Stage", "map": {"A": "In", "B": "Out"}}}`, ["In", "Out"]);
  const write = useCase("implWrite", `{"actor": "Ann", "transitions": [{"state": "Shelf", "from": "In", "to": "Out"}]}`);
  const { errors, warnings } = run(source + derived, { "a.ts": ADV, "w.ts": write });
  assert.deepEqual(errors, []);
  assert.equal(warnings.length, 1);
  assert.ok(warnings[0]?.startsWith("implWrite:") && warnings[0].includes("Shelf"));
});
