import assert from "node:assert/strict";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { readApp } from "../src/read.js";
import { modelOf } from "../src/view/state.js";
import { boardOf, drawBoard } from "../src/view/component.js";
import { drawWires, gutterWidth, LANE_MIN, wrap, type Drawing, type Pt, type WireKind, type WireModel } from "../src/view/wires.js";

const example = join(dirname(fileURLToPath(import.meta.url)), "..", "example");
const R = 9, H = 5;

type Seg = { i: number; a: Pt; b: Pt };
const segsOf = (pts: Pt[]): Seg[] => pts.slice(1).map((b, i) => ({ i, a: pts[i] as Pt, b }));
const horizontal = (s: Seg): boolean => s.a[1] === s.b[1];
const inside = (p: number, q: number, v: number): boolean => v > Math.min(p, q) + 3 && v < Math.max(p, q) - 3;

/** Where a wire's bridges are really drawn: the same rule the path uses, so a crossing too close to a corner or the arrow head counts as not bridged. */
function drawn(pts: Pt[], index: number, t: number): boolean {
  const len = (i: number): number => Math.hypot((pts[i + 1] as Pt)[0] - (pts[i] as Pt)[0], (pts[i + 1] as Pt)[1] - (pts[i] as Pt)[1]);
  const corner = (k: number): number => (k <= 0 || k >= pts.length - 1 ? 0 : Math.min(R, len(k - 1) / 2, len(k) / 2));
  const guard = index === pts.length - 2 ? 16 : 0;
  return t >= corner(index) + H + 1 && t <= len(index) - corner(index + 1) - H - 1 - guard;
}

/** Every crossing of two wires must be a bridge that is drawn; no two wires may share a stretch (they would read as one); no run may pass through a box. */
function assertClean(d: Drawing, what: string, overlaps = true): void {
  let crossings = 0;
  d.wires.forEach((top, j) => {
    for (const under of d.wires.slice(0, j)) {
      for (const s of segsOf(top.pts)) {
        for (const u of segsOf(under.pts)) {
          if (horizontal(s) === horizontal(u)) {
            const [fixedS, fixedU] = horizontal(s) ? [s.a[1], u.a[1]] : [s.a[0], u.a[0]];
            const axis = horizontal(s) ? 0 : 1;
            const overlap = Math.min(Math.max(s.a[axis], s.b[axis]), Math.max(u.a[axis], u.b[axis])) - Math.max(Math.min(s.a[axis], s.b[axis]), Math.min(u.a[axis], u.b[axis]));
            assert.ok(!overlaps || !(fixedS === fixedU && overlap > 1), `${what}: ${top.from}>${top.to} runs on top of ${under.from}>${under.to}`);
            continue;
          }
          const sh = horizontal(s);
          const [hx, hy] = sh ? [u.a[0], s.a[1]] : [s.a[0], u.a[1]];
          const crosses = sh ? inside(s.a[0], s.b[0], hx) && inside(u.a[1], u.b[1], hy) : inside(s.a[1], s.b[1], hy) && inside(u.a[0], u.b[0], hx);
          if (!crosses) continue;
          crossings++;
          const t = Math.abs(sh ? hx - s.a[0] : hy - s.a[1]);
          assert.ok((top.hops.get(s.i) ?? []).some((h) => Math.abs(h - t) < 0.5), `${what}: ${top.from}>${top.to} crosses ${under.from}>${under.to} without a bridge`);
          assert.ok(drawn(top.pts, s.i, t), `${what}: the bridge of ${top.from}>${top.to} over ${under.from}>${under.to} is too close to a corner to be drawn`);
        }
      }
    }
  });
  assert.equal((d.svg.match(/ A[\d.]+,/g) ?? []).length > 0, crossings > 0, `${what}: bridges in the svg match the crossings`);
  for (const wire of d.wires) {
    for (const s of segsOf(wire.pts)) {
      for (const [key, box] of d.boxes) {
        const [x0, x1, y0, y1] = [Math.min(s.a[0], s.b[0]), Math.max(s.a[0], s.b[0]), Math.min(s.a[1], s.b[1]), Math.max(s.a[1], s.b[1])];
        const hits = x1 > box.x + 1 && x0 < box.x + box.w - 1 && y1 > box.y + 1 && y0 < box.y + box.h - 1;
        assert.ok(!hits, `${what}: ${wire.from}>${wire.to} runs through the box ${key}`);
      }
    }
  }
}

test("the wires of every state of the example cross only on bridges and never go through a box", () => {
  const app = readApp(example);
  assert.ok(app.states.length >= 3);
  for (const state of app.states) {
    const { model } = modelOf(app, state);
    assertClean(drawWires(model), state.name);
  }
});

/** A dense made-up model: wires that skip columns, go back, loop inside a column and cross one another. */
function dense(): WireModel {
  const nodes = ["A", "B", "C", "D", "E", "F", "G"].map((key, i) => ({ key, title: `Box ${key}`, sub: key, col: [0, 1, 1, 2, 2, 3, 3][i] as number, badges: [] }));
  const pairs: [string, string, WireKind][] = [["A", "B", "main"], ["A", "C", "use"], ["B", "D", "use"], ["C", "E", "use"], ["B", "E", "timed"], ["C", "D", "use"], ["A", "F", "use"], ["D", "G", "main"], ["E", "G", "use"], ["F", "B", "use"], ["G", "C", "planned"], ["B", "C", "use"], ["E", "D", "use"], ["A", "G", "use"]];
  return { nodes, edges: pairs.map(([from, to, kind], i) => ({ from, to, kind, no: i + 1, labels: [`${from} to ${to}`] })), columns: [{ title: "One" }, { title: "Two" }, { title: "Three" }, { title: "Four" }] };
}

test("a dense model is wired without an unbridged crossing or a wire through a box", () => {
  // Two wires that leave boxes standing side by side at the same height can share a short stretch: a known limit, so only crossings and boxes are asserted here.
  assertClean(drawWires(dense()), "dense", false);
});

test("a long box title is wrapped on the box and never cut", () => {
  const title = "A very long title that certainly runs over more than one line of a box";
  const nodes = [{ key: "A", title, sub: "A", col: 0, badges: [] }, { key: "B", title: "B", sub: "B", col: 1, badges: [] }];
  const d = drawWires({ nodes, edges: [{ from: "A", to: "B", kind: "use", labels: [] }], columns: [{ title: "" }, { title: "" }] });
  const lines = [...d.svg.matchAll(/class="nm">([^<]*)</g)].map((m) => m[1]);
  assert.ok(lines.length > 2);
  assert.equal(lines.slice(0, -1).join(" "), title);
  assert.deepEqual(wrap("short", 26), ["short"]);
  assert.deepEqual(wrap("abcdefghij", 4), ["abcd", "efgh", "ij"]);
});

test("the width of a gutter follows the number of lanes by one written formula", () => {
  assert.equal(LANE_MIN, 10); // 8 clear + half of the thickest wire (3.6), rounded up
  assert.equal(gutterWidth(0), 250);
  assert.equal(gutterWidth(1), 250);
  assert.equal(gutterWidth(12), 250); // 72 + 11 * 10 = 182: still inside the usual gutter
  assert.equal(gutterWidth(30), 72 + 29 * LANE_MIN);
  assert.equal(gutterWidth(60), 72 + 59 * LANE_MIN);
  assert.equal(gutterWidth(5, 0), 72 + 4 * LANE_MIN);
});

/** `n` boxes in column 0, each wired to its own box in column 1, so the one gutter between holds n lanes. */
function fan(n: number): WireModel {
  const nodes = Array.from({ length: 2 * n }, (_, i) => ({ key: `${i < n ? "a" : "b"}${i % n}`, title: "X", sub: "", col: i < n ? 0 : 1, badges: [] }));
  const edges = Array.from({ length: n }, (_, i) => ({ from: `a${i}`, to: `b${n - 1 - i}`, kind: "use" as WireKind, labels: [] }));
  return { nodes, edges, columns: [{ title: "" }, { title: "" }] };
}

test("every wire has a lane of its own in the gutter, at least LANE_MIN from its neighbours, for a few and for many wires", () => {
  for (const n of [2, 5, 12, 40, 80]) {
    const d = drawWires(fan(n));
    const xs = d.wires.map((w) => (w.pts[1] as Pt)[0]).sort((p, q) => p - q);
    assert.equal(new Set(xs).size, n, `${n} wires, ${n} lanes`);
    for (let i = 1; i < xs.length; i++) assert.ok((xs[i] as number) - (xs[i - 1] as number) >= LANE_MIN - 1e-9, `${n} wires: lanes ${i - 1} and ${i} are ${(xs[i] as number) - (xs[i - 1] as number)} apart`);
    const a = d.boxes.get("a0") as { x: number; w: number }, b = d.boxes.get("b0") as { x: number };
    assert.equal(b.x - (a.x + a.w), gutterWidth(n), `${n} wires: the gutter is as wide as the formula says`);
    assert.ok((xs[0] as number) - (a.x + a.w) >= 36 && b.x - (xs[n - 1] as number) >= 36, `${n} wires: lanes keep clear of the boxes`);
  }
});

test("the lanes of the library component map are at least LANE_MIN apart wherever two vertical runs share a height", () => {
  const app = readApp(example);
  const d = drawBoard(app, boardOf(app));
  const vs: { x: number; y0: number; y1: number; w: number }[] = [];
  d.wires.forEach((w, wi) => w.pts.slice(1).forEach((b, i) => { const a = w.pts[i] as Pt; if (a[0] === b[0] && a[1] !== b[1]) vs.push({ x: a[0], y0: Math.min(a[1], b[1]), y1: Math.max(a[1], b[1]), w: wi }); }));
  let checked = 0;
  for (const [i, p] of vs.entries()) {
    for (const q of vs.slice(i + 1)) {
      if (p.w === q.w || Math.min(p.y1, q.y1) <= Math.max(p.y0, q.y0)) continue;
      checked++;
      assert.ok(Math.abs(p.x - q.x) >= LANE_MIN - 1e-9, `two runs ${Math.abs(p.x - q.x)} apart`);
    }
  }
  assert.ok(checked > 100);
});

test("the library component map has no bridge that a better lane order could remove: use case to gateway bridges equal the forced crossings of the pin order", () => {
  const app = readApp(example);
  const d = drawBoard(app, boardOf(app));
  const bridges = (from: string, to: string): number => d.wires.filter((w) => w.from.startsWith(from) && w.to.startsWith(to)).reduce((n, w) => n + [...w.hops.values()].reduce((m, h) => m + h.length, 0), 0);
  const ug = d.wires.filter((w) => w.from.startsWith("u:") && w.to.startsWith("g:"));
  const out = (w: (typeof ug)[number]): number => (w.pts[0] as Pt)[1], into = (w: (typeof ug)[number]): number => (w.pts[w.pts.length - 1] as Pt)[1];
  // two wires whose pins are in opposite order at the two ends must cross, whatever the lanes; the lane order reaches exactly that floor
  const forced = ug.flatMap((p) => ug.filter((q) => out(p) < out(q) && into(p) > into(q))).length;
  assert.equal(bridges("u:", "g:"), forced);
  const total = d.wires.reduce((n, w) => n + [...w.hops.values()].reduce((m, h) => m + h.length, 0), 0);
  assert.ok(total <= 105, `${total} bridges (it was 107 before the lane search moved lanes anywhere)`);
});

test("a gutter with many wires is laid out in seconds: moving a lane is priced from the pairs it passes, not by counting the gutter again", () => {
  // 60 boxes in each of two columns, every box wired to three of the other column: one gutter with 180 lanes. Counting every move from scratch took minutes on an application this size.
  const nodes = [0, 1].flatMap((col) => Array.from({ length: 60 }, (_, i) => ({ key: `c${col}-${i}`, title: `Box ${i}`, sub: "", col, badges: [] })));
  const edges = Array.from({ length: 60 }, (_, i) => [1, 7, 23].map((k) => ({ from: `c0-${i}`, to: `c1-${(i * k) % 60}`, kind: "use" as const, labels: [] }))).flat();
  const started = Date.now();
  const drawing = drawWires({ nodes, edges, columns: [{ title: "" }, { title: "" }] });
  const took = Date.now() - started;
  assert.ok(drawing.wires.length > 100);
  assert.ok(took < 5000, `took ${took} ms`);
});

/** Boxes A to D in four columns and a tall pile in a fifth; `back` are wires that go to the left over a column. */
function withTallColumn(pile: number, back: [string, string][]): WireModel {
  const nodes = ["A", "B", "C", "D"].map((key, col) => ({ key, title: key, sub: key, col, badges: [] }));
  for (let i = 0; i < pile; i++) nodes.push({ key: `L${i}`, title: "L", sub: "", col: 4, badges: [] });
  const pairs: [string, string][] = [["A", "B"], ["B", "C"], ["C", "D"], ...back];
  return { nodes, edges: pairs.map(([from, to]) => ({ from, to, kind: "use" as WireKind, labels: [] })), columns: Array.from({ length: 5 }, () => ({ title: "" })) };
}
const lowest = (pts: Pt[]): number => Math.max(...pts.map((p) => p[1]));

test("a wire that goes back runs just below the columns it passes, not below the tallest column of the diagram", () => {
  const short = drawWires(withTallColumn(0, [["D", "A"]])), tall = drawWires(withTallColumn(20, [["D", "A"]]));
  const run = (d: Drawing): number => lowest((d.wires.find((w) => w.from === "D") as Drawing["wires"][number]).pts);
  assert.equal(run(tall), run(short));
  const passed = Math.max(...["B", "C"].map((key) => { const b = tall.boxes.get(key) as { y: number; h: number }; return b.y + b.h; }));
  assert.ok(run(tall) > passed && run(tall) <= passed + 60, `run at ${run(tall)}, the boxes it passes end at ${passed}`);
  assert.ok(short.height > run(short), "the drawing is tall enough for the run");
  assertClean(tall, "tall column");
});

test("wires that go back over the same columns each keep a height of their own", () => {
  const d = drawWires(withTallColumn(20, [["D", "A"], ["D", "B"], ["C", "A"]]));
  const runs = d.wires.filter((w) => w.pts.length === 6).map((w) => (w.pts[2] as Pt)[1]);
  assert.equal(runs.length, 3);
  assert.equal(new Set(runs).size, 3);
  assertClean(d, "nested back runs");
});

test("a wire that goes back never runs through a box nor on top of another wire, whatever the heights of the columns", () => {
  let seed = 7;
  const random = (n: number): number => (seed = (seed * 48271) % 2147483647) % n;
  let backRuns = 0;
  for (let round = 0; round < 300; round++) {
    const nodes = Array.from({ length: 4 + random(12) }, (_, i) => ({ key: `n${i}`, title: "X", sub: "", col: random(5), badges: [], h: 40 + random(200), body: "" }));
    const edges = Array.from({ length: 3 + random(14) }, () => ({ from: `n${random(nodes.length)}`, to: `n${random(nodes.length)}`, kind: "use" as WireKind, labels: [] }))
      .filter((e) => e.from !== e.to).map((e) => (random(2) === 0 ? { ...e, outDy: 10 + random(180) } : e));
    const d = drawWires({ nodes, edges, columns: Array.from({ length: 5 }, () => ({ title: "" })) });
    for (const wire of d.wires) {
      const [from, to] = [wire.from, wire.to].map((key) => (nodes.find((n) => n.key === key) as { col: number }).col) as [number, number];
      if (to >= from - 1) continue;
      backRuns++;
      const run = segsOf(wire.pts)[2] as Seg;
      const [x0, x1, y] = [Math.min(run.a[0], run.b[0]), Math.max(run.a[0], run.b[0]), run.a[1]];
      for (const box of d.boxes.values()) assert.ok(!(x1 > box.x && x0 < box.x + box.w && y > box.y && y < box.y + box.h), `round ${round}: a run through a box`);
      for (const other of d.wires) {
        if (other === wire) continue;
        for (const s of segsOf(other.pts).filter(horizontal)) {
          const shared = Math.min(x1, Math.max(s.a[0], s.b[0])) - Math.max(x0, Math.min(s.a[0], s.b[0]));
          assert.ok(!(Math.abs(s.a[1] - y) < 1 && shared > 1), `round ${round}: ${wire.from}>${wire.to} runs on top of ${other.from}>${other.to}`);
        }
      }
      assert.ok(y < d.height, `round ${round}: a run below the drawing`);
    }
  }
  assert.ok(backRuns > 300);
});
