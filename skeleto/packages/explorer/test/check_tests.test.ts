import assert from "node:assert/strict";
import { test } from "node:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { run } from "../src/command.js";
import { checkTests } from "../src/check/tests.js";

/** An application project in a temporary folder: `files` are paths from the project root, so `src/` and `test/` sit side by side as they do in an application. */
function inProject<T>(files: Record<string, string>, body: (src: string) => T): T {
  const root = mkdtempSync(join(tmpdir(), "explorer-tests-"));
  try {
    mkdirSync(join(root, "src"), { recursive: true });
    for (const [path, text] of Object.entries(files)) {
      mkdirSync(dirname(join(root, path)), { recursive: true });
      writeFileSync(join(root, path), text);
    }
    return body(join(root, "src"));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}
const lines = (src: string): string[] => checkTests(src).map((finding) => `${finding.severity} ${finding.file}: ${finding.message}`);

test("a test at the mirrored path of its source passes, whatever the layer", () => {
  const files = { "src/usecase/stock/stock_transfer.ts": "", "src/entity/stock.ts": "", "src/gateway/memory/stock.ts": "", "test/usecase/stock/stock_transfer.test.ts": "", "test/entity/stock.test.ts": "", "test/gateway/memory/stock.test.ts": "" };
  assert.deepEqual(inProject(files, lines), []);
});

test("a test under test/ without a source file at its mirrored path is an orphan error naming the file", () => {
  const found = inProject({ "src/usecase/a.ts": "", "test/usecase/a.test.ts": "", "test/usecase/b.test.ts": "", "test/stray.test.ts": "" }, lines);
  assert.equal(found.length, 2);
  assert.ok(found.some((line) => line.startsWith("error ../test/usecase/b.test.ts:") && line.includes("src/usecase/b.ts")));
  assert.ok(found.some((line) => line.includes("../test/stray.test.ts")));
});

test("a test still inside src/ is an error naming the file and its new place under test/", () => {
  const found = inProject({ "src/usecase/a.ts": "", "src/usecase/a.test.ts": "" }, lines);
  assert.equal(found.length, 1);
  assert.ok(found[0]?.includes("usecase/a.test.ts") && found[0].includes("test/usecase/a.test.ts"));
});

test("helper files that are not tests, a missing test, a missing test folder and a main.test.ts at the root are not reported", () => {
  assert.deepEqual(inProject({ "src/a.ts": "", "test/seed.ts": "", "test/fixtures/data.ts": "", "main.test.ts": "" }, lines), []);
  assert.deepEqual(inProject({ "src/a.ts": "" }, lines), []);
});

test("a directory not named src has no test folder beside it", () => {
  const root = mkdtempSync(join(tmpdir(), "explorer-tests-"));
  try {
    mkdirSync(join(root, "app"));
    mkdirSync(join(root, "test"));
    writeFileSync(join(root, "test", "x.test.ts"), "");
    assert.deepEqual(checkTests(join(root, "app")), []);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("check exits 1 on an orphan test and names the file", () => {
  const outcome = inProject({ "src/a.ts": "", "test/gone.test.ts": "" }, (src) => run(["check", src]));
  assert.equal(outcome.code, 1);
  assert.ok(outcome.out.includes("test/gone.test.ts"));
});
