import type { App, Area, Gateway, UseCase } from "../type.js";
import { actorLabel } from "./index.js";
import { areaOf, classLabel } from "./area.js";
import { esc, pageHead, type Card, type Page, type View } from "./page.js";
import { orderColumns } from "./component-order.js";
import { columnOf } from "./sequence.js";
import { dark, focusScript, panZoomCss, panZoomScript, tabScript, wireCss } from "./style.js";
import { drawWires, wrap, type Drawing, type WireEdge, type WireNode } from "./wires.js";

const FILE = "components.html";
const W = 220, ROW = 22, PAD = 10;
const COLUMNS = ["Actors", "Use cases", "Gateways", "Outside systems"];
/** Rows of a ranking: the top and bottom of a list, not the whole of it. */
const TOP = 5;
const CLASSES = ["Core", "Supporting", "Generic"];
/** Stands for "no area" among the area names that take a gateway. */
const NONE = "";

/** What the board and the ranking panel are drawn from: the dependencies as written (the type of each parameter), counted per use case and per gateway. */
export type Board = {
  /** One entry per use case, with the dependencies in the order of its parameters. A dependency is on a gateway, or on a use case (which the rules forbid). */
  uses: { useCase: UseCase; legs: { param: string; type: string; target: "gateway" | "useCase"; name: string }[] }[];
  /** For every gateway: the use cases whose parameters name it, once each. */
  usedBy: Map<string, string[]>;
  /** Gateways that take another gateway as a parameter, as `from -> to` by name (the rules forbid it). */
  gatewayLegs: { from: string; to: string }[];
};

export function boardOf(app: App): Board {
  const gatewayByType = new Map(app.gateways.map((g) => [g.returns, g]));
  const useCaseByType = new Map(app.useCases.map((u) => [u.returns, u]));
  const usedBy = new Map(app.gateways.map((g) => [g.name, [] as string[]]));
  const uses = app.useCases.map((useCase) => {
    const legs: Board["uses"][number]["legs"] = [];
    for (const p of useCase.params) {
      const gateway = gatewayByType.get(p.type), other = useCaseByType.get(p.type);
      // a parameter that names no gateway (and no use case) is not a leg: only gateways are drawn as pins
      if (gateway !== undefined) legs.push({ param: p.name, type: p.type, target: "gateway", name: gateway.name });
      else if (other !== undefined) legs.push({ param: p.name, type: p.type, target: "useCase", name: other.name });
    }
    for (const leg of legs) {
      const list = usedBy.get(leg.name);
      if (leg.target === "gateway" && list !== undefined && !list.includes(useCase.name)) list.push(useCase.name);
    }
    return { useCase, legs };
  });
  const gatewayLegs = app.gateways.flatMap((g) => g.params.flatMap((p) => {
    const other = gatewayByType.get(p.type);
    return other === undefined ? [] : [{ from: g.name, to: other.name }];
  }));
  return { uses, usedBy, gatewayLegs };
}

/** The gateways, most used first (ties by name). */
function byUse(app: App, board: Board): Gateway[] {
  return [...app.gateways].sort((a, b) => (board.usedBy.get(b.name)?.length ?? 0) - (board.usedBy.get(a.name)?.length ?? 0) || a.name.localeCompare(b.name));
}

/** The use cases, with the most gateways first (ties by name); a dependency on another use case is not a gateway. */
function byLegs(board: Board): UseCase[] {
  const count = (u: UseCase): number => board.uses.find((x) => x.useCase.name === u.name)?.legs.filter((l) => l.target === "gateway").length ?? 0;
  return board.uses.map((x) => x.useCase).sort((a, b) => count(b) - count(a) || a.name.localeCompare(b.name));
}

const heightOf = (head: number, legs: number): number => head + Math.max(1, legs) * ROW + 8;

/** The outside system a gateway belongs to, by the one function that groups the sequence diagram's columns (`columnOf`); undefined when the gateway names none. */
function systemOf(gateway: Gateway): { key: string; label: string } | undefined {
  const column = columnOf(gateway, undefined);
  return column.key.startsWith("system:") ? { key: column.key, label: column.label } : undefined;
}

/** The board: four columns, a chip for every use case with one pin per gateway it takes, and plain wires (no arrows: Skeleto does not read what travels along them). */
export function drawBoard(app: App, board: Board, alsoIn: Map<string, string[]> = new Map(), idPrefix = ""): Drawing {
  const nodes: WireNode[] = [];
  const edges: WireEdge[] = [];
  const start = [...board.uses].sort((a, b) => actorLabel(a.useCase.data.actor).localeCompare(actorLabel(b.useCase.data.actor)) || a.useCase.name.localeCompare(b.useCase.name));
  const order = orderColumns(
    start.map((x) => ({ name: x.useCase.name, actor: actorLabel(x.useCase.data.actor), takes: x.legs.filter((l) => l.target === "gateway").map((l) => l.name) })),
    app.gateways.map((g) => ({ name: g.name, system: systemOf(g)?.key })),
  );
  const useCases = order.useCases.map((name) => start.find((x) => x.useCase.name === name) as (typeof start)[number]);
  const actors = [...new Set(useCases.map((x) => actorLabel(x.useCase.data.actor)))];
  // Gateways and systems stand in the order that crosses the fewest wires (component-order.ts); the unused gateways come last.
  const gateways = order.gateways.map((name) => app.gateways.find((g) => g.name === name) as Gateway);
  const systems = new Map<string, { label: string; gateways: Gateway[] }>();
  for (const g of gateways) {
    const system = systemOf(g);
    if (system === undefined) continue;
    const found = systems.get(system.key) ?? { label: system.label, gateways: [] };
    found.gateways.push(g);
    systems.set(system.key, found);
  }

  for (const actor of actors) nodes.push({ key: `a:${actor}`, title: actor, sub: "actor", col: 0, badges: [] });
  for (const { useCase, legs } of useCases) {
    const shield = useCase.additional.includes("Transaction");
    const labels = useCase.additional.filter((name) => name !== "Transaction");
    const title = wrap(useCase.title || useCase.name, 26).slice(0, 2);
    const head = PAD + title.length * 15 + 16 + (labels.length > 0 ? 16 : 0) + 6;
    const h = heightOf(head, legs.length);
    const rows = legs.map((leg, i) => {
      const y = head + i * ROW + ROW / 2 + 4;
      const bad = leg.target === "useCase";
      const room = Math.max(6, Math.floor((W - 24 - (leg.param.length + 1) * 7.4 - 10) / 6.2));
      const type = leg.type.length > room ? `${leg.type.slice(0, room - 1)}…` : leg.type;
      return `<rect x="${W}" y="${y - 9}" width="7" height="8" class="pin${bad ? " bad" : ""}"/><text x="12" y="${y}" class="field${bad ? " bad" : ""}">${esc(leg.param)}</text>`
        + `<text x="${W - 12}" y="${y}" text-anchor="end" class="type${bad ? " bad" : ""}">${esc(type)}<title>${esc(bad ? `${leg.type}: a use case may only take gateways` : leg.type)}</title></text>`;
    }).join("");
    const body = (shield ? `<rect x="-8" y="-8" width="${W + 16}" height="${h + 16}" rx="15" class="shield"><title>${esc("@Transaction: a command, in a transaction")}</title></rect>` : "")
      + `<rect x="-7" y="${head - 18}" width="7" height="8" class="pin"/>`
      + title.map((line, i) => `<text x="12" y="${PAD + 12 + i * 15}" class="nm">${esc(line)}</text>`).join("")
      + `<text x="12" y="${PAD + title.length * 15 + 11}" class="sb">${esc(useCase.name)}</text>`
      + (labels.length > 0 ? `<text x="12" y="${PAD + title.length * 15 + 27}" class="label">${esc(labels.map((l) => `@${l}`).join(" "))}</text>` : "")
      + `<line x1="0" y1="${head - 4}" x2="${W}" y2="${head - 4}" class="sep"/>${rows || `<text x="12" y="${head + 14}" class="type">no gateway</text>`}`;
    nodes.push({ key: `u:${useCase.name}`, title: useCase.title || useCase.name, sub: useCase.name, col: 1, badges: [], h, body });
  }
  for (const g of gateways) {
    const used = board.usedBy.get(g.name)?.length ?? 0;
    const kind = typeof g.data.kind === "string" ? g.data.kind : undefined;
    nodes.push({
      key: `g:${g.name}`,
      title: g.title || g.name,
      sub: g.returns,
      ...(alsoIn.has(g.name) ? { note: `also used in: ${(alsoIn.get(g.name) ?? []).join(", ")}` } : {}),
      col: 2,
      badges: [{ text: `used by ${used}`, cls: used === 0 ? "warn" : "" }, ...(used === 0 ? [{ text: "not used", cls: "warn" }] : []), ...(kind === undefined ? [] : [{ text: kind, cls: "" }])],
    });
  }
  for (const key of order.systems) {
    const system = systems.get(key) as { label: string; gateways: Gateway[] };
    nodes.push({ key: `s:${key}`, title: system.label, sub: "outside system", col: 3, badges: [{ text: `${system.gateways.length} gateway${system.gateways.length === 1 ? "" : "s"}`, cls: "" }] });
  }

  const kindOf = new Map(app.gateways.map((g) => [g.name, typeof g.data.kind === "string" ? g.data.kind : undefined]));
  for (const { useCase, legs } of useCases) {
    const actor = actorLabel(useCase.data.actor);
    edges.push({ from: `a:${actor}`, to: `u:${useCase.name}`, kind: "use", labels: [`${actor} starts ${useCase.name}`] });
    const head = PAD + Math.min(2, wrap(useCase.title || useCase.name, 26).length) * 15 + 16 + (useCase.additional.some((n) => n !== "Transaction") ? 16 : 0) + 6;
    const seen = new Set<string>();
    legs.forEach((leg, i) => {
      const key = `${leg.target}:${leg.name}`;
      if (seen.has(key)) return;
      seen.add(key);
      const kind = leg.target === "gateway" ? kindOf.get(leg.name) : undefined;
      const cls = leg.target === "useCase" ? "bad" : kind === undefined ? undefined : `g-${kind}`;
      edges.push({
        from: `u:${useCase.name}`,
        to: `${leg.target === "gateway" ? "g" : "u"}:${leg.name}`,
        kind: "use",
        labels: [leg.target === "gateway" ? `${useCase.name} uses ${leg.name}` : `${useCase.name} takes the use case ${leg.name}: a use case may only take gateways`],
        outDy: head + i * ROW + ROW / 2,
        ...(cls === undefined ? {} : { cls }),
      });
    });
  }
  for (const g of gateways) {
    const system = systemOf(g);
    if (system !== undefined) edges.push({ from: `g:${g.name}`, to: `s:${system.key}`, kind: "use", labels: [`${g.name} reaches ${system.label}`] });
  }
  for (const leg of board.gatewayLegs) {
    if (leg.from !== leg.to) edges.push({ from: `g:${leg.from}`, to: `g:${leg.to}`, kind: "use", labels: [`${leg.from} takes the gateway ${leg.to}: a gateway may only take config`], cls: "bad" });
  }
  return drawWires({ nodes, edges, columns: COLUMNS.map((title) => ({ title })), ...(idPrefix === "" ? {} : { idPrefix }) });
}

const componentCss = `
:root{--bad:#c62828}${dark("--bad:#ff8a80")}
.layout{display:flex;flex-direction:column;gap:1em}.layout>.canvas{flex:none}
.rank{border:1px solid var(--line);border-radius:.8em;background:var(--node);padding:.2em 1em .8em}.rank h3{margin:.9em 0 .2em}
.rank{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(18em,100%),1fr));column-gap:2em}.rank ol{list-style:none;margin:0;padding:0}.rank button{display:flex;justify-content:space-between;gap:.6em;width:100%;font:inherit;font-size:.9em;text-align:left;color:var(--fg);background:none;border:0;border-bottom:1px solid var(--line);padding:.25em .2em;cursor:pointer}
.rank button:hover,.rank button[aria-pressed=true]{background:var(--line)}.rank .n{color:var(--muted)}
.board .snode{cursor:pointer}.board .wire{marker-end:none}
.board .field,.board .type{font-size:11px}.board .type{fill:var(--muted)}.board .label{font-size:10.5px;fill:var(--k-timed);font-weight:700}.board .sep{stroke:var(--fg);stroke-width:1}
.board .pin{fill:var(--fg)}.board .shield{fill:none;stroke:var(--k-main);stroke-width:2.4;stroke-dasharray:7 3}
.board .e.g-read .wire{stroke-width:1.1}.board .e.g-write .wire{stroke-width:3.6}.board .e.g-effect .wire{stroke-dasharray:6 4}
.board .e.bad .wire,.board .bad{stroke:var(--bad)}.board text.bad{fill:var(--bad);stroke:none}
main{max-width:none;padding:1.5em 2em}
svg.pinned .e{opacity:.1}svg.pinned .e.lit{opacity:1}svg.pinned .e.lit .wire{stroke-width:2.8}svg.pinned .snode{opacity:.3}svg.pinned .snode.lit{opacity:1}
`;

/** Runs in the page. A click on a gateway, an outside system or an actor lights everything that depends on it (and what it reaches); a click on a use case opens its sequence when the build has one;
 * a click on a row of the ranking lights that box; a click on nothing, the same box again, or Escape clears. */
const componentScript = `
(() => {
  const clears = [];
  document.querySelectorAll(".board").forEach((host, n) => {
    const svg = host.querySelector("svg"); if (svg === null) return;
    const edges = [...svg.querySelectorAll(".e")], nodes = [...svg.querySelectorAll(".snode")], rows = [...host.closest(".layout").querySelectorAll(".rank button[data-key]")];
    let pinned = "";
    const reach = (key, back) => {
      const seen = new Set([key]); let grew = true;
      while (grew) { grew = false; edges.forEach((e) => { const a = back ? e.dataset.to : e.dataset.from, b = back ? e.dataset.from : e.dataset.to; if (seen.has(a) && !seen.has(b)) { seen.add(b); grew = true; } }); }
      return seen;
    };
    const pin = (key) => {
      pinned = key;
      const keys = key === "" ? null : new Set([...reach(key, true), ...reach(key, false)]);
      svg.classList.toggle("pinned", keys !== null);
      nodes.forEach((n) => n.classList.toggle("lit", keys !== null && keys.has(n.dataset.key)));
      edges.forEach((e) => e.classList.toggle("lit", keys !== null && keys.has(e.dataset.from) && keys.has(e.dataset.to)));
      rows.forEach((r) => r.setAttribute("aria-pressed", String(r.dataset.key === key)));
    };
    clears.push(() => pin(""));
    host.addEventListener("click", (event) => {
      const node = event.target.closest(".snode");
      if (node === null) { pin(""); return; }
      const key = node.dataset.key;
      if (key.startsWith("u:") && host.dataset.sequence === "1") { location.href = "sequence.html#" + key.slice(2); return; }
      pin(pinned === key ? "" : key);
    });
    rows.forEach((r) => r.addEventListener("click", () => pin(pinned === r.dataset.key ? "" : r.dataset.key)));
  });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") clears.forEach((c) => c()); });
})();`;

function ranking(app: App, board: Board): string {
  const row = (key: string, text: string, n: number | string): string => `<li><button type="button" data-key="${esc(key)}" aria-pressed="false"><span>${esc(text)}</span><span class="n">${esc(n)}</span></button></li>`;
  const list = (title: string, rows: string[], none: string): string => `<div><h3>${esc(title)}</h3>${rows.length === 0 ? `<p class="muted">${esc(none)}</p>` : `<ol>${rows.join("")}</ol>`}</div>`;
  const count = (name: string): number => board.usedBy.get(name)?.length ?? 0;
  const gateways = byUse(app, board);
  const useCases = byLegs(board);
  const legs = (u: UseCase): number => board.uses.find((x) => x.useCase.name === u.name)?.legs.filter((l) => l.target === "gateway").length ?? 0;
  const gate = (g: Gateway): string => row(`g:${g.name}`, g.title || g.name, count(g.name));
  const useRow = (u: UseCase): string => row(`u:${u.name}`, u.title || u.name, legs(u));
  return `<aside class="rank" aria-label="Rankings">`
    + list("Gateways used by the most use cases", gateways.filter((g) => count(g.name) > 0).slice(0, TOP).map(gate), "No gateway is used.")
    + list("Gateways no use case uses", gateways.filter((g) => count(g.name) === 0).map(gate), "Every gateway is used.")
    + list("Use cases with the most gateways", useCases.slice(0, TOP).map(useRow), "No use case.")
    + list("Use cases with the fewest gateways", [...useCases].reverse().slice(0, TOP).map(useRow), "No use case.")
    + `</aside>`;
}

/** Use cases, gateways and outside systems as chips on a board with plain wires: which gateway many use cases lean on, which none does, and where a dependency breaks the rules. */
export const componentView: View = {
  key: "components",
  cards: (app): Card[] => {
    const board = boardOf(app);
    const unused = app.gateways.filter((g) => (board.usedBy.get(g.name)?.length ?? 0) === 0).length;
    return [{ href: FILE, label: "Components", summary: `${app.useCases.length} use cases, ${app.gateways.length} gateways · ${unused} gateway${unused === 1 ? "" : "s"} no use case uses` }];
  },
  pages: (app, links): Page[] => {
    const whole = boardOf(app);
    const bad = whole.uses.reduce((n, x) => n + x.legs.filter((l) => l.target === "useCase").length, 0) + whole.gatewayLegs.length;
    const intro = `<p>Read from the code, one tab for each area (a folder under <code>usecase/</code>, in the order Core, Supporting, Generic). A tab draws the use cases of its area with the actors, gateways and outside systems they reach; a gateway that other areas use too names them. Each box is a chip; a plain line means "uses" (Skeleto does not read what travels along it, so there are no arrows). A use case has one pin on the right for each gateway it takes, in the order of its parameters, and the number on a gateway is how many use cases of the area take it, not how often they call it. A dashed shield marks a use case with <code>@Transaction</code>; a use case without one is a query. When a gateway says its <code>kind</code>, a <code>read</code> wire is thin, a <code>write</code> wire thick and an <code>effect</code> wire dashed. Click a gateway, a system or an actor to light what depends on it${links.has("sequence") ? "; click a use case to open its sequence" : ""}. Drag to pan; +, - or pinch to zoom.</p>`;
    const warn = bad === 0 ? "" : `<p class="warn">${bad} dependenc${bad === 1 ? "y breaks" : "ies break"} the rules (a use case takes a use case, or a gateway takes a gateway); they are drawn in red.</p>`;
    if (app.useCases.length + app.gateways.length === 0) return [{ key: "components", file: FILE, label: "Components", title: "Components", body: `${pageHead("Components", intro)}<p class="muted">No use case or gateway yet.</p>`, css: "", script: "" }];

    // Areas in the order Core, Supporting, Generic, then those whose class is missing or unknown; a use case in no area, and a gateway no use case takes, go to one extra tab.
    const rank = (a: Area): number => { const i = CLASSES.indexOf(a.class ?? ""); return i < 0 ? CLASSES.length : i; };
    const areas = app.areas.map((area, i) => ({ area, i })).sort((x, y) => rank(x.area) - rank(y.area) || x.i - y.i).map((x) => x.area);
    const areaName = (u: UseCase): string | undefined => areaOf(app, u)?.name;
    const takers = new Map<string, Set<string>>();
    for (const x of whole.uses) for (const leg of x.legs) if (leg.target === "gateway") takers.set(leg.name, (takers.get(leg.name) ?? new Set<string>()).add(areaName(x.useCase) ?? NONE));
    const tabs = [
      ...areas.map((area) => ({ id: `area-${area.name}`, anchor: area.name, label: area.title || area.name, group: classLabel(area), useCases: app.useCases.filter((u) => areaOf(app, u) === area), loose: false })),
      { id: "area-none", anchor: "no-area", label: "No area", group: "Without area", useCases: app.useCases.filter((u) => areaOf(app, u) === undefined), loose: true },
    ].filter((t) => !t.loose || t.useCases.length > 0 || app.gateways.some((g) => !takers.has(g.name)));

    const panel = (tab: (typeof tabs)[number]): string => {
      const names = new Set(tab.useCases.map((u) => u.name));
      const mine = { ...app, useCases: tab.useCases };
      const taken = new Set(whole.uses.filter((x) => names.has(x.useCase.name)).flatMap((x) => x.legs.filter((l) => l.target === "gateway").map((l) => l.name)));
      // A gateway that takes another gateway (a red wire) brings that one along, so the wire still has two ends.
      for (const leg of whole.gatewayLegs) if (taken.has(leg.from)) taken.add(leg.to);
      mine.gateways = app.gateways.filter((g) => taken.has(g.name) || (tab.loose && !takers.has(g.name)));
      const board = boardOf(mine);
      const alsoIn = new Map(mine.gateways.flatMap((g) => {
        const others = [...(takers.get(g.name) ?? [])].filter((a) => !(tab.loose ? a === NONE : a === tab.anchor)).map((a) => (a === NONE ? "No area" : (areas.find((x) => x.name === a)?.title || a)));
        return others.length === 0 ? [] : [[g.name, others] as const];
      }));
      const inner = tab.useCases.length + mine.gateways.length === 0 ? `<p class="muted">No use cases yet, assumed to exist.</p>`
        : `<div class="layout"><div class="canvas board" data-maxh="1600"${links.has("sequence") ? ' data-sequence="1"' : ""}><div class="stage">${drawBoard(mine, board, alsoIn, tab.id).svg}</div></div>${ranking(mine, board)}</div>`;
      return `<section data-tab="${esc(tab.id)}" id="${esc(tab.anchor)}"><h2>${esc(tab.label)}${tab.loose ? "" : ` <span class="muted id">${esc(tab.anchor)}</span>`}</h2>${inner}</section>`;
    };
    const groups = [...new Set(tabs.map((t) => t.group))];
    const firstFilled = tabs.find((t) => t.useCases.length > 0)?.id;
    const nav = `<div class="tabs" role="tablist">${groups.map((g) => `<div class="tabgroup" role="group" aria-label="${esc(g)}"><span class="gl">${esc(g)}</span>${tabs.filter((t) => t.group === g).map((t) => `<button role="tab" data-tab="${esc(t.id)}"${t.id === firstFilled ? ' data-first="1"' : ""} aria-selected="false">${esc(t.label)}<span class="n">${t.useCases.length}</span></button>`).join("")}</div>`).join("")}</div>`;
    const body = `${pageHead("Components", intro)}${warn}${nav}${tabs.map(panel).join("")}`;
    return [{ key: "components", file: FILE, label: "Components", title: "Components", body, css: `${panZoomCss}${wireCss}${componentCss}`, script: `${panZoomScript}${focusScript}${tabScript}${componentScript}` }];
  },
};
