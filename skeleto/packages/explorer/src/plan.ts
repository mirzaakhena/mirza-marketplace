import { existsSync, statSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import { whyUnproven, type TransitionResult } from "./result.js";
import type { App, Area, UseCase } from "./type.js";

/** The class of an area that the plan knows; an area with any other class, or none, is Unclassified. */
export const CLASSES = ["Core", "Supporting", "Generic"] as const;

/** The phases in the order the work is done (DEV-22): the class comes before the kind, so all of Core is done before Supporting starts; what has no valid class comes last. */
export const PHASES = ["Core query", "Core command", "Supporting query", "Supporting command", "Generic query", "Generic command", "Unclassified"] as const;
export type Phase = (typeof PHASES)[number];

/** `Planned` is the skeleton, `Built` has a body, `Failing` has a transition test that is red or stale, `Proven` has a passing test for every transition of its marker. */
export type Status = "Planned" | "Built" | "Failing" | "Proven";
export const STATUSES: Status[] = ["Planned", "Built", "Failing", "Proven"];

export type PlanItem = {
  useCase: UseCase;
  area: string;
  phase: Phase;
  command: boolean;
  status: Status;
  /** Why it is Built or Failing and not Proven; absent for Planned and Proven. */
  reason?: string;
  /** True when the use case needs nothing more: Proven, or built with its mirrored test and no transition to prove. */
  done: boolean;
};

type Transition = Record<string, unknown>;

function transitionsOf(useCase: UseCase): Transition[] {
  const list = Array.isArray(useCase.data.transitions) ? useCase.data.transitions : [];
  return list.filter((item): item is Transition => typeof item === "object" && item !== null && !Array.isArray(item));
}

function isBirth(transition: Transition): boolean {
  const from = transition.from;
  return from === undefined || from === null || from === "" || (Array.isArray(from) && from.length === 0);
}

/** Where a command comes in its phase (DEV-22): 0 birth, 1 main path, 2 branch, 3 no transitions; the earliest group a transition falls in decides. */
function groupOf(useCase: UseCase): number {
  const list = transitionsOf(useCase);
  if (list.some(isBirth)) return 0;
  if (list.some((t) => t.main === true)) return 1;
  return list.length > 0 ? 2 : 3;
}

/** In the main path: the earliest position among the `@State` members the main transitions reach. */
function mainPosition(app: App, useCase: UseCase): number {
  const positions = transitionsOf(useCase).filter((t) => t.main === true).flatMap((t) => {
    const members = app.states.find((state) => state.name === t.state)?.members.map((member) => member.name) ?? [];
    const targets = Array.isArray(t.to) ? t.to : [t.to];
    return targets.map((to) => members.indexOf(String(to))).filter((index) => index >= 0);
  });
  return positions.length === 0 ? Number.MAX_SAFE_INTEGER : Math.min(...positions);
}

/** The area folder a use case file sits in: `usecase/<area>/...`. */
function areaOf(app: App, useCase: UseCase): Area | undefined {
  return app.areas.find((area) => useCase.file.startsWith(`${area.folder}/`));
}

/** The phase of a use case, from the class of its area and from `@Transaction` (a command changes data, UC-16). */
function phaseOf(area: Area | undefined, command: boolean): Phase {
  const kind = CLASSES.find((name) => name === area?.class);
  return kind === undefined || area?.file === undefined ? "Unclassified" : (`${kind} ${command ? "command" : "query"}` as Phase);
}

/** Built, Failing or Proven for a use case that has a body. A use case with no transition is done when its mirrored test exists (it has nothing to prove). */
function statusOf(useCase: UseCase, result: TransitionResult | undefined, tested: boolean): Pick<PlanItem, "status" | "reason" | "done"> {
  if (useCase.planned) return { status: "Planned", done: false };
  if (transitionsOf(useCase).length === 0) {
    return tested ? { status: "Built", reason: "built and tested, no transitions to prove", done: true } : { status: "Built", reason: "built, no test beside it in the test folder yet", done: false };
  }
  const why = whyUnproven(useCase, result);
  if (why === undefined) return { status: "Proven", done: true };
  return result === undefined ? { status: "Built", reason: why, done: false } : { status: "Failing", reason: why, done: false };
}

/**
 * Every use case in the order of work. Phases come in DEV-22 order; a query follows its area, then its name; a command follows the group of its transitions
 * (birth, main path by the state it reaches, branch, none), then its area, then its name. The score of complexity plays no part.
 * `mirrored` holds the files (paths as in `UseCase.file`) that have a test at the mirrored path.
 */
export function planOf(app: App, results: Map<string, TransitionResult>, mirrored: ReadonlySet<string>): PlanItem[] {
  const items = app.useCases.map((useCase) => {
    const area = areaOf(app, useCase);
    const command = useCase.additional.includes("Transaction");
    return { useCase, area: area?.name ?? "", phase: phaseOf(area, command), command, ...statusOf(useCase, results.get(useCase.name), mirrored.has(useCase.file)) };
  });
  const text = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);
  return items.sort((a, b) => {
    const byPhase = PHASES.indexOf(a.phase) - PHASES.indexOf(b.phase);
    if (byPhase !== 0) return byPhase;
    // Queries before commands inside any phase: Unclassified holds both kinds, and a rule that applied only to two commands would not order the mix.
    if (a.command !== b.command) return a.command ? 1 : -1;
    if (a.command) {
      const byGroup = groupOf(a.useCase) - groupOf(b.useCase);
      if (byGroup !== 0) return byGroup;
      const byState = groupOf(a.useCase) === 1 ? mainPosition(app, a.useCase) - mainPosition(app, b.useCase) : 0;
      if (byState !== 0) return byState;
    }
    return text(a.area, b.area) || text(a.useCase.name, b.useCase.name);
  });
}

/**
 * The use case files that have a test at the mirrored path (`src/usecase/a.ts` has `test/usecase/a.test.ts`). As in `check`, only a directory named `src`
 * has a test folder beside it; for any other directory no use case has one.
 */
export function mirroredTests(root: string, app: App): Set<string> {
  const base = resolve(root);
  if (basename(base) !== "src") return new Set();
  const tests = join(dirname(base), "test");
  return new Set(app.useCases.map((useCase) => useCase.file).filter((file) => {
    const test = join(tests, `${file.slice(0, -".ts".length)}.test.ts`);
    return existsSync(test) && statSync(test).isFile();
  }));
}

/** The areas that put their use cases in Unclassified: no area file, or a class that is missing or unknown; plus a flag for use cases outside any area folder. */
export function unclassifiedAreas(app: App): { areas: Area[]; loose: number } {
  const areas = app.areas.filter((area) => area.file === undefined || !CLASSES.some((name) => name === area.class));
  return { areas: areas.filter((area) => app.useCases.some((useCase) => areaOf(app, useCase) === area)), loose: app.useCases.filter((useCase) => areaOf(app, useCase) === undefined).length };
}
