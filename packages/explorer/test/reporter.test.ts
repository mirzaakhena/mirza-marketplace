import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { after, before, test } from "node:test";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "..", "..", "..");
const tsx = join(root, "node_modules", ".bin", "tsx");
// A reporter is loaded by node itself, before tsx can map `.js` imports to `.ts`, so the test runs the compiled reporter, as an application does.
const built = mkdtempSync(join(tmpdir(), "live-build-"));
const reporter = join(built, "packages", "explorer", "src", "reporter.js");
before(() => {
  const tsc = spawnSync(join(root, "node_modules", ".bin", "tsc"), ["-p", join(here, "..", "tsconfig.build.json"), "--outDir", built], { encoding: "utf8" });
  assert.equal(tsc.status, 0, tsc.stdout + tsc.stderr);
});
after(() => rmSync(built, { recursive: true, force: true }));

const FIXTURE = `import { test, describe } from "node:test";
import assert from "node:assert/strict";
describe("group", () => { describe("inner", () => { test("passes", () => {}); }); test("beside", () => {}); });
test("dup", () => {});
test("dup", () => {});
for (const n of [1, 2]) test("loop", () => {});
test("slow", async () => { await new Promise((r) => setTimeout(r, 1500)); });
test("fails", () => { assert.equal(1, 2); });
test("skipped", { skip: true }, () => {});
test("todo", { todo: true }, () => {});
`;

type Msg = { business?: boolean; text?: string; passed?: boolean; id: number; group: string; name: string; state: string; durationMs?: number; message?: string; done?: boolean; gone?: boolean };

/** Runs the fixture under the reporter (a child of its own: the inherited test context would silence it). Returns what the page would have been sent, and what the terminal saw. */
async function runLive(env: Record<string, string>, extra: Record<string, string> = {}): Promise<{ msgs: Msg[]; html: string; out: string; code: number | null; refusedAfter: boolean }> {
  const dir = mkdtempSync(join(tmpdir(), "live-"));
  try {
    writeFileSync(join(dir, "a.test.ts"), FIXTURE);
    writeFileSync(join(dir, "b.test.ts"), `import { test } from "node:test";\ntest("other", () => {});\n`);
    for (const [name, text] of Object.entries(extra)) writeFileSync(join(dir, name), text);
    const childEnv = { ...process.env, ...env };
    delete childEnv.NODE_TEST_CONTEXT;
    const child = spawn(tsx, ["--test", "--test-reporter=spec", "--test-reporter-destination=stdout", `--test-reporter=${reporter}`, "--test-reporter-destination=stdout", "a.test.ts", "b.test.ts", ...Object.keys(extra)], { cwd: dir, env: childEnv });
    let out = "";
    const code = new Promise<number | null>((resolve) => child.on("close", resolve));
    const url = await new Promise<string>((resolve) => { child.stdout.on("data", (c: Buffer) => { out += c.toString(); const m = /Live tests: (\S+)/.exec(out); if (m?.[1] !== undefined) resolve(m[1]); }); child.on("close", () => resolve("")); });
    if (url === "") return { msgs: [], html: "", out, code: await code, refusedAfter: false };
    const html = await (await fetch(url)).text();
    const msgs: Msg[] = [];
    const res = await fetch(`${url}events`);
    const reader = res.body!.getReader(), decoder = new TextDecoder();
    let buffer = "";
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value);
      for (const part of buffer.split("\n\n").slice(0, -1)) msgs.push(JSON.parse(part.replace(/^data: /, "")));
      buffer = buffer.slice(buffer.lastIndexOf("\n\n") + 2);
    }
    const exit = await code;
    const refusedAfter = await fetch(url).then(() => false, () => true);
    return { msgs, html, out, code: exit, refusedAfter };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test("the live reporter sends start, pass, fail, skip, todo and duration, and the terminal output stays", async () => {
  const run = await runLive({});
  const last = new Map<number, Msg>();
  for (const m of run.msgs) { if (m.gone) last.delete(m.id); else if (!m.done) last.set(m.id, m); }
  const byName = (name: string): Msg | undefined => [...last.values()].find((m) => m.name === name);
  assert.equal(byName("group > inner > passes")?.state, "pass");
  assert.equal(byName("group > beside")?.state, "pass");
  assert.equal(byName("fails")?.state, "fail");
  assert.ok(byName("fails")?.message?.includes("1 !== 2") || byName("fails")?.message?.includes("Expected"), byName("fails")?.message);
  assert.equal(byName("skipped")?.state, "skip");
  assert.equal(byName("todo")?.state, "todo");
  assert.ok((byName("slow")?.durationMs ?? 0) >= 1000);
  assert.equal(byName("group"), undefined, "a suite has no box");
  assert.equal(byName("group > inner > passes")?.group, "a.test.ts");
  // A box must be seen running before it is seen passed: node 22 sends test:start only after the test, so running comes from test:dequeue.
  const slow = run.msgs.filter((m) => m.name === "slow").map((m) => m.state);
  assert.ok(slow.includes("running") && slow.indexOf("running") < slow.indexOf("pass"), slow.join());
  assert.deepEqual([...last.values()].filter((m) => m.name === "dup" || m.name === "loop").map((m) => `${m.name}:${m.state}`).sort(), ["dup:pass", "dup:pass", "loop:pass", "loop:pass"]);
  assert.equal(byName("other")?.group, "b.test.ts");
  assert.deepEqual([...last.values()].filter((m) => m.state === "queued" || m.state === "running"), [], "no box stays grey or running after the run");
  assert.equal(last.size, 11, "one box per test: no box for a suite or for a file");
  assert.equal(run.msgs.at(-1)?.done, true);
  assert.ok(run.out.includes("✖ fails") || run.out.includes("fails"), "the usual terminal reporter still prints");
  assert.notEqual(run.code, 0, "a failing test still fails the run");
});

test("the live page is its own page with boxes, a detail panel, a failed panel and server-sent events", async () => {
  const run = await runLive({});
  for (const part of ['id="groups"', 'id="detail"', 'id="fails"', "new EventSource", "scrollIntoView", ".s-running"]) assert.ok(run.html.includes(part), part);
  assert.ok(!run.html.includes("index.html"), "not linked to the static viewer");
});

test("the server stops when the run ends", async () => {
  const run = await runLive({});
  assert.equal(run.refusedAfter, true);
});

test("SKELETO_LIVE=0 switches the live viewer off and prints nothing of it", async () => {
  const run = await runLive({ SKELETO_LIVE: "0" });
  assert.equal(run.msgs.length, 0);
  assert.ok(!run.out.includes("Live tests"));
  assert.ok(run.out.includes("fails"));
});

// What assertTransition writes, as the helper writes it (one file per use case, cases with `at`); the child process stands in for a test file of the application.
const HELPER_FIXTURE = `import { test } from "node:test";
import { mkdirSync, writeFileSync } from "node:fs";
test("proves", async () => {
  mkdirSync(".skeleto/transitions", { recursive: true });
  const at = Date.now();
  const cases = [
    { name: "old", state: "FineStatus", before: "Unpaid", after: "Waived", passed: true, at: 1 },
    { name: "paid", state: "FineStatus", before: "Unpaid", after: "Paid", passed: true, at },
    { name: "bad", state: "FineStatus", before: "Unpaid", after: null, passed: false, message: "PayFine: moved wrongly", at },
  ];
  writeFileSync(".skeleto/transitions/implPayFine.json", JSON.stringify({ useCase: "implPayFine", transitions: [], cases }));
  await new Promise((r) => setTimeout(r, 800));
});
test("after the proof", () => {});
`;

test("the live viewer shows the transitions the helper writes, in business words, while the run goes, and not those of an earlier run", async () => {
  const run = await runLive({}, { "c.test.ts": HELPER_FIXTURE });
  const events = run.msgs.filter((m) => m.business);
  assert.deepEqual(events.map((m) => m.text), [
    "PayFine: FineStatus Unpaid -> Paid proven",
    "PayFine: FineStatus Unpaid -> (none) not proven",
  ]);
  assert.deepEqual(events.map((m) => m.passed), [true, false]);
  assert.ok((events[1] as { message?: string }).message?.includes("moved wrongly"));
  assert.ok(run.msgs.indexOf(events[1]!) < run.msgs.findIndex((m) => m.name === "after the proof" && m.state === "pass"), "the event arrives before the run is over");
  assert.ok(run.html.includes('id="events"'));
});
