import type { App, FlowNode, Gateway, UseCase } from "../type.js";
import { esc, linkify, type Card, type View } from "./page.js";
import { actorLabel } from "./index.js";
import { areaOf, classLabel } from "./area.js";
import { dark, panZoomCss, panZoomScript } from "./style.js";

const COL = 260;
const PAD = 40;
const TOP = 24;
const BOX_H = 50;
const STEP = 44;

export type Grouping = "system" | "function";
type Life = { key: string; label: string; sub: string; domain?: true };
type Msg = { from: string; to: string; text: string; y: number; solid: boolean; error?: true; domain?: true; tip?: string; line?: number };
type Frame = { kind: string; top: number; bottom: number; depth: number; label: string };

/** A rectangle with round corners as a path: the shapes of a diagram carry no `width` attribute, they are sized by their own geometry. */
function box(x: number, y: number, w: number, h: number, r: number): string {
  return `M${x + r},${y}h${w - 2 * r}a${r},${r} 0 0 1 ${r},${r}v${h - 2 * r}a${r},${r} 0 0 1 ${-r},${r}h${-(w - 2 * r)}a${r},${r} 0 0 1 ${-r},${-r}v${-(h - 2 * r)}a${r},${r} 0 0 1 ${r},${-r}z`;
}

/** Every call in a flow, in order, wherever it sits: the lifelines of the diagram come from these. */
function callsOf(flow: FlowNode[]): Extract<FlowNode, { kind: "call" }>[] {
  return flow.flatMap((n) => (n.kind === "call" ? [n] : n.kind === "alt" ? n.branches.flatMap((b) => callsOf(b.body)) : n.kind === "loop" ? callsOf(n.body) : []));
}

/** The flow without the calls on domain functions, for readers who only want the dependencies. */
function withoutDomain(flow: FlowNode[]): FlowNode[] {
  return flow
    .filter((n) => !(n.kind === "call" && n.domain === true))
    .map((n) => (n.kind === "alt" ? { ...n, branches: n.branches.map((b) => ({ ...b, body: withoutDomain(b.body) })) } : n.kind === "loop" ? { ...n, body: withoutDomain(n.body) } : n));
}

function gatewayOf(app: App, useCase: UseCase, param: string | undefined): App["gateways"][number] | undefined {
  const type = useCase.params.find((p) => p.name === param)?.type;
  return app.gateways.find((g) => g.returns === type);
}

/**
 * The one place that decides which lifeline a gateway call is drawn on. By default it is one column per outside system (the `system` of the `@Gateway` marker),
 * so `findLoan` and `saveLoan` on the database share a column; a gateway without a system gets a column of its own. With `by = "function"` every gateway function
 * gets its own column, titled with the function and under it the system. The page draws both and lets the reader switch.
 */
export function columnOf(gateway: Gateway | undefined, param: string | undefined, by: Grouping = "system"): Life {
  const system = typeof gateway?.data.system === "string" ? gateway.data.system : undefined;
  if (by === "function" && gateway !== undefined) return { key: gateway.name, label: gateway.title || gateway.name, sub: system ?? "gateway" };
  if (system !== undefined) return { key: `system:${system}`, label: system, sub: "outside system" };
  const key = gateway?.name ?? `?${param}`;
  return { key, label: gateway?.title || param || "?", sub: key };
}

/** What the use case leaves behind, from the transitions written in its marker. */
function outcomeOf(useCase: UseCase): string {
  const list = Array.isArray(useCase.data.transitions) ? (useCase.data.transitions as { state?: unknown; from?: unknown; to?: unknown }[]) : [];
  return list.map((t) => `${String(t.state)}: ${t.from === null || t.from === undefined ? "(born)" : ([] as unknown[]).concat(t.from).join("/")} → ${String(t.to)}`).join("; ");
}

function sequence(app: App, useCase: UseCase, flow: FlowNode[], variant: "domain" | "plain", by: Grouping): string {
  const domainOf = (name: string): App["domainFunctions"][number] | undefined => app.domainFunctions.find((d) => d.name === name);
  const keyOf = (call: Extract<FlowNode, { kind: "call" }>): string => (call.domain === true ? `mod:${domainOf(call.method)?.file ?? call.method}` : columnOf(gatewayOf(app, useCase, call.param), call.param, by).key);
  const lives: Life[] = [
    { key: "actor", label: actorLabel(useCase.data.actor), sub: "actor" },
    { key: "usecase", label: useCase.name.replace(/^impl/, ""), sub: "use case" },
  ];
  for (const call of callsOf(flow)) {
    const key = keyOf(call);
    if (lives.some((l) => l.key === key)) continue;
    if (call.domain === true) {
      const d = domainOf(call.method);
      lives.push({ key, label: d?.module ?? "domain", sub: d?.isEntity ? "entity" : "domain logic", domain: true });
    } else {
      lives.push(columnOf(gatewayOf(app, useCase, call.param), call.param, by));
    }
  }
  const x = new Map(lives.map((p, i) => [p.key, PAD + i * COL + COL / 2 - 20]));
  const at = (key: string): number => x.get(key) ?? 0;
  const left = at("usecase") - 100;
  const right = Math.max(...x.values()) + 100;

  // Walk the flow once, giving every message, note and frame its place from top to bottom.
  const msgs: Msg[] = [];
  const notes: { text: string; y: number; jump?: true }[] = [];
  const frames: Frame[] = [];
  const seps: { y: number; depth: number; label: string }[] = [];
  let y = TOP + BOX_H;
  const row = (): number => (y += STEP);
  const walk = (nodes: FlowNode[], depth: number): void => {
    for (const n of nodes) {
      if (n.kind === "call") {
        const d = n.domain === true ? domainOf(n.method) : undefined;
        const tip = d === undefined ? undefined : [d.title, d.description].filter((s) => s !== "").join(" ");
        // a gateway message is named after the gateway function (its title); a domain call after the function it calls. A column per function already carries the title, so the message gives the name the use case calls it by.
        const name = n.domain === true ? `${n.method}()` : by === "function" ? n.method : gatewayOf(app, useCase, n.param)?.title || n.method;
        msgs.push({ from: "usecase", to: keyOf(n), text: n.step === undefined ? name : `${n.step} · ${name}`, tip, domain: n.domain, y: row(), solid: true });
      } else if (n.kind === "throw") msgs.push({ from: "usecase", to: "actor", text: n.text, y: row(), solid: true, error: true, line: n.line });
      else if (n.kind === "note") notes.push({ text: n.text, y: row() });
      else if (n.kind === "jump") notes.push({ text: `↻ ${n.text}`, y: row(), jump: true });
      else {
        const branches = n.kind === "alt" ? n.branches : [{ label: n.label, body: n.body }];
        const first = branches[0];
        const frame: Frame = { kind: n.kind === "alt" ? (n.frameKind ?? (branches.length > 1 ? "alt" : "opt")) : "loop", top: y + 14, bottom: 0, depth, label: first?.label ?? "" };
        y += 30;
        branches.forEach((b, i) => {
          if (i > 0) {
            y += 14;
            seps.push({ y, depth, label: b.label });
            y += 14;
          }
          const before = y;
          walk(b.body, depth + 1);
          if (y === before) y += STEP / 2; // an empty branch still takes a little room
        });
        frame.bottom = y + 18;
        frames.push(frame);
        y += 28;
      }
    }
  };
  msgs.push({ from: "actor", to: "usecase", text: useCase.title, y: row(), solid: true });
  walk(flow, 0);
  msgs.push({ from: "usecase", to: "actor", text: outcomeOf(useCase) || "result", y: row(), solid: false });
  const height = y + 40;
  const width = PAD * 2 + lives.length * COL - 40;
  const inset = (d: number): number => d * 10;
  const clip = (s: string): string => (s.length > 28 ? `${s.slice(0, 27)}…` : s);

  const boxes = lives.map((p) => {
    const cx = at(p.key);
    return `<g class="node${p.domain === true ? " dom" : ""}"><path d="${box(cx - 100, TOP, 200, BOX_H, 10)}"/><text x="${cx}" y="${TOP + 22}" text-anchor="middle" class="title">${esc(clip(p.label))}</text><text x="${cx}" y="${TOP + 39}" text-anchor="middle" class="id">${esc(clip(p.sub))}</text></g><line x1="${cx}" y1="${TOP + BOX_H}" x2="${cx}" y2="${height - 10}" class="life"/>`;
  });
  const frameSvg = frames.map((f) => {
    const l = left + inset(f.depth);
    const r = right - inset(f.depth);
    const tabW = f.kind.length * 7 + 14;
    return `<g class="frame ${f.kind}"><path d="${box(l, f.top, r - l, f.bottom - f.top, 4)}" class="outline"/><path d="M${l},${f.top}h${tabW}v14l-6,6h${-(tabW - 6)}z" class="tab"/><text x="${l + 7}" y="${f.top + 14}" class="tabtext">${f.kind}</text><text x="${l + tabW + 8}" y="${f.top + 15}" class="cond">[${linkify(f.label)}]</text></g>`;
  });
  const sepSvg = seps.map((s) => `<g class="sep"><line x1="${left + inset(s.depth)}" y1="${s.y}" x2="${right - inset(s.depth)}" y2="${s.y}"/><text x="${left + inset(s.depth) + 8}" y="${s.y + 13}" class="cond">[${linkify(s.label)}]</text></g>`);
  const noteSvg = notes.map((nt) => {
    const w = Math.min(380, nt.text.length * 6.8 + 24);
    const cx = at("usecase");
    return `<g class="note${nt.jump === true ? " jump" : ""}"><path d="${box(cx - w / 2, nt.y - 16, w, 24, 6)}"/><text x="${cx}" y="${nt.y}" text-anchor="middle">${linkify(nt.text)}</text></g>`;
  });
  const arrows = msgs.map((m) => {
    const a = at(m.from);
    const b = at(m.to);
    return `<g class="msg${m.solid ? "" : " ret"}${m.error === true ? " err" : ""}${m.domain === true ? " dom" : ""}"${m.line === undefined ? "" : ` data-line="${m.line}"`}>${m.tip === undefined ? "" : `<title>${esc(m.tip)}</title>`}<path d="M${a},${m.y}L${b + (b > a ? -2 : 2)},${m.y}" marker-end="url(#arrow-${esc(useCase.name)}-${variant}-${by})"/><text x="${(a + b) / 2}" y="${m.y - 7}" text-anchor="middle">${linkify(m.text)}</text></g>`;
  });
  return `<svg viewBox="0 0 ${width} ${height}" data-w="${width}" data-h="${height}" role="img" aria-label="${esc(useCase.title)}"><defs><marker id="arrow-${esc(useCase.name)}-${variant}-${by}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0L10,5L0,10z" fill="context-stroke"/></marker></defs>${boxes.join("")}${frameSvg.join("")}${sepSvg.join("")}${noteSvg.join("")}${arrows.join("")}</svg>`;
}

/** What a use case touches, so the page can be filtered by it: its actor, the entities whose states it moves, and the states, gateways and systems it uses. */
export function factsOf(app: App, u: UseCase): { actor: string; entities: string[]; states: string[]; systems: string[] } {
  const entities = new Set<string>();
  const states = new Set<string>();
  const systems = new Set<string>();
  const transitions = Array.isArray(u.data.transitions) ? (u.data.transitions as { state?: unknown }[]) : [];
  for (const t of transitions) {
    if (typeof t.state !== "string") continue;
    states.add(t.state);
    const entity = app.states.find((s) => s.name === t.state)?.data.entity;
    if (typeof entity === "string") entities.add(entity);
  }
  for (const c of u.calls) {
    const system = gatewayOf(app, u, c.param)?.data.system;
    if (typeof system === "string") systems.add(system);
  }
  return { actor: actorLabel(u.data.actor), entities: [...entities], states: [...states], systems: [...systems] };
}

const sequenceCss = `${panZoomCss}
:root{--dom:#7a5fb0}${dark("--dom:#b79cf0")}
svg text{fill:var(--fg);font:12px system-ui,sans-serif}.node path{fill:var(--node);stroke:var(--fg);stroke-width:1.4}.node .title{font-size:13px;font-weight:600}.node .id{fill:var(--muted);font-size:11px}
.frame .outline{fill:none;stroke:var(--muted);stroke-width:1.2}.frame .tab{fill:var(--node);stroke:var(--muted);stroke-width:1.2}.frame .tabtext{font-weight:700;font-size:11px}.cond{fill:var(--muted);font-size:11.5px}.sep line{stroke:var(--muted);stroke-width:1.2;stroke-dasharray:6 4}
.note path{fill:var(--node);stroke:var(--line);stroke-width:1.2}.note text{font-size:11.5px}.note.jump path{stroke-dasharray:3 3}.life{stroke:var(--line);stroke-width:1.4;stroke-dasharray:4 4}
.msg path{fill:none;stroke:var(--accent);stroke-width:1.8}.msg text{fill:var(--accent)}.msg.ret path{stroke:var(--muted);stroke-dasharray:5 4}.msg.ret text{fill:var(--muted)}
.msg.hit path{stroke-width:4}.msg.hit text{font-weight:700}
.node.dom path{stroke:var(--dom)}.msg.dom path{stroke:var(--dom)}.msg.dom text{fill:var(--dom)}.msg.err path{stroke:var(--timed)}.msg.err text{fill:var(--timed)}
.stage .g-fn{display:none}body.bygateway .g-fn{display:block}body.bygateway .g-sys:not(:only-child){display:none}
.stage .v-plain{display:none}body.nodomain .v-plain{display:block}body.nodomain .v-domain:not(:only-child){display:none}
main{max-width:none;padding:.5em 1em}
.seqpage{display:flex;flex-direction:column;height:calc(100vh - 4em);height:calc(100dvh - 4em);min-height:24em}
.seqpage h1{font-size:1.05em;margin:0}.seqpage h2{font-size:1em;margin:0}
.filters{display:flex;flex-wrap:wrap;gap:.5em;align-items:center;margin:0 0 .5em;background:var(--bg);z-index:3}
.filterbox>div.about{min-width:min(34em,85vw);max-height:60vh;overflow:auto}.about p{margin:0}.about p.sub{margin:0}
section.seq{display:flex;flex-direction:column;flex:1;min-height:0}section.seq>.head{display:flex;flex-wrap:wrap;gap:.5em;align-items:center;margin:0 0 .5em}section.seq .skeleton{overflow:auto}
.filters input,.filters select,.filters button,.filterbox summary{font:inherit;border:1px solid var(--line);background:var(--node);color:var(--fg);border-radius:.5em;padding:.25em .7em}
.filters button{cursor:pointer}.filters button:disabled{opacity:.4;cursor:default}
.filterbox{position:relative}.filterbox summary{cursor:pointer;list-style:none}.filterbox summary::-webkit-details-marker{display:none}.filterbox.active summary{border-color:var(--accent);color:var(--accent)}
.filterbox>div{position:absolute;top:calc(100% + .4em);left:0;z-index:5;display:flex;flex-direction:column;gap:.5em;padding:.8em;min-width:min(17em,80vw);border:1px solid var(--line);border-radius:.7em;background:var(--node);box-shadow:0 6px 20px rgba(0,0,0,.12)}
.filterbox>div select,.filterbox>div input{width:100%}
.seqbody{display:grid;grid-template-columns:minmax(12em,18em) minmax(0,1fr);gap:1.2em;flex:1;min-height:0}
.seqmenu{display:flex;flex-direction:column;gap:.3em;overflow-y:auto;min-height:0}.seqmenu a[hidden]{display:none}
.seqmenu a{display:block;padding:.35em .7em;border:1px solid var(--line);border-radius:.5em;background:var(--node);color:var(--fg);text-decoration:none}
.seqmenu a:hover{border-color:var(--accent)}.seqmenu a[aria-current=page]{background:var(--fg);color:var(--bg)}.seqmenu a[aria-current=page] .muted{color:inherit}
.seqmain{display:flex;flex-direction:column;min-height:0;min-width:0}
@media (max-width:46em){.seqpage{height:auto}.seqbody{grid-template-columns:minmax(0,1fr);display:flex;flex-direction:column}.seqmenu{max-height:14em;flex:none}.seqmain{min-height:30em}}
section[hidden]{display:none}h2 .id{font-size:.7em;font-weight:400}.plan{color:var(--plan)}
.skeleton{border:1px dashed var(--plan);border-radius:.8em;padding:1em;color:var(--muted)}
`;

const sequenceScript = `
(() => {
  document.querySelectorAll("svg[data-w]").forEach((s) => { s.setAttribute("width", s.dataset.w); s.setAttribute("height", s.dataset.h); });
  const sections = [...document.querySelectorAll("section[data-actor]")], q = document.getElementById("q"), count = document.getElementById("count");
  const all = document.getElementById("f-all"), menu = [...document.querySelectorAll("nav.seqmenu a")], prev = document.getElementById("prev"), next = document.getElementById("next"), none = document.getElementById("none");
  const fields = [...document.querySelectorAll(".filters select")];
  const val = (id) => document.getElementById(id).value, has = (list, v) => v === "" || list.split("|").includes(v);
  const passes = (el) => (all.checked || el.dataset.status === "built") && (q.value === "" || (el.dataset.text || "").toLowerCase().includes(q.value.toLowerCase())) && (val("f-actor") === "" || el.dataset.actor === val("f-actor")) && has(el.dataset.entities, val("f-entity")) && has(el.dataset.states, val("f-state")) && has(el.dataset.systems, val("f-system")) && (val("f-status") === "" || el.dataset.status === val("f-status"));
  // #implX picks a use case; #implX/22 also marks the rejection written on line 22 of it (the link of the Rejections page)
  const wanted = () => decodeURIComponent(location.hash.slice(1)).split("/")[0];
  const mark = () => { const line = decodeURIComponent(location.hash.slice(1)).split("/")[1]; document.querySelectorAll(".msg.hit").forEach((g) => g.classList.remove("hit")); if (line) document.querySelectorAll('section:not([hidden]) .msg[data-line="' + line + '"]').forEach((g) => g.classList.add("hit")); };
  // a link to a use case that is not built yet switches the checkbox on, so that the use case is in the menu
  const unbuiltLink = () => sections.some((el) => el.id === wanted() && el.dataset.status === "planned");
  if (unbuiltLink()) all.checked = true;
  let current = sections.some((el) => el.id === wanted()) ? wanted() : sections.find(passes)?.id;
  const fit = () => document.querySelectorAll(".canvas").forEach((h) => h._fit && h._fit());
  // One use case at a time: the filters decide which ones can be picked, and the diagram shows the picked one.
  const render = () => {
    const list = sections.filter(passes);
    if (!list.some((el) => el.id === current)) current = list[0]?.id;
    count.textContent = list.length + " of " + sections.length + " use cases"; none.hidden = list.length > 0;
    const on = fields.filter((e) => e.value !== "").length + (q.value !== "" ? 1 : 0);
    document.getElementById("filter-label").textContent = on ? "Filter · " + on : "Filter"; document.getElementById("filter-label").parentElement.classList.toggle("active", on > 0);
    menu.forEach((a) => { const el = sections.find((x) => x.id === a.dataset.id); a.hidden = !list.includes(el); if (a.dataset.id === current) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current"); });
    menu.find((a) => a.dataset.id === current)?.scrollIntoView({ block: "nearest" });
    const i = list.findIndex((el) => el.id === current);
    prev.disabled = i <= 0; next.disabled = i < 0 || i >= list.length - 1;
    sections.forEach((el) => { el.hidden = el.id !== current; });
    mark(); fit();
  };
  const go = (id) => { if (id) location.hash = id; };
  const neighbour = (d) => { const list = sections.filter(passes), i = list.findIndex((el) => el.id === current); return list[i + d]?.id; };
  [...fields, q, all].forEach((el) => el.addEventListener("input", render));
  // asking for the ones not built yet while they are left out would list nothing
  document.getElementById("f-status").addEventListener("input", (e) => { if (e.target.value === "planned") all.checked = true; render(); });
  prev.addEventListener("click", () => go(neighbour(-1)));
  next.addEventListener("click", () => go(neighbour(1)));
  document.getElementById("f-bygw").addEventListener("input", (e) => { document.body.classList.toggle("bygateway", e.target.checked); fit(); });
  // the drawing follows the box from the start: it is unchecked, but a browser may restore a checked one on reload
  const domain = document.getElementById("f-domain"), showDomain = () => { document.body.classList.toggle("nodomain", !domain.checked); fit(); };
  domain.addEventListener("input", showDomain);
  showDomain();
  // a link from the menu or from another page picks a use case; if the filters hide it, they are cleared
  window.addEventListener("hashchange", () => { const el = sections.find((x) => x.id === wanted()); if (!el) return; if (el.dataset.status === "planned") all.checked = true; if (!passes(el)) { q.value = ""; fields.forEach((e) => { e.value = ""; }); } current = el.id; render(); window.scrollTo(0, 0); });
  document.addEventListener("click", (e) => { for (const d of document.querySelectorAll("details.filterbox[open]")) if (!d.contains(e.target) || e.target.closest("a")) d.removeAttribute("open"); });
  render();
})();`;

const MENU_ALL = "sequence.html";

export const sequenceView: View = {
  key: "sequence",
  cards: (app) => {
    const unbuilt = app.useCases.filter((u) => u.planned || u.skeleton).length;
    const card: Card = { href: MENU_ALL, label: "Sequence", summary: `${app.useCases.length} use cases · ${unbuilt} not built yet` };
    return [card];
  },
  pages: (app) => {
    const facts = new Map(app.useCases.map((u) => [u.name, factsOf(app, u)]));
    const distinct = (pick: (f: { actor: string; entities: string[]; states: string[]; systems: string[] }) => string[]): string[] =>
      [...new Set(app.useCases.flatMap((u) => pick(facts.get(u.name) as ReturnType<typeof factsOf>)))].sort();
    const titleOf = (list: { name: string; title: string }[], name: string): string => list.find((x) => x.name === name)?.title || name;
    const option = (value: string, text = value): string => `<option value="${esc(value)}">${esc(text)}</option>`;
    const select = (id: string, all: string, options: string[]): string => `<select id="${id}" aria-label="${esc(all)}"><option value="">${esc(all)}</option>${options.join("")}</select>`;
    const about = `<details class="filterbox about"><summary>About</summary><div class="about"><p class="sub">Read from the code: calls to gateways, branches (<code>if</code>, <code>else</code>, <code>switch</code>, <code>try</code>/<code>catch</code>) and loops (<code>for</code>, <code>while</code>), worded by the <code>// Step:</code> comments. Calls to domain functions are hidden until <b>domain logic</b> is checked, and drawn purple. Other patterns (<code>Promise.all</code>, <code>.map</code>) are not followed yet.</p></div></details>`;
    const filters = `<div class="filters"><h1>Sequence</h1><button id="prev" title="Previous use case">←</button><button id="next" title="Next use case">→</button>
<details class="filterbox"><summary id="filter-label">Filter</summary><div><input id="q" type="search" placeholder="Search use cases">${select("f-actor", "All actors", distinct((f) => [f.actor]).map((a) => option(a)))}${select("f-entity", "All entities", distinct((f) => f.entities).map((e) => option(e, titleOf(app.entities, e))))}${select("f-state", "All states", distinct((f) => f.states).map((s) => option(s, titleOf(app.states, s))))}${select("f-system", "All outside systems", distinct((f) => f.systems).map((s) => option(s)))}${select("f-status", "All statuses", [option("built", "Built"), option("planned", "Not built yet")])}</div></details>
<label class="muted"><input id="f-all" type="checkbox"> include use cases not built yet</label>
<label class="muted"><input id="f-bygw" type="checkbox"> one column per gateway function</label>
<label class="muted"><input id="f-domain" type="checkbox"> domain logic</label><span id="count" class="muted"></span>${about}</div>`;

    const areaLine = (u: UseCase): string => {
      const area = areaOf(app, u);
      return area === undefined ? "" : `<p class="muted">Area <a href="areas.html#${esc(area.name)}">${esc(area.title || area.name)}</a>, ${esc(classLabel(area))}</p>`;
    };
    const section = (u: UseCase): string => {
      const f = facts.get(u.name) as ReturnType<typeof factsOf>;
      const unbuilt = u.planned || u.skeleton;
      const reasons = app.markers.filter((m) => m.kind === "Planned" && m.owner === u.name).map((m) => `<p>${linkify(m.text)}</p>`).join("");
      const hasDomain = callsOf(u.flow).some((c) => c.domain === true);
      // a use case that calls no gateway reads the same either way, so it is drawn once
      const groupings: Grouping[] = callsOf(u.flow).some((c) => c.domain !== true) ? ["system", "function"] : ["system"];
      const diagram = unbuilt
        ? `<div class="skeleton"><b>Not built yet.</b> This use case is a skeleton: its code does not do the work, so there is no flow to draw.${reasons}</div>`
        : `<div class="canvas" data-fill="1" data-maxh="1100"><div class="stage">${groupings.map((by) => `<div class="${by === "system" ? "g-sys" : "g-fn"}"><div class="v-domain">${sequence(app, u, u.flow, "domain", by)}</div>${hasDomain ? `<div class="v-plain">${sequence(app, u, withoutDomain(u.flow), "plain", by)}</div>` : ""}</div>`).join("")}</div></div>`;
      const notes = `${!unbuilt && u.calls.length === 0 ? '<p class="muted">Calls no gateway.</p>' : ""}${u.unusedSteps > 0 ? `<p class="warn">${u.unusedSteps} <code>// Step:</code> comment(s) did not land on a statement; one must sit right above its statement, without a blank line.</p>` : ""}`;
      return `<section class="seq" id="${esc(u.name)}" hidden data-actor="${esc(f.actor)}" data-entities="${esc(f.entities.join("|"))}" data-states="${esc(f.states.join("|"))}" data-systems="${esc(f.systems.join("|"))}" data-status="${unbuilt ? "planned" : "built"}" data-title="${esc(u.title)}" data-text="${esc(`${u.title} ${u.name} ${u.description}`)}"><div class="head"><h2>${esc(u.title)} <span class="muted id">${esc(u.name)}</span>${unbuilt ? ' <b class="plan">(not built yet)</b>' : ""}</h2><details class="filterbox about"><summary>Details</summary><div class="about">${areaLine(u)}<p class="sub">${linkify(u.description)}</p>${notes}</div></details></div>${diagram}</section>`;
    };

    const menuLinks = app.useCases.map((u) => `<a href="#${esc(u.name)}" data-id="${esc(u.name)}" hidden>${esc(u.title)}${u.planned || u.skeleton ? ' <span class="muted">(not built yet)</span>' : ""}</a>`).join("");
    const body = `<div class="seqpage">${filters}<div class="seqbody"><nav class="seqmenu" aria-label="Use cases">${menuLinks}<p id="none" class="muted" hidden>No use case matches the filter.</p></nav><div class="seqmain">${app.useCases.map(section).join("")}</div></div></div>`;
    return [{ key: "sequence", file: MENU_ALL, label: "Sequence", title: "Sequence of a use case", body, css: sequenceCss, script: `${sequenceScript}${panZoomScript}` }];
  },
};
