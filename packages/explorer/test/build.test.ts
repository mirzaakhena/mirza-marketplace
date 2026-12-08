import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { run } from "../src/command.js";
import { readApp } from "../src/read.js";
import { columnOf } from "../src/view/sequence.js";
import type { Gateway } from "../src/type.js";
import { layersOf } from "../src/view/entity-diagram.js";
import { bridges, factsOf, orderOf, type Facts } from "../src/view/entity.js";
import { linkify } from "../src/view/page.js";

function withFixture(files: Record<string, string>, body: (dir: string) => void): void {
  const dir = mkdtempSync(join(tmpdir(), "explorer-small-"));
  try {
    for (const [name, text] of Object.entries(files)) writeFileSync(join(dir, name), text);
    body(dir);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

/** The content of one state type on the states page: what its own page held before they were joined. */
function stateSection(page: string, name: string): string {
  const found = new RegExp(`<section data-state="${name}"[\\s\\S]*?</section>`).exec(page)?.[0];
  assert.ok(found !== undefined, `no section for ${name}`);
  return found;
}

const STATE_PAGES = ["entity.html", "states.html"];
const here = dirname(fileURLToPath(import.meta.url));
const example = join(here, "..", "example");

function buildTo(dir: string): { out: string; files: Record<string, string>; cleanup: () => void } {
  const out = mkdtempSync(join(tmpdir(), "explorer-build-"));
  const outcome = run(["build", dir, out]);
  assert.equal(outcome.code, 0, outcome.err);
  const files = Object.fromEntries(readdirSync(out).map((name) => [name, readFileSync(join(out, name), "utf8")]));
  return { out, files, cleanup: () => rmSync(out, { recursive: true, force: true }) };
}

/** What every page must satisfy, whatever the application: both colour schemes, nothing from outside, nothing of fixed width, a bar that marks the open page. */
function assertFrame(files: Record<string, string>, pages: string[] = []): void {
  assert.deepEqual(Object.keys(files).sort(), ["areas.html", "complexity.html", "components.html", "impact.html", "index.html", "plan.html", "queue.html", "rejections.html", "sequence.html", ...pages].sort());
  for (const [name, whole] of Object.entries(files)) {
    // the geometry inside a diagram (`<svg>`) is its own drawing, scaled by the frame around it; only the page around it must not have a fixed width.
    // A script may hold the code that draws it again, whose template writes `width="${...}"` on svg parts; only those are set aside, so the rest of a script is still checked.
    const html = whole.replace(/<svg[\s\S]*?<\/svg>/g, "<svg/>").replace(/<script>[\s\S]*?<\/script>/g, (script) => script.replace(/\swidth="\$\{[^}]*\}"/g, ""));
    assert.match(html, /^<!doctype html>/, name);
    assert.match(html, /name="viewport"/, name);
    assert.match(html, /color-scheme:light dark/, name);
    assert.match(html, /@media \(prefers-color-scheme:dark\)\{:root:not\(\[data-theme=light\]\)\{--bg:#14171c/, name);
    assert.match(html, /:root\[data-theme=dark\]\{--bg:#14171c/, name);
    assert.match(html, /:root\[data-theme=light\]\{color-scheme:light\}/, name);
    // one button in the bar, labelled, a real button (keyboard), and a stored choice read before the page is drawn and written inside a guard
    assert.equal((html.match(/<button type="button" class="theme"/g) ?? []).length, 1, `${name} has one theme button`);
    assert.match(html, /<head>[\s\S]*<script>try\{var t=localStorage\.getItem\("skeleto-theme"\)[\s\S]*catch\(e\)\{\}<\/script><style>/, `${name} reads the theme before paint`);
    assert.match(html, /try \{ localStorage\.setItem\("skeleto-theme", next\); \} catch \(e\) \{\}/, name);
    assert.match(html, /"Dark theme" : "Light theme"/, name);
    assert.doesNotMatch(html, /https?:\/\/|\/\/cdn|<link|src=/i, `${name} reaches outside`);
    // zero is not a fixed width: `min-width:0` is how a box is allowed to shrink
    assert.doesNotMatch(html, /(?:^|[^-\w])(?:min-|max-)?width:\s*[1-9]\d*(?:px)?\s*[;}]/, `${name} has a fixed width`);
    assert.doesNotMatch(html, /\swidth="/, name);
    assert.doesNotMatch(html, /details\.menu|menuScript/, `${name} has no drop-down code`);
    assert.match(html, /<nav class="top">/, name);
    for (const target of ["index.html", "areas.html", "queue.html", "plan.html", "rejections.html", "sequence.html", "impact.html", "components.html", ...(pages.includes("states.html") ? ["states.html"] : [])]) assert.match(html, new RegExp(`<a href="${target}"`), `${name} links to ${target}`);
    const marked = [...html.matchAll(/<a href="([^"]+)" class="on" aria-current="page"/g)].map((m) => m[1]);
    assert.deepEqual(marked, [name], `${name} marks itself`);
  }
}

test("build on the example writes the index and the queue, framed alike", () => {
  const { files, cleanup } = buildTo(example);
  try {
    assertFrame(files, STATE_PAGES);
    const index = files["index.html"] ?? "";
    assert.match(index, /<h1>Actors<\/h1>/);
    assert.match(index, /<title>Actors<\/title>/);
    assert.doesNotMatch(index, /Use cases by actor|<h2>Views<\/h2>|class="card/);
    assert.match(index, /<a href="index.html" class="on" aria-current="page">Actors<\/a>/);
    assert.match(index, /<button role="tab" data-tab="actor-\d+"[^>]*>Pustakawan<span class="n">\d+<\/span><\/button>/);
    assert.match(index, /<button role="tab" data-tab="actor-\d+"[^>]*>Anggota<span class="n">9<\/span><\/button>/);
    assert.match(index, /<section data-tab="actor-\d+"><div class="scroll"><table>/);
    assert.doesNotMatch(index, /<ul class="plain">/);
    assert.match(index, /Perpanjang/i);
    assert.doesNotMatch(index, /\(not built yet\)/);
    assert.match(index, /<th>Use case<\/th><th>Name<\/th><th>Status<\/th>/);
    assert.match(index, /<tr data-status="planned"><td><a href="sequence.html#implExtendLoan">[^<]*<\/a><\/td><td><code>implExtendLoan<\/code><\/td><td class="c-status"><span class="warn">Not built yet<\/span><\/td><\/tr>/);
    assert.match(index, /<tr data-status="built">.*?<td class="c-status">Built<\/td><\/tr>/);
    assert.match(index, /<div class="status" role="group" aria-label="Build status" hidden>.*data-show="all" aria-pressed="true">All<.*data-show="built" aria-pressed="false">Built<.*data-show="planned" aria-pressed="false">Not built yet</);
    assert.match(index, /<a href="sequence.html#implExtendLoan">/);
    assert.match(index, /<a href="sequence.html"/);
  } finally {
    cleanup();
  }
});

const useCaseFile = (name: string, actor: string, planned: boolean): string => `/**
 * ${name} a thing
 *
 * @UseCase {"actor": "${actor}"}
 */
export function impl${name}(): ${name} {
${planned ? "  // TechDebt Planned: not written yet.\n" : ""}  return () => {};
}
`;

/** A stand-in for the page: only what the filter script of the Actors page touches, filled from the written html. */
function filterPage(html: string) {
  const panels = [...html.matchAll(/<section data-tab="[^"]+">([\s\S]*?)<\/section>/g)].map((m) => {
    const rows = [...(m[1] ?? "").matchAll(/<tr data-status="(\w+)">/g)].map((r) => ({ dataset: { status: r[1] }, hidden: false }));
    const table = { hidden: false }, none = { hidden: true, textContent: "" };
    return { rows, table, none, querySelectorAll: () => rows, querySelector: (q: string) => (q === ".scroll" ? table : none) };
  });
  const buttons = [...html.matchAll(/data-show="(\w+)" aria-pressed="(\w+)"/g)].map((m) => {
    const button = { dataset: { show: m[1] ?? "" }, pressed: m[2] ?? "", click: () => {}, setAttribute: (_: string, v: string) => { button.pressed = v; }, addEventListener: (_: string, run: () => void) => { button.click = run; } };
    return button;
  });
  const bar = { hidden: true, querySelectorAll: () => buttons };
  const document = { querySelector: () => bar, querySelectorAll: (q: string) => (q === "section[data-tab]" ? panels : []) };
  // the page script is the tab script followed by the filter script: only the second is run here
  const script = html.slice(html.lastIndexOf("<script>") + "<script>".length, html.lastIndexOf("</script>"));
  new Function("document", script.slice(script.lastIndexOf("(() => {")))(document);
  const press = (show: string): void => buttons.find((b) => b.dataset.show === show)?.click();
  const seen = () => panels.map((p) => ({ rows: p.rows.filter((r) => !r.hidden).map((r) => r.dataset.status), table: !p.table.hidden, says: p.none.hidden ? "" : p.none.textContent }));
  return { bar, buttons, press, seen };
}

test("the status filter of the Actors page holds on every tab, and a tab without a match says so", () => {
  // Ann has one of each, Bob only a built one, Cid only a planned one
  withFixture({ "a.ts": useCaseFile("A", "Ann", false), "b.ts": useCaseFile("B", "Ann", true), "c.ts": useCaseFile("C", "Bob", false), "d.ts": useCaseFile("D", "Cid", true) }, (dir) => {
    const { files, cleanup } = buildTo(dir);
    try {
      const page = filterPage(files["index.html"] ?? "");
      const pressed = () => page.buttons.map((b) => b.pressed);
      const all = [{ rows: ["built", "planned"], table: true, says: "" }, { rows: ["built"], table: true, says: "" }, { rows: ["planned"], table: true, says: "" }];
      assert.equal(page.bar.hidden, false);
      assert.deepEqual(pressed(), ["true", "false", "false"]);
      assert.deepEqual(page.seen(), all);
      page.press("built");
      assert.deepEqual(pressed(), ["false", "true", "false"]);
      assert.deepEqual(page.seen(), [{ rows: ["built"], table: true, says: "" }, { rows: ["built"], table: true, says: "" }, { rows: [], table: false, says: "No use case of this actor is built yet." }]);
      page.press("planned");
      assert.deepEqual(pressed(), ["false", "false", "true"]);
      assert.deepEqual(page.seen(), [{ rows: ["planned"], table: true, says: "" }, { rows: [], table: false, says: "Every use case of this actor is built." }, { rows: ["planned"], table: true, says: "" }]);
      page.press("all");
      assert.deepEqual(pressed(), ["true", "false", "false"]);
      assert.deepEqual(page.seen(), all);
    } finally {
      cleanup();
    }
  });
});

test("the top bar is plain links: State, Sequence and Entity go straight to their pages and nothing opens a drop-down", () => {
  const { files, cleanup } = buildTo(example);
  try {
    for (const [name, whole] of Object.entries(files)) {
      const nav = /<nav class="top">[\s\S]*?<\/nav>/.exec(whole)?.[0] ?? "";
      assert.doesNotMatch(nav, /<details|<summary|▾|<span|class="pill"/, name);
      assert.doesNotMatch(whole, /nav\.top details|class="menu"/, `${name} keeps no drop-down code`);
      assert.doesNotMatch(nav, /state-\w+\.html|#/, `${name} links only to whole pages`);
      const links = [...nav.matchAll(/<a href="([^"]+)"[^>]*>([^<]*)<\/a>/g)].map((m) => [m[2], m[1]]);
      assert.deepEqual(links.filter(([label]) => ["State", "Sequence", "Entity"].includes(label ?? "")), [["State", "states.html"], ["Sequence", "sequence.html"], ["Entity", "entity.html"]], name);
    }
    assert.match(files["entity.html"] ?? "", /<a href="entity\.html" class="on" aria-current="page">Entity<\/a>/);
    assert.match(files["states.html"] ?? "", /<a href="states\.html" class="on" aria-current="page">State<\/a>/);
  } finally {
    cleanup();
  }
});

test("the queue groups its tabs under labelled counts", () => {
  const { files, cleanup } = buildTo(example);
  try {
    const queue = files["queue.html"] ?? "";
    const counts = (group: string): number[] => [...(new RegExp(`<div class="tabgroup" role="group" aria-label="${group} · \\d+">[\\s\\S]*?</div>`).exec(queue)?.[0] ?? "").matchAll(/<span class="n">(\d+)<\/span>/g)].map((m) => Number(m[1]));
    const label = (group: string): number => Number(new RegExp(`<span class="gl">${group} · (\\d+)</span>`).exec(queue)?.[1]);
    assert.equal(counts("Needs an answer").length, 3);
    assert.equal(counts("Notes").length, 3);
    assert.equal(label("Needs an answer"), counts("Needs an answer").reduce((a, b) => a + b, 0));
    assert.equal(label("Notes"), counts("Notes").reduce((a, b) => a + b, 0));
    assert.match(queue, /Needs an answer[\s\S]*Open gaps[\s\S]*Assumptions[\s\S]*Recommendations[\s\S]*Notes[\s\S]*Planned skeletons[\s\S]*Shortcuts[\s\S]*Decisions/);
  } finally {
    cleanup();
  }
});

test("the queue has one tab per kind and shows a decision with its origin, question and answer", () => {
  const { files, cleanup } = buildTo(example);
  try {
    const queue = files["queue.html"] ?? "";
    for (const tab of ["gaps", "assumptions", "recommendations", "planned", "shortcuts", "decisions"]) {
      assert.match(queue, new RegExp(`role="tab" data-tab="${tab}"`));
      assert.match(queue, new RegExp(`<section data-tab="${tab}">`));
    }
    assert.match(queue, /<tr id="N7FR0Z">/);
    assert.match(queue, /<span class="muted">TechDebt<\/span><br>Bolehkah buku yang sedang dipinjam diajukan/);
    assert.match(queue, /Tidak bisa diajukan; anggota menunggu/);
    assert.match(queue, /<span class="muted">Recommendation<\/span>/);
    // the recommendation points at an open gap: that is a link to the gap's row
    assert.match(queue, /<a href="queue.html#MHE4PG">MHE4PG<\/a>/);
    assert.match(queue, /<tr id="MHE4PG">/);
    // An id is what people search for and copy: its cell must never be broken over two lines, so a narrow table scrolls instead.
    assert.match(queue, /<td class="c-id"><code class="id">MHE4PG<\/code>/);
    assert.doesNotMatch(queue, /<td><code>[A-Z0-9]{6}<\/code>/);
    assert.match(queue, /code\.id\{white-space:nowrap;overflow-wrap:normal\}/);
    assert.match(queue, /\.scroll\{overflow-x:auto\}/);
    // Shared rule: break-word keeps a short cell as wide as its word (anywhere would let a column shrink to one letter); a long unbroken string still stays inside the page.
    assert.match(queue, /body\{[^}]*overflow-wrap:break-word\}/);
    assert.doesNotMatch(queue, /overflow-wrap:anywhere/);
    // the list of referrers is folded by default: the summary names the count, the locations sit inside and break only at a slash
    assert.match(queue, /<details class="refs"><summary>referred to 1×<\/summary><code>(?:[^<]|<wbr>)*approve_loan.ts:24<\/code><\/details>/);
    assert.match(queue, /<th class="c-where">Where<\/th>/);
    assert.match(queue, /th\.c-text,\.scroll td\.c-text\{min-width:16em\}/);
    assert.match(queue, /<td class="c-id">Loans<\/td>/);
  } finally {
    cleanup();
  }
});

const SMALL = {
  "doing.ts": `/**
 * Anyone does a thing
 *
 * @UseCase {"actor": "anyone"}
 */
export function implDo(): () => void {
  // TechDebt AAAAAA: Is it <fast> enough? Not decided, see (:BBBBBB) and (:CCCCCC).
  // Decision BBBBBB (TechDebt): Who may do it? => Everybody, as (:AAAAAA) says & more.
  return () => {};
}
`,
};

test("a small application is framed alike; an unknown reference is not a link and text is escaped", () => {
  withFixture(SMALL, (dir) => {
    const { files, cleanup } = buildTo(dir);
    try {
      assertFrame(files);
      const queue = files["queue.html"] ?? "";
      assert.match(queue, /<a href="queue.html#BBBBBB">BBBBBB<\/a>/);
      assert.match(queue, /see <a href="queue.html#BBBBBB">BBBBBB<\/a> and CCCCCC\./);
      assert.doesNotMatch(queue, /<a href="queue.html#CCCCCC"/);
      assert.doesNotMatch(queue, /class="summary"|class="chip/);
      assert.match(queue, /<h1>Queue<\/h1>/);
      assert.match(queue, /nothing waits on them/);
      for (const [name, page] of Object.entries(files)) if (name.endsWith(".html")) assert.doesNotMatch(page, /\(:[A-Z0-9]{6}\)/, name);
      assert.match(queue, /Is it &lt;fast&gt; enough/);
      assert.match(queue, /as <a href="queue.html#AAAAAA">AAAAAA<\/a> says &amp; more/);
      assert.match(files["index.html"] ?? "", />Anyone<span class="n">/);
    } finally {
      cleanup();
    }
  });
});

test("linkify links known ids only and escapes the rest", () => {
  assert.equal(linkify("a <b> (:X1) (:Y2) (Y2)", new Set(["Y2"])), 'a &lt;b&gt; X1 <a href="queue.html#Y2">Y2</a> (Y2)');
});

test("build writes nothing it should not: a missing folder is created, a missing source is an error", () => {
  const out = mkdtempSync(join(tmpdir(), "explorer-build-"));
  try {
    const outcome = run(["build", join(out, "no-such-source"), join(out, "x")]);
    assert.equal(outcome.code, 1);
    assert.match(outcome.err, /skeleto-explorer build:/);
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
});

function sequenceOf(files: Record<string, string>): string {
  return files["sequence.html"] ?? "";
}

test("the sequence page shows one use case at a time, with the flow read from the code", () => {
  const { files, cleanup } = buildTo(example);
  try {
    const page = sequenceOf(files);
    // one section per use case, all but the picked one hidden by the script; the picker, neighbours and the collapsed filter exist
    assert.equal([...page.matchAll(/<section class="seq" id="impl/g)].length, 16);
    for (const id of ["prev", "f-all", "next", "q", "f-actor", "f-entity", "f-state", "f-system", "f-status", "f-domain"]) assert.match(page, new RegExp(`id="${id}"`));
    assert.match(page, /<details class="filterbox"><summary id="filter-label">Filter<\/summary>/);
    assert.match(page, /All outside systems/);
    // the diagram is the main part: the page is one screen high, the canvas fills what the bar and the filter row leave, and the explanations are folded
    assert.match(page, /<div class="seqpage"><div class="filters">/);
    assert.match(page, /\.seqpage\{[^}]*height:calc\(100dvh/);
    assert.equal([...page.matchAll(/<div class="canvas" data-fill="1"/g)].length, 15, "one filling canvas per built use case");
    assert.match(page, /<summary>About<\/summary>/);
    assert.equal([...page.matchAll(/<summary>Details<\/summary>/g)].length, 16, "each use case folds its area and description");
    assert.match(page, /data-z="full"/, "a full-screen button");
    assert.match(page, /data-z="fit"/, "the fit button stays");
    assert.match(page, /<option value="planned">Not built yet<\/option>/);
    // the use cases are reached from the menu on the page itself, not from the top bar
    assert.match(page, /<nav class="seqmenu" aria-label="Use cases">[\s\S]*<a href="#implApproveLoan"/);
    // approve_loan: gateways as lifelines, the system, the try/catch frame and the Step wording
    const approve = /<section class="seq" id="implApproveLoan".*?<\/section>/s.exec(page)?.[0] ?? "";
    assert.match(approve, /<text [^>]*class="title">email<\/text><text [^>]*class="id">outside system<\/text>/);
    assert.match(approve, /<g class="frame try">/);
    assert.match(approve, /Jadwalkan pengingat jatuh tempo · Jadwalkan pengingat/);
    // messages are named after the gateway function (its title), and the three gateway functions share two columns: database and email
    assert.match(approve, /<text [^>]*>Cari peminjaman<\/text>/);
    assert.match(approve, /<text [^>]*>Simpan peminjaman<\/text>/);
    const plain = /<div class="v-plain">.*?<\/svg>/s.exec(approve)?.[0] ?? "";
    assert.deepEqual([...plain.matchAll(/class="title">([^<]*)</g)].map((m) => m[1]), ["Pustakawan", "ApproveLoan", "database", "email"], "one column per outside system, not per gateway function");
    assert.match(approve, /class="msg err"/, "a throw is drawn as an error message");
    assert.match(approve, /LoanStage: Requested → Borrowed/);
    assert.match(approve, /<g class="msg dom">/, "domain calls are marked");
    assert.match(approve, /class="v-plain"/, "a second drawing without domain calls");
    assert.match(page, /<label class="muted"><input id="f-domain" type="checkbox"> domain logic<\/label>/, "the domain logic box starts unchecked");
    assert.match(page, /toggle\("nodomain", !domain\.checked\)[^\n]*\n[^\n]*\n\s*showDomain\(\);/, "the script applies the box on opening, not only on a click");
    assert.match(approve, /data-status="built"/);
    assert.doesNotMatch(approve, /\swidth="/);
  } finally {
    cleanup();
  }
});

test("a use case that is a skeleton is marked as not built instead of drawn", () => {
  const { files, cleanup } = buildTo(example);
  try {
    const planned = [...sequenceOf(files).matchAll(/<section class="seq" id="(impl\w+)"[^>]*data-status="planned".*?<\/section>/gs)];
    assert.ok(planned.length > 0, "the example has a skeleton");
    for (const m of planned) {
      assert.match(m[0], /class="skeleton"/, m[1]);
      assert.match(m[0], /\(not built yet\)/);
      assert.doesNotMatch(m[0], /<svg/, `${m[1]} has no drawing`);
    }
  } finally {
    cleanup();
  }
});

const BRANCHY = {
  "flow.ts": `import type { ActionHandler } from "skeleto";
export type Box = ActionHandler<string, void>;
/**
 * Box
 *
 * @Gateway {"system": "disk"}
 */
export function implBox(): Box {
  return async () => {};
}
/**
 * Anyone sorts things
 *
 * @UseCase {"actor": "anyone"}
 */
export function implSort(box: Box): ActionHandler<void, void> {
  return async (ctx) => {
    for (const id of ["a", "b"]) {
      if (id === "a") continue;
      // Step: Open what is left
      await box(ctx, id);
    }
    while (Math.random() > 2) {
      break;
    }
    switch (Math.random()) {
      case 1:
        throw new Error("one");
      default:
        break;
    }
  };
}
`,
};

test("a small application: loops, branches, switch, jumps and a throw are drawn; the filters list what exists", () => {
  withFixture(BRANCHY, (dir) => {
    const { files, cleanup } = buildTo(dir);
    try {
      assertFrame(files);
      const page = sequenceOf(files);
      assert.match(page, /<g class="frame loop">/);
      assert.match(page, /<g class="frame switch">/);
      assert.match(page, /↻/);
      assert.match(page, /Open what is left · Box/);
      assert.match(page, /class="msg err"/);
      assert.match(page, /<option value="disk">disk<\/option>/);
      assert.match(page, /<option value="Anyone">Anyone<\/option>/);
      assert.doesNotMatch(page, /class="v-plain"/, "no domain call, so no second drawing");
    } finally {
      cleanup();
    }
  });
});

test("the state map of the example: a page per state with wires, numbered table, timed, planned and derived transitions", () => {
  const { files, cleanup } = buildTo(example);
  try {
    const whole = files["states.html"] ?? "";
    const loan = stateSection(whole, "LoanStage");
    assert.match(loan, /<h2>Tahap peminjaman<\/h2>/);
    // columns come from the phases, and a title is shown whole
    for (const phase of ["Pengajuan", "Masa pinjam", "Selesai"]) assert.match(loan, new RegExp(`class="colno">0\\d</tspan> ${phase}`));
    for (const kind of ["main", "timed"]) assert.match(loan, new RegExp(`<g class="e k-${kind}"`));
    assert.match(loan, / A[\d.]+,5 0 0 [01] /, "bridges at the crossings");
    assert.match(loan, /<canvas|class="canvas"/);
    assert.match(loan, /class="snode" data-key="Requested"/);
    assert.match(loan, /0 · start/);
    // the table: the birth is number 0 and first
    const rows = [...loan.matchAll(/<tr data-actor="[^"]*"><td>([^<]*)<\/td><td>([^<]*)<\/td>/g)].map((m) => [m[1], m[2]]);
    assert.deepEqual(rows[0], ["0", "(birth)"]);
    assert.match(loan, /<td>Time<\/td><td>tanggal jatuh tempo terlewat tanpa pengembalian <span class="muted">· timed<\/span>/);
    assert.match(loan, /<i>not built yet<\/i>/, "the skeleton use case is told apart");
    assert.match(loan, /main path/);
    // the derived state shows the transitions of its source, marked, and writes none of its own
    const book = stateSection(whole, "BookAvailability");
    assert.match(book, /derived from Tahap peminjaman/);
    assert.match(book, /class="e k-main"/);
    // both colour schemes and the pan and zoom frame
    assert.match(whole, /--k-main:#5d9a3a/);
    assert.match(whole, /prefers-color-scheme:dark\)\{:root:not\(\[data-theme=light\]\)\{--paper/);
    assert.match(whole, /\.toolbar|class="toolbar/);
    assert.match(whole, /svg\.focus \.e\.on/);
    // one page for all the state types: a menu of their titles on the left (buttons, not a drop-down), and no page of its own for one
    assert.deepEqual([...whole.matchAll(/<button role="tab" data-state="(\w+)" aria-selected="false">([^<]*)</g)].map((m) => `${m[1]}:${m[2]}`), ["BookAvailability:Ketersediaan buku", "FineStatus:Status denda", "LoanStage:Tahap peminjaman", "ReservationStage:Tahap reservasi"]);
    assert.match(whole, /class="states-layout"/);
    assert.match(whole, /@media \(max-width:46em\)\{\.states-layout\{grid-template-columns:minmax\(0,1fr\)\}/);
    assert.deepEqual(Object.keys(files).filter((n) => n.startsWith("state-")), []);
    // the bar reaches the page, the entity page reaches a state type by its name in the address
    assert.match(files["index.html"] ?? "", /<a href="states\.html">State<\/a>/);
    assert.match(files["entity.html"] ?? "", /<a href="states\.html#LoanStage"/);
  } finally {
    cleanup();
  }
});

const SMALL_STATE = {
  "order.ts": `/**
 * Order
 *
 * @Entity {}
 */
export type Order = { id: string };

/**
 * Order stage that has a title which is certainly longer than forty characters
 *
 * Where an order is in its life, with (:AAAAAA) open.
 *
 * @State {"entity": "Order", "timed": [{"from": "Placed", "to": "Expired", "when": "nobody pays in time"}]}
 */
export type OrderStage =
  /** A really rather long state title that has to be shown whole and not cut off at all */
  | "Placed"
  | "Paid"
  | "Expired";
`,
  "place.ts": `/**
 * Place an order
 *
 * @UseCase {"actor": "anyone", "transitions": [{"state": "OrderStage", "from": null, "to": "Placed", "main": true}]}
 */
export function implPlace(): () => void {
  // TechDebt AAAAAA: Is a deposit needed?
  return () => {};
}
`,
  "pay.ts": `/**
 * Pay for an order
 *
 * @UseCase {"actor": "Customer", "transitions": [{"state": "OrderStage", "from": "Placed", "to": "Paid"}]}
 */
export function implPay(): () => void {
  // TechDebt Planned Orders: payment is not built yet
  return () => {};
}
`,
};

test("the state map of a small application: skeleton and timed transitions, a long title kept whole, a reference linked", () => {
  withFixture(SMALL_STATE, (dir) => {
    const { files, cleanup } = buildTo(dir);
    try {
      assertFrame(files, ["entity.html", "states.html"]);
      const page = stateSection(files["states.html"] ?? "", "OrderStage");
      const longTitle = "A really rather long state title that has to be shown whole and not cut off at all";
      assert.ok(longTitle.length > 40);
      const lines = [...page.matchAll(/class="nm">([^<]*)</g)].map((m) => m[1]);
      assert.ok(lines.join(" ").includes(longTitle), "the long title is wrapped over lines, not cut");
      assert.doesNotMatch(page, /…/);
      assert.match(page, /<tr data-actor="Anyone"><td>0<\/td><td>\(birth\)<\/td><td>A really rather[^<]*<\/td><td>Anyone<\/td><td>Place an order <span class="muted">· main path<\/span>/);
      assert.match(page, /Pay for an order <span class="muted">· <i>not built yet<\/i><\/span>/);
      assert.match(page, /<td>Time<\/td><td>nobody pays in time <span class="muted">· timed/);
      assert.match(page, /<g class="e k-planned"/);
      assert.match(page, /<g class="e k-timed"/);
      assert.match(page, /<a href="queue.html#AAAAAA">AAAAAA<\/a> open/);
    } finally {
      cleanup();
    }
  });
});

/** The wires and boxes of the actors page's diagram that carry `actor`, by the pairs the build wrote in their `data-actors`. */
function actorParts(html: string, actor: string): { wires: string[]; boxes: string[] } {
  const has = (list: string): boolean => (JSON.parse(list.replace(/&quot;/g, '"')) as string[]).includes(actor);
  const wires = [...html.matchAll(/<g class="e [^"]*" data-from="([^"]*)" data-to="([^"]*)" data-actors="([^"]*)"/g)].filter((m) => has(m[3] ?? "")).map((m) => `${m[1]}>${m[2]}`);
  const boxes = [...html.matchAll(/<g class="snode" data-key="([^"]*)" data-actors="([^"]*)"/g)].filter((m) => has(m[2] ?? "")).map((m) => m[1] ?? "");
  return { wires, boxes };
}

test("the actors page of a small application: one diagram per state, Anyone and Time as actors, every wire and box tagged, the choice kept in the address", () => {
  withFixture(SMALL_STATE, (dir) => {
    const { files, cleanup } = buildTo(dir);
    try {
      assertFrame(files, ["entity.html", "states.html"]);
      const page = files["states.html"] ?? "";
      for (const actor of ["Anyone", "Customer", "Time"]) assert.match(page, new RegExp(`<button type="button" data-actor="${actor}" aria-pressed="false">${actor}</button>`));
      assert.match(page, /<button type="button" data-clear="1" aria-pressed="true">Everyone<\/button>/);
      assert.match(page, /class="picker"[^>]* hidden>/, "without script the picker is not shown");
      // Anyone places the order (a birth: only its box), the customer pays (a wire), the clock cancels (Time: a wire)
      const anyone = actorParts(page, "Anyone");
      assert.deepEqual(anyone.wires, []);
      assert.equal(anyone.boxes.length, 1);
      assert.equal(actorParts(page, "Customer").wires.length, 1);
      assert.equal(actorParts(page, "Time").wires.length, 1);
      assert.ok(actorParts(page, "Customer").boxes.length < (page.match(/<g class="snode"/g) ?? []).length, "a box with no move of the actor is left out, so it fades");
      assert.match(page, /<tr data-actor="Time"><td>[^<]*<\/td><td>[^<]*<\/td><td>[^<]*<\/td><td>Time<\/td><td>nobody pays in time <span class="muted">· timed<\/span><\/td><\/tr>/);
      assert.match(page, /<a href="queue.html#AAAAAA">AAAAAA<\/a> open|<td>Place an order<\/td>/);
      assert.match(page, /&actor=/);
      assert.match(page, /replaceState/);
      assert.match(page, /svg\.pick \.snode\{opacity:\.3\}/);
      assert.match(files["index.html"] ?? "", /<a href="states.html"[^>]*>State<\/a>/);
    } finally {
      cleanup();
    }
  });
});

test("the actors page of the library example: every state drawn, every actor of the use cases a choice, one arrow id per diagram", () => {
  const { files, cleanup } = buildTo(example);
  try {
    const page = files["states.html"] ?? "";
    assert.equal((page.match(/<div class="canvas">/g) ?? []).length, 4);
    const actors = [...page.matchAll(/<button type="button" data-actor="([^"]*)"/g)].map((m) => m[1]);
    assert.ok(actors.includes("Sistem") && actors.includes("Time") && !actors.includes("System") && actors.includes("Anggota") && actors.includes("Pustakawan"), actors.join());
    // each state type has its own picker, so an actor repeats across them but never inside one
    for (const part of page.split("<section data-state=").slice(1)) {
      const mine = [...part.matchAll(/<button type="button" data-actor="([^"]*)"/g)].map((m) => String(m[1]));
      assert.equal(new Set(mine).size, mine.length);
      assert.equal(new Set(mine.map((a) => a.toLowerCase())).size, mine.length, "no two buttons differ only in case");
    }
    assert.match(page, /color-scheme:light dark/);
    assert.match(page, /:root\[data-theme=dark\]\{--bg:#14171c/);
    // a move of one actor is drawn without the other's name on its box
    assert.ok(actorParts(page, "Pustakawan").boxes.length > 0);
  } finally {
    cleanup();
  }
});

function section(html: string, name: string): string {
  return new RegExp(`<section class="ent" id="${name}".*?</section>`, "s").exec(html)?.[0] ?? "";
}

test("the entity page of the example: one diagram, boxes with wires from @Ref rows, a card for every entity", () => {
  const { files, cleanup } = buildTo(example);
  try {
    const page = files["entity.html"] ?? "";
    assert.match(page, /<h1>Entity<\/h1>/);
    for (const id of ["prev", "next", "diagram"]) assert.match(page, new RegExp(`id="${id}"`));
    assert.doesNotMatch(page, /id="pick"|<select/);
    // the entities are a menu on the left of the page, not a combo box
    assert.match(page, /<nav class="entmenu" aria-label="Entities">[\s\S]*<a href="#Loan" data-id="Loan">Peminjaman<\/a>/);
    assert.match(page, /data-all="fold"/);
    // the diagram is drawn by the shared wires module: boxes with a field list, a wire from each @Ref row, a bridge where two cross
    assert.match(page, /<g class="snode" data-key="Loan" transform=/);
    assert.match(page, /class="field ref">bookId</);
    assert.match(page, /<g class="e k-use" data-from="Loan" data-to="Book">/);
    assert.match(page, /marker-end="url\(#sa-use\)"/);
    // the page carries the code that redraws it (a fold), not a copy of it
    assert.match(page, /function drawWires\(/);
    assert.match(page, /function drawEntities\(/);
    assert.doesNotMatch(page, /import |export /);
    // one card per entity, hidden until picked
    const cards = [...page.matchAll(/<section class="ent" id="(\w+)" hidden/g)].map((m) => m[1]);
    assert.deepEqual(cards.sort(), ["Book", "Branch", "Category", "Fine", "Loan", "Member", "Reservation"].filter((n) => cards.includes(n)).sort());
    assert.ok(cards.includes("Loan") && cards.includes("Book"));
    const loan = section(page, "Loan");
    assert.match(loan, /<h2>Peminjaman <span class="muted id">Loan<\/span><\/h2>/);
    assert.match(loan, /<code>bookId<\/code>/);
    assert.match(loan, /→ <a href="entity.html#Book">/);
    assert.match(loan, /<h3>Rules it keeps<\/h3><ul><li>Masa pinjam 14 hari sejak disetujui<\/li>/);
    assert.match(loan, /<h3>States it owns<\/h3><ul><li><a href="states.html#LoanStage">Tahap peminjaman<\/a>/);
    assert.match(section(page, "Book"), /<h3>Referred by<\/h3>[\s\S]*<a href="entity.html#Loan">Peminjaman<\/a> through <code>bookId<\/code>/);
    // a field typed by a value type shows its values on hover, and the card lists the type with its values
    assert.match(page, /<abbr title="[^"]+: [^"]+">/);
    assert.match(page, /<h3>Value types<\/h3>/);
    assert.match(files["index.html"] ?? "", /<a href="entity.html"/);
    assert.match(page, /--k-use:#4a72b8/);
    assert.match(page, /prefers-color-scheme:dark\)\{:root:not\(\[data-theme=light\]\)\{--paper/);
  } finally {
    cleanup();
  }
});

test("the order of the boxes is searched once and does not depend on what is folded", () => {
  const { files, cleanup } = buildTo(example);
  try {
    const page = files["entity.html"] ?? "";
    const order: string[] = JSON.parse(/order = (\[[^\]]*\])/.exec(page)?.[1] ?? "[]");
    const names = [...page.matchAll(/<section class="ent" id="(\w+)"/g)].map((m) => m[1] as string);
    assert.deepEqual([...order].sort(), [...names].sort(), "the order names every entity once");
    assert.ok(names.length >= 7);
  } finally {
    cleanup();
  }
});

/** The order the boxes would have with no search: each layer in the order the files are read. */
function readingOrder(facts: Facts): string[] {
  const { colOf, columns } = layersOf(facts.diagram, facts.relations);
  const layers: string[][] = Array.from({ length: columns }, () => []);
  for (const e of facts.diagram) layers[colOf(e.name)]?.push(e.name);
  return layers.flat();
}

test("the order of the boxes needs fewer bridges than the order the files are read in", () => {
  const facts = factsOf(readApp(example));
  const found = orderOf(facts.diagram, facts.relations);
  const read = readingOrder(facts);
  assert.deepEqual([...found].sort(), [...read].sort());
  assert.ok(bridges(facts, read) > 0, "the example has bridges to save");
  assert.ok(bridges(facts, found) < bridges(facts, read), `searched ${bridges(facts, found)} bridges, reading order ${bridges(facts, read)}`);
});

test("a small made-up model: the searched order has the fewest bridges, and the reading order has more", () => {
  // A, B, C each refer to one of Z, Y, X, declared in the opposite order: read as written, every wire crosses the others
  const box = (name: string, to: string[]) => ({ name, title: name, fields: to.map((t) => ({ name: `${t.toLowerCase()}Id`, type: "string", optional: false, ref: true })) });
  const diagram = [box("A", ["X"]), box("B", ["Y"]), box("C", ["Z"]), box("Z", []), box("Y", []), box("X", [])];
  const relations = [{ from: "A", to: "X", field: "xId" }, { from: "B", to: "Y", field: "yId" }, { from: "C", to: "Z", field: "zId" }];
  const facts: Facts = { entities: [], relations, valueTypes: new Map(), diagram };
  const read = readingOrder(facts);
  assert.deepEqual(read, ["A", "B", "C", "Z", "Y", "X"]);
  const found = orderOf(diagram, relations);
  const perms = (l: string[]): string[][] => (l.length < 2 ? [l] : l.flatMap((x, i) => perms([...l.slice(0, i), ...l.slice(i + 1)]).map((p) => [x, ...p])));
  const best = Math.min(...perms(["A", "B", "C"]).flatMap((l) => perms(["X", "Y", "Z"]).map((r) => bridges(facts, [...l, ...r]))));
  assert.ok(bridges(facts, read) > best, "the reading order is worse than the best");
  assert.equal(bridges(facts, found), best);
});

test("assertFrame still refuses a fixed width in a script outside the drawing code", () => {
  const { files, cleanup } = buildTo(example);
  try {
    assertFrame(files, STATE_PAGES);
    assert.throws(() => assertFrame({ ...files, "index.html": (files["index.html"] ?? "").replace("</body>", `<script>const d = '<div width="300">';</script></body>`) }, STATE_PAGES), (e: Error) => e.message === "index.html");
  } finally {
    cleanup();
  }
});

const SMALL_ENTITY = {
  "shop.ts": `/**
 * Shop
 *
 * Where goods are sold, see (:AAAAAA).
 *
 * @Entity {"invariants": ["A shop has <one> owner (:AAAAAA)"]}
 */
export type Shop = {
  readonly id: string;
  /** Kind of shop */
  readonly kind: ShopKind;
};

/**
 * Kind of shop
 */
export type ShopKind =
  /** Food */
  | "food"
  /** Tools */
  | "tools";

/**
 * Item
 *
 * @Entity {}
 */
export type Item = {
  readonly id: string;
  /**
   * Where it is sold
   * @Ref {"entity": "Shop"}
   */
  readonly shopId: string;
  readonly note?: string;
};
`,
  "use.ts": `/**
 * Anyone does a thing
 *
 * @UseCase {"actor": "anyone"}
 */
export function implDo(): () => void {
  // TechDebt AAAAAA: Who owns a shop?
  return () => {};
}
`,
};

test("the entity page of a small application: wire between two boxes, escaped rule with a linked id, value type values, no state link without states", () => {
  withFixture(SMALL_ENTITY, (dir) => {
    const { files, cleanup } = buildTo(dir);
    try {
      assertFrame(files, ["entity.html"]);
      const page = files["entity.html"] ?? "";
      assert.match(page, /<g class="e k-use" data-from="Item" data-to="Shop">/);
      assert.match(page, /class="field ref">shopId</);
      assert.match(page, /class="field">note\?</);
      const shop = section(page, "Shop");
      assert.match(shop, /<li>A shop has &lt;one&gt; owner <a href="queue.html#AAAAAA">AAAAAA<\/a><\/li>/);
      assert.match(shop, /Where goods are sold, see <a href="queue.html#AAAAAA">AAAAAA<\/a>/);
      assert.match(shop, /<abbr title="Kind of shop: Food, Tools">ShopKind<\/abbr>/);
      assert.match(shop, /<h3>Value types<\/h3>[\s\S]*<code>food<\/code> Food/);
      assert.match(shop, /<a href="entity.html#Item">Item<\/a> through <code>shopId<\/code>/);
      assert.doesNotMatch(shop, /States it owns/);
      assert.doesNotMatch(section(page, "Item"), /Value types|Rules it keeps|Referred by/);
    } finally {
      cleanup();
    }
  });
});

test("a layer of 13 entities that all refer to one builds in a small heap: the orders of a layer are counted, not listed (13! lists ran out of memory)", () => {
  const names = Array.from({ length: 13 }, (_, i) => `Part${String.fromCharCode(65 + i)}`);
  const part = (name: string): string => `/**\n * ${name}\n *\n * @Entity {}\n */\nexport type ${name} = {\n  readonly id: string;\n  /**\n   * Its hub\n   * @Ref {"entity": "Hub"}\n   */\n  readonly hubId: string;\n};\n`;
  const files = { ...SMALL_ENTITY, "hub.ts": `/**\n * Hub\n *\n * @Entity {}\n */\nexport type Hub = { readonly id: string };\n`, "parts.ts": names.map(part).join("\n") };
  withFixture(files, (dir) => {
    const out = mkdtempSync(join(tmpdir(), "explorer-wide-"));
    try {
      const env = { ...process.env };
      delete env.NODE_TEST_CONTEXT;
      // A heap far below the default: listing 13! orders fills it in seconds, so the old way fails here quickly instead of after minutes at 4 GB.
      const child = spawnSync(process.execPath, ["--max-old-space-size=128", "--import", "tsx", join(here, "..", "src", "cli.ts"), "build", dir, out], { cwd: join(here, ".."), env, encoding: "utf8", timeout: 120_000 });
      assert.equal(child.status, 0, child.stderr.slice(0, 2000));
      const page = readFileSync(join(out, "entity.html"), "utf8");
      for (const name of names) assert.match(page, new RegExp(`<g class="e k-use" data-from="${name}" data-to="Hub">`), `${name} is drawn with its wire`);
    } finally {
      rmSync(out, { recursive: true, force: true });
    }
  });
});

test("no page has a duplicate id, and every marker-end refers to a marker in its own diagram", () => {
  const { files, cleanup } = buildTo(example);
  try {
    assert.ok(Object.keys(files).length >= 8);
    for (const [name, html] of Object.entries(files)) {
      const html0 = html.replace(/<script>[\s\S]*?<\/script>/g, "");
      const ids = [...html0.matchAll(/\sid="([^"]*)"/g)].map((m) => m[1]);
      const dup = ids.filter((id, i) => ids.indexOf(id) !== i);
      assert.deepEqual(dup, [], `${name} repeats ids ${dup.join(", ")}`);
      for (const svg of html0.match(/<svg[\s\S]*?<\/svg>/g) ?? []) {
        for (const m of svg.matchAll(/marker-end="url\(#([^)]+)\)"/g)) assert.ok(svg.includes(`<marker id="${m[1]}"`), `${name}: marker ${m[1]} is not in its own diagram`);
      }
    }
    const seq = sequenceOf(files);
    assert.ok([...seq.matchAll(/<marker id="arrow-impl/g)].length >= 16);
    assert.ok([...seq.matchAll(/marker-end="url\(#arrow-impl/g)].length > 100);
  } finally {
    cleanup();
  }
});

/** The panel of one entity on the impact page, and what it says about one use case: the relation words in its row. */
function panelOf(page: string, entity: string): string {
  return page.match(new RegExp(`<section data-tab="e-${entity}" id="${entity}">[\\s\\S]*?</section>`))?.[0] ?? "";
}
function relationsOf(page: string, entity: string, title: string): string {
  const row = [...panelOf(page, entity).matchAll(/<tr>[\s\S]*?<\/tr>/g)].map((m) => m[0]).find((tr) => tr.includes(title)) ?? "";
  return [...row.matchAll(/<span class="t-\w+">([^<]*)<\/span>/g)].map((x) => x[1]).join(" | ");
}

test("the impact page of the library example: one tab per entity, kinds in words, grouped by state type, notes and links", () => {
  const { files, cleanup } = buildTo(example);
  try {
    assertFrame(files, STATE_PAGES);
    const page = files["impact.html"] ?? "";
    assert.match(page, /<a href="impact.html" class="on" aria-current="page">Impact<\/a>/);
    assert.match(files["index.html"] ?? "", /<a href="impact.html"/);
    assert.doesNotMatch(page, /<table id="matrix"|colgroup/);
    for (const word of ["Creates it", "Moves its state", "Calls a domain function", "Only reads it"]) assert.match(page, new RegExp(word));
    assert.match(page, /<button role="tab" data-tab="e-Loan" aria-selected="false"><span class="bt">Peminjaman<\/span><span class="n">\d+<\/span><\/button>/);
    assert.doesNotMatch(page, /<span class="gl">Tahap peminjaman<\/span>/, "a state type with one entity is not named twice");
    assert.match(page, /<div class="impact-layout"><div class="tabs" role="tablist"/);
    assert.match(page, /aria-label="No state type"/);
    assert.equal(relationsOf(page, "Loan", "Anggota mengajukan peminjaman"), "Creates it");
    assert.equal(relationsOf(page, "Book", "Anggota mengajukan peminjaman"), "Calls a domain function");
    assert.equal(relationsOf(page, "Loan", "Pustakawan menyetujui peminjaman"), "Moves its state | Calls a domain function");
    assert.equal(relationsOf(page, "Loan", "Anggota mereservasi buku"), "Only reads it", "a gateway function that only reads marks the entities in its types");
    assert.equal(relationsOf(page, "Reservation", "Anggota mereservasi buku"), "Creates it | Calls a domain function");
    assert.match(panelOf(page, "Loan"), /<a href="sequence.html#implApproveLoan"|<a class="go" href="sequence.html#implApproveLoan">sequence<\/a>/);
    assert.match(panelOf(page, "Loan"), /<a class="go" href="entity.html#Loan">card<\/a>/);
    assert.match(page, /No use case creates this entity\./);
    assert.match(page, /4 entities are created by no use case/);
    assert.match(page, /\(not built yet\)/);
    assert.match(page, /<section data-tab="none" id="no-entity">/);
    assert.doesNotMatch(page, /touches no entity<\/span>/);
  } finally {
    cleanup();
  }
});

const SMALL_IMPACT = {
  "shop.ts": `/**
 * Shop
 *
 * @Entity {}
 */
export type Shop = { id: string };
`,
  "order.ts": `/**
 * Order
 *
 * @Entity {}
 */
export type Order = { id: string; shopId: string };

/**
 * Order stage
 *
 * @State {"entity": "Order"}
 */
export type OrderStage = "Placed" | "Paid";

export function pay(order: Order): Order {
  return order;
}
`,
  "gateway.ts": `import type { Order } from "./order.js";
import type { Shop } from "./shop.js";
import type { ActionHandler } from "skeleto";

/**
 * Find a shop
 *
 * @Gateway {}
 */
export function implFindShop(): FindShop {
  return async () => undefined;
}

export type FindShop = ActionHandler<string, Shop | undefined>;

/**
 * Save an order
 *
 * @Gateway {}
 */
export function implSaveOrder(): SaveOrder {
  return async () => {};
}

export type SaveOrder = ActionHandler<Order, void>;
`,
  "usecase.ts": `import { pay } from "./order.js";
import type { FindShop, SaveOrder } from "./gateway.js";

/**
 * Place an order (:AAAAAA)
 *
 * @UseCase {"actor": "anyone", "transitions": [{"state": "OrderStage", "from": null, "to": "Placed"}]}
 */
export function implPlace(saveOrder: SaveOrder, findShop: FindShop): () => void {
  // TechDebt AAAAAA: Is a deposit needed?
  return () => {};
}

/**
 * Pay <now>
 *
 * @UseCase {"actor": "anyone", "transitions": [{"state": "OrderStage", "from": "Placed", "to": "Paid"}]}
 */
export function implPay(saveOrder: SaveOrder, findShop: FindShop): () => void {
  return () => { pay({ id: "1", shopId: "2" }); };
}

/**
 * Look at a shop
 *
 * @UseCase {"actor": "anyone"}
 */
export function implLook(findShop: FindShop): () => void {
  return () => { findShop({ data: {}, traceId: "", date: new Date() }, "1"); };
}

/**
 * Do nothing
 *
 * @UseCase {"actor": "anyone"}
 */
export function implIdle(): () => void {
  return () => {};
}
`,
};

test("the impact page of a small application: reads only without a stronger kind, empty panels and loose use cases gathered once, escaped titles, a linked reference", () => {
  withFixture(SMALL_IMPACT, (dir) => {
    const { files, cleanup } = buildTo(dir);
    try {
      assertFrame(files, ["entity.html", "states.html"]);
      const page = files["impact.html"] ?? "";
      assert.equal(relationsOf(page, "Order", "Place an order"), "Creates it");
      assert.equal(relationsOf(page, "Shop", "Place an order"), "Only reads it");
      assert.equal(relationsOf(page, "Order", "Pay &lt;now&gt;"), "Moves its state | Calls a domain function");
      assert.equal(relationsOf(page, "Shop", "Pay &lt;now&gt;"), "Only reads it");
      assert.equal(relationsOf(page, "Order", "Look at a shop"), "");
      assert.equal(relationsOf(page, "Shop", "Look at a shop"), "Only reads it");
      assert.match(panelOf(page, "Order"), /Place an order <a href="queue.html#AAAAAA">AAAAAA<\/a>/);
      assert.match(page, /Pay &lt;now&gt;/);
      const loose = page.match(/<section data-tab="none" id="no-entity">[\s\S]*?<\/section>/)?.[0] ?? "";
      assert.match(loose, /Do nothing/);
      assert.doesNotMatch(loose, /Look at a shop/);
      assert.equal((page.split("<main>")[1] ?? "").split("Do nothing").length - 1, 1, "a use case that touches nothing is listed once, not per entity");
      assert.match(page, /<button role="tab" data-tab="none" aria-selected="false"><span class="bt">No entity<\/span><span class="n">1<\/span>/);
      assert.doesNotMatch(page, /aria-label="Order stage"/, "a state type with one entity has no group label");
      assert.match(panelOf(page, "Shop"), /<p class="warn">No use case creates this entity\.<\/p>/);
      assert.doesNotMatch(panelOf(page, "Order"), /class="warn"/);
    } finally {
      cleanup();
    }
  });
});

test("the complexity page ranks the use cases of the library example, states its formula and is framed like the others", () => {
  const { files, cleanup } = buildTo(example);
  try {
    const page = files["complexity.html"] ?? "";
    const app = readApp(example);
    const scores = [...page.matchAll(/<tr data-actor="[^"]*" data-entities="[^"]*" data-score="(\d+)"/g)].map((m) => Number(m[1]));
    assert.equal(scores.length, app.useCases.length);
    assert.deepEqual(scores, [...scores].sort((a, b) => b - a));
    assert.match(page, /<b>Score<\/b> = 1 × branches \+ 1 × loops/);
    assert.match(page, /id="limit" type="number" min="0" value="15"/);
    assert.match(page, /id="f-actor"/);
    assert.match(page, /id="f-entity"/);
    assert.match(page, /<th><button type="button">Area<\/button><\/th>/);
    assert.match(page, /<td data-v="[^"]+"><a href="areas.html#[^"]+">[^<]+<\/a> <span class="muted">(Core|Supporting|Generic)<\/span><\/td>/);
    assert.match(page, /<a class="bar" href="sequence.html#\w+"/);
    assert.match(files["index.html"] ?? "", /<a href="complexity.html"/);
  } finally {
    cleanup();
  }
});

test("the complexity of a small application is the plain sum of branches, loops, calls, throws and open notes", () => {
  withFixture(BRANCHY, (dir) => {
    const { files, cleanup } = buildTo(dir);
    try {
      const page = files["complexity.html"] ?? "";
      // 2 loops (for, while) + 1 if + 1 switch + 1 gateway call + 1 throw = 6; no marker inside
      assert.match(page, /data-score="6"/);
      assert.match(page, /<td data-v="\(no area\)"><span class="flag">no area<\/span><\/td>/);
      assert.match(page, /(<td class="num" data-v="\d+">\d+<\/td>){6}/);
      for (const [n, label] of [[2, "Branches"], [2, "Loops"], [1, "Gateway calls"], [0, "Domain calls"], [1, "Rejections"], [0, "Open notes"]] as const) assert.match(page, new RegExp(label));
      assert.match(page, /data-v="2">2<\/td><td class="num" data-v="2">2<\/td><td class="num" data-v="1">1<\/td><td class="num" data-v="0">0<\/td><td class="num" data-v="1">1<\/td><td class="num" data-v="0">0<\/td>/);
    } finally {
      cleanup();
    }
  });
});

test("the sequence diagram groups gateway calls into one column per outside system, decided in one function", () => {
  const app = readApp(example);
  const gateway = (name: string) => app.gateways.find((g) => g.name === name);
  const find = columnOf(gateway("implFindLoan"), "findLoan");
  const save = columnOf(gateway("implSaveLoan"), "saveLoan");
  const mail = columnOf(gateway("implScheduleReminder"), "scheduleReminder");
  assert.deepEqual(find, save, "two gateway functions on the database share a column");
  assert.deepEqual(find, { key: "system:database", label: "database", sub: "outside system" });
  assert.notEqual(mail.key, find.key);
  assert.equal(mail.label, "email");
  // a gateway that names no system keeps a column of its own, named after the function
  const alone = columnOf({ ...(gateway("implFindLoan") as Gateway), data: {} }, "findLoan");
  assert.equal(alone.key, "implFindLoan");
  assert.equal(alone.label, "Cari peminjaman");
  assert.equal(columnOf(undefined, "lost").key, "?lost");
});

const RULES = {
  "rules.ts": `import type { ActionHandler } from "skeleto";
export type Box = ActionHandler<string, string | undefined>;
/**
 * Box
 *
 * @Gateway {"system": "disk"}
 */
export function implBox(): Box {
  return async () => undefined;
}
/**
 * Anyone opens the box
 *
 * @UseCase {"actor": "anyone"}
 */
export function implOpen(box: Box): ActionHandler<string, void> {
  return async (ctx, id) => {
    const found = await box(ctx, id);
    // Step: The box must exist
    if (found === undefined) throw new Error(\`box \${id} does not exist\`);
    if (id === "x") {
      throw new BusinessError("forbidden", "x is closed");
    } else if (id === "y") {
      // Step: The y box is sealed
      throw new Error("sealed");
    }
    // Step: Nobody gets past here
    throw new Error("never");
  };
}
`,
};

test("the rejections page lists every throw once with its condition, place, error and use case, and counts those without wording", () => {
  withFixture(RULES, (dir) => {
    const { files, cleanup } = buildTo(dir);
    try {
      assertFrame(files);
      const page = files["rejections.html"] ?? "";
      const rows = page.match(/<tr data-actor[\s\S]*?<\/tr>/g) ?? [];
      assert.equal(rows.length, 4);
      assert.match(rows[0] ?? "", /<a href="sequence.html#implOpen\/\d+"[^>]*>The box must exist<\/a><\/td><td>The box must exist<\/td><td><code>Error<\/code><\/td><td>Anyone opens the box <span class="muted"><code>implOpen<\/code><\/span><\/td><td><code>rules.ts:\d+<\/code>/);
      assert.doesNotMatch(rows[0] ?? "", /no business wording yet/);
      // no Step on the if or the throw: the code's own text is the title, and the rule is flagged
      assert.match(rows[1] ?? "", /error: x is closed<\/a> <span class="flag">no business wording yet<\/span><\/td><td>id === &quot;x&quot;<\/td><td><code>BusinessError\(forbidden\)<\/code>/);
      // a Step on the throw inside an else-if, whose own condition is shown
      assert.match(rows[2] ?? "", />The y box is sealed<\/a><\/td><td>id === &quot;y&quot;<\/td>/);
      assert.match(rows[3] ?? "", />Nobody gets past here<\/a><\/td><td>always<\/td>/);
      assert.match(page, /<p class="warn">1 of 4 rules have no business wording yet/);
      assert.match(page, /id="f-actor"[\s\S]*id="f-entity"[\s\S]*id="f-group"[\s\S]*id="q"|id="q"[\s\S]*id="f-actor"[\s\S]*id="f-entity"[\s\S]*id="f-group"/);
      assert.match(files["index.html"] ?? "", /<a href="rejections.html"/);
      // the sequence page marks the branch a rule links to
      assert.match(files["sequence.html"] ?? "", /<g class="msg err" data-line="\d+">/);
    } finally {
      cleanup();
    }
  });
});

test("the rejections page of the library example covers each reachable throw once and links to the sequence of its use case", () => {
  const { files, cleanup } = buildTo(example);
  try {
    assertFrame(files, STATE_PAGES);
    const page = files["rejections.html"] ?? "";
    const app = readApp(example);
    const built = app.useCases.filter((u) => !u.planned && !u.skeleton);
    const expected = built.reduce((n, u) => n + (JSON.stringify(u.flow).match(/"kind":"throw"/g) ?? []).length, 0);
    const rows = page.match(/<tr data-actor/g) ?? [];
    assert.equal(rows.length, expected);
    assert.ok(expected > 0);
    for (const u of built.filter((x) => JSON.stringify(x.flow).includes('"kind":"throw"'))) assert.match(page, new RegExp(`href="sequence.html#${u.name}/\\d+"`));
    assert.doesNotMatch(page, /<code>implExtendLoan<\/code>/, "a use case that is not built yet is not a rule");
    const bare = (page.match(/no business wording yet<\/span>/g) ?? []).length;
    assert.match(page, new RegExp(`<p class="warn">${bare} of ${expected} rules have no business wording yet`));
    assert.match(page, /\(\w+\.ts:\d+|<code>usecase\/\w+\/\w+\.ts:\d+<\/code>/);
  } finally {
    cleanup();
  }
});

test("the sequence page has an unchecked checkbox that switches between a column per outside system and a column per gateway function", () => {
  const app = readApp(example);
  const gateway = (name: string) => app.gateways.find((g) => g.name === name) as Gateway;
  const byFunction = columnOf(gateway("implFindLoan"), "findLoan", "function");
  assert.deepEqual(byFunction, { key: "implFindLoan", label: "Cari peminjaman", sub: "database" });
  assert.notEqual(byFunction.key, columnOf(gateway("implSaveLoan"), "saveLoan", "function").key, "two functions on one system get two columns");
  assert.equal(columnOf(gateway("implFindLoan"), "findLoan").key, "system:database", "the default stays one column per system");
  assert.equal(columnOf({ ...gateway("implFindLoan"), data: {} }, "findLoan", "function").sub, "gateway");
  assert.equal(columnOf(undefined, "lost", "function").key, "?lost");

  const { files, cleanup } = buildTo(example);
  try {
    const page = sequenceOf(files);
    assert.match(page, /<label class="muted"><input id="f-bygw" type="checkbox"> one column per gateway function<\/label>/, "a labelled checkbox, not checked by default");
    assert.doesNotMatch(page, /id="f-bygw"[^>]*checked/);
    const section = [...page.matchAll(/<section class="seq" id="implApproveLoan".*?<\/section>/gs)][0]?.[0] ?? "";
    const columns = (html: string): string[] => [...html.matchAll(/<g class="node[^"]*"><path[^>]*\/><text[^>]*class="title">([^<]*)</g)].map((m) => m[1] ?? "");
    // the first svg after g-sys / g-fn is the variant with domain logic
    const [sys = "", fn = ""] = section.split('<div class="g-fn">').map((h) => h.split('<div class="v-plain">')[0] ?? "");
    assert.ok(columns(sys).includes("database"), "per system: a column named after the system");
    assert.ok(columns(fn).includes("Cari peminjaman"), "per function: a column named after the gateway function");
    assert.ok(columns(fn).length > columns(sys).length, "per function has more columns than per system");
    // the message does not repeat the column title
    const messages = (html: string): string[] => [...html.matchAll(/<g class="msg[^"]*"[^>]*>(?:<title>[^<]*<\/title>)?<path[^>]*\/><text[^>]*>(.*?)<\/text>/g)].map((m) => m[1] ?? "");
    assert.ok(messages(sys).some((t) => t.includes("Cari peminjaman")), "per system the message carries the function title");
    assert.ok(!messages(fn).some((t) => t.includes("Cari peminjaman")), "per function the message does not repeat the column title");
    assert.match(page, /body\.bygateway \.g-fn\{display:block\}/);
  } finally {
    cleanup();
  }
});

test("an application with its own actor named Time: the clock gets another name, so the picker has no two buttons alike", () => {
  const files = { ...SMALL_STATE, "pay.ts": (SMALL_STATE["pay.ts"] ?? "").replace('"actor": "Customer"', '"actor": "Time"') };
  withFixture(files, (dir) => {
    const { files: out, cleanup } = buildTo(dir);
    try {
      const actors = [...(out["states.html"] ?? "").matchAll(/<button type="button" data-actor="([^"]*)"/g)].map((m) => m[1]);
      assert.deepEqual(actors, ["Anyone", "Time", "Time (clock)"]);
      assert.equal(new Set(actors.map((a) => String(a).toLowerCase())).size, actors.length);
    } finally {
      cleanup();
    }
  });
});

test("every state type on the states page has the actor picker; no actors.html is left; no link in any page is dead", () => {
  const { files, cleanup } = buildTo(example);
  try {
    assert.equal(files["actors.html"], undefined);
    for (const [name, html] of Object.entries(files)) {
      assert.doesNotMatch(html, /actors\.html/, name);
      assert.ok(!/^state-.*\.html$/.test(name), `${name} should not exist: one page holds every state type`);
      if (name === "states.html") {
        const sections = html.split("<section data-state=").slice(1);
        assert.equal(sections.length, 4);
        for (const part of sections) {
          assert.match(part, /<div class="picker"[^>]* hidden>/, `${name} has the picker in every state type`);
          const buttons = [...part.matchAll(/data-actor="([^"]*)" aria-pressed/g)].map((m) => m[1]);
          assert.equal(new Set(buttons).size, buttons.length, `${name} has two buttons with one name`);
        }
        assert.match(html, /#actor=|&actor=/, name);
      }
      for (const m of html.matchAll(/<a [^>]*href="([^"#]+\.html)(#[^"]*)?"/g)) assert.ok(files[m[1] ?? ""] !== undefined, `${name} links to missing ${m[1]}`);
    }
  } finally {
    cleanup();
  }
});

test("the queue has a search box, hidden until its script runs", () => {
  const { files, cleanup } = buildTo(example);
  try {
    const queue = files["queue.html"] ?? "";
    assert.match(queue, /<div class="search" role="search" hidden><input type="search"[^>]*aria-label="Search the queue"/);
    assert.match(queue, /No row matches/);
  } finally {
    cleanup();
  }
});
