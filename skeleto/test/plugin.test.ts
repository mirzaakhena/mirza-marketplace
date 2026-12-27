import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, lstatSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const repo = fileURLToPath(new URL("..", import.meta.url));
const json = (path: string) => JSON.parse(readFileSync(`${repo}${path}`, "utf8"));
const plugin = json(".claude-plugin/plugin.json");
// The plugin lives in the skeleto/ folder of mirza-marketplace; the marketplace manifest is one folder up.
const marketplace = json("../.claude-plugin/marketplace.json");

test("plugin.json has the required keys and the version of package.json", () => {
  for (const key of ["name", "description", "version", "author", "license"]) assert.ok(plugin[key], `plugin.json lacks ${key}`);
  assert.equal(plugin.name, "skeleto");
  assert.equal(plugin.license, "MIT");
  assert.equal(plugin.version, json("package.json").version);
  assert.ok(plugin.author.name);
});

test("the marketplace lists the plugin with the whole skeleto/ folder as its source", () => {
  assert.equal(existsSync(`${repo}.claude-plugin/marketplace.json`), false, "the plugin has no marketplace of its own; mirza-marketplace lists it");
  const entry = marketplace.plugins.find((p: { name: string }) => p.name === plugin.name);
  assert.ok(entry, "mirza-marketplace does not list skeleto");
  assert.equal(entry.source, "./skeleto", "the source is the whole folder, so that docs/, README.md and REVIEW_CHECKLIST.md are installed too");
  assert.equal(entry.license, "MIT");
  assert.ok(entry.version === undefined || entry.version === plugin.version, "a version in the marketplace entry must match plugin.json");
  assert.ok(entry.description);
});

/** Every skill folder and agent file the plugin installs, so that a new one the checks below do not cover cannot slip in. */
const skills = readdirSync(`${repo}skills`, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name);
const agents = readdirSync(`${repo}agents`).filter((f) => f.endsWith(".md"));

test("every skills/* folder has a SKILL.md with front matter, and every agents/*.md has front matter", () => {
  assert.ok(skills.includes("skeleto") && skills.includes("discovery") && skills.includes("naive"));
  assert.ok(agents.includes("modeler.md"));
  for (const name of skills) {
    const text = readFileSync(`${repo}skills/${name}/SKILL.md`, "utf8");
    assert.match(text, new RegExp(`^---\\nname: ${name}\\n(?:.*\\n)*?description: .+\\n(?:.*\\n)*?---\\n`), `skills/${name}/SKILL.md needs front matter with name: ${name} and a description`);
  }
  for (const file of agents) {
    const text = readFileSync(`${repo}agents/${file}`, "utf8");
    assert.match(text, /^---\nname: .+\n(?:.*\n)*?description: .+\n(?:.*\n)*?---\n/, `agents/${file} needs front matter with a name and a description`);
  }
});

/** Every symbolic link below a folder, as paths relative to it. */
function links(dir: string, base = dir): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isSymbolicLink()) return [path.slice(base.length + 1)];
    return entry.isDirectory() && entry.name !== "node_modules" ? links(path, base) : [];
  });
}

test("the skill links lead to files after the repository is cloned elsewhere, and a copy that follows links has none broken", () => {
  const dir = mkdtempSync(join(tmpdir(), "skeleto-plugin-"));
  try {
    // A plugin install is a git clone of the marketplace repository; clone the committed state, as the plugin cache would hold it,
    // and look at the plugin's own folder inside it.
    const top = execFileSync("git", ["rev-parse", "--show-toplevel"], { cwd: repo, encoding: "utf8" }).trim();
    const prefix = execFileSync("git", ["rev-parse", "--show-prefix"], { cwd: repo, encoding: "utf8" }).trim();
    execFileSync("git", ["clone", "--quiet", top, join(dir, "marketplace")], { stdio: "pipe" });
    const clone = join(dir, "marketplace", prefix);
    const found = links(join(clone, "skills"));
    assert.ok(found.length >= 4, `expected the skill links, found ${found.join(", ")}`);
    for (const link of found) {
      const path = join(clone, "skills", link);
      assert.ok(lstatSync(path).isSymbolicLink(), `${link} is no longer a link in the clone`);
      assert.ok(existsSync(path), `skills/${link} is a broken link in a clone`);
    }
    for (const needed of ["skeleto/docs/README.md", "skeleto/README.md", "skeleto/REVIEW_CHECKLIST.md", "discovery/docs/proses/tahap-depan.md"]) {
      assert.ok(statSync(join(clone, "skills", needed)).isFile(), `skills/${needed} is not a file in a clone`);
    }
    // A host that copies the plugin and follows links must find nothing broken either.
    const copy = join(dir, "copy");
    execFileSync("cp", ["-RL", join(clone, "skills"), copy], { stdio: "pipe" });
    assert.deepEqual(links(copy), []);
    assert.ok(existsSync(join(copy, "skeleto/docs/README.md")) && existsSync(join(copy, "discovery/docs/proses/tahap-depan.md")));
    // install.sh finds the repository two folders above its skill, which is where a plugin install puts it.
    const script = join(clone, "skills/skeleto/scripts/install.sh");
    const root = execFileSync("sh", ["-c", 'here=$(cd "$(dirname "$1")" && pwd -P); cd "$here/../../.." && pwd -P', "sh", script], { encoding: "utf8" }).trim();
    assert.ok(existsSync(join(root, "package.json")) && existsSync(join(root, "packages/explorer/package.json")) && existsSync(join(root, ".claude-plugin/plugin.json")));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("the README says how to install the plugin and what outside users still lack", () => {
  const readme = readFileSync(`${repo}README.md`, "utf8");
  assert.match(readme, /^## Claude Code plugin$/m);
  assert.ok(readme.includes("/plugin marketplace add mirzaakhena/mirza-marketplace"));
  assert.ok(readme.includes("/plugin install skeleto@mirza-marketplace"));
  for (const full of ["skeleto:skeleto", "skeleto:naive", "skeleto:discovery", "skeleto:modeler"]) assert.ok(readme.includes(full), `README does not name ${full}`);
  assert.match(readme, /skeleto-explorer.*private/is);
  assert.match(readme, /Indonesian/);
});
