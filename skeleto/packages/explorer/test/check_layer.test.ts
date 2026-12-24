import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { checkTransitionTests } from "../src/check/tests.js";
import { readApp } from "../src/read.js";
import { checkFiles, messages, useCase } from "./check_fixture.js";

test("a use case importing an implementation, a controller importing a gateway, a clock read and a missing @Ref target are warned about", () => {
  const found = messages(
    checkFiles({
      "usecase/a/do_it.ts": `import type { X } from "../../gateway/memory/x.js";\nimport type { Y } from "../../gateway/y.js";\nexport const at = () => new Date();\nexport const fixed = new Date("2026-01-01");\n// Date.now() in a comment\n`,
      "controller/a.ts": `import type { Y } from "../gateway/y.js";\n`,
      "entity/loan.ts": `/**\n * Loan\n *\n * @Entity\n */\nexport type Loan = {\n  /**\n   * Book\n   *\n   * @Ref {"entity": "Book"}\n   */\n  bookId: string;\n};\n`,
    }),
    "warning",
  );
  for (const rule of ["UC-9", "CTL-1", "UC-10", "ENT-14"]) assert.equal(found.filter((message) => message.includes(rule)).length, 1, `one finding of ${rule}: ${found.join("\n")}`);
});

test("a built use case with transitions needs a test at its mirrored path that calls assertTransition", () => {
  const root = mkdtempSync(join(tmpdir(), "explorer-transition-"));
  const write = (path: string, text: string) => {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), text);
  };
  const found = () => checkTransitionTests(readApp(join(root, "src")), join(root, "src")).map((finding) => `${finding.severity} ${finding.message}`);
  try {
    write("src/usecase/a/do_it.ts", useCase("DoIt", `{"transitions": [{"state": "S", "from": "a", "to": "b"}]}`));
    assert.equal(found().length, 1);
    write("test/usecase/a/do_it.test.ts", `test.todo("DoIt: S a -> b");\n`);
    assert.match(found()[0] ?? "", /^error DoIt .*assertTransition/);
    write("test/usecase/a/do_it.test.ts", `await assertTransition({});\n`);
    assert.deepEqual(found(), []);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
