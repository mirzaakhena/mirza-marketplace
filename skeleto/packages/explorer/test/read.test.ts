import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { readApp } from "../src/read.js";

const here = dirname(fileURLToPath(import.meta.url));
const example = join(here, "..", "example");
const golden = join(here, "example.expected.json");

/** Writes the files to a temporary directory, one per case, reads it, and removes it. */
function withFixture<T>(files: Record<string, string>, body: (directory: string) => T): T {
  const directory = mkdtempSync(join(tmpdir(), "explorer-"));
  try {
    for (const [path, content] of Object.entries(files)) {
      mkdirSync(dirname(join(directory, path)), { recursive: true });
      writeFileSync(join(directory, path), content);
    }
    return body(directory);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}

test("the library example reads as the expected data (UPDATE_GOLDEN=1 rewrites it)", () => {
  const actual = JSON.parse(JSON.stringify(readApp(example)));
  if (process.env.UPDATE_GOLDEN === "1") writeFileSync(golden, `${JSON.stringify(actual, null, 2)}\n`);
  assert.deepEqual(actual, JSON.parse(readFileSync(golden, "utf8")));
});

test("the library example has the parts the ticket names, checked apart from the golden file", () => {
  const app = readApp(example);
  assert.deepEqual(
    [app.useCases.length, app.gateways.length, app.entities.length, app.states.length, app.valueTypes.length, app.domainFunctions.length],
    [16, 11, 7, 4, 1, 9], // 6 domain functions plus the 3 controller functions, which the explorer lists as plain functions until it has a controller list
  );
  const approve = app.useCases.find((u) => u.name === "implApproveLoan");
  assert.equal(approve?.title, "Pustakawan menyetujui peminjaman");
  assert.equal(approve?.data.actor, "Pustakawan");
  assert.deepEqual(approve?.data.transitions, [{ state: "LoanStage", from: "Requested", to: "Borrowed", main: true }]);
  assert.deepEqual(approve?.calls.map((c) => `${c.param}.${c.method}`), ["findLoan.findLoan", "saveLoan.saveLoan", "scheduleReminder.scheduleReminder"]);
  assert.equal(app.useCases.find((u) => u.name === "implExtendLoan")?.planned, true);
  assert.equal(app.useCases.filter((u) => u.planned).length, 1);
  assert.deepEqual(app.useCases.filter((u) => u.skeleton).map((u) => u.name), ["implExtendLoan"]);
  assert.equal(app.gateways.find((g) => g.name === "implScheduleReminder")?.data.system, "email");
  // every gateway is one function with an ActionHandler contract; the entities it mentions come from the type arguments
  assert.ok(app.gateways.every((g) => /^[A-Z]\w+$/.test(g.returns)));
  assert.deepEqual(app.gateways.find((g) => g.name === "implLoansOfBook")?.mentions, ["Loan"]);
  assert.deepEqual(app.gateways.find((g) => g.name === "implFindBook")?.mentions, ["Book"]);
  assert.deepEqual(app.gateways.find((g) => g.name === "implScheduleReminder")?.mentions, ["Date"]);
  const loan = app.entities.find((e) => e.name === "Loan");
  assert.deepEqual(loan?.fields.find((f) => f.name === "bookId")?.ref, { entity: "Book" });
  assert.equal(loan?.fields.find((f) => f.name === "approvedAt")?.optional, true);
  assert.equal(loan?.data.invariants && (loan.data.invariants as string[]).length, 2);
  const stage = app.states.find((s) => s.name === "LoanStage");
  assert.deepEqual(stage?.members.map((m) => m.name), ["Requested", "Borrowed", "Overdue", "Returned"]);
  assert.equal(stage?.members.find((m) => m.name === "Overdue")?.title, "Terlambat");
  assert.equal((stage?.data.phases as unknown[]).length, 3);
  assert.equal((stage?.data.timed as unknown[]).length, 1);
  assert.equal((app.states.find((s) => s.name === "BookAvailability")?.data.derivedFrom as { state: string }).state, "LoanStage");
  assert.equal(app.valueTypes[0]?.name, "ClosedAs");
  assert.ok(app.domainFunctions.some((f) => f.name === "approve" && f.module === "Peminjaman" && f.isEntity));
  const kinds = new Set(app.markers.map((m) => m.kind));
  for (const kind of ["Gap", "Planned", "Shortcut", "Decision", "Assumption", "Recommendation", "Step"]) assert.ok(kinds.has(kind as never), `a ${kind} marker is read`);
  assert.equal(app.markers.filter((m) => m.kind === "Malformed").length, 0);
  assert.ok(app.markers.every((m) => m.file.length > 0 && m.line > 0));
});

test("the flow of a use case follows if, try/catch and switch in the order the code runs", () => {
  const app = readApp(example);
  const advice = app.useCases.find((u) => u.name === "implGetLoanAdvice");
  assert.deepEqual(advice?.flow.map((n) => n.kind), ["call", "alt", "call", "alt"]);
  const approve = app.useCases.find((u) => u.name === "implApproveLoan");
  const frame = approve?.flow.find((n) => n.kind === "alt" && n.frameKind === "try");
  assert.deepEqual(frame?.kind === "alt" ? frame.branches.map((b) => b.label) : [], ["try", "on failure"]);
  assert.ok(app.useCases.every((u) => u.unusedSteps === 0));
});

test("files are read with the core's default exclusions and nothing else is read", () => {
  const component = (name: string) => `/**\n * ${name}\n * @Gateway {"system": "x"}\n */\nexport function impl${name}(): ${name} { return {} as ${name}; }\n`;
  withFixture(
    {
      "a.ts": component("Kept"),
      "sub/b.ts": component("AlsoKept"),
      "node_modules/pkg/c.ts": component("InModules"),
      "d.d.ts": component("Declaration"),
      "e.test.ts": component("Test"),
      "f.spec.ts": component("Spec"),
      "docs/scenarios/s.md": "@UseCase {}\n",
      "docs/scenarios/notes.json": "{}",
    },
    (directory) => {
      const app = readApp(directory);
      assert.deepEqual(app.gateways.map((g) => g.name), ["implKept", "implAlsoKept"]);
    },
  );
});

test("a key the reader does not know is read as written, and nothing is reported", () => {
  withFixture(
    { "u.ts": `/**\n * Do it\n *\n * @UseCase {"actor": "Admin", "colour": "red", "transitions": [{"state": "S", "to": "B", "extra": 1}]}\n */\nexport function implDo(): Do { return {} as Do; }\n` },
    (directory) => {
      const [useCase] = readApp(directory).useCases;
      assert.equal(useCase?.data.colour, "red");
      assert.deepEqual(useCase?.data.transitions, [{ state: "S", to: "B", extra: 1 }]);
      assert.deepEqual(useCase?.problems, []);
    },
  );
});

test("data that cannot be read is kept as a problem of its component, not thrown", () => {
  withFixture(
    {
      "u.ts": `/**\n * One\n * @UseCase {"actor": }\n */\nexport function implOne(): One { return {} as One; }\n`,
      "g.ts": `/**\n * Two\n * @Gateway database\n */\nexport function implTwo(): Two { return {} as Two; }\n`,
    },
    (directory) => {
      const app = readApp(directory);
      assert.match(app.gateways[0]?.problems[0] ?? "", /@Gateway data is not a JSON object/);
      assert.match(app.useCases[0]?.problems[0] ?? "", /@UseCase has invalid JSON/);
      assert.deepEqual(app.useCases[0]?.data, {});
    },
  );
});

test("only the JSDoc block right above a declaration counts", () => {
  withFixture(
    { "u.ts": `/** @UseCase {"actor": "Header"} */\n\n/**\n * Real title\n * @UseCase {"actor": "Real"}\n */\nexport function implReal(): Real { return {} as Real; }\n` },
    (directory) => {
      const [useCase] = readApp(directory).useCases;
      assert.equal(useCase?.data.actor, "Real");
      assert.equal(useCase?.title, "Real title");
    },
  );
});

test("a plain comment that merely starts with Step is not a Step marker", () => {
  withFixture({ "u.ts": `// Step by step we go.\n// Step: a real one\nexport const x = 1;\n// Decision QPFBCV (TechDebt): asked? => chosen\n// Decision without an id\n// Decision QPFBCV2: old form\n` }, (directory) => {
    const kinds = readApp(directory).markers.map((m) => `${m.kind}:${m.text}`);
    assert.deepEqual(kinds, ["Step:a real one", "Decision:asked?", "Malformed:Decision without an id", "Malformed:Decision QPFBCV2: old form"]);
  });
});

test("a union of string literals is a value type unless it is a state", () => {
  withFixture(
    { "t.ts": `/** Colour */\nexport type Colour = "Red" | /** Blue one */ "Blue";\nexport type Mixed = "A" | number;\n/** @State {"entity": "X"} */\nexport type Phase = "One" | "Two";\n` },
    (directory) => {
      const app = readApp(directory);
      assert.deepEqual(app.valueTypes.map((v) => v.name), ["Colour"]);
      assert.equal(app.valueTypes[0]?.members[1]?.title, "Blue one");
      assert.deepEqual(app.states.map((s) => s.name), ["Phase"]);
    },
  );
});

test("only the reader modules import ts-morph", () => {
  const importing = readdirSync(join(here, "..", "src"), { recursive: true, encoding: "utf8" }).filter((name) => name.endsWith(".ts") && /from "ts-morph"/.test(readFileSync(join(here, "..", "src", name), "utf8")));
  assert.deepEqual(importing.sort(), ["affected.ts", "contract.ts", "flow.ts", "gateways/stored.ts", "read.ts"]);
});

test("a Decision is read as id, origin, the question and the decision; a bare (<id>) is read as a reference without a colon", () => {
  withFixture({ "u.ts": `// Decision QPFBCV (Assumption): Is it so? => Yes => and more. Owner 2026-12-02.\n// see (:QPFBCV) and (QPFBCV) and f(QPFBCV)\nexport const x = 1;\n` }, (directory) => {
    const app = readApp(directory);
    const [marker] = app.markers;
    assert.deepEqual({ id: marker?.id, origin: marker?.origin, text: marker?.text, decision: marker?.decision }, { id: "QPFBCV", origin: "Assumption", text: "Is it so?", decision: "Yes => and more. Owner 2026-12-02." });
    assert.deepEqual(app.references.map((reference) => reference.colon), [true, false]);
  });
});

test("the label forms of agent-tickets are read, and the older TechDebt forms still are", () => {
  withFixture({ "u.ts": `// Gap QPFBCV: asked?\n// TechDebt K7M2QX: old form?\n// TechDebt Shortcut MS-261203212101: flat rate\n// TechDebt Shortcut: no deadline\n// TechDebt Shortcut release: before release\n// TechDebt Shortcut soon: no such milestone\nexport const x = 1;\n` }, (directory) => {
    assert.deepEqual(
      readApp(directory).markers.map((m) => [m.kind, m.id ?? m.milestone, m.text]),
      [["Gap", "QPFBCV", "asked?"], ["Gap", "K7M2QX", "old form?"], ["Shortcut", "MS-261203212101", "flat rate"], ["Shortcut", undefined, "no deadline"], ["Shortcut", "release", "before release"], ["Malformed", undefined, "TechDebt Shortcut soon: no such milestone"]],
    );
  });
});

test("a use case with a debt due at release is built, not planned", () => {
  const useCase = (label: string): string => `/**\n * T\n *\n * @UseCase\n */\nexport function implA(): A {\n  return async () => {\n    // TechDebt ${label}: two at once\n    return 1;\n  };\n}\nexport type A = ActionHandler<void, number>;\n`;
  for (const [label, planned] of [["Shortcut release", false], ["Planned payments", true]] as const) {
    withFixture({ "usecase/a/a_do.ts": useCase(label) }, (directory) => {
      const app = readApp(directory);
      assert.equal(app.useCases[0]?.planned, planned);
      assert.deepEqual(app.markers.map((m) => m.kind), [planned ? "Planned" : "Shortcut"]);
    });
  }
});
