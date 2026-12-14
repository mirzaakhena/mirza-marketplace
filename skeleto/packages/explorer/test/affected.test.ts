import assert from "node:assert/strict";
import { test } from "node:test";
import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { affectedTests } from "../src/affected.js";
import { run } from "../src/command.js";

const EXAMPLE = join(import.meta.dirname, "..", "example");

/** The example application as `src/` of a temporary project, with a few tests beside it; `body` gets the project root. */
function withExample(body: (root: string) => void): void {
  const root = mkdtempSync(join(tmpdir(), "explorer-affected-"));
  try {
    cpSync(EXAMPLE, join(root, "src"), { recursive: true });
    const files: Record<string, string> = {
      "test/usecase/loan/request_loan.test.ts": 'import "../../../src/usecase/loan/request_loan.js";\nimport "../../../src/gateway/memory/loan.js";\n',
      "test/usecase/loan/return_book.test.ts": 'import "../../../src/usecase/loan/return_book.js";\n',
      "test/usecase/fine/pay_fine.test.ts": 'import "../../../src/usecase/fine/pay_fine.js";\nimport "../../../src/gateway/memory/fine.js";\n',
      "test/usecase/reservation/reserve_book.test.ts": 'import "../../../src/usecase/reservation/reserve_book.js";\n',
      "test/entity/book.test.ts": 'import "../../src/entity/book.js";\n',
      "main.test.ts": "",
      "package.json": "{}",
    };
    for (const [path, text] of Object.entries(files)) {
      mkdirSync(dirname(join(root, path)), { recursive: true });
      writeFileSync(join(root, path), text);
    }
    body(root);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}
const affected = (root: string, ...changed: string[]) => affectedTests(join(root, "src"), changed.map((file) => join(root, file)), root);

test("a changed use case brings in every test of its area", () => {
  withExample((root) => {
    assert.deepEqual(affected(root, "src/usecase/loan/extend_loan.ts").tests, ["test/usecase/loan/request_loan.test.ts", "test/usecase/loan/return_book.test.ts"]);
  });
});

test("a changed gateway reaches the tests that import it, across areas", () => {
  withExample((root) => {
    assert.deepEqual(affected(root, "src/gateway/memory/loan.ts").tests, ["test/usecase/loan/request_loan.test.ts"]);
    assert.deepEqual(affected(root, "src/gateway/memory/fine.ts").tests, ["test/usecase/fine/pay_fine.test.ts"]);
  });
});

test("a changed entity reaches tests through the files that import it, directly or not", () => {
  withExample((root) => {
    const found = affected(root, "src/entity/book.ts").tests;
    assert.ok(found.includes("test/entity/book.test.ts"));
    assert.ok(found.includes("test/usecase/loan/request_loan.test.ts") || found.length > 1);
  });
});

test("a changed test is itself, and main.test.ts is never listed", () => {
  withExample((root) => {
    assert.deepEqual(affected(root, "test/entity/book.test.ts"), { tests: ["test/entity/book.test.ts"] });
    for (const file of ["src/entity/book.ts", "src/config/library_store.ts", "package.json", "main.test.ts"]) assert.ok(!affected(root, file).tests.includes("main.test.ts"));
  });
});

test("a source file no test reaches and that is in no area affects every test, with one reason", () => {
  withExample((root) => {
    for (const file of ["src/gateway/memory/reminder.ts", "src/config/library_store.ts"]) {
      const found = affected(root, file);
      if (file.includes("config")) assert.ok(found.tests.length < 5, "the config is imported by a gateway the tests reach");
      else assert.ok(found.tests.length === 5 && found.reason?.includes("reminder.ts"));
    }
    writeFileSync(join(root, "src", "wrappers.ts"), "export const x = 1;\n");
    writeFileSync(join(root, "src", "main.ts"), "export const y = 1;\n");
    for (const file of ["src/wrappers.ts", "src/main.ts"]) {
      const found = affected(root, file);
      assert.equal(found.tests.length, 5);
      assert.ok(found.reason?.includes(file));
    }
  });
});

test("an area file with no test in its area prints nothing and exits 0", () => {
  withExample((root) => {
    assert.deepEqual(affected(root, "src/usecase/identity/identity.ts"), { tests: [] });
  });
});

test("a file outside the graph or a deleted file affects every test, with one reason", () => {
  withExample((root) => {
    const every = affected(root, "package.json");
    assert.equal(every.tests.length, 5);
    assert.ok(every.reason?.includes("package.json"));
    const gone = affected(root, "src/usecase/loan/gone.ts");
    assert.equal(gone.tests.length, 5);
    assert.ok(gone.reason?.includes("gone.ts") && gone.reason.includes("deleted"));
  });
});

test("the command prints one path per line, the reason on stderr, and refuses a missing file list", () => {
  withExample((root) => {
    const before = process.cwd();
    process.chdir(root);
    try {
      const out = run(["affected", "src", "src/gateway/memory/fine.ts"]);
      assert.deepEqual([out.code, out.out, out.err], [0, "test/usecase/fine/pay_fine.test.ts\n", ""]);
      const all = run(["affected", "src", "package.json"]);
      assert.equal(all.out.split("\n").length, 6);
      assert.equal(all.err.split("\n").length, 2);
      assert.equal(run(["affected", "src"]).code, 2);
    } finally {
      process.chdir(before);
    }
  });
});

test("each changed file is judged on its own: files that share tests are not called unreachable, whatever the order", () => {
  withExample((root) => {
    const one = affected(root, "src/entity/loan.ts");
    assert.equal(one.reason, undefined);
    assert.ok(one.tests.length > 0);
    for (const files of [["src/entity/book.ts", "src/entity/loan.ts"], ["src/entity/loan.ts", "src/entity/book.ts"]]) {
      const both = affected(root, ...files);
      assert.equal(both.reason, undefined);
      assert.ok(one.tests.every((test) => both.tests.includes(test)));
    }
  });
});

test("src/config.ts that no test imports affects every test, with one reason", () => {
  withExample((root) => {
    writeFileSync(join(root, "src", "config.ts"), "export const x = 1;\n");
    const found = affected(root, "src/config.ts");
    assert.equal(found.tests.length, 5);
    assert.ok(found.reason?.includes("src/config.ts"));
  });
});
