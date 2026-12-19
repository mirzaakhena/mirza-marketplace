/**
 * The entity diagram as a pure function of plain data: boxes in layers, a wire from each `@Ref` field row to the entity it points at.
 * The wiring is `wires.ts`. This file and `wires.ts` also run inside the page (folding a box redraws the diagram), so they are inlined there as text
 * (`inline.ts`): keep this file free of outside names beyond the imports below, and keep it to what JavaScript can run once the types are removed.
 */
import { esc } from "./page.js";
import { drawWires, type Drawing, type WireEdge, type WireNode } from "./wires.js";

export type DiagramField = { name: string; type: string; optional: boolean; ref: boolean; values?: string[] };
export type DiagramEntity = { name: string; title: string; fields: DiagramField[] };
export type Relation = { from: string; to: string; field: string };

const W = 220, ROW = 22, HEAD = 46;

/**
 * The layer of each entity: one that refers to nothing is the last layer, one that refers to others sits one layer before the deepest of them.
 * References that close a loop (found walking the entities in their order, depth first) are left out of the count, so a loop never pushes the layers apart:
 * without this every pass round a loop added a layer, and a model with loops got empty columns that left its boxes far apart. Those wires still draw, backwards.
 */
export function layersOf(entities: DiagramEntity[], relations: Relation[]): { colOf: (name: string) => number; columns: number } {
  const names = new Set(entities.map((e) => e.name));
  const out = new Map(entities.map((e) => [e.name, [] as string[]]));
  for (const r of relations) if (r.from !== r.to && names.has(r.from) && names.has(r.to)) out.get(r.from)?.push(r.to);
  const rank = new Map<string, number>(), onPath = new Set<string>();
  const visit = (name: string): number => {
    const known = rank.get(name);
    if (known !== undefined) return known;
    onPath.add(name);
    let deepest = -1;
    for (const to of out.get(name) ?? []) if (!onPath.has(to)) deepest = Math.max(deepest, visit(to));
    onPath.delete(name);
    rank.set(name, deepest + 1);
    return deepest + 1;
  };
  for (const e of entities) visit(e.name);
  const last = Math.max(0, ...rank.values());
  return { colOf: (name) => last - Math.min(rank.get(name) ?? 0, last), columns: last + 1 };
}

/** Draws the boxes in `order` (the names, as the layers list them), the ones in `folded` as a title bar only. */
export function drawEntities(entities: DiagramEntity[], relations: Relation[], folded: string[], order: string[]): Drawing {
  const { colOf, columns } = layersOf(entities, relations);
  const byName = new Map(entities.map((e) => [e.name, e]));
  const isFolded = (e: DiagramEntity): boolean => folded.includes(e.name);
  const heightOf = (e: DiagramEntity): number => (isFolded(e) ? HEAD + ROW + 4 : HEAD + Math.max(1, e.fields.length) * ROW + 8);
  const body = (e: DiagramEntity): string => {
    const rows = isFolded(e)
      ? `<text x="12" y="${HEAD + 14}" class="type">${e.fields.length} fields · click to open</text>`
      : e.fields.map((f, i) => {
        const y = HEAD + i * ROW + ROW / 2 + 4;
        const room = Math.max(6, Math.floor((W - 24 - (f.name.length + 1) * 7.4 - 10) / 6.2)); // what is left of the row after the field name
        const type = f.type.length > room ? `${f.type.slice(0, room - 1)}…` : f.type;
        const tip = f.values === undefined ? f.type : `${f.type}: ${f.values.join(", ")}`;
        return `<text x="12" y="${y}" class="field${f.ref ? " ref" : ""}">${esc(f.name)}${f.optional ? "?" : ""}</text><text x="${W - 12}" y="${y}" text-anchor="end" class="type">${esc(type)}<title>${esc(tip)}</title></text>`;
      }).join("");
    return `<g class="head"><rect x="0" y="0" width="${W}" height="${HEAD - 2}" rx="10" class="hit"/><text x="${W / 2}" y="20" text-anchor="middle" class="title">${esc(e.title || e.name)}</text>`
      + `<text x="${W / 2}" y="35" text-anchor="middle" class="id">${esc(e.name)}</text><text x="${W - 14}" y="22" text-anchor="end" class="fold">${isFolded(e) ? "▸" : "▾"}</text></g>`
      + `<line x1="0" y1="${HEAD - 2}" x2="${W}" y2="${HEAD - 2}" class="sep"/>${rows}`;
  };
  const nodes: WireNode[] = [];
  for (const name of order) {
    const e = byName.get(name);
    if (e !== undefined) nodes.push({ key: e.name, title: e.title || e.name, sub: e.name, col: colOf(e.name), badges: [], h: heightOf(e), body: body(e) });
  }
  const edges: WireEdge[] = [];
  for (const r of relations) {
    const from = byName.get(r.from);
    if (from === undefined || r.from === r.to || !byName.has(r.to)) continue;
    const row = from.fields.findIndex((f) => f.name === r.field);
    edges.push({ from: r.from, to: r.to, kind: "use", labels: [`${r.from}.${r.field} → ${r.to}`], outDy: isFolded(from) ? HEAD / 2 : HEAD + row * ROW + ROW / 2 });
  }
  return drawWires({ nodes, edges, columns: Array.from({ length: columns }, () => ({ title: "" })) });
}
