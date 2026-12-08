import assert from "node:assert/strict";
import { test } from "node:test";
import { checkFiles, messages } from "./check_fixture.js";

const errorsOf = (files: Record<string, string>): string[] => messages(checkFiles(files), "error");
const outside = { "gateway/loan.ts": "export type Loan = string;\n", "usecase.ts": "export type Other = string;\n" };

test("an entity file importing from outside the entity folder is an error naming the file, the line and the import, in every form of import", () => {
  const forms: [string, string][] = [
    [`import { x } from "../gateway/loan.js";`, "../gateway/loan.js"],
    [`import type { Loan } from "../gateway/loan.js";`, "../gateway/loan.js"],
    [`import "../usecase.js";`, "../usecase.js"],
    [`export * from "../gateway/loan.js";`, "../gateway/loan.js"],
    [`export type { Loan } from "../gateway/loan.js";`, "../gateway/loan.js"],
    [`import { randomUUID } from "node:crypto";`, "node:crypto"],
    [`import { Skeleto } from "skeleto";`, "skeleto"],
    [`import { x } from "#entity/loan.js";`, "#entity/loan.js"],
    [`import { x } from "..";`, ".."],
    [`import { x } from "../entity-old/loan.js";`, "../entity-old/loan.js"],
    [`import crypto = require("node:crypto");`, "node:crypto"],
    [`export const load = () => import("../gateway/loan.js");`, "../gateway/loan.js"],
    [`export const load = () => require("node:fs");`, "node:fs"],
    [`export type L = import("../gateway/loan.js").Loan;`, "../gateway/loan.js"],
    [`export const load = (name: string) => import(name);`, "name"],
  ];
  for (const [line, specifier] of forms) {
    const errors = errorsOf({ ...outside, "entity/book.ts": `// a book\n${line}\n` });
    assert.equal(errors.length, 1, line);
    assert.ok(errors[0]?.includes("entity/book.ts:2:") && errors[0].includes(`"${specifier}"`) && errors[0].includes("ENT-4"), errors[0]);
  }
  const nested = errorsOf({ ...outside, "entity/money/price.ts": `import { x } from "../../gateway/loan.js";\n` });
  assert.ok(nested.length === 1 && nested[0]?.includes("entity/money/price.ts:1:"));
});

test("imports between files of the entity folder pass, also from and into a folder below it", () => {
  assert.deepEqual(
    errorsOf({
      "entity/index.ts": `export * from "./loan.js";\n`,
      "entity/loan.ts": `import type { Price } from "./money/price.js";\nexport type Loan = { price: Price };\n`,
      "entity/book.ts": `import type { Loan } from "./loan.js";\nimport * as all from ".";\nexport type L = import("./loan.js").Loan;\n`,
      "entity/money/price.ts": `import type { Loan } from "../loan.js";\nimport { x } from "..";\nimport type { B } from "../../entity/book.js";\nexport type Price = number;\n`,
    }),
    [],
  );
});

test("files outside the entity folder may import what they like", () => {
  assert.deepEqual(errorsOf({ "gateway/loan.ts": `import { randomUUID } from "node:crypto";\n`, "entity.ts": `import { readFileSync } from "node:fs";\n` }), []);
});
