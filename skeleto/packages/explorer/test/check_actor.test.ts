import assert from "node:assert/strict";
import { test } from "node:test";
import { checkFiles, messages, useCase } from "./check_fixture.js";

test("a use case without actor, or with an actor that is not one text, is an error naming it", () => {
  const errors = messages(checkFiles({ "a.ts": useCase("implA", ""), "b.ts": useCase("implB", `{"actor": ["Ann"]}`), "c.ts": useCase("implC", `{"actor": 3}`), "d.ts": useCase("implD", `{"actor": "Ann"}`) }), "error");
  for (const name of ["implA", "implB", "implC"]) assert.ok(errors.some((message) => message.startsWith(`${name}:`)), name);
  assert.ok(!errors.some((message) => message.startsWith("implD:")));
});

test("one actor written in several ways is an error that names the spellings and the use cases", () => {
  const errors = messages(checkFiles({ "a.ts": useCase("implA", `{"actor": "Librarian"}`), "b.ts": useCase("implB", `{"actor": "librarian"}`), "c.ts": useCase("implC", `{"actor": "Li  brarian"}`), "d.ts": useCase("implD", `{"actor": " Librarian "}`) }), "error");
  assert.equal(errors.length, 1);
  assert.ok(errors[0]?.includes(`"librarian"`) && errors[0].includes("implB") && errors[0].includes(`" Librarian "`));
});

test("an actor used by one use case only is a warning, and only when there is more than one actor", () => {
  const two = checkFiles({ "a.ts": useCase("implA", `{"actor": "Ann"}`), "b.ts": useCase("implB", `{"actor": "Ann"}`), "c.ts": useCase("implC", `{"actor": "Bob"}`) });
  assert.deepEqual(messages(two, "error"), []);
  const warnings = messages(two, "warning");
  assert.equal(warnings.length, 1);
  assert.ok(warnings[0]?.startsWith("implC:") && warnings[0].includes("Bob"));
  assert.deepEqual(messages(checkFiles({ "a.ts": useCase("implA", `{"actor": "Ann"}`) }), "warning"), []);
});
