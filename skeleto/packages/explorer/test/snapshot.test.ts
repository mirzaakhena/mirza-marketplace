import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { VIEWS } from "../src/build.js";
import { run } from "../src/command.js";
import { mirroredTests } from "../src/plan.js";
import { readApp } from "../src/read.js";
import { unprovenRisky, type TransitionResult } from "../src/result.js";
import { fromSnapshot, toSnapshot, type Snapshot } from "../src/snapshot.js";
import type { App, Shape } from "../src/type.js";

const example = join(dirname(fileURLToPath(import.meta.url)), "..", "example");

function pagesOf(app: App, results: Map<string, TransitionResult>, mirrored: Set<string>): unknown {
  const unproven = unprovenRisky(app, results);
  const cards = VIEWS.flatMap((view) => view.cards(app, unproven, results));
  const keys = new Set(VIEWS.map((view) => view.key));
  return { cards, pages: VIEWS.flatMap((view) => view.pages(app, { has: (key) => keys.has(key), cards, unproven, results, mirrored })) };
}

test("a snapshot, through JSON, gives every viewer page exactly as the code does", () => {
  const app = readApp(example);
  const [first, second] = app.useCases.filter((u) => u.risk);
  assert.ok(first !== undefined && second !== undefined);
  // one result that matches its marker and one that is stale: both must survive
  const results = new Map<string, TransitionResult>([
    [first.name, { useCase: first.name, transitions: first.data.transitions, cases: [{ name: "ok", state: "S", before: null, after: "A", passed: true, entry: 0 }] }],
    [second.name, { useCase: second.name, transitions: [], cases: [] }],
  ]);
  const mirrored = new Set([first.file]);
  const back = fromSnapshot(JSON.parse(JSON.stringify(toSnapshot(app, results, mirrored))) as Snapshot);
  assert.deepEqual(back.results, results);
  assert.deepEqual(back.mirrored, mirrored);
  assert.deepEqual(pagesOf(back.app, back.results, back.mirrored), pagesOf(app, results, mirrored));
  assert.deepEqual(mirroredTests(example, app), new Set());
});

test("contracts are written as type text on their use case, and a named type once", () => {
  const app = readApp(example);
  const useCase = app.useCases[0];
  assert.ok(useCase !== undefined);
  const alias: Shape = { kind: "alias", line: 1, name: "Money", file: "money.ts", shape: { kind: "object", line: 1, fields: [{ name: "amount", line: 1, shape: { kind: "plain", line: 1, text: "number" } }] } };
  const contract = { useCase: useCase.name, file: useCase.file, line: 3 };
  app.contracts = [
    { ...contract, name: "In", role: "Request", shape: { kind: "object", line: 3, fields: [{ name: "price", line: 3, shape: alias }, { name: "tags", line: 3, shape: { kind: "list", line: 3, item: { kind: "either", line: 3, members: [{ kind: "plain", line: 3, text: "string" }, { kind: "plain", line: 3, text: "number" }] } } }] } },
    { ...contract, name: "Out", role: "Response", file: "other.ts", shape: alias },
  ];
  const snapshot = toSnapshot(app, new Map(), new Set());
  assert.deepEqual(snapshot.useCases[0]?.request, { name: "In", line: 3, type: "{ price: Money; tags: (string | number)[] }" });
  assert.deepEqual(snapshot.useCases[0]?.response, { name: "Out", line: 3, file: "other.ts", type: "Money" });
  assert.deepEqual(snapshot.types, { Money: "{ amount: number }" });
  assert.ok(!("contracts" in snapshot));
});

test("the snapshot command writes one file, and query --from warns once the code has moved on", () => {
  const root = mkdtempSync(join(tmpdir(), "explorer-snapshot-"));
  try {
    const src = join(root, "src");
    cpSync(example, src, { recursive: true });
    const git = (...args: string[]) => execFileSync("git", ["-C", root, "-c", "user.name=t", "-c", "user.email=t@t", "-c", "commit.gpgsign=false", ...args], { stdio: "ignore" });
    git("init");
    git("add", ".");
    git("commit", "-m", "x");
    const file = join(root, "snapshot.json");
    assert.equal(run(["snapshot", src, "-o", file]).code, 0);
    const saved = JSON.parse(readFileSync(file, "utf8")) as Snapshot;
    assert.equal(saved.schemaVersion, 1);
    assert.equal(saved.source?.dirty, false);
    assert.equal(run(["query", "overview", "--from", file, "--dir", src]).err, "");
    writeFileSync(join(src, "added.ts"), "export const a = 1;\n");
    const stale = run(["query", "overview", "--from", file, "--dir", src]);
    assert.equal(stale.code, 0);
    assert.match(stale.err, /the code has changed since the snapshot was taken/);
    writeFileSync(file, "{}");
    assert.match(run(["query", "overview", "--from", file]).err, /is not a snapshot of schemaVersion 1/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
