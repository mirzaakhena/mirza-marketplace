import assert from "node:assert/strict";
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { readApp } from "./read.js";
import { resultsDir, type TransitionCase, type TransitionResult } from "./result.js";

/** What the test says about one run of a use case. */
export type TransitionCheck = {
  /** The directory of the application code, the one `check` and `build` read. */
  root: string;
  /** The name of the use case function, e.g. `implReturnBook`. */
  useCase: string;
  /** What this case is about, shown when it fails. */
  name: string;
  /** The state union that moves, e.g. `LoanStage`. It may be a derived state: the transitions written on its source are then mapped through `derivedFrom`. */
  state: string;
  /** The current value of that state for the thing the use case works on, read from the in-memory gateways; `undefined` when the thing does not exist yet. */
  observe: () => string | undefined | Promise<string | undefined>;
  /** Runs the use case (the `impl` function on in-memory gateways, with the arguments the test fixes). */
  act: () => unknown | Promise<unknown>;
};

type Expected = { entry: number; from: (string | null)[]; to: string };

/** `from` as written in a marker: absent, `null` or empty is a birth, a text or a list of texts is where it may come from. */
function fromList(from: unknown): (string | null)[] {
  const list = Array.isArray(from) ? from.filter((item): item is string => typeof item === "string") : typeof from === "string" ? [from] : [];
  return list.length === 0 ? [null] : list;
}

/** The transitions of the marker that bear on `state`: written on it, or on its source and mapped through `derivedFrom`. */
function expected(transitions: unknown[], state: string, derived: { state: string; map: Record<string, string> } | undefined): Expected[] {
  const found: Expected[] = [];
  transitions.forEach((item, entry) => {
    const t = (typeof item === "object" && item !== null ? item : {}) as Record<string, unknown>;
    if (typeof t.to !== "string") return;
    if (t.state === state) found.push({ entry, from: fromList(t.from), to: t.to });
    else if (derived !== undefined && t.state === derived.state) {
      const mapped = fromList(t.from).map((from) => (from === null ? null : (derived.map[from] ?? from)));
      found.push({ entry, from: [...new Set(mapped)], to: derived.map[t.to] ?? t.to });
    }
  });
  return found;
}

/**
 * Reads the value of the state, runs the use case, reads it again, and asserts that the move is one the marker of the use case writes
 * (`from` holds the value before, `to` is the value after; a use case that changes nothing is `from` equal to `to`).
 * The outcome is written to `<root>/../.skeleto/transitions/<useCase>.json`, which `skeleto-explorer build` reads; a failed case is written too, and then thrown.
 */
export async function assertTransition(check: TransitionCheck): Promise<void> {
  const app = readApp(check.root);
  const useCase = app.useCases.find((candidate) => candidate.name === check.useCase);
  const before = (await check.observe()) ?? null;
  const outcome: TransitionCase = { name: check.name, state: check.state, before, after: null, passed: false, at: Date.now() };
  let problem: string | undefined;
  if (useCase === undefined) problem = `${check.useCase} is not a use case of ${check.root}`;
  else if (!app.states.some((state) => state.name === check.state)) problem = `${check.state} is not a state of the application`;
  else {
    await check.act();
    outcome.after = (await check.observe()) ?? null;
    const derivedData = app.states.find((state) => state.name === check.state)?.data.derivedFrom as { state?: unknown; map?: unknown } | undefined;
    const derived = typeof derivedData?.state === "string" && typeof derivedData.map === "object" && derivedData.map !== null ? { state: derivedData.state, map: derivedData.map as Record<string, string> } : undefined;
    const transitions = Array.isArray(useCase.data.transitions) ? useCase.data.transitions : [];
    const options = expected(transitions, check.state, derived);
    const hit = options.find((option) => option.to === outcome.after && option.from.includes(before));
    if (hit !== undefined) {
      outcome.passed = true;
      outcome.entry = hit.entry;
    } else {
      const wrote = options.map((option) => `${option.from.map((from) => from ?? "(none)").join("|")} -> ${option.to}`).join("; ") || `no transition on ${check.state}`;
      problem = `${check.useCase}: ${check.state} moved ${before ?? "(none)"} -> ${outcome.after ?? "(none)"}, but the marker writes ${wrote}`;
    }
  }
  if (problem !== undefined) outcome.message = problem;
  record(check.root, check.useCase, useCase?.data.transitions ?? null, (result) => {
    result.cases = [...result.cases.filter((c) => c.name !== outcome.name), outcome];
  });
  assert.equal(problem, undefined, problem);
}

/** Runs `body` while holding a lock folder next to the result file: node runs one process per test file, and two of them may merge into the same file at once. */
function locked(file: string, body: () => void): void {
  const lock = `${file}.lock`;
  const deadline = Date.now() + 10_000;
  for (;;) {
    try {
      mkdirSync(lock);
      break;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
      // A lock older than the wait is left by a process that died; take it over.
      if (Date.now() > deadline) rmSync(lock, { recursive: true, force: true });
      else Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 10);
    }
  }
  try {
    body();
  } finally {
    rmSync(lock, { recursive: true, force: true });
  }
}

/** The result already on disk for this use case, or `undefined` when there is none, it cannot be read, or the marker changed since it was written (then it is stale and dropped). */
function existing(file: string, transitions: unknown): TransitionResult | undefined {
  if (!existsSync(file)) return undefined;
  try {
    const result = JSON.parse(readFileSync(file, "utf8")) as TransitionResult;
    const fresh = typeof result.useCase === "string" && Array.isArray(result.cases) && JSON.stringify(result.transitions ?? null) === JSON.stringify(transitions ?? null);
    return fresh ? result : undefined;
  } catch {
    return undefined;
  }
}

/**
 * Updates the result file of a use case through `change` and writes it. The cases already on disk are kept, whichever process wrote them,
 * so the transition tests of one use case may live in any number of test files; `change` replaces the case of the same name.
 */
function record(root: string, useCase: string, transitions: unknown, change: (result: TransitionResult) => void): void {
  const dir = resultsDir(root);
  const file = join(dir, `${useCase}.json`);
  mkdirSync(dir, { recursive: true });
  locked(file, () => {
    const result = existing(file, transitions) ?? { useCase, transitions, cases: [] };
    result.transitions = transitions;
    change(result);
    // Written beside and renamed, so a reader (`build`) never sees half a file.
    const temp = `${file}.${process.pid}.tmp`;
    writeFileSync(temp, `${JSON.stringify(result, null, 2)}\n`);
    renameSync(temp, file);
  });
}
