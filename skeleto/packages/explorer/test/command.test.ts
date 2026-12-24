import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { run } from "../src/command.js";

const here = dirname(fileURLToPath(import.meta.url));
const example = join(here, "..", "example");

test("read prints what is read as text, with a section per kind", () => {
  const outcome = run(["read", example]);
  assert.equal(outcome.code, 0);
  for (const heading of ["Use cases (16)", "Gateways (11)", "Entities (7)", "States (4)", "Value types (1)", "Domain functions (9)", "Comment markers ("]) assert.ok(outcome.out.includes(heading), heading);
  assert.ok(outcome.out.includes("implApproveLoan: Pustakawan menyetujui peminjaman"));
  assert.ok(outcome.out.includes("transition: LoanStage Requested -> Borrowed (main)"));
  assert.ok(outcome.out.includes("TechDebt Planned Loans:"));
});

test("read --json prints the same data as JSON", () => {
  const outcome = run(["read", example, "--json"]);
  assert.equal(outcome.code, 0);
  const app = JSON.parse(outcome.out);
  assert.equal(app.useCases.length, 16);
  assert.equal(app.states.length, 4);
});

test("check on the example finds no error, exits 0 and ends with the summary line", () => {
  const outcome = run(["check", example]);
  assert.equal(outcome.code, 0);
  assert.match(outcome.out, /(^|\n)0 error\(s\), \d+ warning\(s\)\n$/);
  assert.doesNotMatch(outcome.out, /^error /m);
});

test("check exits 1 on an error and 0 on a warning only", () => {
  const root = mkdtempSync(join(tmpdir(), "explorer-command-"));
  try {
    const usecase = (name: string, actor: string): string => `/**\n * T\n *\n * @UseCase {"actor": "${actor}"}\n */\nexport function ${name}(): ${name}Action {\n  return () => {};\n}\nexport type ${name}Action = ActionHandler<void, void>;\n`;
    writeFileSync(join(root, "a.ts"), usecase("implA", "Ann") + usecase("implB", "Ann") + usecase("implC", "Bob"));
    const warned = run(["check", root]);
    assert.equal(warned.code, 0);
    assert.match(warned.out, /warning .*implC/);
    writeFileSync(join(root, "b.ts"), usecase("implD", "ann"));
    const failed = run(["check", root]);
    assert.equal(failed.code, 1);
    assert.match(failed.out, /error .*several ways/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("anything that is not a command, or has the wrong arguments, is a usage error", () => {
  assert.equal(run(["build", example]).code, 2);
  assert.equal(run(["build", example, "out", "more"]).code, 2);
  assert.equal(run(["check"]).code, 2);
  assert.equal(run(["frobnicate"]).code, 2);
  assert.equal(run([]).code, 2);
  assert.equal(run(["read", "a", "b"]).code, 2);
  assert.equal(run(["read", "--bogus"]).code, 2);
  assert.match(run([]).err, /usage: skeleto-explorer/);
});

test("read on a directory that does not exist fails with a message", () => {
  const outcome = run(["read", join(here, "no-such-directory")]);
  assert.equal(outcome.code, 1);
  assert.match(outcome.err, /skeleto-explorer read:/);
});

test("the bin runs from the command line", () => {
  const env = { ...process.env };
  delete env.NODE_TEST_CONTEXT;
  const child = spawnSync(join(here, "..", "..", "..", "node_modules", ".bin", "tsx"), [join(here, "..", "src", "cli.ts"), "read", example, "--json"], { encoding: "utf8", env });
  assert.equal(child.status, 0);
  assert.equal(JSON.parse(child.stdout).entities.length, 7);
});

test("build reports its progress, one line for each step, while it works", () => {
  const out = mkdtempSync(join(tmpdir(), "explorer-progress-"));
  try {
    const lines: string[] = [];
    assert.equal(run(["build", example, out], (line) => lines.push(line)).code, 0);
    assert.ok(lines.some((l) => l.startsWith("reading ")));
    assert.ok(lines.includes("building components"), "a view is named before it runs");
    assert.ok(lines.includes("wrote components.html"));
    assert.ok(lines.indexOf("building components") < lines.indexOf("wrote index.html"), "all views are built, then the pages are written");
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
});
