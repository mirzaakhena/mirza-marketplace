import assert from "node:assert/strict";
import { test } from "node:test";
import { checkFiles, messages } from "./check_fixture.js";

function gateway(name: string, alias: string, data: string): string {
  return `/**\n * Gate ${name}\n *\n * @Gateway ${data}\n */\nexport function ${name}(): ${alias} {\n  return async () => {};\n}\nexport type ${alias} = ActionHandler<void, void>;\n`;
}

function useCase(name: string, taken: string, transaction: boolean): string {
  return `/**\n * Case ${name}\n *\n * @UseCase {"actor": "Ann"}\n${transaction ? " * @Transaction\n" : ""} */\nexport function ${name}(take: ${taken}): ${name}Action {\n  return () => {};\n}\nexport type ${name}Action = ActionHandler<void, void>;\n`;
}

function kindErrors(files: Record<string, string>): string[] {
  return messages(checkFiles(files), "error").filter((message) => message.includes("GW-17") || message.includes("UC-16"));
}

test("a gateway without kind is an error naming the gateway", () => {
  const errors = kindErrors({ "g.ts": gateway("implNoKind", "NoKind", `{"system": "db"}`) });
  assert.equal(errors.length, 1, errors.join("\n"));
  assert.ok(errors[0]?.startsWith("implNoKind:") && errors[0].includes("no \"kind\""), errors[0]);
});

test("a kind that is not known, or not text, is an error naming the gateway and the value", () => {
  const errors = kindErrors({ "g.ts": gateway("implOdd", "Odd", `{"kind": "delete"}`), "h.ts": gateway("implNum", "Num", `{"kind": 3}`) });
  assert.equal(errors.length, 2, errors.join("\n"));
  assert.ok(errors.some((message) => message.startsWith("implOdd:") && message.includes("delete")));
  assert.ok(errors.some((message) => message.startsWith("implNum:") && message.includes("3")));
});

test("the three kinds pass, and kind is a known key", () => {
  const files = { "a.ts": gateway("implA", "A", `{"kind": "read"}`), "b.ts": gateway("implB", "B", `{"system": "db", "kind": "write"}`), "c.ts": gateway("implC", "C", `{"kind": "effect"}`) };
  assert.deepEqual(messages(checkFiles(files), "error"), []);
});

test("a use case without @Transaction that takes a write or an effect gateway is an error naming both", () => {
  const files = { "w.ts": gateway("implW", "W", `{"kind": "write"}`), "e.ts": gateway("implE", "E", `{"kind": "effect"}`), "u.ts": useCase("implWriter", "W", false), "v.ts": useCase("implSender", "E", false) };
  const errors = kindErrors(files);
  assert.equal(errors.length, 2, errors.join("\n"));
  assert.ok(errors.some((message) => message.startsWith("implWriter:") && message.includes("implW") && message.includes("write")));
  assert.ok(errors.some((message) => message.startsWith("implSender:") && message.includes("implE") && message.includes("effect")));
});

test("a query without @Transaction on read gateways, and a writer with @Transaction, pass", () => {
  const files = { "r.ts": gateway("implR", "R", `{"kind": "read"}`), "w.ts": gateway("implW", "W", `{"kind": "write"}`), "q.ts": useCase("implQuery", "R", false), "u.ts": useCase("implWriter", "W", true) };
  assert.deepEqual(messages(checkFiles(files), "error"), []);
});

function kindWarnings(files: Record<string, string>): string[] {
  return messages(checkFiles(files), "warning").filter((message) => message.includes("UC-16"));
}

test("a use case with @Transaction that takes only read gateways is a warning naming the use case, not an error", () => {
  const files = { "r.ts": gateway("implR", "R", `{"kind": "read"}`), "q.ts": useCase("implMarked", "R", true) };
  const warnings = kindWarnings(files);
  assert.equal(warnings.length, 1, warnings.join("\n"));
  assert.ok(warnings[0]?.startsWith("implMarked:") && warnings[0].includes("read"), warnings[0]);
  assert.deepEqual(messages(checkFiles(files), "error"), []);
});

test("@Transaction with a write gateway among read ones, or with no gateway yet, gives no warning", () => {
  const mixed = `/**\n * Case implMixed\n *\n * @UseCase {"actor": "Ann"}\n * @Transaction\n */\nexport function implMixed(look: R, save: W): MixedAction {\n  return () => {};\n}\nexport type MixedAction = ActionHandler<void, void>;\n`;
  const files = { "r.ts": gateway("implR", "R", `{"kind": "read"}`), "w.ts": gateway("implW", "W", `{"kind": "write"}`), "m.ts": mixed };
  assert.deepEqual(kindWarnings(files), []);
  const bare = `/**\n * Case implBare\n *\n * @UseCase {"actor": "Ann"}\n * @Transaction\n */\nexport function implBare(): BareAction {\n  return () => {};\n}\nexport type BareAction = ActionHandler<void, void>;\n`;
  assert.deepEqual(kindWarnings({ "b.ts": bare }), []);
});
