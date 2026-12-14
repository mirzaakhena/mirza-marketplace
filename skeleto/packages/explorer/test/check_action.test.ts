import assert from "node:assert/strict";
import { test } from "node:test";
import { checkFiles, messages } from "./check_fixture.js";

/** A use case or gateway file whose function returns `returns`, with `extra` above it. */
function action(marker: "UseCase" | "Gateway", returns: string, extra: string): Record<string, string> {
  const data = marker === "UseCase" ? ` {"actor": "Ann"}` : "";
  return { "a.ts": `${extra}/**\n * Act\n *\n * @${marker}${data}\n */\nexport function implAct(): ${returns} {\n  return () => {};\n}\n` };
}

function actErrors(files: Record<string, string>): string[] {
  return messages(checkFiles(files), "error").filter((message) => message.includes("ACT-4"));
}

const HANDLER = "export type Act = ActionHandler<string, number>;\n";

test("a use case and a gateway that return an alias of ActionHandler with two arguments pass", () => {
  assert.deepEqual(actErrors(action("UseCase", "Act", HANDLER)), []);
  assert.deepEqual(actErrors(action("Gateway", "Act", HANDLER)), []);
  assert.deepEqual(actErrors(action("Gateway", "Act", "export type Act = ActionHandler<void, void>;\n")), []);
});

test("a use case that returns a plain function type is an error naming the function, the type and the line", () => {
  const errors = actErrors(action("UseCase", "(ctx: Context, request: string) => Promise<number>", ""));
  assert.equal(errors.length, 1, errors.join("\n"));
  assert.ok(errors[0]?.startsWith("implAct: the @UseCase function's return type (line 6) is a function type written inline"), errors[0]);
});

test("a gateway that returns an object with several methods is an error", () => {
  const errors = actErrors(action("Gateway", "Acts", "export type Acts = {\n  find(id: string): Promise<string>;\n  save(id: string): Promise<void>;\n};\n"));
  assert.equal(errors.length, 1, errors.join("\n"));
  assert.ok(errors[0]?.startsWith("implAct: the @Gateway function's return type (line 10) is an alias of {"), errors[0]);
  assert.ok(errors[0]?.includes("not of ActionHandler"), errors[0]);
});

test("an inline object type, an inline function type and ActionHandler written inline are errors", () => {
  assert.match(actErrors(action("Gateway", "{ find(): void }", ""))[0] ?? "", /an object type written inline/);
  assert.match(actErrors(action("UseCase", "() => void", ""))[0] ?? "", /a function type written inline/);
  assert.match(actErrors(action("UseCase", "ActionHandler<string, number>", ""))[0] ?? "", /ActionHandler written inline/);
});

test("an alias of another alias, of a Promise, or of a function type is an error", () => {
  assert.match(actErrors(action("UseCase", "Act", `${HANDLER.replace("Act", "Inner")}export type Act = Inner;\n`))[0] ?? "", /an alias of Inner, not of ActionHandler/);
  assert.match(actErrors(action("Gateway", "Act", "export type Act = Promise<string>;\n"))[0] ?? "", /an alias of Promise<string>, not of ActionHandler/);
  assert.match(actErrors(action("Gateway", "Act", "export type Act = (ctx: Context, request: string) => Promise<number>;\n"))[0] ?? "", /not of ActionHandler/);
});

test("an alias with a different number of arguments, and a type declared nowhere, are errors", () => {
  assert.match(actErrors(action("UseCase", "Act", "export type Act = ActionHandler<string>;\n"))[0] ?? "", /ActionHandler with 1 type argument\(s\)/);
  assert.match(actErrors(action("Gateway", "Act", "export type Act = ActionHandler;\n"))[0] ?? "", /ActionHandler with 0 type argument\(s\)/);
  assert.match(actErrors(action("UseCase", "Missing", ""))[0] ?? "", /not a type alias of ActionHandler declared in this application/);
});

test("every violation is reported, and a use case that breaks the rule is not also judged for its contract", () => {
  const files = { ...action("UseCase", "() => void", ""), "b.ts": action("Gateway", "Acts", "export type Acts = { find(): void };\n")["a.ts"]?.replace("implAct", "implOther") ?? "" };
  const all = messages(checkFiles(files), "error");
  assert.equal(all.filter((message) => message.includes("ACT-4")).length, 2, all.join("\n"));
  assert.equal(all.filter((message) => message.includes("UC-21")).length, 0, all.join("\n"));
});
