import assert from "node:assert/strict";
import { test } from "node:test";
import { checkFiles, messages, useCase } from "./check_fixture.js";

test("an unknown key, also the old readTypeArguments, is an error naming the function", () => {
  const errors = messages(checkFiles({ "a.ts": useCase("implA", `{"actor": "Ann", "readTypeArguments": true}`), "b.ts": useCase("implB", `{"actor": "Ann", "colour": 1}`) }), "error");
  assert.ok(errors.some((message) => message.startsWith("implA:") && message.includes(`"readTypeArguments"`)));
  assert.ok(errors.some((message) => message.startsWith("implB:") && message.includes(`"colour"`)));
});

test("unknown keys inside transitions, gateways, entities, refs and states are errors", () => {
  const errors = messages(
    checkFiles({
      "a.ts": useCase("implA", `{"actor": "Ann", "transitions": [{"state": "S", "to": "X", "extra": 1}]}`),
      "g.ts": `/**\n * Gw\n *\n * @Gateway {"system": "db", "url": "x"}\n */\nexport function implG(): G {\n  return async () => {};\n}\ntype G = ActionHandler<void, void>;\n`,
      "e.ts": `/**\n * Ent\n *\n * @Entity {"invariants": [], "rules": 1}\n */\nexport type Ent = {\n  /**\n   * Link\n   * @Ref {"entity": "Ent", "kind": 1}\n   */\n  other: string;\n};\n\n/**\n * Stage\n *\n * @State {"entity": "Ent", "phases": [{"title": "T", "members": ["X"], "x": 1}], "timed": [{"from": "X", "to": "X", "y": 1}], "derivedFrom": {"state": "S", "z": 1}, "q": 1}\n */\nexport type S =\n  /** X */\n  | "X"\n  | "Y";\n`,
    }),
    "error",
  );
  for (const key of ["extra", "url", "rules", "kind", "q", "z", "y"]) assert.ok(errors.some((message) => message.includes(`"${key}"`)), key);
  assert.ok(errors.some((message) => message.startsWith("Ent.other:")));
  assert.ok(errors.some((message) => message.includes(`"x"`) && message.startsWith("S:")));
});

test("invalid marker data is an error", () => {
  const errors = messages(checkFiles({ "a.ts": useCase("implA", `{"actor": }`) }), "error");
  assert.ok(errors.some((message) => message.startsWith("implA:")));
});
