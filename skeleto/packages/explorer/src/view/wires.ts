/**
 * The wiring shared by the diagrams (state map, entity diagram): boxes in columns, wires drawn like a circuit board with straight runs, rounded corners,
 * one lane per wire, and a bridge where two wires cross. Pure: a model in, svg text and the geometry out; nothing is measured in a browser.
 * Boxes arrive in discovery order and each says which column it sits in.
 */
import { esc } from "./page.js";

export type WireKind = "main" | "use" | "timed" | "planned";
export type Badge = { text: string; cls: string };
/** `body`, when given, is the inside of the box (the caller draws it, and `h` is its height); otherwise the box shows `title` (wrapped, never cut), `sub` and the badges. */
export type WireNode = { key: string; title: string; sub: string; col: number; badges: Badge[]; /** extra lines under `sub`, wrapped, for a box with no `body` */ note?: string; h?: number; body?: string; actors?: string[] };
/** One wire per pair of different boxes. `outDy` makes it leave at that height of the box (a field row) instead of being spread along the side. */
export type WireEdge = { from: string; to: string; kind: WireKind; no?: number | string; labels: string[]; outDy?: number; actors?: string[]; /** extra classes on the wire, for a page that styles some wires of its own */ cls?: string };
export type WireModel = { nodes: WireNode[]; edges: WireEdge[]; columns: { title: string }[]; /** put before the arrow ids, so a page with several diagrams has no id twice */ idPrefix?: string };

export type Pt = [number, number];
export type Box = { x: number; y: number; w: number; h: number };
/** A finished wire: its corner points, and for every run (by index) how far along it the bridges sit. */
export type DrawnWire = { from: string; to: string; kind: WireKind; pts: Pt[]; hops: Map<number, number[]> };
export type Drawing = { svg: string; width: number; height: number; wires: DrawnWire[]; boxes: Map<string, Box> };

const RANK: Record<WireKind, number> = { main: 3, use: 2, timed: 1, planned: 0 };
type Route = "next" | "far" | "prev" | "back" | "down" | "up";
type Side = "l" | "r";
type Laid = WireEdge & { route: Route; ga: number; gb: number; lane: number; y: number; out: Pt; into: Pt; x: number; xa: number; xb: number; pts: Pt[]; hops: Map<number, number[]> };
type Stretch = { e: Laid; key: "x" | "xa" | "xb"; stubs: { s: "L" | "R"; y: number }[]; lo: number; hi: number };
type Seg = { i: number; a: Pt; b: Pt };

/** The thickest wire any page draws (a written gateway in the component map), and the clear space kept between two neighbouring lanes besides half of it. */
export const THICK = 3.6, LANE_AIR = 8;
/** The least distance between the centres of two lanes in a gutter: a thin wire and a thick one beside each other still have LANE_AIR of clear space. */
export const LANE_MIN = Math.ceil(LANE_AIR + THICK / 2);
const COL_W = 220, COL_GAP = 250, ROW_GAP = 40, PORT_GAP = 24, R = 9, H = 5, INSET = 36, NEAR = 8, LANE_STEP = 15, MARGIN = 10;

/** The width of a gutter holding `lanes` vertical lanes: never narrower than `floor`, and wide enough for INSET at both edges and LANE_MIN between neighbours. */
export function gutterWidth(lanes: number, floor: number = COL_GAP): number {
  return Math.max(floor, 2 * INSET + Math.max(0, lanes - 1) * LANE_MIN);
}
const SIDES: Record<Route, [Side, Side]> = { next: ["r", "l"], far: ["r", "l"], prev: ["l", "r"], back: ["l", "r"], down: ["r", "r"], up: ["l", "l"] };

/** The actors a wire or box belongs to, for a page that lights up one actor's part of the diagram; nothing when none is given. */
function actorsAttr(actors: string[] | undefined): string {
  return actors === undefined ? "" : ` data-actors="${esc(JSON.stringify(actors))}"`;
}

/** Breaks `text` at spaces into lines of at most `room` characters; a word longer than that is broken too. Nothing is dropped. */
export function wrap(text: string, room: number): string[] {
  const lines: string[] = [];
  let line = "";
  for (const word of text.split(/\s+/).filter((w) => w !== "")) {
    let rest = word;
    while (rest.length > room) {
      if (line !== "") { lines.push(line); line = ""; }
      lines.push(rest.slice(0, room));
      rest = rest.slice(room);
    }
    if (line === "") line = rest;
    else if (line.length + 1 + rest.length <= room) line += ` ${rest}`;
    else { lines.push(line); line = rest; }
  }
  return line === "" && lines.length > 0 ? lines : [...lines, line];
}

function must<T>(value: T | undefined, what: string): T {
  if (value === undefined) throw new Error(`wires: ${what}`);
  return value;
}

export function drawWires(model: WireModel): Drawing {
  const { nodes, columns } = model;
  const headLines = columns.map((c) => wrap(c.title, Math.floor(COL_W / 7.2)));
  const showHeads = columns.some((c) => c.title !== "");
  const HEAD = showHeads ? 56 + (Math.max(...headLines.map((l) => l.length)) - 1) * 14 : 4;
  const byKey = new Map(nodes.map((n) => [n.key, n]));
  const order = new Map(nodes.map((n, i) => [n.key, i]));
  const colOf = (key: string): number => must(byKey.get(key), `unknown box ${key}`).col;
  const corridor = (r: Route): boolean => r === "far" || r === "back";
  const edges: Laid[] = model.edges.map((e) => {
    const a = colOf(e.from), b = colOf(e.to);
    // inside one column the boxes stack in discovery order, so whether a wire goes down or up is known before they are placed
    const route: Route = b === a + 1 ? "next" : b > a ? "far" : b === a - 1 ? "prev" : b < a ? "back" : (order.get(e.to) ?? 0) > (order.get(e.from) ?? 0) ? "down" : "up";
    return { ...e, route, ga: 0, gb: 0, lane: 0, y: 0, out: [0, 0], into: [0, 0], x: 0, xa: 0, xb: 0, pts: [], hops: new Map() };
  });

  // Every wire takes one lane in each gutter its vertical runs pass through, so the gutters are counted from the routes alone, before anything is placed.
  const lanesIn = new Map<number, number>();
  for (const e of edges) {
    const a = colOf(e.from), b = colOf(e.to);
    const gs = e.route === "next" || e.route === "down" ? [a] : e.route === "up" ? [a - 1] : e.route === "prev" ? [b] : e.route === "far" ? [a, b - 1] : [a - 1, b];
    for (const g of gs) lanesIn.set(g, (lanesIn.get(g) ?? 0) + 1);
  }
  const wide = (g: number): number => gutterWidth(lanesIn.get(g) ?? 0);
  const LEFT = lanesIn.has(-1) ? MARGIN + gutterWidth(lanesIn.get(-1) ?? 0, 0) : 60; // the margin left of column 0 holds the lanes of wires that loop up there
  const colXs: number[] = [];
  columns.forEach((_, i) => colXs.push(i === 0 ? LEFT : (colXs[i - 1] ?? 0) + COL_W + wide(i - 1)));
  const colX = (i: number): number => must(colXs[i], "column");
  const gutter = (g: number): [number, number] => (g < 0 ? [MARGIN, LEFT] : [colX(g) + COL_W, colX(g) + COL_W + wide(g)]); // the free strip right of column g

  // Wires that skip a column run above the boxes, wires that go back run below the boxes they pass; shorter runs nearer the boxes, so that runs nest instead of crossing.
  type Run = { e: Laid; lo: number; hi: number };
  const runsOf = (route: Route): Run[] => edges.filter((e) => e.route === route).map((e) => {
    [e.ga, e.gb] = route === "far" ? [colOf(e.from), colOf(e.to) - 1] : [colOf(e.from) - 1, colOf(e.to)];
    return { e, lo: Math.min(gutter(e.ga)[0], gutter(e.gb)[0]), hi: Math.max(gutter(e.ga)[1], gutter(e.gb)[1]) };
  }).sort((p, q) => p.hi - p.lo - (q.hi - q.lo));
  const apart = (p: Run, q: Run): boolean => p.hi < q.lo - 8 || p.lo > q.hi + 8;
  const farLanes = (): number => {
    const lanes: Run[][] = [];
    for (const run of runsOf("far")) {
      let lane = lanes.findIndex((taken) => taken.every((t) => apart(run, t)));
      if (lane < 0) { lane = lanes.length; lanes.push([]); }
      must(lanes[lane], "lane").push(run);
      run.e.lane = lane;
    }
    return lanes.length;
  };
  const topLanes = farLanes(), backRuns = runsOf("back");
  const top = HEAD + (showHeads ? 20 : 24) + topLanes * 15;

  // A box is tall enough for its title and for every wire on its busiest side to have room of its own.
  const sideCount = new Map<string, Record<Side, number>>();
  const sides = (key: string): Record<Side, number> => {
    const found = sideCount.get(key) ?? { l: 0, r: 0 };
    sideCount.set(key, found);
    return found;
  };
  for (const e of edges) {
    const [so, si] = SIDES[e.route];
    sides(e.from)[so]++;
    sides(e.to)[si]++;
  }
  const room = Math.floor((COL_W - 24) / 7.4);
  const titleLines = new Map(nodes.map((n) => [n.key, wrap(n.title, room)]));
  const noteLines = new Map(nodes.map((n) => [n.key, n.note === undefined ? [] : wrap(n.note, room)]));
  const pos = new Map<string, Box>();
  const colY = columns.map(() => top);
  for (const n of nodes) {
    const c = sides(n.key);
    const own = n.h ?? 38 + (must(titleLines.get(n.key), "title").length - 1) * 15 + must(noteLines.get(n.key), "note").length * 13 + (n.badges.length > 0 ? 38 : 20);
    const h = Math.max((Math.max(c.l, c.r) + 1) * PORT_GAP, own);
    pos.set(n.key, { x: colX(n.col), y: must(colY[n.col], "column"), w: COL_W, h });
    colY[n.col] = must(colY[n.col], "column") + h + ROW_GAP;
  }
  const box = (key: string): Box => must(pos.get(key), `no box ${key}`);
  const bottom = Math.max(...colY);
  for (const e of edges) {
    if (e.route === "far") e.y = top - 20 - e.lane * 15;
  }

  // Ports: wires spread along a side, ordered by where they head; wires for the upper run leave highest, for the lower run lowest.
  type Port = { e: Laid; end: "out" | "into"; y: number };
  const ports = new Map<string, Record<Side, Port[]>>();
  const portsOf = (key: string): Record<Side, Port[]> => {
    const found = ports.get(key) ?? { l: [], r: [] };
    ports.set(key, found);
    return found;
  };
  for (const e of edges) {
    const [so, si] = SIDES[e.route], toward = e.route === "far" ? -1e9 : e.route === "back" ? 1e9 : null;
    if (e.outDy === undefined) portsOf(e.from)[so].push({ e, end: "out", y: toward ?? box(e.to).y });
    portsOf(e.to)[si].push({ e, end: "into", y: toward ?? box(e.from).y + (e.outDy ?? 0) });
  }
  for (const [key, bySide] of ports) {
    for (const side of ["l", "r"] as const) {
      const r = box(key), list = bySide[side];
      list.sort((p, q) => p.y - q.y);
      list.forEach((p, i) => { p.e[p.end] = [side === "r" ? r.x + r.w : r.x, r.y + (r.h * (i + 1)) / (list.length + 1)]; });
    }
  }
  // A wire that names where it leaves (a field row of an entity box) leaves exactly there.
  for (const e of edges) {
    if (e.outDy === undefined) continue;
    const r = box(e.from);
    e.out = [SIDES[e.route][0] === "r" ? r.x + r.w : r.x, r.y + Math.min(e.outDy, r.h - 6)];
  }

  // A run that goes back lies under the columns it passes (gb+1 to ga), however tall the columns elsewhere are; below every shorter run it shares a stretch with,
  // and never at the height of a pin of a column it reaches, where it would run on top of that pin's wire.
  const pins = edges.flatMap((e) => [{ col: colOf(e.from), y: e.out[1] }, { col: colOf(e.to), y: e.into[1] }]);
  const placed: Run[] = [];
  for (const run of backRuns) {
    const { ga, gb } = run.e;
    let y = Math.max(...colY.slice(gb + 1, ga + 1)) + 10;
    for (const other of placed) if (!apart(run, other)) y = Math.max(y, other.e.y + 15);
    const near = pins.filter((p) => p.col >= gb && p.col <= ga + 1).map((p) => p.y).sort((p, q) => p - q);
    for (const pin of near) if (Math.abs(pin - y) < NEAR) y = pin + NEAR;
    run.e.y = y;
    placed.push(run);
  }

  // Each gutter holds vertical stretches, one lane each. A stretch meets the gutter's edges in stubs: on the left (L) or right (R) side, at a height.
  const stretches = new Map<number, Stretch[]>();
  const stretch = (g: number, e: Laid, key: Stretch["key"], stubs: Stretch["stubs"]): void => {
    const ys = stubs.map((s) => s.y);
    stretches.set(g, [...(stretches.get(g) ?? []), { e, key, stubs, lo: Math.min(...ys), hi: Math.max(...ys) }]);
  };
  for (const e of edges) {
    const o = e.out[1], i = e.into[1];
    if (e.route === "next") stretch(colOf(e.from), e, "x", [{ s: "L", y: o }, { s: "R", y: i }]);
    else if (e.route === "down") stretch(colOf(e.from), e, "x", [{ s: "L", y: o }, { s: "L", y: i }]);
    else if (e.route === "up") stretch(colOf(e.from) - 1, e, "x", [{ s: "R", y: o }, { s: "R", y: i }]);
    else if (e.route === "prev") stretch(colOf(e.to), e, "x", [{ s: "R", y: o }, { s: "L", y: i }]); // one column back: straight through the gutter
    else if (e.route === "far") { stretch(e.ga, e, "xa", [{ s: "L", y: o }, { s: "R", y: e.y }]); stretch(e.gb, e, "xb", [{ s: "L", y: e.y }, { s: "R", y: i }]); }
    else { stretch(e.ga, e, "xa", [{ s: "R", y: o }, { s: "L", y: e.y }]); stretch(e.gb, e, "xb", [{ s: "R", y: e.y }, { s: "L", y: i }]); }
  }
  // A stub on the left crosses every lane left of its own that spans its height; on the right, every lane right of it.
  const crossings = (lanes: Stretch[]): number => {
    let n = 0;
    lanes.forEach((a, i) => {
      for (const st of a.stubs) {
        for (let j = 0; j < lanes.length; j++) {
          const other = must(lanes[j], "lane");
          if (j === i || (st.s === "L") !== (j < i)) continue;
          // a lane that ends within NEAR of this stub's height counts too: the two would run side by side and look like one wire
          if (st.y > other.lo - NEAR && st.y < other.hi + NEAR) n++;
        }
      }
    });
    return n;
  };
  // Local search: move one lane to any other place while that removes crossings (this finds orders that swapping neighbours cannot reach).
  // The crossings are a sum over pairs of lanes: when `p` stands before `q`, the pair costs (stubs of `q` on its left inside the span of `p`) + (stubs of `p` on its right inside the span of `q`).
  // Moving one lane only changes the pairs it passes, so a move is priced from a table of pair costs in n steps, not by counting the whole gutter again.
  const improve = (lanes: Stretch[]): { lanes: Stretch[]; best: number } => {
    const near = (st: { y: number }, other: Stretch): boolean => st.y > other.lo - NEAR && st.y < other.hi + NEAR;
    const pair = new Map<Stretch, Map<Stretch, number>>(lanes.map((p) => [p, new Map(lanes.map((q) => [q, p === q ? 0 : q.stubs.filter((st) => st.s === "L" && near(st, p)).length + p.stubs.filter((st) => st.s === "R" && near(st, q)).length]))]));
    const cost = (p: Stretch, q: Stretch): number => must(pair.get(p)?.get(q), "pair");
    let best = crossings(lanes), better = true, rounds = 0;
    while (better && rounds++ < 40) {
      better = false;
      for (let i = 0; i < lanes.length; i++) {
        const lane = must(lanes[i], "lane");
        let bestJ = i;
        const base = best;
        // `change` is what the crossings become when the lane takes place j, built up from the lanes it passes on the way.
        let change = 0;
        const trials: number[] = [];
        for (let j = i - 1; j >= 0; j--) { const k = must(lanes[j], "lane"); change += cost(lane, k) - cost(k, lane); trials[j] = change; }
        change = 0;
        for (let j = i + 1; j < lanes.length; j++) { const k = must(lanes[j], "lane"); change += cost(k, lane) - cost(lane, k); trials[j] = change; }
        for (let j = 0; j < lanes.length; j++) {
          if (j === i) continue;
          const n = base + (trials[j] as number);
          if (n < best) { best = n; bestJ = j; }
        }
        if (bestJ !== i) { lanes.splice(bestJ, 0, ...lanes.splice(i, 1)); better = true; }
      }
    }
    return { lanes, best };
  };
  const starts: ((p: Stretch, q: Stretch) => number)[] = [
    (p, q) => p.lo - q.lo || p.hi - q.hi, (p, q) => q.hi - p.hi || q.lo - p.lo, (p, q) => p.hi - p.lo - (q.hi - q.lo), (p, q) => q.hi - q.lo - (p.hi - p.lo),
  ];
  for (const [g, list] of stretches) {
    // from a few sensible starting orders, swap neighbours while that removes crossings; keep the best result
    const { lanes } = starts.map((f) => improve([...list].sort(f))).reduce((a, b) => (b.best < a.best ? b : a));
    // No lane runs close to a box: every wire keeps a straight run of INSET before its arrow head or after leaving the box.
    const [l, r] = gutter(g), step = Math.min(LANE_STEP, (r - l - 2 * INSET) / Math.max(1, lanes.length - 1));
    lanes.forEach((st, i) => { st.e[st.key] = l + INSET + i * step; });
  }

  // Corner points of every wire.
  for (const e of edges) {
    const [x1, y1] = e.out, [x2, y2] = e.into;
    e.pts = corridor(e.route) ? [[x1, y1], [e.xa, y1], [e.xa, e.y], [e.xb, e.y], [e.xb, y2], [x2, y2]] : [[x1, y1], [e.x, y1], [e.x, y2], [x2, y2]];
  }

  // Drawing order: the main path on top, then the rest. Where a wire crosses one drawn before it, the later wire jumps over: a bridge at that point of its own run.
  const wires = [...edges].sort((p, q) => RANK[p.kind] - RANK[q.kind]);
  const segs = (e: Laid): Seg[] => e.pts.slice(1).map((b, i) => ({ i, a: must(e.pts[i], "point"), b }));
  wires.forEach((topWire, j) => {
    for (const under of wires.slice(0, j)) {
      for (const s of segs(topWire)) {
        for (const u of segs(under)) {
          const sh = s.a[1] === s.b[1], uh = u.a[1] === u.b[1];
          if (sh === uh) continue;
          const [hx, hy] = sh ? [u.a[0], s.a[1]] : [s.a[0], u.a[1]];
          const inside = (p: number, q: number, v: number): boolean => v > Math.min(p, q) + 3 && v < Math.max(p, q) - 3;
          if (sh ? inside(s.a[0], s.b[0], hx) && inside(u.a[1], u.b[1], hy) : inside(s.a[1], s.b[1], hy) && inside(u.a[0], u.b[0], hx)) {
            topWire.hops.set(s.i, [...(topWire.hops.get(s.i) ?? []), Math.abs(sh ? hx - s.a[0] : hy - s.a[1])]);
          }
        }
      }
    }
  });

  function wirePath(pts: Pt[], hops: Map<number, number[]>): string {
    const at = (i: number): Pt => must(pts[i], "point");
    const len = (i: number): number => Math.hypot(at(i + 1)[0] - at(i)[0], at(i + 1)[1] - at(i)[1]);
    const corner = (k: number): number => (k <= 0 || k >= pts.length - 1 ? 0 : Math.min(R, len(k - 1) / 2, len(k) / 2));
    let d = `M${at(0)[0]},${at(0)[1]}`;
    for (let i = 0; i < pts.length - 1; i++) {
      const L = len(i);
      if (L < 0.5) continue;
      const [ax, ay] = at(i), [bx, by] = at(i + 1), ux = (bx - ax) / L, uy = (by - ay) / L;
      const r0 = corner(i), r1 = corner(i + 1), sweep = ux > 0 || uy > 0 ? 1 : 0;
      // crossings close together share one long bridge instead of a row of small ones
      const spans: [number, number][] = [];
      const guard = i === pts.length - 2 ? 16 : 0; // the last run ends in an arrow head: no bridge right behind it
      for (const t of (hops.get(i) ?? []).filter((v) => v >= r0 + H + 1 && v <= L - r1 - H - 1 - guard).sort((p, q) => p - q)) {
        const last = spans[spans.length - 1];
        if (last !== undefined && t - H <= last[1] + 4) last[1] = t + H;
        else spans.push([t - H, t + H]);
      }
      for (const [t0, t1] of spans) d += ` L${ax + ux * t0},${ay + uy * t0} A${(t1 - t0) / 2},${H} 0 0 ${sweep} ${ax + ux * t1},${ay + uy * t1}`;
      if (r1 > 0) {
        const [cx, cy] = at(i + 2), L2 = Math.hypot(cx - bx, cy - by);
        d += ` L${bx - ux * r1},${by - uy * r1} Q${bx},${by} ${bx + ((cx - bx) / L2) * r1},${by + ((cy - by) / L2) * r1}`;
      } else d += ` L${bx - ux * 3},${by - uy * 3}`;
    }
    return d;
  }

  let out = `<defs>${(Object.keys(RANK) as WireKind[]).map((k) => `<marker id="${model.idPrefix ?? ""}sa-${k}" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0,0 L10,5 L0,10 z" class="m-${k}"/></marker>`).join("")}</defs>`;
  if (showHeads) {
    columns.forEach((c, i) => {
      const lines = must(headLines[i], "head");
      const rest = lines.slice(1).map((line) => `<tspan x="${colX(i)}" dy="14">${esc(line)}</tspan>`).join("");
      out += `<text x="${colX(i)}" y="30" class="colhead"><tspan class="colno">${String(i + 1).padStart(2, "0")}</tspan> ${esc(lines[0] ?? "")}${rest}<title>${esc(c.title)}</title></text>`;
    });
  }
  for (const e of wires) {
    const d = wirePath(e.pts, e.hops);
    const length = (s: Seg): number => Math.hypot(s.b[0] - s.a[0], s.b[1] - s.a[1]);
    const longest = segs(e).reduce((m, s) => (length(s) > length(m) ? s : m));
    const mid = [(longest.a[0] + longest.b[0]) / 2, (longest.a[1] + longest.b[1]) / 2];
    // the wide stroke in the canvas colour is the insulation that makes a wire on top hide the one below
    out += `<g class="e k-${e.kind}${e.cls === undefined ? "" : ` ${esc(e.cls)}`}" data-from="${esc(e.from)}" data-to="${esc(e.to)}"${actorsAttr(e.actors)}><title>${esc(e.labels.join("\n"))}</title>`
      + `<path d="${d}" class="ins"/><path d="${d}" class="wire" marker-end="url(#${model.idPrefix ?? ""}sa-${e.kind})"/>`
      + `${e.no === undefined || e.no === "" ? "" : `<circle cx="${mid[0]}" cy="${mid[1]}" r="9.5" class="no"/><text x="${mid[0]}" y="${(mid[1] ?? 0) + 3.5}" text-anchor="middle" class="notext">${esc(e.no)}</text>`}</g>`;
  }
  for (const n of nodes) {
    const p = box(n.key);
    if (n.body !== undefined) {
      out += `<g class="snode" data-key="${esc(n.key)}"${actorsAttr(n.actors)} transform="translate(${p.x},${p.y})"><rect x="3" y="4" width="${p.w}" height="${p.h}" rx="10" class="shadow"/><rect width="${p.w}" height="${p.h}" rx="10" class="box"/>${n.body}</g>`;
      continue;
    }
    const lines = must(titleLines.get(n.key), "title");
    let bx = p.x + 12;
    const badges = n.badges.map((b) => {
      const w = b.text.length * 6.6 + 14;
      const g = `<g class="bd ${esc(b.cls)}"><rect x="${bx}" y="${p.y + p.h - 26}" width="${w}" height="18" rx="9"/><text x="${bx + w / 2}" y="${p.y + p.h - 13}" text-anchor="middle">${esc(b.text)}</text></g>`;
      bx += w + 6;
      return g;
    }).join("");
    const title = lines.map((line, i) => `<text x="${p.x + 12}" y="${p.y + 22 + i * 15}" class="nm">${esc(line)}</text>`).join("");
    out += `<g class="snode" data-key="${esc(n.key)}"${actorsAttr(n.actors)}><rect x="${p.x + 3}" y="${p.y + 4}" width="${p.w}" height="${p.h}" rx="10" class="shadow"/><rect x="${p.x}" y="${p.y}" width="${p.w}" height="${p.h}" rx="10" class="box"/>`
      + `${title}<text x="${p.x + 12}" y="${p.y + 38 + (lines.length - 1) * 15}" class="sb">${esc(n.sub)}</text>${must(noteLines.get(n.key), "note").map((line, i) => `<text x="${p.x + 12}" y="${p.y + 51 + (lines.length - 1) * 15 + i * 13}" class="sb">${esc(line)}</text>`).join("")}${badges}</g>`;
  }
  const width = colX(columns.length - 1) + COL_W + wide(columns.length - 1), height = Math.max(bottom + 40, ...placed.map((run) => run.e.y + 45));
  return {
    svg: `<svg viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="img" aria-label="Diagram">${out}</svg>`,
    width,
    height,
    wires: wires.map((e) => ({ from: e.from, to: e.to, kind: e.kind, pts: e.pts, hops: e.hops })),
    boxes: pos,
  };
}
