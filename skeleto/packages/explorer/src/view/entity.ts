import { textsOf } from "../check/util.js";
import type { App, Entity, ValueType } from "../type.js";
import { drawEntities, layersOf, type DiagramEntity, type Relation } from "./entity-diagram.js";
import { moduleSource } from "./inline.js";
import { esc, pageHead, linkify, type Card, type Links, type Page, type View } from "./page.js";
import { fileOf as stateFile } from "./state.js";
import { focusScript, panZoomCss, panZoomScript, wireCss } from "./style.js";

const FILE = "entity.html";
/** A box with more fields than this starts folded. */
const FOLD_ABOVE = 10;
/** Up to this many orders of the boxes are all tried; beyond it the order is improved by swapping neighbours. */
const TRY_ALL = 400;

export type Facts = { entities: Entity[]; relations: Relation[]; valueTypes: Map<string, ValueType>; diagram: DiagramEntity[] };

export function factsOf(app: App): Facts {
  const names = new Set(app.entities.map((e) => e.name));
  const valueTypes = new Map(app.valueTypes.map((v) => [v.name, v]));
  const relations: Relation[] = [];
  for (const e of app.entities) {
    for (const f of e.fields) {
      const target = f.ref?.entity;
      if (typeof target === "string" && names.has(target)) relations.push({ from: e.name, to: target, field: f.name });
    }
  }
  const diagram = app.entities.map((e) => ({
    name: e.name,
    title: e.title,
    fields: e.fields.map((f) => {
      const values = valueTypes.get(f.type)?.members.map((m) => m.title || m.name);
      return { name: f.name, type: f.type, optional: f.optional, ref: f.ref !== undefined, ...(values === undefined ? {} : { values }) };
    }),
  }));
  return { entities: app.entities, relations, valueTypes, diagram };
}

/** The number of bridges an order of boxes needs, with every box open: what the order is judged by. */
export function bridges(facts: Facts, order: string[]): number {
  let count = 0;
  for (const wire of drawEntities(facts.diagram, facts.relations, [], order).wires) for (const list of wire.hops.values()) count += list.length;
  return count;
}

const factorial = (n: number): number => (n <= 1 ? 1 : n * factorial(n - 1));

function permutations<T>(list: T[]): T[][] {
  return list.length <= 1 ? [list] : list.flatMap((x, i) => permutations([...list.slice(0, i), ...list.slice(i + 1)]).map((p) => [x, ...p]));
}

/**
 * The order of the boxes inside their layers that needs the fewest bridges, searched once from the boxes all open, so folding a box never moves the others.
 * Few boxes: every order is tried. Many: each box starts at the average place of its neighbours, then neighbours are swapped while that removes bridges.
 */
export function orderOf(entities: DiagramEntity[], relations: Relation[]): string[] {
  const { colOf, columns: count } = layersOf(entities, relations);
  const columns: string[][] = Array.from({ length: count }, () => []);
  for (const e of entities) columns[colOf(e.name)]?.push(e.name);
  const facts: Facts = { entities: [], relations, valueTypes: new Map(), diagram: entities };
  const cost = (cols: string[][]): number => bridges(facts, cols.flat());
  // Counted, never listed: a layer of n boxes has n! orders, and listing them to count them ran out of memory from 12 or 13 boxes in one layer.
  const combos = columns.reduce((n, c) => n * factorial(c.length), 1);
  if (combos <= TRY_ALL) {
    let best = columns, bestCost = cost(columns);
    const walk = (i: number, chosen: string[][]): void => {
      if (i === columns.length) {
        const c = cost(chosen);
        if (c < bestCost) { best = chosen; bestCost = c; }
        return;
      }
      for (const p of permutations(columns[i] ?? [])) walk(i + 1, [...chosen, p]);
    };
    walk(0, []);
    return best.flat();
  }
  const near = (name: string): string[] => relations.flatMap((r) => (r.from === name ? [r.to] : r.to === name ? [r.from] : []));
  const slot = (name: string): number => {
    const col = columns[colOf(name)] ?? [];
    return col.length > 1 ? col.indexOf(name) / (col.length - 1) : 0.5;
  };
  for (let sweep = 0; sweep < 4; sweep++) {
    const sides = columns.map((_, i) => i);
    for (const c of sweep % 2 === 0 ? sides : sides.reverse()) {
      const col = columns[c] ?? [];
      const mean = new Map(col.map((name) => {
        const others = near(name).filter((n) => colOf(n) !== c);
        return [name, others.length > 0 ? others.reduce((sum, o) => sum + slot(o), 0) / others.length : slot(name)];
      }));
      col.sort((a, b) => (mean.get(a) ?? 0) - (mean.get(b) ?? 0));
    }
  }
  let best = cost(columns);
  for (let round = 0, better = true; better && round < 6; round++) {
    better = false;
    for (const col of columns) {
      for (let i = 0; i < col.length - 1; i++) {
        [col[i], col[i + 1]] = [col[i + 1] as string, col[i] as string];
        const c = cost(columns);
        if (c < best) { best = c; better = true; } else [col[i], col[i + 1]] = [col[i + 1] as string, col[i] as string];
      }
    }
  }
  return columns.flat();
}

function card(app: App, e: Entity, facts: Facts, links: Links): string {
  const titleOf = (name: string): string => facts.entities.find((x) => x.name === name)?.title || name;
  const used = [...new Set(e.fields.map((f) => f.type))].flatMap((t) => facts.valueTypes.get(t) ?? []);
  const rows = e.fields.map((f) => {
    const target = typeof f.ref?.entity === "string" ? f.ref.entity : undefined;
    const link = target !== undefined && facts.entities.some((x) => x.name === target) ? ` → <a href="${FILE}#${esc(target)}">${esc(titleOf(target))}</a>` : target === undefined ? "" : ` → ${esc(target)}`;
    const value = facts.valueTypes.get(f.type);
    const type = value === undefined ? esc(f.type) : `<abbr title="${esc(`${value.title || value.name}: ${value.members.map((m) => m.title || m.name).join(", ")}`)}">${esc(f.type)}</abbr>`;
    return `<tr><td><code>${esc(f.name)}${f.optional ? "?" : ""}</code></td><td><code>${type}</code></td><td>${esc(f.title)}${link}${f.description === "" ? "" : `<br><span class="muted">${linkify(f.description)}</span>`}</td></tr>`;
  }).join("");
  const values = used.map((v) => `<tr><td><b>${esc(v.title || v.name)}</b><br><code>${esc(v.name)}</code></td><td>${v.members.map((m) => `<code>${esc(m.name)}</code> ${esc(m.title)}${m.description === "" ? "" : ` <span class="muted">· ${linkify(m.description)}</span>`}`).join("<br>")}</td></tr>`).join("");
  const rules = textsOf(e.data.invariants).map((rule) => `<li>${linkify(rule)}</li>`).join("");
  const owned = app.states.filter((s) => s.data.entity === e.name).map((s) => `<li>${links.has("allstates") && s.members.length > 0 ? `<a href="${esc(stateFile(s))}">${esc(s.title || s.name)}</a>` : esc(s.title || s.name)} <span class="muted">(${esc(s.members.map((m) => m.title || m.name).join(", "))})</span></li>`).join("");
  const by = facts.relations.filter((r) => r.to === e.name).map((r) => `<li><a href="${FILE}#${esc(r.from)}">${esc(titleOf(r.from))}</a> through <code>${esc(r.field)}</code></li>`).join("");
  return `<section class="ent" id="${esc(e.name)}" hidden data-title="${esc(e.title || e.name)}"><h2>${esc(e.title || e.name)} <span class="muted id">${esc(e.name)}</span></h2><p class="sub">${linkify(e.description)}${e.description === "" ? "" : " · "}read from <code>${esc(e.file)}</code></p>
<div class="scroll"><table><thead><tr><th>Field</th><th>Type</th><th>Meaning</th></tr></thead><tbody>${rows}</tbody></table></div>
${values === "" ? "" : `<h3>Value types</h3><div class="scroll"><table><thead><tr><th>Type</th><th>Values</th></tr></thead><tbody>${values}</tbody></table></div>`}${rules === "" ? "" : `<h3>Rules it keeps</h3><ul>${rules}</ul>`}${owned === "" ? "" : `<h3>States it owns</h3><ul>${owned}</ul>`}${by === "" ? "" : `<h3>Referred by</h3><ul>${by}</ul>`}</section>`;
}

/** `esc` for the page: the diagram code imports it from `page.ts`, which the page cannot load. */
const pageEsc = `const esc = (text) => String(text).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");`;

function scriptOf(facts: Facts, order: string[], folded: string[]): string {
  const json = (value: unknown): string => JSON.stringify(value).replace(/</g, "\\u003c");
  return `
(() => {
  ${pageEsc}
  ${moduleSource("wires")}
  ${moduleSource("entity-diagram")}
  const entities = ${json(facts.diagram)}, relations = ${json(facts.relations)}, order = ${json(order)};
  let folded = ${json(folded)};
  const canvas = document.getElementById("diagram"), stage = canvas.querySelector(".stage");
  const sections = [...document.querySelectorAll("section.ent")], menu = [...document.querySelectorAll("nav.entmenu a")], prev = document.getElementById("prev"), next = document.getElementById("next");
  const wanted = () => decodeURIComponent(location.hash.slice(1));
  let current = sections.some((s) => s.id === wanted()) ? wanted() : sections[0]?.id;
  const mark = () => stage.querySelectorAll(".snode").forEach((n) => n.classList.toggle("pick", n.dataset.key === current));
  const draw = () => { stage.innerHTML = drawEntities(entities, relations, folded, order).svg; mark(); canvas._fit && canvas._fit(); };
  const show = () => {
    sections.forEach((s) => { s.hidden = s.id !== current; });
    menu.forEach((a) => { if (a.dataset.id === current) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current"); });
    const on = menu.find((a) => a.dataset.id === current), nav = on?.parentElement; if (on && nav) { if (on.offsetTop < nav.scrollTop) nav.scrollTop = on.offsetTop; else if (on.offsetTop + on.offsetHeight > nav.scrollTop + nav.clientHeight) nav.scrollTop = on.offsetTop + on.offsetHeight - nav.clientHeight; } const i = sections.findIndex((s) => s.id === current);
    prev.disabled = i <= 0; next.disabled = i < 0 || i >= sections.length - 1; mark();
  };
  const go = (id) => { if (id) location.hash = id; };
  canvas.addEventListener("click", (event) => {
    const node = event.target.closest(".snode"); if (node === null) return;
    if (event.target.closest(".head") === null) { go(node.dataset.key); return; }
    const name = node.dataset.key; folded = folded.includes(name) ? folded.filter((n) => n !== name) : [...folded, name]; draw();
  });
  document.querySelectorAll("[data-all]").forEach((b) => b.addEventListener("click", () => { folded = b.dataset.all === "fold" ? entities.map((e) => e.name) : []; draw(); }));
  prev.addEventListener("click", () => go(sections[sections.findIndex((s) => s.id === current) - 1]?.id));
  next.addEventListener("click", () => go(sections[sections.findIndex((s) => s.id === current) + 1]?.id));
  window.addEventListener("hashchange", () => { if (sections.some((s) => s.id === wanted())) { current = wanted(); show(); window.scrollTo(0, 0); } });
  show();
  // the address names a card, which now sits under the diagram: the browser would scroll to it and hide the diagram, so the page opens at the top
  window.addEventListener("load", () => setTimeout(() => window.scrollTo(0, 0)));
})();`;
}

const entityCss = `
.snode .title{font:700 14px system-ui,sans-serif;text-anchor:middle}.snode .id{fill:var(--muted);font-size:11px}.snode .sep{stroke:var(--line)}.snode .field{font:12px ui-monospace,monospace}.snode .field.ref{fill:var(--k-use);font-weight:700}
.snode .type{font:11px ui-monospace,monospace;fill:var(--muted)}.snode .fold{fill:var(--muted);font-size:13px}.snode .head{cursor:pointer}.snode .hit{fill:transparent;stroke:none}.snode.pick .box{stroke:var(--accent);stroke-width:3}
.tools,.filters{display:flex;flex-wrap:wrap;gap:.5em;align-items:center;margin:0 0 .8em}.filters{position:sticky;top:2.9em;background:var(--bg);padding:.5em 0;z-index:3}
.tools button,.filters button{font:inherit;border:1px solid var(--line);background:var(--node);color:var(--fg);border-radius:.5em;padding:.25em .7em;cursor:pointer}.filters button:disabled{opacity:.4;cursor:default}
.entbody{display:grid;grid-template-columns:minmax(12em,18em) minmax(0,1fr);gap:1.2em;align-items:start}.entmain{min-width:0}
.entmenu{display:flex;flex-direction:column;gap:.3em;position:sticky;top:3.4em;max-height:calc(100vh - 4em);overflow-y:auto}.entmenu .gl{margin:.6em .3em 0;color:var(--muted);font-size:.85em}.entmenu .gl:first-child{margin-top:0}
.entmenu a{display:block;padding:.35em .7em;border:1px solid var(--line);border-radius:.5em;background:var(--node);color:var(--fg);text-decoration:none}.entmenu a:hover{border-color:var(--accent)}.entmenu a[aria-current=page]{background:var(--fg);color:var(--bg)}
@media (max-width:46em){.entbody{grid-template-columns:minmax(0,1fr)}.entmenu{position:static;max-height:16em}}
main{max-width:none;padding:1.5em 2em}.pagehead .tools{margin:0 0 0 auto}#diagram{margin-bottom:1em}
section[hidden]{display:none}section.ent{margin-top:1em}h2 .id{font-size:.7em;font-weight:400}abbr{text-decoration:underline dotted;cursor:help}
`;

/** The entities by the folder of their file: the groups of the menu on the page. */
function groupsOf(app: App): { group: string; items: Entity[] }[] {
  const groups = new Map<string, Entity[]>();
  for (const e of app.entities) {
    const dir = e.file.includes("/") ? e.file.slice(0, e.file.lastIndexOf("/")) : "Entities";
    groups.set(dir, [...(groups.get(dir) ?? []), e]);
  }
  return [...groups.keys()].sort().map((group) => ({ group, items: groups.get(group) ?? [] }));
}

export const entityView: View = {
  key: "entities",
  cards: (app): Card[] => {
    if (app.entities.length === 0) return [];
    const relations = factsOf(app).relations.length;
    return [{ href: FILE, label: "Entity", summary: `${app.entities.length} entities · ${relations} relations` }];
  },
  pages: (app, links): Page[] => {
    if (app.entities.length === 0) return [];
    const facts = factsOf(app);
    const order = orderOf(facts.diagram, facts.relations);
    const folded = facts.diagram.filter((e) => e.fields.length > FOLD_ABOVE).map((e) => e.name);
    const svg = drawEntities(facts.diagram, facts.relations, folded, order).svg;
    const side = groupsOf(app).map(({ group, items }) => `<span class="gl">${esc(group)}</span>${items.map((e) => `<a href="#${esc(e.name)}" data-id="${esc(e.name)}">${esc(e.title || e.name)}</a>`).join("")}`).join("");
    const tools = `<p class="tools"><button data-all="open">Open all</button><button data-all="fold">Fold all</button></p>`;
    // the fold buttons sit at the right end of the title row: put in before the row's closing tag
    const head = pageHead("Entity", `<p>${app.entities.length} entities and the relations between them, read from the code. A wire leaves the row of a field marked <code>@Ref</code> and ends at the entity it points at.</p><p>Click a title to fold or open a box, click its fields to open its card. Drag to pan; +, - or pinch to zoom.</p>`).replace(/<\/div>$/, `${tools}</div>`);
    const body = `${head}
<div class="canvas" id="diagram" data-maxh="1000"><div class="stage">${svg}</div></div>
<div class="entbody"><nav class="entmenu" aria-label="Entities">${side}</nav><div class="entmain">
<div class="filters"><button id="prev" title="Previous entity">←</button><button id="next" title="Next entity">→</button></div>
${app.entities.map((e) => card(app, e, facts, links)).join("")}</div></div>`;
    return [{ key: "entities", file: FILE, label: "Entity", title: "Entity", body, css: `${panZoomCss}${wireCss}${entityCss}`, script: `${focusScript}${panZoomScript}${scriptOf(facts, order, folded)}` }];
  },
};
