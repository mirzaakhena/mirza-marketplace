import assert from "node:assert/strict";
import { existsSync, readFileSync, realpathSync } from "node:fs";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const repo = fileURLToPath(new URL("..", import.meta.url));
const skill = `${repo}skills/discovery/`;
const text = readFileSync(`${skill}SKILL.md`, "utf8");
// DEV-20, the rule about the draft, is the one rule of this skill that lives with the later stage.
const later = readFileSync(`${repo}docs/proses/pengembangan.md`, "utf8");
const draft = later.slice(later.indexOf("### DEV-20. "), later.indexOf("\n### ", later.indexOf("### DEV-20. ") + 1));
const doc = `${readFileSync(`${repo}docs/proses/tahap-depan.md`, "utf8")}\n${draft}\n`;

/** The rule numbers this skill owns (ticket 261202130902): DEV-1 to 6, 16 to 18 and 20; and DEV-25 to 31 (ticket 261207184901). */
const owned = [1, 2, 3, 4, 5, 6, 16, 17, 18, 20, 25, 26, 27, 28, 29, 30, 31];

/** Rule numbers the skill mentions, expanding "DEV-1 sampai DEV-6" style ranges is not needed: only explicit DEV-n are counted. */
const mentioned = [...new Set([...text.matchAll(/DEV-(\d+)/g)].map(([, n]) => Number(n)))];

test("the skill names itself discovery and says when to use it", () => {
  assert.ok(/^---\nname: discovery\ndescription: (.+)\n---\n/.test(text), "SKILL.md must start with front matter holding name: discovery and a description");
});

test("every rule number the skill refers to exists as a heading in tahap-depan.md, or is DEV-20", () => {
  assert.ok(mentioned.length > 0);
  for (const n of mentioned) assert.ok(new RegExp(`^### DEV-${n}\\. `, "m").test(doc), `DEV-${n} is neither a rule heading of docs/proses/tahap-depan.md nor DEV-20`);
});

test("the skill refers to every rule it owns", () => {
  for (const n of owned) assert.ok(mentioned.includes(n), `SKILL.md does not mention DEV-${n}`);
});

test("docs link leads to this repository's docs, and every link leads to a file", () => {
  assert.equal(realpathSync(`${skill}docs`), realpathSync(`${repo}docs`));
  const targets = [...text.matchAll(/\]\(([^)#]+)\)/g)].map(([, t]) => t ?? "");
  assert.ok(targets.includes("docs/proses/tahap-depan.md"));
  assert.ok(targets.includes("../../agents/modeler.md"), "SKILL.md must link to the modeler agent");
  assert.ok(existsSync(`${repo}agents/modeler.md`), "agents/modeler.md must exist at the repo root");
  for (const target of targets) {
    assert.ok(existsSync(`${skill}${target}`), `SKILL.md links to ${target}, which does not exist`);
  }
});

test("the skill does not copy rule text", () => {
  // A copied sentence would drift from the rule; compare every run of 8 words of the skill against the document.
  const words = (s: string) => s.replace(/[`*|>#\-\[\]()]/g, " ").toLowerCase().split(/\s+/).filter(Boolean);
  const rules = words(doc.slice(doc.indexOf("## Aturan wajib"))).join(" ");
  const mine = words(text);
  for (let i = 0; i + 8 <= mine.length; i++) {
    const run = mine.slice(i, i + 8).join(" ");
    assert.ok(!rules.includes(run), `SKILL.md copies rule text: "${run}"`);
  }
});

test("the skill names the order, the explorer commands and the handed-over files, without requiring a language", () => {
  for (const word of ["modeler", "skeleto-explorer build", "skeleto-explorer check", "skeleto-explorer id", "src/usecase/<area>/<area>.ts", "src/controller/<area>.ts", "Planned", "skill `skeleto`"]) {
    assert.ok(text.includes(word), `SKILL.md must mention ${word}`);
  }
  assert.ok(["Dart", "TypeScript", "Python"].every((l) => text.includes(l)), "examples must cover more than one language");
  assert.ok(!/\bharus (memakai|menggunakan) (React|Flutter|TypeScript|Dart)/i.test(text));
});
