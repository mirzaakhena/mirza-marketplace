import { readResults, type TransitionResult } from "./result.js";

/** One business event as the live page shows it: a sentence in business words, whether it was proven, and the helper's message when it was not. */
export type BusinessEvent = { business: true; id: number; text: string; passed: boolean; message?: string };

const value = (v: string | null): string => v ?? "(none)";

/** `implPayFine` is written as `PayFine`: the use case as the business knows it. */
function useCaseName(name: string): string {
  return /^impl[A-Z]/.test(name) ? name.slice(4) : name;
}

/** "PayFine: FineStatus Unpaid -> Paid proven", or "... not proven". */
export function transitionSentence(useCase: string, c: { state: string; before: string | null; after: string | null; passed: boolean }): string {
  return `${useCaseName(useCase)}: ${c.state} ${value(c.before)} -> ${value(c.after)} ${c.passed ? "proven" : "not proven"}`;
}

/**
 * Watches the result files the test helper writes (`assertTransition`) and turns every case written since `since` into one event, once.
 * Node runs each test file in a child process and the reporter in the parent, so the files are the only meeting place; a case carries `at` so that results of earlier runs,
 * still on disk, are not announced again. `poll` is cheap to call often.
 */
export function businessWatcher(dir: string, since: number, publish: (event: Omit<BusinessEvent, "id">) => void): { poll: () => void } {
  const seen = new Set<string>();
  const announce = (key: string, at: number | undefined, event: Omit<BusinessEvent, "id">): void => {
    if (at === undefined || at < since || seen.has(key)) return;
    seen.add(key);
    publish(event);
  };
  const poll = (): void => {
    let results: Map<string, TransitionResult>;
    try { results = readResults(dir); } catch { return; }
    for (const result of results.values()) {
      for (const c of result.cases) announce(`${result.useCase}\0${c.name}\0${c.at}`, c.at, { business: true, text: transitionSentence(result.useCase, c), passed: c.passed, ...(c.message === undefined ? {} : { message: c.message }) });
    }
  };
  return { poll };
}
