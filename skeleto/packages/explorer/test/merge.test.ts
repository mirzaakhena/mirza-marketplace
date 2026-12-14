import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const ENTITY = `/**\n * Order\n *\n * @Entity {"invariants": []}\n */\nexport type Order = { readonly id: string };\n\n/**\n * Order stage\n *\n * @State {"entity": "Order"}\n */\nexport type OrderStage =\n  /** Open */\n  | "Open"\n\n  /** Paid */\n  | "Paid";\n`;
const pay = (transition: string): string =>
  `/**\n * Pay the order\n *\n * @UseCase {"actor": "Customer", "risk": true, "transitions": [${transition}]}\n */\nexport function implPay(): implPayAction {\n  return () => {};\n}\nexport type implPayAction = ActionHandler<void, void>;\n`;
const OPEN_PAID = `{"state": "OrderStage", "from": "Open", "to": "Paid", "main": true}`;

/** One test file's process: writes one case and exits, like node's one process per test file. */
function child(root: string, name: string): Promise<void> {
  const env = { ...process.env };
  delete env.NODE_TEST_CONTEXT; // a tsx --test child of a test run would print nothing
  return new Promise((resolve, reject) => {
    const proc = spawn(process.execPath, ["--import", "tsx", join(here, "merge_child.ts"), root, name], { cwd: join(here, ".."), env, stdio: "pipe" });
    let err = "";
    proc.stderr.on("data", (chunk) => (err += chunk));
    proc.on("close", (code) => (code === 0 ? resolve() : reject(new Error(`child ${name} exited ${code}: ${err}`))));
  });
}

async function withApp(body: (root: string, file: string) => Promise<void>): Promise<void> {
  const base = mkdtempSync(join(tmpdir(), "explorer-merge-"));
  const root = join(base, "app");
  try {
    mkdirSync(root);
    writeFileSync(join(root, "order.ts"), ENTITY);
    writeFileSync(join(root, "pay.ts"), pay(OPEN_PAID));
    await body(root, join(base, ".skeleto", "transitions", "implPay.json"));
  } finally {
    rmSync(base, { recursive: true, force: true });
  }
}

test("two test files of one use case, run one after the other, leave the cases of both", async () => {
  await withApp(async (root, file) => {
    await child(root, "open to paid");
    await child(root, "an open order is paid");
    const result = JSON.parse(readFileSync(file, "utf8"));
    assert.deepEqual(result.cases.map((c: { name: string }) => c.name), ["open to paid", "an open order is paid"]);
  });
});

test("test files run at the same time lose no case and leave no lock or temporary file", async () => {
  await withApp(async (root, file) => {
    const names = ["a", "b", "c", "d", "e", "f"];
    await Promise.all(names.map((name) => child(root, name)));
    const result = JSON.parse(readFileSync(file, "utf8"));
    assert.deepEqual(result.cases.map((c: { name: string }) => c.name).sort(), names);
    assert.deepEqual(readdirSync(join(file, "..")), ["implPay.json"]);
  });
});

test("a result written for an older marker is dropped, not merged", async () => {
  await withApp(async (root, file) => {
    await child(root, "old case");
    writeFileSync(join(root, "pay.ts"), pay(`${OPEN_PAID}, {"state": "OrderStage", "from": "Paid", "to": "Paid"}`));
    await child(root, "new case");
    const result = JSON.parse(readFileSync(file, "utf8"));
    assert.deepEqual(result.cases.map((c: { name: string }) => c.name), ["new case"]);
  });
});
