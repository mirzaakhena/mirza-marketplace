import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { mirroredTests, planOf } from "../src/plan.js";
import { run } from "../src/command.js";
import { readApp } from "../src/read.js";
import { readResults, resultsDir } from "../src/result.js";

const area = (title: string, data: string | undefined): string => `/**\n * ${title}\n *\n * Reason.\n${data === undefined ? "" : ` *\n * @Area ${data}\n`} */\n`;
const move = (from: string | null, to: string, main = false): string => `{"state": "Stage", "from": ${JSON.stringify(from)}, "to": "${to}"${main ? `, "main": true` : ""}}`;

/** A use case; `body` is its first line, `// TechDebt Planned` makes it a skeleton. */
function useCase(name: string, data: string, options: { transaction?: boolean; planned?: boolean } = {}): string {
  return `/**\n * ${name} title\n *\n * @UseCase ${data}\n${options.transaction === true ? " * @Transaction\n" : ""} */\nexport function ${name}(): ${name}Action {\n  return () => {\n${options.planned === true ? "    // TechDebt Planned Core: not built.\n" : ""}  };\n}\nexport type ${name}Action = ActionHandler<void, void>;\n`;
}

const STATE = `/**\n * Stage\n *\n * @State {"entity": "Thing", "phases": [{"title": "All", "members": ["Open", "Active", "Done"]}]}\n */\nexport type Stage = "Open" | "Active" | "Done";\n`;

const FILES: Record<string, string> = {
  "entity/stage.ts": STATE,
  "usecase/core/core.ts": area("Core area", `{"class": "Core"}`),
  "usecase/core/queries.ts": useCase("implBList", `{"actor": "Ann"}`) + useCase("implAList", `{"actor": "Ann"}`),
  "usecase/core/commands.ts":
    useCase("implNoMove", `{"actor": "Ann"}`, { transaction: true }) +
    useCase("implBranch", `{"actor": "Ann", "transitions": [${move("Active", "Done")}]}`, { transaction: true }) +
    useCase("implMainLate", `{"actor": "Ann", "transitions": [${move("Open", "Done", true)}]}`, { transaction: true }) +
    useCase("implMainEarly", `{"actor": "Ann", "transitions": [${move("Open", "Active", true)}]}`, { transaction: true }) +
    useCase("implBirth", `{"actor": "Ann", "transitions": [${move(null, "Open")}]}`, { transaction: true }) +
    useCase("implSkeleton", `{"actor": "Ann"}`, { planned: true }),
  "usecase/supp/supp.ts": area("Supporting area", `{"class": "Supporting"}`),
  "usecase/supp/queries.ts": useCase("implSuppList", `{"actor": "Ann"}`),
  "usecase/supp/commands.ts": useCase("implSuppSave", `{"actor": "Ann"}`, { transaction: true }),
  "usecase/gen/gen.ts": area("Generic area", `{"class": "Generic"}`),
  "usecase/gen/queries.ts": useCase("implGenList", `{"actor": "Ann"}`),
  "usecase/gen/commands.ts": useCase("implGenSave", `{"actor": "Ann"}`, { transaction: true }),
  "usecase/nofile/a.ts": useCase("implNoFile", `{"actor": "Ann"}`),
  "usecase/wrong/wrong.ts": area("Wrong", `{"class": "Strategic"}`),
  "usecase/wrong/a.ts": useCase("implWrongClass", `{"actor": "Ann"}`, { transaction: true }),
};

/** An application at `<tmp>/app/src` with a test folder and result files beside it, so the pairing of tests and the results are read the way a real build reads them. */
function withApp(files: Record<string, string>, extra: Record<string, string>, body: (src: string, out: string) => void): void {
  const base = mkdtempSync(join(tmpdir(), "explorer-plan-"));
  const src = join(base, "app", "src");
  try {
    for (const [path, text] of Object.entries(files)) {
      mkdirSync(dirname(join(src, path)), { recursive: true });
      writeFileSync(join(src, path), text);
    }
    for (const [path, text] of Object.entries(extra)) {
      mkdirSync(dirname(join(base, "app", path)), { recursive: true });
      writeFileSync(join(base, "app", path), text);
    }
    body(src, join(base, "out"));
  } finally {
    rmSync(base, { recursive: true, force: true });
  }
}

const result = (useCase: string, transitions: string, cases: string): string => `{"useCase": "${useCase}", "transitions": [${transitions}], "cases": [${cases}]}`;
const passed = (entry: number): string => `{"name": "c${entry}", "state": "Stage", "before": null, "after": null, "passed": true, "entry": ${entry}}`;

const names = (items: { phase: string; useCase: { name: string } }[]): string[] => items.map((item) => `${item.phase}: ${item.useCase.name}`);

test("the plan lists every use case in the order of the phases, then the order inside each phase", () => {
  withApp(FILES, {}, (src) => {
    const plan = planOf(readApp(src), new Map(), new Set());
    assert.deepEqual(names(plan), [
      "Core query: implAList", "Core query: implBList", "Core query: implSkeleton",
      "Core command: implBirth", "Core command: implMainEarly", "Core command: implMainLate", "Core command: implBranch", "Core command: implNoMove",
      "Supporting query: implSuppList", "Supporting command: implSuppSave",
      "Generic query: implGenList", "Generic command: implGenSave",
      "Unclassified: implNoFile", "Unclassified: implWrongClass",
    ]);
  });
});

test("status is computed from the code and the results: Planned, Built, Failing with its reason, Proven", () => {
  const extra = {
    ".skeleto/transitions/implBirth.json": result("implBirth", move(null, "Open"), passed(0)),
    // the marker of implBranch changed since its test ran
    ".skeleto/transitions/implBranch.json": result("implBranch", move("Open", "Done"), passed(0)),
    ".skeleto/transitions/implMainEarly.json": result("implMainEarly", move("Open", "Active", true), `{"name": "red", "state": "Stage", "before": null, "after": null, "passed": false, "entry": 0}`),
  };
  withApp(FILES, extra, (src) => {
    const plan = planOf(readApp(src), readResults(resultsDir(src)), new Set());
    const by = Object.fromEntries(plan.map((item) => [item.useCase.name, item]));
    assert.equal(by.implSkeleton?.status, "Planned");
    assert.equal(by.implBirth?.status, "Proven");
    assert.equal(by.implBirth?.done, true);
    assert.equal(by.implMainLate?.status, "Built", "no result at all is Built");
    assert.equal(by.implMainEarly?.status, "Failing");
    assert.match(by.implMainEarly?.reason ?? "", /"red" failed/);
    assert.equal(by.implBranch?.status, "Failing");
    assert.match(by.implBranch?.reason ?? "", /marker changed/);
  });
});

test("a use case without transitions is done only when it has its mirrored test in the test folder", () => {
  withApp(FILES, { "test/usecase/core/queries.test.ts": "" }, (src) => {
    const app = readApp(src);
    const mirrored = mirroredTests(src, app);
    assert.deepEqual([...mirrored].sort(), ["usecase/core/queries.ts"]);
    const by = Object.fromEntries(planOf(app, new Map(), mirrored).map((item) => [item.useCase.name, item]));
    assert.deepEqual([by.implAList?.status, by.implAList?.done, by.implAList?.reason], ["Built", true, "built and tested, no transitions to prove"]);
    assert.deepEqual([by.implSuppList?.status, by.implSuppList?.done], ["Built", false]);
    assert.match(by.implSuppList?.reason ?? "", /no test/);
  });
});

test("a directory not named src has no test folder, so no use case there is paired", () => {
  const base = mkdtempSync(join(tmpdir(), "explorer-plan-"));
  try {
    mkdirSync(join(base, "app", "other", "usecase", "core"), { recursive: true });
    mkdirSync(join(base, "app", "test", "usecase", "core"), { recursive: true });
    writeFileSync(join(base, "app", "other", "usecase", "core", "a.ts"), useCase("implA", `{"actor": "Ann"}`));
    writeFileSync(join(base, "app", "test", "usecase", "core", "a.test.ts"), "");
    assert.equal(mirroredTests(join(base, "app", "other"), readApp(join(base, "app", "other"))).size, 0);
  } finally {
    rmSync(base, { recursive: true, force: true });
  }
});

test("the plan page shows the summary, the order, the warning for unclassified areas, and the frame of every page", () => {
  withApp(FILES, { ".skeleto/transitions/implBirth.json": result("implBirth", move(null, "Open"), passed(0)) }, (src, out) => {
    const outcome = run(["build", src, out]);
    assert.equal(outcome.code, 0, outcome.err);
    const html = readFileSync(join(out, "plan.html"), "utf8");
    const index = readFileSync(join(out, "index.html"), "utf8");
    assert.match(index, /<a href="plan\.html"[^>]*>Plan<\/a>/, "the top bar links to the plan");
    assert.match(html, /<a href="plan\.html" class="on" aria-current="page">Plan<\/a>/);
    assert.match(html, /<p class="warn">The areas <code>nofile<\/code>, <code>wrong<\/code> have no area file or no valid class/);
    for (const phase of ["Core query", "Core command", "Supporting query", "Supporting command", "Generic query", "Generic command", "Unclassified"]) assert.match(html, new RegExp(`<h2>${phase} `), phase);
    const main = html.slice(html.indexOf("<main>"));
    assert.ok(main.indexOf("implBirth") < main.indexOf("implMainEarly") && main.indexOf("implMainEarly") < main.indexOf("implMainLate"), "birth, then the main path in state order");
    // one tab per phase with its count; the first phase that has use cases opens first; the phase table stays above the tabs and links to a tab
    for (const [phase, count] of [["Core query", 3], ["Core command", 5], ["Supporting query", 1], ["Supporting command", 1], ["Generic query", 1], ["Generic command", 1], ["Unclassified", 2]] as const) {
      const slug = phase.replace(/ /g, "-");
      assert.match(html, new RegExp(`<button role="tab" data-tab="${slug}"[^>]*>${phase}<span class="n">${count}</span></button>`), `tab ${phase}`);
      assert.match(html, new RegExp(`<section id="${slug}" data-tab="${slug}">`), `panel ${phase}`);
      assert.ok(html.indexOf(`<a href="#${slug}">`) < html.indexOf('role="tablist"'), `${phase} in the phase table above the tabs`);
    }
    assert.equal(html.match(/data-first="1"/g)?.length, 1);
    assert.match(html, /data-tab="Core-query" data-first="1"/);
    assert.match(html, /<b class="s-Proven">1<\/b>/);
    assert.match(html, /<b class="s-Planned">1<\/b>/);
    assert.match(html, /color-scheme:light dark/);
    assert.match(html, /name="viewport"/);
  });
});

test("when every area is classified there is no warning", () => {
  const files = Object.fromEntries(Object.entries(FILES).filter(([path]) => !path.startsWith("usecase/nofile") && !path.startsWith("usecase/wrong")));
  withApp(files, {}, (src, out) => {
    assert.equal(run(["build", src, out]).code, 0);
    assert.doesNotMatch(readFileSync(join(out, "plan.html"), "utf8"), /class="warn"/);
  });
});

test("the order of a mixed phase (Unclassified) does not depend on how the use cases are spread over files", () => {
  const cases = [
    ["implA", `{"actor": "Ann", "transitions": [${move("Active", "Done")}]}`, true],
    ["implB", `{"actor": "Ann"}`, false],
    ["implC", `{"actor": "Ann", "transitions": [${move(null, "Open")}]}`, true],
  ] as const;
  const orders = [[0, 1, 2], [1, 0, 2], [1, 2, 0], [2, 1, 0]];
  const seen = orders.map((order) => {
    const files: Record<string, string> = { "entity/stage.ts": STATE };
    order.forEach((index, at) => { const [name, data, transaction] = cases[index] as (typeof cases)[number]; files[`usecase/loose/${at}.ts`] = useCase(name, data, { transaction }); });
    let found: string[] = [];
    withApp(files, {}, (src) => { found = names(planOf(readApp(src), new Map(), new Set())); });
    return found;
  });
  for (const found of seen) assert.deepEqual(found, ["Unclassified: implB", "Unclassified: implC", "Unclassified: implA"]);
});
