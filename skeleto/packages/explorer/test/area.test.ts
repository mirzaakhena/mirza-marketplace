import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { run } from "../src/command.js";
import { readApp } from "../src/read.js";
import { checkFiles, messages, useCase } from "./check_fixture.js";

function areaFile(title: string, reason: string, data: string | undefined, extra = ""): string {
  return `/**\n * ${title}\n *\n * ${reason}\n${data === undefined ? "" : ` *\n * @Area ${data}\n`} */\n${extra}`;
}

const CORE = areaFile("Loans", "Lending is the purpose of the application.", `{"class": "Core"}`);

function areaErrors(files: Record<string, string>): string[] {
  return messages(checkFiles(files), "error").filter((message) => /^(loan|fine|identity):/.test(message));
}

test("an area folder without an area file is an error naming the area and the file to add", () => {
  const errors = areaErrors({ "usecase/loan/do_it.ts": useCase("implDoIt", `{"actor": "Ann"}`) });
  assert.equal(errors.length, 1, errors.join("\n"));
  assert.ok(errors[0]?.startsWith("loan:") && errors[0].includes("usecase/loan/loan.ts"), errors[0]);
});

test("an area file named like another folder does not count; only <area>/<area>.ts does", () => {
  const errors = areaErrors({ "usecase/loan/area.ts": CORE, "usecase/loan/do_it.ts": useCase("implDoIt", `{"actor": "Ann"}`) });
  assert.equal(errors.length, 1, errors.join("\n"));
  assert.ok(errors[0]?.startsWith("loan:"));
});

test("an area file without a class is an error, with the marker missing or without the key", () => {
  for (const data of [undefined, "{}"]) {
    const errors = areaErrors({ "usecase/loan/loan.ts": areaFile("Loans", "Reason.", data) });
    assert.equal(errors.length, 1, `${data}: ${errors.join("\n")}`);
    assert.ok(errors[0]?.startsWith("loan:") && errors[0].includes("no class"), errors[0]);
  }
});

test("a class that is not exactly Core, Supporting or Generic is an error naming the area and the value", () => {
  for (const [data, shown] of [[`{"class": "core"}`, "core"], [`{"class": "Strategic"}`, "Strategic"], [`{"class": 3}`, "3"], [`{"class": ["Core"]}`, `["Core"]`]] as const) {
    const errors = areaErrors({ "usecase/loan/loan.ts": areaFile("Loans", "Reason.", data) });
    assert.equal(errors.length, 1, `${data}: ${errors.join("\n")}`);
    assert.ok(errors[0]?.startsWith("loan:") && errors[0].includes(shown) && errors[0].includes("Core, Supporting, Generic"), errors[0]);
  }
});

test("a marker with invalid JSON or data that is not an object is an error naming the area", () => {
  for (const data of [`{"class": `, "Core"]) {
    const errors = areaErrors({ "usecase/loan/loan.ts": areaFile("Loans", "Reason.", data) });
    assert.ok(errors.length >= 1 && errors.every((message) => message.startsWith("loan:")), `${data}: ${errors.join("\n")}`);
  }
});

test("the three classes pass, and an area folder that holds only its area file passes without a use case", () => {
  const files = {
    "usecase/loan/loan.ts": CORE,
    "usecase/loan/do_it.ts": useCase("implDoIt", `{"actor": "Ann"}`),
    "usecase/fine/fine.ts": areaFile("Fines", "Needed, but not the purpose.", `{"class": "Supporting"}`),
    "usecase/identity/identity.ts": areaFile("Identity", "Solved elsewhere.", `{"class": "Generic"}`),
  };
  assert.deepEqual(messages(checkFiles(files), "error"), []);
  const root = mkdtempSync(join(tmpdir(), "explorer-area-"));
  try {
    for (const [path, text] of Object.entries(files)) {
      mkdirSync(dirname(join(root, path)), { recursive: true });
      writeFileSync(join(root, path), text);
    }
    const areas = readApp(root).areas;
    assert.deepEqual(areas.map((area) => [area.name, area.class, area.title, area.file]), [
      ["fine", "Supporting", "Fines", "usecase/fine/fine.ts"],
      ["identity", "Generic", "Identity", "usecase/identity/identity.ts"],
      ["loan", "Core", "Loans", "usecase/loan/loan.ts"],
    ]);
    assert.equal(areas[2]?.description, "Lending is the purpose of the application.");
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("a use case directly in usecase/ is a warning and not an error; a fixture without usecase/ has no area", () => {
  const loose = checkFiles({ "usecase/do_it.ts": useCase("implDoIt", `{"actor": "Ann"}`) });
  assert.deepEqual(messages(loose, "error").filter((message) => message.startsWith("implDoIt:") && message.includes("area")), []);
  const warnings = messages(loose, "warning").filter((message) => message.includes("area folder"));
  assert.equal(warnings.length, 1);
  assert.ok(warnings[0]?.startsWith("implDoIt:"));
  assert.deepEqual(messages(checkFiles({ "other/do_it.ts": useCase("implDoIt", `{"actor": "Ann"}`) }), "warning").filter((message) => message.includes("area folder")), []);
});

test("a decision written in an area file is a decision of the code, and another area may cite it by its id", () => {
  const files = {
    "usecase/loan/loan.ts": areaFile("Loans", "Reason.", `{"class": "Core"}`, `// Decision 5BATGJ (Recommendation): How long is a loan? => Fourteen days. Decided by the owner 2026-12-04.\n`),
    "usecase/fine/fine.ts": areaFile("Fines", "Reason, and the loan period of (:5BATGJ) sets when a fine starts.", `{"class": "Supporting"}`),
  };
  assert.deepEqual(messages(checkFiles(files), "error"), []);
});

test("the Areas page lists each area with class, reason and decisions, and says so for an area without use cases; the use case page names its area", () => {
  const files: Record<string, string> = {
    "usecase/loan/loan.ts": areaFile("Loans", "Lending is the purpose.", `{"class": "Core"}`, `// Decision 5BATGJ (Recommendation): How long is a loan? => Fourteen days.\n`),
    "usecase/loan/do_it.ts": useCase("implDoIt", `{"actor": "Ann"}`),
    "usecase/identity/identity.ts": areaFile("Identity", "Solved elsewhere.", `{"class": "Generic"}`),
  };
  const root = mkdtempSync(join(tmpdir(), "explorer-area-"));
  const out = mkdtempSync(join(tmpdir(), "explorer-area-out-"));
  try {
    for (const [path, text] of Object.entries(files)) {
      mkdirSync(dirname(join(root, path)), { recursive: true });
      writeFileSync(join(root, path), text);
    }
    const outcome = run(["build", root, out]);
    assert.equal(outcome.code, 0, outcome.err);
    const page = readFileSync(join(out, "areas.html"), "utf8");
    assert.match(page, /<h1>Areas<\/h1>/);
    assert.match(page, /<details class="area" id="loan"><summary><h2>Loans <span class="muted id">loan<\/span> <b class="class">Core<\/b><\/h2><span class="muted">1 use case<\/span><\/summary>/);
    assert.match(page, /Lending is the purpose\./);
    assert.match(page, /<code class="id">5BATGJ<\/code> How long is a loan\? <b>=><\/b> Fourteen days\./);
    assert.match(page, /<h4>Ann <span class="muted">1<\/span><\/h4><ul class="plain"><li><a href="sequence.html#implDoIt">Title of implDoIt<\/a><\/li><\/ul>/);
    assert.match(page, /<details class="area" id="identity"><summary><h2>Identity <span class="muted id">identity<\/span> <b class="class">Generic<\/b><\/h2><span class="muted">0 use cases<\/span><\/summary>/);
    assert.ok(!/<details[^>]* open/.test(page), "every area is closed when the page opens");
    assert.match(page, /No use cases yet, assumed to exist\./);
    const tab = (id: string): string => page.split(`<section data-tab="${id}">`)[1]?.split(/<section data-tab=|<script/)[0] ?? "";
    assert.match(page, /<button role="tab" data-tab="Core" data-first="1" aria-selected="false">Core<span class="n">1<\/span><\/button>/);
    assert.match(page, /<button role="tab" data-tab="Supporting" aria-selected="false">Supporting<span class="n">0<\/span><\/button>/);
    assert.match(page, /<button role="tab" data-tab="Generic" aria-selected="false">Generic<span class="n">1<\/span><\/button>/);
    assert.ok(!page.includes('data-tab="none"'), "no tab for unclassified areas when there are none");
    assert.ok(tab("Core").includes("Loans") && !tab("Core").includes("Identity"));
    assert.ok(tab("Generic").includes("Identity") && !tab("Generic").includes("Loans"));
    assert.match(tab("Supporting"), /No Supporting area yet\./);
    assert.match(readFileSync(join(out, "index.html"), "utf8"), /<a href="areas.html"/);
    assert.match(readFileSync(join(out, "sequence.html"), "utf8"), /Area <a href="areas.html#loan">Loans<\/a>, Core/);
  } finally {
    rmSync(root, { recursive: true, force: true });
    rmSync(out, { recursive: true, force: true });
  }
});

test("an application without area folders still builds an Areas page that says there is none", () => {
  const root = mkdtempSync(join(tmpdir(), "explorer-area-"));
  const out = mkdtempSync(join(tmpdir(), "explorer-area-out-"));
  try {
    writeFileSync(join(root, "a.ts"), useCase("implA", `{"actor": "Ann"}`));
    assert.equal(run(["build", root, out]).code, 0);
    assert.match(readFileSync(join(out, "areas.html"), "utf8"), /No area folder\./);
  } finally {
    rmSync(root, { recursive: true, force: true });
    rmSync(out, { recursive: true, force: true });
  }
});

test("an area without a class, or with an unknown one, shows in its own tab", () => {
  const root = mkdtempSync(join(tmpdir(), "explorer-area-"));
  const out = mkdtempSync(join(tmpdir(), "explorer-area-out-"));
  try {
    mkdirSync(join(root, "usecase/loan"), { recursive: true });
    mkdirSync(join(root, "usecase/misc"), { recursive: true });
    writeFileSync(join(root, "usecase/loan/loan.ts"), areaFile("Loans", "Reason.", `{"class": "Core"}`));
    writeFileSync(join(root, "usecase/misc/misc.ts"), areaFile("Misc", "Odd.", `{"class": "Weird"}`));
    run(["build", root, out]);
    const page = readFileSync(join(out, "areas.html"), "utf8");
    assert.match(page, /<button role="tab" data-tab="none" aria-selected="false">No class<span class="n">1<\/span><\/button>/);
    assert.match(page, /<section data-tab="none"><details class="area" id="misc">/);
  } finally {
    rmSync(root, { recursive: true, force: true });
    rmSync(out, { recursive: true, force: true });
  }
});

test("the Areas page groups the use cases of an area by actor, named and ordered like the Actors page", () => {
  const files: Record<string, string> = {
    "usecase/loan/loan.ts": CORE,
    "usecase/loan/a.ts": useCase("implA", `{"actor": "Zed"}`),
    "usecase/loan/b.ts": useCase("implB", `{"actor": "anyone"}`),
    "usecase/loan/c.ts": useCase("implC", `{}`),
    "usecase/loan/d.ts": useCase("implD", `{"actor": "Zed"}`),
  };
  const root = mkdtempSync(join(tmpdir(), "explorer-area-"));
  const out = mkdtempSync(join(tmpdir(), "explorer-area-out-"));
  try {
    for (const [path, text] of Object.entries(files)) {
      mkdirSync(dirname(join(root, path)), { recursive: true });
      writeFileSync(join(root, path), text);
    }
    const outcome = run(["build", root, out]);
    assert.equal(outcome.code, 0, outcome.err);
    const headings = [...readFileSync(join(out, "areas.html"), "utf8").matchAll(/<h4>(.*?) <span class="muted">(\d+)<\/span><\/h4>/g)].map((m) => `${m[1]} ${m[2]}`);
    const actors = [...readFileSync(join(out, "index.html"), "utf8").matchAll(/data-tab="actor-\d+"[^>]*>(.*?)<span class="n">(\d+)/g)].map((m) => `${m[1]} ${m[2]}`);
    assert.deepEqual(headings, ["? 1", "Anyone 1", "Zed 2"]);
    assert.deepEqual(actors, headings);
    const page = readFileSync(join(out, "areas.html"), "utf8");
    const tabs = [...page.matchAll(/<button type="button" role="tab" data-actor="\d+" aria-selected="false">(.*?)<span class="n">(\d+)/g)].map((m) => `${m[1]} ${m[2]}`);
    assert.deepEqual(tabs, headings);
  } finally {
    rmSync(root, { recursive: true, force: true });
    rmSync(out, { recursive: true, force: true });
  }
});
