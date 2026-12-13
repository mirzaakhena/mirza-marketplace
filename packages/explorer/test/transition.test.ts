import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { assertTransition } from "../src/transition.js";
import { run } from "../src/command.js";
import { checkFiles, messages, useCase } from "./check_fixture.js";

const ENTITY = `/**\n * Order\n *\n * @Entity {"invariants": []}\n */\nexport type Order = { readonly id: string };\n\n/**\n * Order stage\n *\n * @State {"entity": "Order"}\n */\nexport type OrderStage =\n  /** Open */\n  | "Open"\n\n  /** Paid */\n  | "Paid"\n\n  /** Cancelled */\n  | "Cancelled";\n\n/**\n * Order availability\n *\n * @State {"entity": "Order", "derivedFrom": {"state": "OrderStage", "map": {"Open": "Active", "Paid": "Done", "Cancelled": "Done"}}}\n */\nexport type OrderAvailability =\n  /** Active */\n  | "Active"\n\n  /** Done */\n  | "Done";\n`;
const marker = (data: string): string => `/**\n * Pay the order\n *\n * @UseCase ${data}\n */\nexport function implPay(): implPayAction {\n  return () => {};\n}\nexport type implPayAction = ActionHandler<void, void>;\n`;
const PAY = `{"actor": "Customer", "risk": true, "transitions": [{"state": "OrderStage", "from": "Open", "to": "Paid", "main": true}]}`;

/** An application of one use case in a temporary folder `app`; the results go next to it, so every case has its own. */
async function withApp(use: string, body: (root: string, build: () => { index: string; unproven: string }) => Promise<void>): Promise<void> {
  const base = mkdtempSync(join(tmpdir(), "explorer-transition-"));
  const root = join(base, "app");
  try {
    mkdirSync(root);
    writeFileSync(join(root, "order.ts"), ENTITY);
    writeFileSync(join(root, "pay.ts"), use);
    await body(root, () => {
      const out = join(base, "out");
      const outcome = run(["build", root, out]);
      assert.equal(outcome.code, 0, outcome.err);
      return { index: readFileSync(join(out, "index.html"), "utf8"), unproven: readFileSync(join(out, "unproven.html"), "utf8") };
    });
  } finally {
    rmSync(base, { recursive: true, force: true });
  }
}

/** Runs `implPay` on an order that moves `from` to `to`, observed as `state`. */
function pay(root: string, state: string, from: string | undefined, to: string | undefined, name = "a case"): Promise<void> {
  let value = from;
  return assertTransition({ root, useCase: "implPay", name, state, observe: () => value, act: () => void (value = to) });
}

test("a transition that is the one the marker writes passes, and the viewer then holds the use case as proven", async () => {
  await withApp(marker(PAY), async (root, build) => {
    await pay(root, "OrderStage", "Open", "Paid");
    const { unproven } = build();
    assert.doesNotMatch(unproven, /unproven-implPay/);
    assert.match(unproven, /Every risky use case has a passing transition test/);
    assert.ok(existsSync(join(root, "..", ".skeleto", "transitions", "implPay.json")));
  });
});

test("a transition other than the marker writes fails, names the use case and both moves, and the viewer holds the use case as unproven", async () => {
  await withApp(marker(PAY), async (root, build) => {
    await assert.rejects(pay(root, "OrderStage", "Open", "Cancelled"), /implPay: OrderStage moved Open -> Cancelled, but the marker writes Open -> Paid/);
    const { unproven } = build();
    assert.match(unproven, /id="unproven-implPay"/);
    assert.match(unproven, /transition test &quot;a case&quot; failed/);
  });
});

test("a risky use case without any test is unproven, and one that is not risky is never listed", async () => {
  await withApp(marker(PAY), async (_root, build) => {
    assert.match(build().unproven, /id="unproven-implPay"[\s\S]*no transition test has run/);
  });
  await withApp(marker(PAY.replace(`"risk": true`, `"risk": false`)), async (_root, build) => {
    assert.doesNotMatch(build().unproven, /unproven-implPay/);
  });
});

test("a marker changed after its test ran makes the result stale", async () => {
  await withApp(marker(PAY), async (root, build) => {
    await pay(root, "OrderStage", "Open", "Paid");
    writeFileSync(join(root, "pay.ts"), marker(PAY.replace(`"to": "Paid"`, `"to": "Cancelled"`)));
    assert.match(build().unproven, /the marker changed since its transition test ran/);
  });
});

test("every transition of the marker needs a passing case", async () => {
  const two = `{"actor": "Customer", "risk": true, "transitions": [{"state": "OrderStage", "from": "Open", "to": "Paid"}, {"state": "OrderStage", "from": "Open", "to": "Cancelled"}]}`;
  await withApp(marker(two), async (root, build) => {
    await pay(root, "OrderStage", "Open", "Paid", "pay");
    assert.match(build().unproven, /no test covers transition 2 of the marker/);
    await pay(root, "OrderStage", "Open", "Cancelled", "cancel");
    assert.doesNotMatch(build().unproven, /unproven-implPay/);
  });
});

test("the same name again replaces the earlier case instead of adding to it", async () => {
  await withApp(marker(PAY), async (root, build) => {
    await assert.rejects(pay(root, "OrderStage", "Open", "Cancelled"));
    await pay(root, "OrderStage", "Open", "Paid");
    const file = JSON.parse(readFileSync(join(root, "..", ".skeleto", "transitions", "implPay.json"), "utf8"));
    assert.deepEqual(file.cases.map((c: { name: string; passed: boolean }) => [c.name, c.passed]), [["a case", true]]);
    assert.doesNotMatch(build().unproven, /unproven-implPay/);
  });
});

test("a result file with a key this version does not know, as an earlier version may have written, is still read", async () => {
  await withApp(marker(PAY), async (root, build) => {
    await pay(root, "OrderStage", "Open", "Paid");
    const path = join(root, "..", ".skeleto", "transitions", "implPay.json");
    const file = JSON.parse(readFileSync(path, "utf8"));
    writeFileSync(path, JSON.stringify({ ...file, retired: [{ name: "old", passed: false }] }));
    assert.doesNotMatch(build().unproven, /unproven-implPay/);
    await pay(root, "OrderStage", "Open", "Paid", "after the old file");
    assert.doesNotMatch(build().unproven, /unproven-implPay/);
  });
});

test("a birth is from nothing, and a derived state is checked through the transitions of its source", async () => {
  const born = `{"actor": "Customer", "risk": true, "transitions": [{"state": "OrderStage", "from": null, "to": "Open"}, {"state": "OrderStage", "from": "Open", "to": "Paid"}]}`;
  await withApp(marker(born), async (root) => {
    await pay(root, "OrderStage", undefined, "Open", "birth");
    await pay(root, "OrderAvailability", undefined, "Active", "derived birth");
    await pay(root, "OrderAvailability", "Active", "Done", "derived move");
    await assert.rejects(pay(root, "OrderAvailability", "Done", "Active", "derived back"), /OrderAvailability moved Done -> Active/);
    await assert.rejects(pay(root, "OrderStage", "Paid", "Open", "backwards"), /OrderStage moved Paid -> Open/);
    await assert.rejects(pay(root, "Nothing", "Open", "Paid"), /Nothing is not a state/);
  });
});

test("check knows the key risk, rejects a value that is not true or false, and never reads results", () => {
  const ok = checkFiles({ "a.ts": useCase("implA", `{"actor": "Ann", "risk": true}`), "b.ts": useCase("implB", `{"actor": "Ann", "risk": false}`) });
  assert.deepEqual(messages(ok, "error"), []);
  const bad = messages(checkFiles({ "a.ts": useCase("implA", `{"actor": "Ann", "risk": "yes"}`), "b.ts": useCase("implB", `{"actor": "Ann", "risk": 1}`) }), "error");
  assert.ok(bad.some((message) => message.startsWith("implA:") && message.includes(`"risk" must be true or false`)));
  assert.ok(bad.some((message) => message.startsWith("implB:") && message.includes(`"risk" must be true or false`)));
});
