import { isObject, textsOf } from "../check/util.js";
import type { App, State } from "../type.js";
import { actorLabel } from "./index.js";
import { esc, linkify, type Card, type View } from "./page.js";
import { pickerHtml } from "./picker.js";
import { drawWires, type WireEdge, type WireKind, type WireModel, type WireNode } from "./wires.js";

/** One move between two members of a state: written by a use case, by a timed rule, or derived from another state. `from` is null for a birth. */
export type Transition = {
  from: string | null;
  to: string;
  label: string;
  actor: string;
  kind: WireKind;
  main: boolean;
  timed: boolean;
  /** A use case that is only a skeleton (`UseCase.planned` or `skeleton`): the move is drawn but not built. */
  planned: boolean;
  /** The state this move was derived from, when the state is computed rather than written. */
  via?: string;
};

const RANK: Record<WireKind, number> = { main: 3, use: 2, timed: 1, planned: 0 };

/** The ends of a transition: one name, a list of names, or null (nothing before: a birth). Anything else is skipped; `check` judges it. */
function ends(value: unknown): (string | null)[] {
  const list = Array.isArray(value) ? value : [value];
  return list.filter((v): v is string | null => typeof v === "string" || v === null || v === undefined).map((v) => v ?? null);
}

/** What the clock is called as an actor: "Time", or "Time (clock)" when the application itself has an actor named "Time", so the two never share a button. */
export function timedActor(app: App): string {
  const taken = new Set(app.useCases.map((u) => actorLabel(u.data.actor)));
  let name = "Time";
  while (taken.has(name)) name += " (clock)";
  return name;
}

function written(app: App, state: State): Transition[] {
  const found: Transition[] = [];
  for (const useCase of app.useCases) {
    const list = Array.isArray(useCase.data.transitions) ? useCase.data.transitions : [];
    for (const t of list) {
      if (!isObject(t) || t.state !== state.name) continue;
      const planned = useCase.planned || useCase.skeleton;
      for (const from of ends(t.from)) {
        for (const to of textsOf(t.to)) found.push({ from, to, label: useCase.title, actor: actorLabel(useCase.data.actor), kind: planned ? "planned" : t.main === true ? "main" : "use", main: t.main === true, timed: false, planned });
      }
    }
  }
  for (const t of Array.isArray(state.data.timed) ? state.data.timed : []) {
    if (!isObject(t)) continue;
    for (const from of ends(t.from)) {
      for (const to of textsOf(t.to)) found.push({ from, to, label: typeof t.when === "string" ? t.when : "", actor: timedActor(app), kind: "timed", main: false, timed: true, planned: false });
    }
  }
  return found;
}

/**
 * Every transition of `state`. A state with `derivedFrom` writes none of its own: each transition of the source state shows up as the
 * transition between the mapped members (left out when both ends map to the same member), marked with `via`, so nothing is written twice.
 */
export function transitionsOf(app: App, state: State): Transition[] {
  const derived = state.data.derivedFrom;
  if (!isObject(derived)) return written(app, state);
  const source = app.states.find((s) => s.name === derived.state);
  const map = isObject(derived.map) ? derived.map : {};
  if (source === undefined) return [];
  const found: Transition[] = [];
  const seen = new Set<string>();
  for (const t of written(app, source)) {
    const from = t.from === null ? undefined : map[t.from], to = map[t.to];
    if (typeof from !== "string" || typeof to !== "string" || from === to) continue;
    const key = `${t.label}|${from}|${to}`;
    if (seen.has(key)) continue;
    seen.add(key);
    found.push({ ...t, from, to, via: source.name });
  }
  return found;
}

/** The column of each member: the declared phases, or else the distance from the start (the members a birth reaches, then the ones those reach). */
function columnsOf(state: State, usable: Transition[]): { of: Map<string, number>; titles: string[]; order: string[] } {
  const names = state.members.map((m) => m.name);
  const phases = (Array.isArray(state.data.phases) ? state.data.phases : []).filter(isObject);
  const depth = new Map<string, number>();
  const queue: string[] = [];
  for (const t of usable) if (t.from === null && !depth.has(t.to)) { depth.set(t.to, 0); queue.push(t.to); }
  const first = names[0];
  if (queue.length === 0 && first !== undefined) { depth.set(first, 0); queue.push(first); }
  const found = [...queue];
  for (let at = queue.shift(); at !== undefined; at = queue.shift()) {
    for (const t of usable) {
      if (t.from !== at || depth.has(t.to)) continue;
      depth.set(t.to, (depth.get(at) ?? 0) + 1);
      queue.push(t.to);
      found.push(t.to);
    }
  }
  const unseen = names.filter((n) => !depth.has(n));
  const widest = Math.max(0, ...depth.values());
  unseen.forEach((n) => depth.set(n, widest + 1));
  const order = [...found, ...unseen];
  if (phases.length === 0) return { of: depth, titles: [], order };

  // Declared phases are the columns; a member in none of them goes to a last column of its own.
  const index = new Map<string, number>();
  phases.forEach((phase, i) => textsOf(phase.members).forEach((m) => { if (names.includes(m) && !index.has(m)) index.set(m, i); }));
  const titles = phases.map((p) => (typeof p.title === "string" ? p.title : ""));
  if (names.some((n) => !index.has(n))) titles.push("Other");
  return { of: new Map(order.map((n) => [n, index.get(n) ?? phases.length])), titles, order };
}

/** What the diagram of one state is made of: the boxes, the wires and their columns, and the transitions behind them. */
export function modelOf(app: App, state: State): { model: WireModel; transitions: Transition[]; titleOf: (name: string) => string; numberOf: (t: Transition) => number | string } {
  const names = new Set(state.members.map((m) => m.name));
  const transitions = transitionsOf(app, state).filter((t) => names.has(t.to) && (t.from === null || names.has(t.from)));
  const { of, titles, order } = columnsOf(state, transitions);
  const titleOf = (name: string): string => state.members.find((m) => m.name === name)?.title || name;

  const wires = new Map<string, WireEdge & { no: number }>();
  // Every actor with a move that starts or ends at a member, a birth or a stay included: the page of actors fades the others.
  const touching = new Map<string, Set<string>>();
  for (const t of transitions) for (const end of [t.from, t.to]) if (end !== null) touching.set(end, (touching.get(end) ?? new Set<string>()).add(t.actor));
  const loops = new Map<string, number>();
  const births = new Set<string>();
  const incoming = new Set<string>();
  for (const t of transitions) {
    incoming.add(t.to);
    if (t.from === null) { births.add(t.to); continue; }
    if (t.from === t.to) { loops.set(t.from, (loops.get(t.from) ?? 0) + 1); continue; }
    const key = `${t.from}>${t.to}`;
    const wire = wires.get(key) ?? { from: t.from, to: t.to, kind: t.kind, labels: [], no: wires.size + 1 };
    wire.labels.push(`${t.actor}: ${t.label}`);
    if (!(wire.actors ?? []).includes(t.actor)) wire.actors = [...(wire.actors ?? []), t.actor];
    if (RANK[t.kind] > RANK[wire.kind]) wire.kind = t.kind;
    wires.set(key, wire);
  }
  const nodes: WireNode[] = order.map((name) => ({
    key: name, title: titleOf(name), sub: name, col: of.get(name) ?? 0, actors: [...(touching.get(name) ?? [])],
    badges: [
      ...(births.has(name) ? [{ text: "0 · start", cls: "start" }] : []),
      ...((loops.get(name) ?? 0) > 0 ? [{ text: `↺ ${loops.get(name)}`, cls: "loop" }] : []),
      ...(incoming.has(name) ? [] : [{ text: "not reached", cls: "warn" }]),
    ],
  }));
  const last = Math.max(titles.length - 1, ...nodes.map((n) => n.col));
  const columns = Array.from({ length: last + 1 }, (_, i) => ({ title: titles[i] ?? "" }));
  const numberOf = (t: Transition): number | string => (t.from === null ? 0 : t.from === t.to ? "↺" : wires.get(`${t.from}>${t.to}`)?.no ?? "");
  return { model: { nodes, edges: [...wires.values()], columns }, transitions, titleOf, numberOf };
}

/** The content of one state type on the states page: its diagram, its numbered table of transitions and the notes on its states. */
export function sectionOf(app: App, state: State): string {
  const { model, transitions, titleOf, numberOf } = modelOf(app, state);
  const drawing = drawWires({ ...model, idPrefix: `${state.name}-` });
  // Births are number 0 and come first, then the wires in their order, then the moves that stay in the same state.
  const place = (t: Transition): number => { const n = numberOf(t); return typeof n === "number" ? n : Infinity; };
  const viaTitle = (name: string): string => app.states.find((s) => s.name === name)?.title || name;
  const rows = [...transitions].sort((a, b) => place(a) - place(b)).map((t) => {
    const marks = [
      ...(t.planned ? ["<i>not built yet</i>"] : []),
      ...(t.timed ? ["timed"] : []),
      ...(t.main ? ["main path"] : []),
      ...(t.via === undefined ? [] : [`derived from ${esc(viaTitle(t.via))}`]),
    ];
    return `<tr data-actor="${esc(t.actor)}"><td>${esc(numberOf(t))}</td><td>${t.from === null ? "(birth)" : esc(titleOf(t.from))}</td><td>${esc(titleOf(t.to))}</td><td>${esc(t.actor)}</td><td>${linkify(t.label)}${marks.length === 0 ? "" : ` <span class="muted">· ${marks.join(" · ")}</span>`}</td></tr>`;
  }).join("");
  const notes = state.members.filter((m) => m.description !== "").map((m) => `<dt>${esc(titleOf(m.name))}</dt><dd>${linkify(m.description)}</dd>`).join("");
  const entity = typeof state.data.entity === "string" ? state.data.entity : "?";
  return `<section data-state="${esc(state.name)}" id="${esc(state.name)}"><h2>${esc(state.title || state.name)}</h2>
<p class="sub">${linkify(state.description)}${state.description === "" ? "" : " · "}of <b>${esc(entity)}</b> · read from <code>${esc(state.file)}</code></p>
${pickerHtml([...new Set(transitions.map((t) => t.actor))].sort())}<div class="canvas"><div class="stage">${drawing.svg}</div></div>
<h3>Transitions</h3><div class="scroll"><table><thead><tr><th>#</th><th>From</th><th>To</th><th>Actor</th><th>Use case or cause</th></tr></thead><tbody>${rows}</tbody></table></div>
${notes === "" ? "" : `<h3>The states</h3><dl>${notes}</dl>`}</section>`;
}

/** What the states page explains behind its About button: the four kinds of wire and how to read the numbers. */
export const stateLegend = `<div class="legend"><span><i class="k-main"></i>main path</span><span><i class="k-use"></i>other transition</span><span><i class="k-timed"></i>timed (clock)</span><span><i class="k-planned"></i>not built yet</span>
<span>A number on a wire is its row in the table (0 is a birth, ↺ stays in the same state). Point at a state to light up its wires. Drag to pan; +, - or pinch to zoom.</span></div>`;

export const stateCss = `.legend{display:flex;flex-wrap:wrap;gap:.4em 1.2em;color:var(--muted);font-size:.87em;margin:1em 0}.legend i{display:inline-block;inline-size:1.6em;border-top:3px solid;vertical-align:middle;margin-right:.4em}
.legend .k-main{color:var(--k-main)}.legend .k-use{color:var(--k-use)}.legend .k-timed{color:var(--k-timed);border-top-style:dashed}.legend .k-planned{color:var(--k-planned);border-top-style:dotted}
dl{display:grid;grid-template-columns:max-content 1fr;gap:.4em 1em}dt{font-weight:600}dd{margin:0;color:var(--muted)}@media (max-width:40em){dl{grid-template-columns:1fr}}`;

/** The page of every state type is `states.html` (see `actor.ts`); a state type is chosen by its name in the address, `states.html#LoanStage`. */
export const fileOf = (state: State): string => `states.html#${state.name}`;
