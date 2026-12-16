import { planOf, type PlanItem } from "./plan.js";
import { fromSnapshot, type Snapshot, type SnapshotContract, type SnapshotUseCase } from "./snapshot.js";
import type { App, FlowNode, State } from "./type.js";
import { touchesOf, type Touch } from "./view/impact.js";
import { rejectionsOf } from "./view/rejection.js";

/** A question that cannot be answered as asked (an unknown name, a missing argument). The message is what the user reads. */
export class QueryError extends Error {}

type Context = { snapshot: Snapshot; app: App; plan: PlanItem[] };

const TOUCH_WORDS: Record<Touch, string> = { born: "creates it", moves: "moves its state", domain: "calls a domain function", reads: "only reads it" };

function short(name: string): string {
  return /^impl[A-Z]/.test(name) ? name.slice(4) : name;
}

function actorOf(useCase: SnapshotUseCase): string {
  return typeof useCase.data.actor === "string" ? useCase.data.actor : "-";
}

function pick<T extends { name: string }>(kind: string, items: T[], asked: string): T {
  const wanted = asked.toLowerCase();
  const exact = items.filter((item) => item.name.toLowerCase() === wanted || short(item.name).toLowerCase() === wanted);
  if (exact.length === 1 && exact[0] !== undefined) return exact[0];
  const near = (exact.length > 1 ? exact : items.filter((item) => item.name.toLowerCase().includes(wanted))).map((item) => short(item.name));
  if (near.length === 0) throw new QueryError(`no ${kind} named "${asked}". Try: query find ${asked}`);
  throw new QueryError(`no single ${kind} named "${asked}". Did you mean: ${near.slice(0, 15).join(", ")}${near.length > 15 ? `, and ${near.length - 15} more` : ""}`);
}

function statusText(context: Context, name: string): string {
  const item = context.plan.find((p) => p.useCase.name === name);
  if (item === undefined) return "";
  return item.reason === undefined ? item.status : `${item.status} (${item.reason})`;
}

function count(values: string[]): string {
  const found = new Map<string, number>();
  for (const value of values) found.set(value, (found.get(value) ?? 0) + 1);
  return [...found].sort((a, b) => b[1] - a[1]).map(([value, n]) => `${value} ${n}`).join(", ");
}

function overview(context: Context): string[] {
  const { app, plan } = context;
  const lines = [`${app.useCases.length} use cases, ${app.entities.length} entities, ${app.gateways.length} gateways, ${app.states.length} states`];
  if (plan.length > 0) lines.push(`status: ${count(plan.map((p) => p.status))}`, `actors: ${count(context.snapshot.useCases.map(actorOf))}`);
  if (app.markers.length > 0) lines.push(`comment markers: ${count(app.markers.map((m) => m.kind))}`);
  lines.push("", `Areas (${app.areas.length})`);
  for (const area of app.areas) {
    const mine = plan.filter((p) => p.area === area.name);
    lines.push(`  ${area.name} [${area.class ?? "unclassified"}] ${area.title} | ${mine.length} use cases${mine.length > 0 ? `: ${count(mine.map((p) => p.status))}` : ""}`);
  }
  const loose = plan.filter((p) => p.area === "").length;
  if (loose > 0) lines.push(`  (outside any area) ${loose} use cases`);
  lines.push("", `Entities (${app.entities.length})`);
  for (const entity of app.entities) lines.push(`  ${entity.name}: ${entity.title}`);
  lines.push("", `States (${app.states.length})`);
  for (const state of app.states) lines.push(`  ${state.name}: ${state.members.map((m) => m.name).join(" | ")}`);
  lines.push("", "Next: query find <words> | query usecase <name> | query entity <name> | query impact <entity or state> | query rejections");
  return lines;
}

const FIND_LIMIT = 40;

function find(context: Context, words: string[]): string[] {
  if (words.length === 0) throw new QueryError("find needs at least one word");
  const { app, snapshot } = context;
  const hits: string[] = [];
  const add = (line: string, ...searched: (string | undefined)[]): void => {
    const text = [line, ...searched].join("\n").toLowerCase();
    if (words.every((word) => text.includes(word.toLowerCase()))) hits.push(line);
  };
  for (const area of app.areas) add(`area      ${area.name}: ${area.title}`, area.description);
  for (const u of snapshot.useCases) add(`usecase   ${short(u.name)}: ${u.title}  [${actorOf(u)}]  ${u.file}`, u.description, u.request?.type, u.response?.type);
  for (const e of app.entities) {
    add(`entity    ${e.name}: ${e.title}  ${e.file}`, e.description, JSON.stringify(e.data));
    for (const f of e.fields) add(`field     ${e.name}.${f.name}: ${f.type}${f.title === "" ? "" : `  ${f.title}`}`, f.description);
  }
  for (const s of [...app.states, ...app.valueTypes]) {
    const kind = "data" in s ? "state  " : "values ";
    add(`${kind}   ${s.name}: ${s.title}  ${s.file}`, s.description);
    for (const m of s.members) add(`member    ${s.name}."${m.name}"${m.title === "" ? "" : `  ${m.title}`}`, m.description);
  }
  for (const g of app.gateways) add(`gateway   ${short(g.name)}: ${g.title}  ${g.file}`, g.description);
  for (const f of app.domainFunctions) add(`function  ${f.name}: ${f.title}  ${f.file}`, f.description);
  for (const m of app.markers) add(`marker    ${m.kind}${m.id === undefined ? "" : ` ${m.id}`}: ${m.text}${m.decision === undefined ? "" : ` => ${m.decision}`}  ${m.file}:${m.line}`);
  if (hits.length === 0) return [`nothing matches "${words.join(" ")}" (every word must appear in one item)`];
  return hits.length > FIND_LIMIT ? [...hits.slice(0, FIND_LIMIT), `... ${hits.length - FIND_LIMIT} more; add a word to narrow it down`] : hits;
}

function transitionText(raw: unknown): string {
  const t = (typeof raw === "object" && raw !== null ? raw : {}) as Record<string, unknown>;
  const show = (value: unknown): string => (Array.isArray(value) ? value.map(String).join(" | ") : String(value));
  const from = t.from === undefined || t.from === null || t.from === "" || (Array.isArray(t.from) && t.from.length === 0) ? "(birth)" : show(t.from);
  return `${String(t.state)}: ${from} -> ${show(t.to)}${t.main === true ? " (main)" : ""}${t.when === undefined ? "" : ` when ${show(t.when)}`}`;
}

function transitionsOf(useCase: SnapshotUseCase): unknown[] {
  return Array.isArray(useCase.data.transitions) ? useCase.data.transitions : [];
}

function flowLines(nodes: FlowNode[], indent: string): string[] {
  return nodes.flatMap((node): string[] => {
    switch (node.kind) {
      case "call":
        return [`${indent}- ${node.step === undefined ? "" : `${node.step}: `}${node.method}()${node.domain === true ? " [domain]" : ""}  :${node.line}`];
      case "note":
      case "jump":
        return [`${indent}- ${node.text}`];
      case "throw":
        return [`${indent}- refuse: ${node.text}${node.error === undefined ? "" : ` [${node.error}]`}  :${node.line}`];
      case "loop":
        return [`${indent}- repeat: ${node.label}`, ...flowLines(node.body, `${indent}    `)];
      case "alt":
        return node.branches.flatMap((branch) => [`${indent}- ${node.frameKind === "try" ? "" : "if "}${branch.label}`, ...flowLines(branch.body, `${indent}    `)]);
    }
  });
}

/** The named types a type text mentions, and those they mention in turn, so a contract can be read without a second question. */
function typesIn(types: Record<string, string>, texts: string[]): string[] {
  const found = new Set<string>();
  const queue = [...texts];
  for (let text = queue.shift(); text !== undefined; text = queue.shift()) {
    for (const word of text.match(/[^\s{}()[\];:|<>,]+/g) ?? []) {
      const body = types[word];
      if (body === undefined || found.has(word) || !Object.hasOwn(types, word)) continue;
      found.add(word);
      queue.push(body);
    }
  }
  return [...found];
}

function useCase(context: Context, asked: string | undefined): string[] {
  if (asked === undefined) throw new QueryError("usecase needs a name");
  const u = pick("use case", context.snapshot.useCases, asked);
  const { app, snapshot } = context;
  const lines = [`${short(u.name)}: ${u.title}`];
  if (u.description !== "") lines.push(u.description);
  lines.push("", `file:   ${u.file}  (function ${u.name})`, `actor:  ${actorOf(u)}`, `area:   ${context.plan.find((p) => p.useCase.name === u.name)?.area || "-"}`, `status: ${statusText(context, u.name)}`);
  if (u.additional.length > 0) lines.push(`marked: ${u.additional.map((name) => `@${name}`).join(" ")}`);
  if (u.risk) lines.push("risk:   yes");
  for (const problem of u.problems) lines.push(`problem: ${problem}`);
  const where = (c: SnapshotContract): string => `${c.name}  (${c.file ?? u.file}:${c.line})\n  ${c.type}`;
  if (u.request !== undefined) lines.push("", `Request ${where(u.request)}`);
  if (u.response !== undefined) lines.push("", `Response ${where(u.response)}`);
  const named = typesIn(snapshot.types, [u.request?.type ?? "", u.response?.type ?? ""]);
  if (named.length > 0) lines.push("", "Types", ...named.map((name) => `  ${name} = ${snapshot.types[name]}`));
  if (transitionsOf(u).length > 0) lines.push("", "Transitions", ...transitionsOf(u).map((t) => `  ${transitionText(t)}`));
  if (u.params.length > 0) lines.push("", "Depends on", ...u.params.map((p) => {
    const gateway = app.gateways.find((g) => g.returns === p.type);
    return `  ${p.name}: ${p.type}${gateway === undefined ? "" : `  ${gateway.title}  (${gateway.file})`}`;
  }));
  const fresh = app.useCases.find((item) => item.name === u.name);
  const touches = fresh === undefined ? [] : [...touchesOf(app, fresh)];
  if (touches.length > 0) lines.push("", "Entities", ...touches.map(([entity, kinds]) => `  ${entity}: ${[...kinds].map((k) => TOUCH_WORDS[k]).join(", ")}`));
  if (u.planned || u.skeleton) lines.push("", "Flow: not built yet");
  else if (u.flow.length > 0) lines.push("", "Flow", ...flowLines(u.flow, "  "));
  const markers = app.markers.filter((m) => m.owner === u.name && m.kind !== "Step");
  if (markers.length > 0) lines.push("", "Notes in the code", ...markers.map((m) => `  ${m.kind}${m.id === undefined ? "" : ` ${m.id}`}${m.layer === undefined ? "" : ` ${m.layer}`}: ${m.text}${m.decision === undefined ? "" : ` => ${m.decision}`}  :${m.line}`));
  return lines;
}

function entity(context: Context, asked: string | undefined): string[] {
  if (asked === undefined) throw new QueryError("entity needs a name");
  const { app } = context;
  const e = pick("entity", app.entities, asked);
  const lines = [`${e.name}: ${e.title}`];
  if (e.description !== "") lines.push(e.description);
  lines.push("", `file: ${e.file}`, "", "Fields");
  for (const f of e.fields) {
    const ref = f.ref === undefined ? "" : `  -> ${String(f.ref.entity)}`;
    lines.push(`  ${f.name}${f.optional ? "?" : ""}: ${f.type}${ref}${f.title === "" ? "" : `  // ${f.title}`}`);
    const values = app.valueTypes.find((v) => v.name === f.type);
    if (values !== undefined) lines.push(`      = ${values.members.map((m) => `"${m.name}"`).join(" | ")}`);
  }
  const rules = Array.isArray(e.data.invariants) ? e.data.invariants : [];
  if (rules.length > 0) lines.push("", "Rules it keeps", ...rules.map((rule) => `  - ${typeof rule === "string" ? rule : JSON.stringify(rule)}`));
  const states = app.states.filter((s) => s.data.entity === e.name);
  if (states.length > 0) lines.push("", "States", ...states.map((s) => `  ${s.name}: ${s.members.map((m) => m.name).join(" | ")}`));
  const referrers = app.entities.flatMap((other) => other.fields.filter((f) => f.ref?.entity === e.name).map((f) => `  ${other.name}.${f.name}`));
  if (referrers.length > 0) lines.push("", "Referred to by", ...referrers);
  const functions = app.domainFunctions.filter((f) => f.isEntity && f.file === e.file);
  if (functions.length > 0) lines.push("", "Domain functions", ...functions.map((f) => `  ${f.name}${f.title === "" ? "" : `: ${f.title}`}`));
  lines.push("", "Use cases that touch it", ...touching(context, e.name));
  return lines;
}

function touching(context: Context, entityName: string): string[] {
  const lines = context.app.useCases.flatMap((u) => {
    const kinds = touchesOf(context.app, u).get(entityName);
    return kinds === undefined ? [] : [`  ${short(u.name)}: ${u.title}  [${[...kinds].map((k) => TOUCH_WORDS[k]).join(", ")}]`];
  });
  return lines.length === 0 ? ["  none found (read from transitions, domain calls and gateway types)"] : lines;
}

function stateImpact(context: Context, state: State): string[] {
  const lines = [`${state.name}: ${state.title}${typeof state.data.entity === "string" ? `  (of ${state.data.entity})` : ""}`, `file: ${state.file}`, "", "Members"];
  for (const m of state.members) lines.push(`  ${m.name}${m.title === "" ? "" : `  // ${m.title}`}`);
  for (const key of ["timed", "derivedFrom"] as const) if (state.data[key] !== undefined) lines.push("", `${key}: ${JSON.stringify(state.data[key])}`);
  const moves = context.snapshot.useCases.flatMap((u) => transitionsOf(u).filter((t) => (t as { state?: unknown } | null)?.state === state.name).map((t) => `  ${short(u.name)}: ${transitionText(t)}  [${actorOf(u)}, ${statusText(context, u.name)}]`));
  lines.push("", "Use cases that change it", ...(moves.length === 0 ? ["  none"] : moves));
  return lines;
}

function impact(context: Context, asked: string | undefined): string[] {
  if (asked === undefined) throw new QueryError("impact needs the name of an entity or a state");
  const found = pick<{ name: string }>("entity or state", [...context.app.entities, ...context.app.states], asked);
  const state = context.app.states.find((s) => s === found);
  return state === undefined ? [`Use cases that touch ${found.name}`, ...touching(context, found.name)] : stateImpact(context, state);
}

function rejections(context: Context, actor: string | undefined, asked: string | undefined): string[] {
  let chosen = context.snapshot.useCases;
  if (asked !== undefined) chosen = [pick("use case", chosen, asked)];
  if (actor !== undefined) {
    const actors = [...new Set(context.snapshot.useCases.map(actorOf))];
    if (!actors.some((a) => a.toLowerCase() === actor.toLowerCase())) throw new QueryError(`no actor named "${actor}". Actors: ${actors.join(", ")}`);
    chosen = chosen.filter((u) => actorOf(u).toLowerCase() === actor.toLowerCase());
  }
  const lines: string[] = [];
  let total = 0;
  for (const u of chosen.filter((item) => !item.planned && !item.skeleton)) {
    const rules = rejectionsOf(u);
    if (rules.length === 0) continue;
    total += rules.length;
    lines.push("", `${short(u.name)}: ${u.title}  [${actorOf(u)}]  ${u.file}`, ...rules.map((r) => `  - ${r.title}  | when: ${r.condition}${r.error === "" ? "" : `  | ${r.error}`}  :${r.line}`));
  }
  const unbuilt = chosen.filter((u) => u.planned || u.skeleton).length;
  return [`${total} rules that refuse${unbuilt > 0 ? ` (${unbuilt} use cases here are not built yet and have none)` : ""}`, ...lines];
}

export type Question = { command: string; args: string[]; actor?: string; useCase?: string };

/** Answers one question about a snapshot, as text. Live code and a saved file go through the same path. */
export function answer(snapshot: Snapshot, question: Question): string {
  const { app, results, mirrored } = fromSnapshot(snapshot);
  const context: Context = { snapshot, app, plan: planOf(app, results, mirrored) };
  const { command, args } = question;
  const lines =
    command === "overview" ? overview(context)
    : command === "find" ? find(context, args)
    : command === "usecase" ? useCase(context, args[0])
    : command === "entity" ? entity(context, args[0])
    : command === "impact" ? impact(context, args[0])
    : rejections(context, question.actor, question.useCase);
  return `${lines.join("\n")}\n`;
}
