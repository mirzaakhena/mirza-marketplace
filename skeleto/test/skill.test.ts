import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const repo = fileURLToPath(new URL("..", import.meta.url));
const skill = `${repo}skills/skeleto/`;
const text = readFileSync(`${skill}SKILL.md`, "utf8");

/** Every relative link target of SKILL.md, in the order written. */
const links = [...text.matchAll(/\]\(([^)#]+)\)/g)].map(([, target]) => target ?? "");

test("the skill reaches the rules through links to this repository, not through copies", () => {
  // A copy would drift from docs/; a link always shows the current rules.
  for (const name of ["docs", "REVIEW_CHECKLIST.md", "README.md"]) {
    assert.equal(realpathSync(`${skill}${name}`), realpathSync(`${repo}${name}`), `skills/skeleto/${name} must link to ${name} at the repository root`);
  }
});

test("every link of SKILL.md leads to a file", () => {
  for (const target of links) assert.ok(existsSync(`${skill}${target}`), `SKILL.md links to ${target}, which does not exist`);
});

test("SKILL.md points to every document of docs/", () => {
  // The reading map is how an agent finds the rules for its scope; a document missing from it is a rule set nobody is sent to.
  for (const folder of ["konsep", "proses", "teknis"]) {
    for (const name of readdirSync(`${repo}docs/${folder}`)) {
      assert.ok(links.includes(`docs/${folder}/${name}`), `SKILL.md does not point to docs/${folder}/${name}`);
    }
  }
});

test("SKILL.md names the skill and says when to use it", () => {
  const front = /^---\nname: skeleto\ndescription: (.+)\n---\n/.exec(text);
  assert.ok(front, "SKILL.md must start with front matter holding name: skeleto and a description");
  assert.ok((front[1] ?? "").length > 0);
});

test("SKILL.md and README.md point to each other's subject: the skill, the explorer commands, and the install script", () => {
  const readme = readFileSync(`${repo}README.md`, "utf8");
  assert.ok(readme.includes("skills/skeleto/SKILL.md"), "README.md must refer to the skill");
  for (const command of ["skeleto-explorer check", "skeleto-explorer build"]) {
    assert.ok(text.includes(command), `SKILL.md must name \`${command}\``);
  }
  assert.ok(!text.includes("peta skenario"), "SKILL.md must not mention the retired scenario map");
});

test("install.sh packs all three packages", () => {
  // Needs no network, so it always runs; the real installation below is skipped when the registry is out of reach.
  const script = readFileSync(`${skill}scripts/install.sh`, "utf8");
  assert.ok(script.includes("skeleto-$version.tgz") && script.includes("skeleto-explorer-$explorer.tgz") && script.includes("skeleto-express-$express.tgz"), "install.sh must install skeleto, skeleto-explorer and skeleto-express");
});

/** True when the npm registry answers within a few seconds. SKELETO_TEST_OFFLINE=1 simulates a missing network. */
async function registryReachable(): Promise<boolean> {
  if (process.env["SKELETO_TEST_OFFLINE"] === "1") return false;
  try {
    await fetch("https://registry.npmjs.org/", { method: "HEAD", signal: AbortSignal.timeout(3000) });
    return true;
  } catch {
    return false;
  }
}

const ORDER = `/**\n * Order\n *\n * @Entity {"invariants": []}\n */\nexport type Order = { readonly id: string };\n\n/**\n * Order stage\n *\n * @State {"entity": "Order"}\n */\nexport type OrderStage =\n  /** Open */\n  | "Open"\n\n  /** Paid */\n  | "Paid";\n`;
const PAY = `/**\n * Pay the order\n *\n * @UseCase {"actor": "Customer", "risk": true, "transitions": [{"state": "OrderStage", "from": "Open", "to": "Paid", "main": true}]}\n */\nexport function implPay(): implPayAction {\n  return () => {};\n}\nexport type implPayAction = ActionHandler<void, void>;\n`;
const PAY_TEST = `import { assertTransition } from "skeleto-explorer/transition";
import { test } from "node:test";

const root = new URL("../src", import.meta.url).pathname;
test("pays", async () => {
  let stage = "Open";
  await assertTransition({ root, useCase: "implPay", name: "a transition", state: "OrderStage", observe: () => stage, act: () => void (stage = "Paid") });
});
`;

test("installing into a fresh application gives a working skeleto-explorer command", { timeout: 540_000 }, async (t) => {
  if (!(await registryReachable())) {
    t.skip("the npm registry is not reachable, so install.sh cannot download its packages");
    return;
  }
  const app = mkdtempSync(`${tmpdir()}/skeleto-install-`);
  try {
    // The child must not inherit the context of this test run, or a nested node:test run would print nothing.
    const env = { ...process.env };
    delete env["NODE_TEST_CONTEXT"];
    const installed = spawnSync("sh", [`${skill}scripts/install.sh`], { cwd: app, encoding: "utf8", env });
    assert.equal(installed.status, 0, installed.stdout + installed.stderr);
    mkdirSync(`${app}/src`);
    writeFileSync(`${app}/src/a.ts`, "export const x = 1;\n");
    const checked = spawnSync("npx", ["skeleto-explorer", "check", "src"], { cwd: app, encoding: "utf8", env });
    assert.equal(checked.status, 0, checked.stdout + checked.stderr);
    // The transition test helper must be importable from the installed package (only dist is packed), and what they write must reach the viewer.
    writeFileSync(`${app}/src/order.ts`, ORDER);
    writeFileSync(`${app}/src/pay.ts`, PAY);
    mkdirSync(`${app}/test`);
    writeFileSync(`${app}/test/pay.test.ts`, PAY_TEST);
    // The guard tests of KOM-8 (main.test.ts, gaps.test.ts) sit at the project root, not under test/.
    writeFileSync(`${app}/gaps.test.ts`, `import { test } from "node:test";\n\ntest("the root guard ran", () => {});\n`);
    const tested = spawnSync("npm", ["test"], { cwd: app, encoding: "utf8", env });
    assert.equal(tested.status, 0, tested.stdout + tested.stderr);
    assert.match(tested.stdout, /the root guard ran/, "a test at the project root runs");
    assert.match(tested.stdout, /127\.0\.0\.1:\d+/, "the live viewer address is printed");
    const results = JSON.parse(readFileSync(`${app}/.skeleto/transitions/implPay.json`, "utf8")) as { cases: { name: string; passed: boolean }[] };
    assert.deepEqual(results.cases.map((c) => [c.name, c.passed]), [["a transition", true]]);
    const built = spawnSync("npx", ["skeleto-explorer", "build", "src", "out"], { cwd: app, encoding: "utf8", env });
    assert.equal(built.status, 0, built.stdout + built.stderr);
    assert.match(readFileSync(`${app}/out/unproven.html`, "utf8"), /Every risky use case has a passing transition test/);
  } finally {
    rmSync(app, { recursive: true, force: true });
  }
});
