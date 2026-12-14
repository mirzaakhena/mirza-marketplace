import { isObject, textsOf } from "../check/util.js";
import type { App, Entity, FlowNode, UseCase } from "../type.js";
import { tabScript } from "./style.js";
import { esc, pageHead, linkify, type Card, type Page, type View } from "./page.js";

const FILE = "impact.html";

/** How a use case touches an entity. Ordered from the strongest: a cell that holds a stronger kind does not also say `reads`, which means "only reads". */
export type Touch = "born" | "moves" | "domain" | "reads";

const TOUCHES: Touch[] = ["born", "moves", "domain", "reads"];

/** The calls of a flow, branches and loops included, in the order written. */
function callsIn(flow: FlowNode[]): Extract<FlowNode, { kind: "call" }>[] {
  return flow.flatMap((node) => (node.kind === "call" ? [node] : node.kind === "loop" ? callsIn(node.body) : node.kind === "alt" ? node.branches.flatMap((b) => callsIn(b.body)) : []));
}

/** What `useCase` does to each entity, from three readings only: its `transitions` (the entity is the one the state type names), the domain functions it calls (those written in the entity's own file),
 * and the entity names in the parameter and return types of the gateways it takes. The code of a gateway is never read. */
export function touchesOf(app: App, useCase: UseCase): Map<string, Set<Touch>> {
  const found = new Map<string, Set<Touch>>();
  const add = (entity: string, touch: Touch): void => { found.set(entity, (found.get(entity) ?? new Set<Touch>()).add(touch)); };
  const known = new Set(app.entities.map((e) => e.name));
  for (const t of Array.isArray(useCase.data.transitions) ? useCase.data.transitions : []) {
    if (!isObject(t)) continue;
    const entity = app.states.find((s) => s.name === t.state)?.data.entity;
    if (typeof entity !== "string" || !known.has(entity)) continue;
    const from = Array.isArray(t.from) ? t.from : [t.from];
    if (from.some((f) => f === null || f === undefined)) add(entity, "born");
    if (from.some((f) => typeof f === "string")) add(entity, "moves");
  }
  for (const call of callsIn(useCase.flow)) {
    if (call.domain !== true) continue;
    const owner = app.domainFunctions.find((d) => d.name === call.method && d.isEntity);
    const entity = owner === undefined ? undefined : app.entities.find((e) => e.file === owner.file);
    if (entity !== undefined) add(entity.name, "domain");
  }
  for (const param of useCase.params) {
    for (const gateway of app.gateways.filter((g) => g.returns === param.type)) for (const name of gateway.mentions) if (known.has(name)) add(name, "reads");
  }
  for (const [entity, set] of found) if (set.size > 1) set.delete("reads"), found.set(entity, set);
  return found;
}

/** The state types of an entity, which is what its column is grouped by: an entity with none goes to the last group. */
function groupOf(app: App, entity: Entity): string {
  const titles = app.states.filter((s) => s.data.entity === entity.name).map((s) => s.title || s.name);
  return titles.length === 0 ? "" : titles.join(" · ");
}

const WORD: Record<Touch, string> = { born: "Creates it", moves: "Moves its state", domain: "Calls a domain function", reads: "Only reads it" };

export function impactPage(app: App): Page {
  const grouped = new Map<string, Entity[]>();
  for (const e of app.entities) grouped.set(groupOf(app, e), [...(grouped.get(groupOf(app, e)) ?? []), e]);
  const keys = [...grouped.keys()].filter((k) => k !== "").concat(grouped.has("") ? [""] : []);
  const columns = keys.flatMap((k) => grouped.get(k) ?? []);
  const touches = app.useCases.map((u) => touchesOf(app, u));
  const unborn = columns.filter((e) => !touches.some((t) => t.get(e.name)?.has("born") === true));
  const loose = app.useCases.filter((_, r) => (touches[r]?.size ?? 0) === 0);

  const note = (u: UseCase): string => (u.planned || u.skeleton ? ` <span class="muted">(not built yet)</span>` : "");
  const table = (rows: string[], head: string[]): string => `<div class="scroll"><table class="impact"><thead><tr>${head.map((h) => `<th>${h}</th>`).join("")}</tr></thead><tbody>${rows.join("")}</tbody></table></div>`;
  const panels = columns.map((e) => {
    const mine = app.useCases.flatMap((u, r) => { const set = touches[r]?.get(e.name); return set === undefined ? [] : [{ u, kinds: TOUCHES.filter((t) => set.has(t)) }]; });
    const warn = unborn.includes(e) ? `<p class="warn">No use case creates this entity.</p>` : "";
    const list = mine.length === 0 ? `<p class="muted">No use case touches this entity yet.</p>` : table(mine.map(({ u, kinds }) => `<tr><td class="c-uc">${linkify(u.title)}${note(u)} <a class="go" href="sequence.html#${esc(u.name)}">sequence</a></td><td class="c-rel">${kinds.map((t) => `<span class="t-${t}">${WORD[t]}</span>`).join(" · ")}</td></tr>`), ["Use case", "How it touches the entity"]);
    return { e, count: mine.length, html: `<section data-tab="e-${esc(e.name)}" id="${esc(e.name)}"><h2>${linkify(e.title || e.name)} <a class="go" href="entity.html#${esc(e.name)}">card</a></h2>${warn}${list}</section>` };
  });
  const looseHtml = `<section data-tab="none" id="no-entity"><h2>No entity</h2>${loose.length === 0 ? `<p class="muted">Every use case touches at least one entity.</p>` : `<p class="muted">These use cases touch no entity: no transition, no domain function and no gateway type names one.</p>${table(loose.map((u) => `<tr><td class="c-uc">${linkify(u.title)}${note(u)} <a class="go" href="sequence.html#${esc(u.name)}">sequence</a></td></tr>`), ["Use case"])}`}</section>`;

  // A state type with one entity is only its button (the button already names the entity, so a label would say it twice); a state type with several keeps its name as a heading.
  const button = (e: Entity, count: number): string => `<button role="tab" data-tab="e-${esc(e.name)}" aria-selected="false"><span class="bt">${esc(e.title || e.name)}</span><span class="n">${count}</span></button>`;
  const tabs = keys.map((k) => {
    const label = k === "" ? "No state type" : esc(k);
    const mine = panels.filter((p) => (grouped.get(k) ?? []).includes(p.e));
    const buttons = mine.map(({ e, count }) => button(e, count)).join("");
    return mine.length === 1 ? `<div class="tabgroup single">${buttons}</div>` : `<div class="tabgroup" role="group" aria-label="${label}"><span class="gl">${label}</span>${buttons}</div>`;
  }).join("") + `<div class="tabgroup single"><button role="tab" data-tab="none" aria-selected="false"><span class="bt">No entity</span><span class="n">${loose.length}</span></button></div>`;

  const body = `${pageHead("Impact", `<p>Pick an entity to see which use cases touch it, read from the code: ${app.useCases.length} use cases, ${app.entities.length} entities. ${unborn.length} ${unborn.length === 1 ? "entity is" : "entities are"} created by no use case; ${loose.length} use ${loose.length === 1 ? "case touches" : "cases touch"} no entity. The number beside an entity is the count of use cases touching it; entities that share a state type are grouped under its name.</p><div class="legend"><span><b class="t-born">Creates it</b>: a transition from nothing into a state of the entity</span><span><b class="t-moves">Moves its state</b>: a transition from another state</span>
<span><b class="t-domain">Calls a domain function</b>: one written in the entity's file</span><span><b class="t-reads">Only reads it</b>: the entity is named in a type of a gateway the use case takes, and it does neither of the above</span></div>`)}
${columns.length === 0 ? `<p class="muted">Nothing to show: there is no entity.</p>` : `<div class="impact-layout"><div class="tabs" role="tablist" aria-orientation="vertical">${tabs}</div><div class="impact-panels">${panels.map((p) => p.html).join("")}${looseHtml}</div></div>`}`;
  const css = `.legend{display:flex;flex-direction:column;gap:.3em;color:var(--muted);font-size:.87em;margin:1em 0}
table.impact a.go{font-weight:400;font-size:.85em}table.impact td.c-uc{min-width:14em}table.impact td.c-rel{white-space:nowrap}
.impact-layout{display:grid;grid-template-columns:minmax(12em,18em) minmax(0,1fr);gap:1.2em;align-items:start}
.impact-layout .tabs{flex-direction:column;flex-wrap:nowrap;align-items:stretch;gap:.3em;margin:0;position:sticky;top:.5em;max-height:calc(100vh - 1em);overflow-y:auto}
.impact-layout .tabgroup{display:flex;flex-direction:column;align-items:stretch;flex-wrap:nowrap;margin:0;gap:.3em}.impact-layout .tabgroup:not(.single){margin-top:.6em}
.impact-layout .tabs button{display:flex;justify-content:space-between;align-items:baseline;gap:.6em;text-align:left;width:100%}.impact-layout .tabs .gl{padding:0 .3em}
.impact-panels>section>h2{margin-top:0}
@media (max-width:46em){.impact-layout{grid-template-columns:minmax(0,1fr)}.impact-layout .tabs{position:static;max-height:16em}}
.t-born,.t-moves{color:var(--accent)}.t-domain{color:var(--timed)}.t-reads{color:var(--muted)}`;
  return { key: "impact", file: FILE, label: "Impact", title: "Impact", body, css, script: tabScript };
}

export const impactView: View = {
  key: "impact",
  cards: (app): Card[] => [{ href: FILE, label: "Impact", summary: `${app.useCases.length} use cases by ${app.entities.length} entities: which use case touches which entity` }],
  pages: (app) => [impactPage(app)],
};
