import assert from "node:assert/strict";
import { test } from "node:test";
import { checkFiles, messages } from "./check_fixture.js";

function entity(type: string): string {
  return `/**\n * Loan\n *\n * @Entity\n */\nexport type Loan = {\n  /** Id */\n  id: string;\n  /** Kind */\n  kind: ${type};\n};\n`;
}
const valueType = (name: string): string => `/** Kind */\nexport type ${name} =\n  /** Short */\n  | "short"\n  /** Long */\n  | "long";\n`;

test("literal values written on a field are an error naming entity and field", () => {
  for (const type of [`"short" | "long"`, `'a' | 'b' | 'c'`, `"short" | "long" | undefined`]) {
    const errors = messages(checkFiles({ "a.ts": entity(type) }), "error");
    assert.ok(errors.some((message) => message.startsWith("Loan.kind:") && message.includes("literal")), type);
  }
});

test("a field of a named value type, a plain type, or one literal is fine", () => {
  for (const type of ["Kind", "string", `"only"`, "Kind | undefined"]) {
    assert.deepEqual(messages(checkFiles({ "a.ts": entity(type) + valueType("Kind") }), "error"), [], type);
  }
});

test("two value types with the same name are an error naming the type and both files", () => {
  const errors = messages(checkFiles({ "a.ts": valueType("Kind"), "b.ts": valueType("Kind") }), "error");
  assert.equal(errors.length, 1);
  assert.ok(errors[0]?.startsWith("Kind:") && errors[0].includes("a.ts") && errors[0].includes("b.ts"));
  assert.deepEqual(messages(checkFiles({ "a.ts": valueType("Kind"), "b.ts": valueType("Size") }), "error"), []);
});
