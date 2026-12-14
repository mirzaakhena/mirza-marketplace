import { existsSync, readFileSync, statSync } from "node:fs";
import { basename, dirname, join, relative, resolve } from "node:path";
import { Project } from "ts-morph";
import { listTests } from "./check/tests.js";
import { listSourceFiles } from "./source.js";

export type Affected = { tests: string[]; reason?: string };

/** Where an import written in `from` points: a file of the graph, with `.js` read as `.ts` like NodeNext does; a package or a missing file gives undefined. */
function target(from: string, specifier: string, known: Set<string>): string | undefined {
  if (!specifier.startsWith(".")) return undefined;
  const base = resolve(dirname(from), specifier);
  return [`${base.replace(/\.js$/, "")}.ts`, base, `${base}.ts`, join(base, "index.ts")].find((candidate) => known.has(candidate));
}

/** For each file, the files that import it (or re-export from it), read from the code each time and never stored. */
function importers(files: string[]): Map<string, string[]> {
  const known = new Set(files);
  const project = new Project({ skipAddingFilesFromTsConfig: true, skipFileDependencyResolution: true });
  const reverse = new Map<string, string[]>();
  for (const path of files) {
    const file = project.createSourceFile(path, readFileSync(path, "utf8"), { overwrite: true });
    const specifiers = [...file.getImportDeclarations(), ...file.getExportDeclarations()].flatMap((node) => node.getModuleSpecifierValue() ?? []);
    for (const specifier of specifiers) {
      const found = target(path, specifier, known);
      if (found !== undefined) reverse.set(found, [...(reverse.get(found) ?? []), path]);
    }
  }
  return reverse;
}

/**
 * The tests affected by changed files (owner, 2026-12-04): the union of (a) every test of the area of a changed file (`src/usecase/<area>/...` brings in `test/usecase/<area>/`)
 * and (b) every test that reaches a changed file through imports, directly or through other files. A changed test is itself. A deleted file, a file that is not `.ts`, a `.ts`
 * file outside `src/` and `test/`, and a file that no test reaches and that is in no area are outside the graph, so every test is affected, with the reason. `main.test.ts` is never listed: it runs only at the final gate.
 * `directory` is the application code; its tests are in `../test` only when it is named `src`, as in `check/tests.ts`. Paths are relative to `base`.
 */
export function affectedTests(directory: string, changed: string[], base: string = process.cwd()): Affected {
  const src = resolve(directory);
  const testRoot = join(dirname(src), "test");
  const hasTests = basename(src) === "src" && existsSync(testRoot) && statSync(testRoot).isDirectory();
  const tests = hasTests ? listTests(testRoot).filter((path) => path !== "main.test.ts").map((path) => join(testRoot, path)) : [];
  const testFiles = hasTests ? listTests(testRoot).map((path) => join(testRoot, path)) : [];
  const helpers = hasTests ? listSourceFiles(testRoot).map((path) => join(testRoot, path)) : [];
  const reverse = importers([...new Set([...listSourceFiles(src).map((path) => join(src, path)), ...testFiles, ...helpers])]);
  const testSet = new Set(tests);
  const areas = join(src, "usecase");
  const found = new Set<string>();
  let reason: string | undefined;
  for (const name of changed) {
    const path = resolve(base, name);
    const inGraph = path.endsWith(".ts") && (path.startsWith(`${src}/`) || (hasTests && path.startsWith(`${testRoot}/`)));
    if (!existsSync(path)) reason ??= `${name} is deleted, so what imported it is unknown: every test is affected`;
    else if (!inGraph) reason ??= `${name} is outside the import graph of src and test: every test is affected`;
    if (!existsSync(path) || !inGraph) continue;
    const area = path.startsWith(`${areas}/`) ? relative(areas, path).split("/") : [];
    if (area.length > 1) for (const test of tests) if (test.startsWith(`${join(testRoot, "usecase", area[0] ?? "")}/`)) found.add(test);
    const reached = new Set<string>();
    const seen = new Set<string>([path]);
    const queue = [path];
    for (let next = queue.shift(); next !== undefined; next = queue.shift()) {
      if (testSet.has(next)) reached.add(next);
      for (const from of reverse.get(next) ?? []) {
        if (!seen.has(from)) {
          seen.add(from);
          queue.push(from);
        }
      }
    }
    for (const test of reached) found.add(test);
    // A source file that is no test, sits in no area and that no test reaches by imports (src/config.ts, src/wrappers.ts, src/main.ts) cannot be placed: run all (Q2).
    if (area.length < 2 && !testSet.has(path) && reached.size === 0) reason ??= `${name} is not reached by any test through imports and belongs to no area: every test is affected`;
  }
  const result = (reason === undefined ? [...found] : tests).map((path) => relative(base, path)).sort();
  return reason === undefined ? { tests: result } : { tests: result, reason };
}
