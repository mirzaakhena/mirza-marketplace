import assert from "node:assert/strict";
import { test } from "node:test";
import { checkFiles, messages } from "./check_fixture.js";

const errorsOf = (line: string): string[] => messages(checkFiles({ "a.ts": `export const a = 1;\n${line}\nexport const b = 2;\n` }), "error");

const MARKERS = [
  "// TechDebt K7M2QX: Is this open? See",
  "// TechDebt Planned Loans: later, see",
  "// TechDebt Shortcut: fixed rate, see",
  "// Decision K7M2QX (TechDebt): open? => chosen, see",
  "// Assumption K7M2QX: assumed, see",
  "// Recommendation K7M2QX: suggested, see",
];

test("a debt, decision, assumption or recommendation marker that names a ticket is an error naming the file and the line", () => {
  for (const marker of MARKERS) {
    const errors = errorsOf(`${marker} ticket 12.`);
    assert.equal(errors.length, 1, marker);
    assert.ok(errors[0]?.includes("a.ts:2:") && errors[0].includes('"ticket 12"') && errors[0].includes("UTG-1"), errors[0]);
  }
});

test("each way of naming a ticket counts", () => {
  const forms = ["tiket 12", "Tiket nomor 12", "ticket no. 7", "TICKET-45", "tickets 3", "issue #9", "issues/12", "#123", "owner/repo#123", "(#4).", "261204211304", "Q1 261204211304.", "(261204211304)"];
  for (const form of forms) {
    const errors = errorsOf(`// Assumption K7M2QX: assumed in ${form}`);
    assert.equal(errors.length, 1, form);
  }
  const question = errorsOf("// Decision K7M2QX (TechDebt): from tiket 12? => chosen");
  assert.equal(question.length, 1);
  assert.ok(errorsOf("// TechDebt 261204211304: open?").some((message) => message.includes("names a ticket")));
});

test("a number that names no ticket does not count, nor the word without a number", () => {
  const fine = [
    "at most 3 books for 14 days",
    "a ticket is valid for 30 days",
    "one issue per member",
    "the limit is 250000000000 rupiah",
    "call 081234567890",
    "version 1.261204211304",
    "the colour #1a2b3c",
    "item &#39; of the list",
    "decided 2026-12-01",
  ];
  for (const text of fine) assert.deepEqual(errorsOf(`// Assumption K7M2QX: ${text}`), [], text);
  assert.deepEqual(errorsOf("// TechDebt Planned Ticket: 3 screens are missing"), []);
});

test("a comment that is no marker, and a Step, may name a ticket", () => {
  assert.deepEqual(errorsOf("// see ticket 12 and #4"), []);
  assert.ok(errorsOf("// Step: open ticket 12").every((message) => !message.includes("names a ticket")));
});
