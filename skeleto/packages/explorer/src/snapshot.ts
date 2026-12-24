import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { mirroredTests } from "./plan.js";
import { readApp } from "./read.js";
import { readResults, resultsDir, type TransitionResult } from "./result.js";
import type { App, Area, CommentMarker, DomainFunction, Entity, EntityImport, Gateway, Reference, Shape, State, UseCase, ValueType } from "./type.js";

export const SCHEMA_VERSION = 1;

/** The Request or the Response of a use case, with its type written as text. `file` is left out when it is the file of the use case. */
export type SnapshotContract = { name: string; line: number; file?: string; type: string };

export type SnapshotUseCase = UseCase & {
  request?: SnapshotContract;
  response?: SnapshotContract;
  /** True when a test file sits at the mirrored path under `test/`. */
  tested?: true;
  /** The result of its transition tests. `useCase` is the use case it hangs on, and `transitions` is written only when it differs from the marker (a stale result). */
  result?: { cases: TransitionResult["cases"]; transitions?: unknown };
};

/**
 * Everything the viewer pages and `query` need, in one file. One fact is stored once, and what can be computed (who refers to what, impact, complexity, plan status)
 * is not stored. Contracts are kept as written type text, without the line of every field, so a snapshot is not an input for `check`.
 */
export type Snapshot = {
  schemaVersion: typeof SCHEMA_VERSION;
  source?: { commit: string; dirty: boolean };
  areas: Area[];
  useCases: SnapshotUseCase[];
  gateways: Gateway[];
  entities: Entity[];
  states: State[];
  valueTypes: ValueType[];
  /** Named plain types used by the contracts, each written once, by name (`name@file` when two files declare one name differently). */
  types: Record<string, string>;
  functions: DomainFunction[];
  markers: CommentMarker[];
  references: Reference[];
  entityImports: EntityImport[];
};

function typeText(shape: Shape, types: Record<string, string>): string {
  switch (shape.kind) {
    case "plain":
    case "other":
      return shape.text;
    case "name":
      return shape.name;
    case "function":
      return "Function";
    case "list":
      return shape.item.kind === "either" || shape.item.kind === "function" ? `(${typeText(shape.item, types)})[]` : `${typeText(shape.item, types)}[]`;
    case "either":
      return shape.members.map((member) => typeText(member, types)).join(" | ");
    case "object":
      return shape.fields.length === 0 ? "{}" : `{ ${shape.fields.map((field) => `${field.name}: ${typeText(field.shape, types)}`).join("; ")} }`;
    case "alias": {
      const body = typeText(shape.shape, types);
      const key = types[shape.name] === undefined || types[shape.name] === body ? shape.name : `${shape.name}@${shape.file}`;
      types[key] = body;
      return key;
    }
  }
}

function git(dir: string, args: string[]): string | undefined {
  try {
    return execFileSync("git", ["-C", dir, ...args], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
  } catch {
    return undefined;
  }
}

export function toSnapshot(app: App, results: Map<string, TransitionResult>, mirrored: ReadonlySet<string>, source?: Snapshot["source"]): Snapshot {
  const types: Record<string, string> = {};
  const useCases = app.useCases.map((useCase): SnapshotUseCase => {
    const item: SnapshotUseCase = { ...useCase };
    for (const contract of app.contracts.filter((c) => c.useCase === useCase.name)) {
      item[contract.role === "Request" ? "request" : "response"] = { name: contract.name, line: contract.line, ...(contract.file === useCase.file ? {} : { file: contract.file }), type: typeText(contract.shape, types) };
    }
    if (mirrored.has(useCase.file)) item.tested = true;
    const result = results.get(useCase.name);
    if (result !== undefined) {
      const same = JSON.stringify(result.transitions ?? null) === JSON.stringify(useCase.data.transitions ?? null);
      item.result = { cases: result.cases, ...(same ? {} : { transitions: result.transitions ?? null }) };
    }
    return item;
  });
  const { areas, gateways, entities, states, valueTypes, markers, references, entityImports } = app;
  return { schemaVersion: SCHEMA_VERSION, ...(source === undefined ? {} : { source }), areas, useCases, gateways, entities, states, valueTypes, types, functions: app.domainFunctions, markers, references, entityImports };
}

/** Reads the code of `dir`, the test results beside it and the commit it is at. */
export function takeSnapshot(dir: string): Snapshot {
  const app = readApp(dir);
  const commit = git(dir, ["rev-parse", "--short", "HEAD"]);
  const source = commit === undefined ? undefined : { commit, dirty: git(dir, ["status", "--porcelain", "--", "."]) !== "" };
  return toSnapshot(app, readResults(resultsDir(dir)), mirroredTests(dir, app), source);
}

export function loadSnapshot(file: string): Snapshot {
  const value = JSON.parse(readFileSync(file, "utf8")) as Partial<Snapshot> | null;
  if (value?.schemaVersion !== SCHEMA_VERSION) throw new Error(`${file} is not a snapshot of schemaVersion ${SCHEMA_VERSION}; take it again with: skeleto-explorer snapshot`);
  return value as Snapshot;
}

/** Why a loaded snapshot may no longer describe the code of `dir`; nothing when there is no sign of it. */
export function staleness(snapshot: Snapshot, dir: string): string | undefined {
  const { source } = snapshot;
  if (source === undefined) return "the snapshot records no commit, so it cannot be compared with the code";
  if (source.dirty) return `the snapshot was taken at ${source.commit} with uncommitted changes`;
  if (git(dir, ["rev-parse", "--git-dir"]) === undefined) return undefined; // no code here to compare with: a snapshot read on its own
  if (git(dir, ["cat-file", "-e", `${source.commit}^{commit}`]) === undefined) return `the snapshot was taken at ${source.commit}, a commit this repository does not have`;
  const changed = git(dir, ["diff", "--quiet", source.commit, "--", "."]) === undefined || git(dir, ["status", "--porcelain", "--", "."]) !== "";
  return changed ? `the code has changed since the snapshot was taken (${source.commit})` : undefined;
}

/** The data the views and their helpers take, back from a snapshot. `contracts` stays empty: they live on the use cases as text. So do `layerImports` and `unpredictable`, which only `check` reads. */
export function fromSnapshot(snapshot: Snapshot): { app: App; results: Map<string, TransitionResult>; mirrored: Set<string> } {
  const results = new Map<string, TransitionResult>();
  const mirrored = new Set<string>();
  const useCases = snapshot.useCases.map((item): UseCase => {
    const { request: _request, response: _response, tested, result, ...useCase } = item;
    if (tested === true) mirrored.add(useCase.file);
    if (result !== undefined) results.set(useCase.name, { useCase: useCase.name, transitions: "transitions" in result ? result.transitions : useCase.data.transitions, cases: result.cases });
    return useCase;
  });
  const { areas, gateways, entities, states, valueTypes, markers, references, entityImports } = snapshot;
  return { app: { areas, useCases, gateways, entities, states, valueTypes, domainFunctions: snapshot.functions, markers, references, contracts: [], entityImports, layerImports: [], unpredictable: [] }, results, mirrored };
}
