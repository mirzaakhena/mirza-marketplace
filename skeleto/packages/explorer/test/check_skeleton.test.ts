import assert from "node:assert/strict";
import { test } from "node:test";
import { run } from "../src/command.js";
import { readApp } from "../src/read.js";
import { withFixture } from "./check_dir.js";
import { actionAlias, checkFiles, messages } from "./check_fixture.js";

function useCaseWith(body: string, name = "implGo"): string {
  return `/**\n * Go on\n *\n * @UseCase {"actor": "Ann"}\n */\nexport function ${name}(): ${name}Action {\n${body}\n}\n${actionAlias(name)}`;
}
const returning = (...lines: string[]): string => `  return () => {\n${lines.map((line) => `    ${line}`).join("\n")}\n  };`;
const errorsOf = (body: string): string[] => messages(checkFiles({ "a.ts": useCaseWith(body) }), "error");

test("a skeleton without Planned is an error naming the use case", () => {
  const errors = errorsOf(returning('throw new BusinessError("tech_debt", "later");'));
  assert.equal(errors.length, 1);
  assert.ok(errors[0]?.includes("implGo") && errors[0].includes("Planned"));
  assert.equal(errorsOf(`  return async () => {\n    throw new BusinessError("tech_debt", "later");\n  };`).length, 1);
});

test("a skeleton with Planned passes and is read as a skeleton", () => {
  const body = `  // TechDebt Planned Loans: not built\n${returning('throw new BusinessError("tech_debt", "later");')}`;
  assert.deepEqual(errorsOf(body), []);
  withFixture({ "a.ts": useCaseWith(body) }, (directory) => {
    const app = readApp(directory);
    assert.equal(app.useCases[0]?.skeleton, true);
  });
});

test("tech_debt with a gap is a refusal and not a skeleton", () => {
  assert.deepEqual(errorsOf(returning('throw new BusinessError("tech_debt", "later", "K7M2QX");')), []);
  assert.deepEqual(errorsOf(returning("// TechDebt K7M2QX: what then?", 'throw new BusinessError("tech_debt", "later", "K7M2QX");')), []);
});

test("only the class name and the kind decide: other errors, other kinds and bodies with more than one statement are not skeletons", () => {
  for (const body of [
    returning('throw new Error("not implemented");'),
    returning('throw new Error("tech_debt");'),
    returning('throw new BusinessError("validation", "bad");'),
    returning('throw new BusinessError("conflict", "tech_debt");'),
    returning("const x = 1;", 'throw new BusinessError("tech_debt", "later");'),
    returning("return;"),
  ]) assert.deepEqual(errorsOf(body), [], body);
  withFixture({ "a.ts": useCaseWith(returning('throw new BusinessError("conflict", "tech_debt");')) }, (directory) => assert.equal(readApp(directory).useCases[0]?.skeleton, false));
});

test("the library example has one use case skeleton and one controller skeleton, both marked Planned, and check on it still reports no error", () => {
  const example = new URL("../example", import.meta.url).pathname;
  const outcome = run(["check", example]);
  assert.equal(outcome.code, 0);
  assert.equal(readApp(example).markers.filter((marker) => marker.kind === "Planned").length, 2);
});
