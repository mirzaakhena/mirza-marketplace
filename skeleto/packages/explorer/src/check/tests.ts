import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import type { Finding } from "../check.js";
import type { App } from "../type.js";

/** The `*.test.ts` files under `folder`, as paths relative to it with `/` as the separator, in path order; `node_modules` and links are not entered. */
export function listTests(folder: string): string[] {
  const found: string[] = [];
  function walk(path: string): void {
    for (const entry of readdirSync(join(folder, path), { withFileTypes: true })) {
      const next = path === "" ? entry.name : `${path}/${entry.name}`;
      if (entry.isDirectory()) {
        if (entry.name !== "node_modules") walk(next);
      } else if (entry.isFile() && entry.name.endsWith(".test.ts")) found.push(next);
    }
  }
  walk("");
  return found.sort();
}

/**
 * Where the tests of an application live: in `test/` beside `src/`, at the same path as the code they test (`src/usecase/a.ts` is tested by `test/usecase/a.test.ts`),
 * so that the pair can be guessed without configuration. Two errors: a `*.test.ts` still inside `src/` (the old place), and a `*.test.ts` under `test/` with no source file at
 * its mirrored path. A source file without a test is not reported here, and `main.test.ts` at the project root is outside both folders. Only a directory named `src` is
 * an application with a test folder beside it; any other directory has no `../test` that belongs to it.
 */
export function checkTests(directory: string): Finding[] {
  const root = resolve(directory);
  if (basename(root) !== "src") return [];
  const findings: Finding[] = [];
  for (const path of listTests(root)) {
    findings.push({ severity: "error", file: path, message: `a test lives in the test folder beside src, not next to the code: move it to test/${path}` });
  }
  const tests = join(dirname(root), "test");
  if (!existsSync(tests) || !statSync(tests).isDirectory()) return findings;
  for (const path of listTests(tests)) {
    const source = `${path.slice(0, -".test.ts".length)}.ts`;
    const target = join(root, source);
    if (!existsSync(target) || !statSync(target).isFile()) {
      findings.push({ severity: "error", file: `../test/${path}`, message: `an orphan test: it has no source file at src/${source}, so nothing says what it tests; move it to the path of its code or delete it` });
    }
  }
  return findings;
}

/**
 * UC-19: a built use case with `transitions` has a transition test at the mirrored path. Only the call of `assertTransition` is looked for; that every transition has its case is
 * for the reviewer (UC-23). A skeleton is exempt, and so is a directory that is not named `src`.
 */
export function checkTransitionTests(app: App, directory: string): Finding[] {
  const root = resolve(directory);
  if (basename(root) !== "src") return [];
  return app.useCases.flatMap((useCase) => {
    const transitions = useCase.data.transitions;
    if (useCase.skeleton || !Array.isArray(transitions) || transitions.length === 0) return [];
    const test = `${useCase.file.slice(0, -".ts".length)}.test.ts`;
    const path = join(dirname(root), "test", test);
    if (existsSync(path) && /\bassertTransition\s*\(/.test(readFileSync(path, "utf8"))) return [];
    return [{ severity: "error" as const, file: useCase.file, message: `${useCase.name} has transitions but test/${test} does not call assertTransition (UC-19)` }];
  });
}
