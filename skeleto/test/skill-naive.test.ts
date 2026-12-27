import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const repo = fileURLToPath(new URL("..", import.meta.url));
const skill = `${repo}skills/naive/`;
const example = `${skill}example/`;
const text = readFileSync(`${skill}SKILL.md`, "utf8");
const read = (path: string): string => readFileSync(`${repo}${path}`, "utf8");
const description = (name: string): string => /^description: (.+)$/m.exec(read(`skills/${name}/SKILL.md`))?.[1] ?? "";

/** Runs a tool inside the example, as an application would from its own root. This file runs under the test runner, which marks its children through NODE_TEST_CONTEXT. */
function run(args: string[], extra: Record<string, string> = {}): { code: number | null; output: string } {
  const { NODE_TEST_CONTEXT, NODE_ENV, ...env } = process.env;
  const result = spawnSync(`${repo}node_modules/.bin/tsx`, args, { cwd: example, encoding: "utf8", env: { ...env, ...extra } });
  return { code: result.status, output: result.stdout + result.stderr };
}

test("every code block of the naive skill is the text of its example file", () => {
  const blocks = [...text.matchAll(/^```(\w+)\n([\s\S]*?)^```$/gm)];
  let checked = 0;
  for (const [, language, body = ""] of blocks) {
    // `text` holds the drawing and the form of the labels, which are not code; the commands of `sh` have a test of their own.
    if (language === "text" || language === "sh") continue;
    const [first = "", path = "", excerpt] = /^(?:\/\/|--) (\S+\.(?:ts|sql))( \(excerpt\))?\n/.exec(body) ?? [];
    assert.ok(path !== "" && existsSync(`${example}${path}`), `a ${language} block does not name a file of the example:\n${body}`);
    const file = readFileSync(`${example}${path}`, "utf8");
    const shown = body.slice(first.length);
    if (excerpt === undefined) assert.equal(shown, file, `${path} differs from the example`);
    else assert.ok(file.includes(shown), `the excerpt of ${path} is not part of the example:\n${shown}`);
    checked += 1;
  }
  assert.ok(checked >= 9, `only ${checked} code blocks found`);
});

test("the commands the naive skill starts with answer on the example", () => {
  const commands = [...text.matchAll(/^npx skeleto-explorer (query .+?) +#/gm)].map(([, command = ""]) => command.replace("<Name>", "ApproveLoan").replace("<Entity>", "Loan").replace("<word>", "loan"));
  assert.equal(commands.length, 3);
  const answers = commands.map((command) => run([`${repo}packages/explorer/src/cli.ts`, ...command.split(" ")]));
  for (const { code, output } of answers) assert.equal(code, 0, output);
  assert.match(answers[0]?.output ?? "", /Request ApproveLoanRequest[\s\S]*Transitions/);
  assert.match(answers[1]?.output ?? "", /Domain functions[\s\S]*loanStageOf/);
  assert.match(answers[2]?.output ?? "", /FindLoan/);
});

test("the check on gateways that the naive skill puts into a project passes on the example", () => {
  const command = /`npx skeleto-explorer (gateway-use [^`]+)`/.exec(text)?.[1] ?? "";
  const { code, output } = run([`${repo}packages/explorer/src/cli.ts`, ...command.split(" ")]);
  assert.equal(code, 0, output);
  assert.match(output, /Gateways no built use case asks for/);
  assert.doesNotMatch(output, /note:/, "the actor and the entity it names are those of the example");
});

test("the naive skill stands alone: no rule numbers, no rule documents, nothing about how work is handed out", () => {
  assert.doesNotMatch(text, /\b(ENT|UC|GW|CTL|KOM|ACT|WRP|CFG|DEV|UTG|FE|LBL)-\d/);
  assert.doesNotMatch(text, /\bdocs\/|REVIEW_CHECKLIST|cara-naif/);
  assert.doesNotMatch(text, /\b(tickets?|waves?|workers?|foreman|foremen|analyst|board)\b/i);
  const links = [...text.matchAll(/\]\(([^)#]+)\)/g)].map(([, target]) => target);
  assert.deepEqual(links, ["example/"]);
});

test("the two ways of writing a backend exclude each other in their descriptions", () => {
  assert.match(description("naive"), /only in a repository whose CLAUDE\.md says that its backend is written the naive way/);
  assert.match(description("skeleto"), /Not for .*CLAUDE\.md says that its backend is written the naive way.*naive skill/);
  assert.match(description("discovery"), /naive skill/);
});

test("the document of the exceptions names rules that exist, and each of them once", () => {
  const known = new Set([...read("REVIEW_CHECKLIST.md").matchAll(/^\| ([A-Z]+-\d+) \|/gm)].map(([, number]) => number));
  const exceptions = read("docs/cara-naif.md");
  const rows = [...exceptions.matchAll(/^\| ([A-Z]+-\d+(?:, [A-Z]+-\d+)*) \|/gm)].flatMap(([, numbers = ""]) => numbers.split(", "));
  assert.ok(rows.length >= 20, `only ${rows.length} rules found`);
  assert.deepEqual(rows.filter((number, at) => rows.indexOf(number) !== at), [], "a rule is listed twice");
  for (const [number] of exceptions.matchAll(/\b(?:ENT|UC|GW|CTL|KOM|ACT|WRP|CFG|DEV|UTG)-\d+\b/g)) assert.ok(known.has(number), `${number} does not exist`);
  assert.ok(read("docs/README.md").includes("(cara-naif.md)"), "docs/README.md does not lead to the document");
});

test("skeleto-explorer check gives no error on the example", () => {
  const { code, output } = run([`${repo}packages/explorer/src/cli.ts`, "check", "src"]);
  assert.equal(code, 0, output);
});

test("the example starts, and its stand-in refuses to start in production", () => {
  const started = run(["--test", "main.test.ts"]);
  assert.equal(started.code, 0, started.output);
  const production = run(["--test", "main.test.ts"], { NODE_ENV: "production" });
  assert.notEqual(production.code, 0);
  assert.match(production.output, /implOpenPaymentPage|stand-in, which must not run in production/);
});

const url = process.env["TEST_DATABASE_URL"];

test("the tests of the example pass on a real Postgres", { skip: url === undefined ? "TEST_DATABASE_URL is not set, so there is no Postgres to run them on" : false }, () => {
  const files = readdirSync(`${example}test`, { recursive: true, encoding: "utf8" }).filter((file) => file.endsWith(".test.ts")).map((file) => `test/${file}`);
  assert.ok(files.length >= 3);
  const { code, output } = run(["--test", ...files]);
  assert.equal(code, 0, output);
  assert.match(output, new RegExp(`pass ${files.length}\\b`), output);
});
