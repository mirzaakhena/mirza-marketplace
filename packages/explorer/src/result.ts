import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import type { App, UseCase } from "./type.js";

/** One transition test that ran (`at`: when it was written, in ms since 1970, which lets the live viewer tell this run's cases from older ones): the value of the state before and after the use case (`null` when the thing did not exist or had no value yet), and which transition of the marker it matched (`entry`, counted from 0). */
export type TransitionCase = { name: string; state: string; before: string | null; after: string | null; passed: boolean; entry?: number; message?: string; at?: number };

/** What the helpers write for one use case: the `transitions` of the marker as the tests read them, and every transition case that ran. */
export type TransitionResult = { useCase: string; transitions: unknown; cases: TransitionCase[] };

/** Next to the directory that was read, never in it, so the scan of the application does not see it. `check` never reads it; `build` does. */
export function resultsDir(root: string): string {
  return join(resolve(root), "..", ".skeleto", "transitions");
}

/** The result files of `dir`, by use case name. A missing folder is no result at all; a file that is not a result is ignored. */
export function readResults(dir: string): Map<string, TransitionResult> {
  const found = new Map<string, TransitionResult>();
  if (!existsSync(dir)) return found;
  for (const name of readdirSync(dir).filter((file) => file.endsWith(".json")).sort()) {
    try {
      const result = JSON.parse(readFileSync(join(dir, name), "utf8")) as TransitionResult;
      if (typeof result.useCase === "string" && Array.isArray(result.cases)) found.set(result.useCase, result);
    } catch {
      // A half-written or foreign file is the same as no result: the use case then shows as unproven.
    }
  }
  return found;
}

function transitionsOf(useCase: UseCase): unknown[] {
  return Array.isArray(useCase.data.transitions) ? useCase.data.transitions : [];
}

/** Why a use case is not proven yet, or `undefined` when it has a passing result for every transition of its marker. */
export function whyUnproven(useCase: UseCase, result: TransitionResult | undefined): string | undefined {
  if (result === undefined) return "no transition test has run";
  if (JSON.stringify(result.transitions ?? null) !== JSON.stringify(useCase.data.transitions ?? null)) return "the marker changed since its transition test ran";
  const failed = result.cases.find((c) => !c.passed);
  if (failed !== undefined) return `transition test "${failed.name}" failed`;
  const missing = transitionsOf(useCase).findIndex((_, index) => !result.cases.some((c) => c.entry === index));
  if (missing !== -1) return `no test covers transition ${missing + 1} of the marker`;
  return undefined;
}

/** The risky use cases (`"risk": true`) that have no passing transition test, with the reason for each. */
export function unprovenRisky(app: App, results: Map<string, TransitionResult>): { useCase: UseCase; reason: string }[] {
  return app.useCases.flatMap((useCase) => {
    const reason = useCase.risk ? whyUnproven(useCase, results.get(useCase.name)) : undefined;
    return reason === undefined ? [] : [{ useCase, reason }];
  });
}
