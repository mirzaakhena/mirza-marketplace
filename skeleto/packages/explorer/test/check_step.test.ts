import assert from "node:assert/strict";
import { test } from "node:test";
import { actionAlias, checkFiles, messages } from "./check_fixture.js";

function withBody(lines: string[], name = "implGo"): string {
  return `/**\n * Go on\n *\n * @UseCase {\"actor\": \"Ann\"}\n */\nexport function ${name}(): ${name}Action {\n  return () => {\n${lines.map((line) => `    ${line}`).join("\n")}\n  };\n}\n${actionAlias(name)}`;
}
const errorsOf = (...lines: string[]): string[] => messages(checkFiles({ "a.ts": withBody(lines) }), "error");

test("a Step directly above a statement is fine, also with other comments between", () => {
  assert.deepEqual(errorsOf("// Step: first", "const a = 1;", "// Step: second", "// Decision K7M2QX (Assumption): assumed => because", "const b = 2;"), []);
});

test("a Step followed by a blank line, or by the end of the block, is an error naming the use case", () => {
  const blank = errorsOf("// Step: lonely", "", "const a = 1;");
  assert.equal(blank.length, 1);
  assert.ok(blank[0]?.startsWith("implGo:") && blank[0].includes("1"));
  const last = errorsOf("const a = 1;", "// Step: nothing follows");
  assert.equal(last.length, 1);
  const two = errorsOf("// Step: one", "", "// Step: two", "", "const a = 1;");
  assert.ok(two[0]?.includes("2"));
});

test("a Step outside a use case is an error", () => {
  const entity = `/**\n * Book\n *\n * @Entity\n */\nexport type Book = { id: string };\n\nexport function plain(): void {\n  // Step: stray\n  const a = 1;\n}\n`;
  const errors = messages(checkFiles({ "a.ts": entity }), "error");
  assert.ok(errors.some((message) => message.includes("a.ts:9") && message.includes("plain")));
});
