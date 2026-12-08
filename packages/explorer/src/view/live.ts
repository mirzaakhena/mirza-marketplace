import { esc, pageHead, renderPage } from "./page.js";
import { dark } from "./style.js";

/** One test as the live page shows it: a box in the group of its file. `state` is what the box colour follows. */
export type LiveItem = { id: number; group: string; name: string; state: "queued" | "running" | "pass" | "fail" | "skip" | "todo"; durationMs?: number; message?: string };

const css = `
${dark("--run:#6aa2ff;--ok:#3fb950;--bad:#f85149;--hold:#d9a21b")}
:root{--run:#1f6feb;--ok:#2da44e;--bad:#d1242f;--hold:#bf8700;--none:#aab1ba}
.bar{position:sticky;top:0;z-index:5;background:var(--bg);padding:.5em 0;border-bottom:1px solid var(--line);display:flex;flex-wrap:wrap;gap:1em;align-items:center}
.bar label{margin-left:auto;font-size:.9em;color:var(--muted)}
.dot{display:inline-block;width:.8em;height:.8em;border-radius:.15em;margin-right:.3em;vertical-align:-.1em}
.group{margin:.9em 0}.group h3{margin:.2em 0}.boxes{display:flex;flex-wrap:wrap;gap:3px}
.box{width:14px;height:14px;border:0;padding:0;border-radius:2px;background:var(--none);cursor:pointer}
.box:focus-visible{outline:2px solid var(--accent);outline-offset:1px}
.s-pass{background:var(--ok)}.s-fail{background:var(--bad)}.s-skip,.s-todo{background:var(--hold)}.s-queued{background:var(--none)}
.s-running{background:var(--run);outline:2px solid var(--run);outline-offset:1px;animation:blink 1s infinite}
.box.sel{outline:2px solid var(--fg);outline-offset:2px}
@keyframes blink{50%{opacity:.35}}
@media (prefers-reduced-motion:reduce){.s-running{animation:none}}
.panel{border:1px solid var(--line);border-radius:.8em;background:var(--node);padding:.7em 1em;margin:1em 0}
.panel pre{white-space:pre-wrap;margin:.4em 0 0;font-size:.85em}
.events li{margin:.25em 0}.events .no{color:var(--bad)}.events .yes{color:var(--ok)}
.fails li{margin:.3em 0;cursor:pointer}
`;

const script = `
(() => {
  const items = new Map(), els = new Map(); let selected = null, finished = false;
  const label = { queued: "not run yet", running: "running", pass: "passed", fail: "failed", skip: "skipped", todo: "todo" };
  const groups = document.getElementById("groups"), sum = document.getElementById("sum"), detail = document.getElementById("detail"), fails = document.getElementById("fails"), follow = document.getElementById("follow"), events = document.getElementById("events");
  const esc = (t) => String(t).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  const ms = (d) => (d === undefined ? "-" : d < 1000 ? Math.round(d) + " ms" : (d / 1000).toFixed(2) + " s");
  const groupBox = (name) => {
    let g = [...groups.children].find((c) => c.dataset.group === name);
    if (!g) { g = document.createElement("section"); g.className = "group"; g.dataset.group = name; g.innerHTML = "<h3>" + esc(name) + ' <span class="muted"></span></h3><div class="boxes"></div>'; groups.appendChild(g); }
    return g;
  };
  const showDetail = () => {
    const it = items.get(selected); if (!it) return;
    detail.innerHTML = "<b>" + esc(it.name) + "</b><br>Group: " + esc(it.group) + "<br>Status: " + label[it.state] + "<br>Duration: " + ms(it.durationMs) + (it.message ? "<pre>" + esc(it.message) + "</pre>" : "");
  };
  const select = (id) => { if (els.has(selected)) els.get(selected).classList.remove("sel"); selected = id; els.get(id).classList.add("sel"); showDetail(); };
  const refresh = () => {
    const n = { queued: 0, running: 0, pass: 0, fail: 0, skip: 0, todo: 0 }; const per = new Map();
    for (const it of items.values()) { n[it.state]++; const p = per.get(it.group) || { all: 0, done: 0 }; p.all++; if (it.state !== "queued" && it.state !== "running") p.done++; per.set(it.group, p); }
    sum.innerHTML = '<span><i class="dot s-pass"></i>' + n.pass + ' passed</span><span><i class="dot s-fail"></i>' + n.fail + ' failed</span><span><i class="dot s-skip"></i>' + (n.skip + n.todo) + ' skipped or todo</span><span><i class="dot s-running"></i>' + n.running + ' running</span><span><i class="dot s-queued"></i>' + n.queued + ' not run yet</span><span>' + (finished ? "run finished" : "live") + "</span>";
    for (const [name, p] of per) groupBox(name).querySelector("span").textContent = p.done + "/" + p.all;
    const bad = [...items.values()].filter((i) => i.state === "fail");
    fails.innerHTML = bad.length === 0 ? '<span class="muted">No failed test.</span>' : '<ul class="plain">' + bad.map((i) => '<li data-id="' + i.id + '"><b>' + esc(i.name) + '</b> <span class="muted">' + esc(i.group) + "</span><pre>" + esc((i.message || "").split("\\n").slice(0, 6).join("\\n")) + "</pre></li>").join("") + "</ul>";
  };
  const put = (it) => {
    items.set(it.id, it);
    let el = els.get(it.id);
    if (!el) { el = document.createElement("button"); el.type = "button"; el.dataset.id = it.id; el.title = it.name; el.setAttribute("aria-label", it.name); groupBox(it.group).querySelector(".boxes").appendChild(el); els.set(it.id, el); }
    el.className = "box s-" + it.state + (it.id === selected ? " sel" : ""); el.title = it.name + " (" + label[it.state] + ")";
    if (it.state === "running" && follow.checked) el.scrollIntoView({ block: "center", behavior: "smooth" });
    if (it.id === selected) showDetail();
  };
  groups.addEventListener("click", (e) => { const b = e.target.closest(".box"); if (b) select(+b.dataset.id); });
  fails.addEventListener("click", (e) => { const li = e.target.closest("li"); if (li) { select(+li.dataset.id); els.get(+li.dataset.id).scrollIntoView({ block: "center" }); } });
  const es = new EventSource("events");
  es.onmessage = (e) => { const m = JSON.parse(e.data); if (m.done) { finished = true; es.close(); } else if (m.business) { if (events.querySelector(".muted")) events.innerHTML = '<ul class="plain"></ul>'; const li = document.createElement("li"); li.className = m.passed ? "yes" : "no"; li.innerHTML = esc(m.text) + (m.message ? "<pre>" + esc(m.message) + "</pre>" : ""); events.firstChild.appendChild(li); } else if (m.gone) { items.delete(m.id); if (els.has(m.id)) { els.get(m.id).remove(); els.delete(m.id); } } else put(m); refresh(); };
  es.onerror = () => { if (finished) es.close(); };
})();`;

/** The whole live page: boxes per file, a detail panel under them, a panel of failed tests, fed by server-sent events from `events`. Separate from the static viewer and not linked from it. */
export function livePage(): string {
  const body = `${pageHead("Tests, live", `<p>${esc("Each box is one test. Grey: not run yet, green: passed, red: failed, yellow: skipped or todo, blinking blue: running now.")}</p>`)}
<div class="bar"><div id="sum" style="display:flex;gap:1em;flex-wrap:wrap"></div><label><input type="checkbox" id="follow" checked> Follow the running test</label></div>
<div id="groups"></div>
<h2>Details</h2><div class="panel" id="detail"><span class="muted">Click a box to see its name, group, duration, status and failure message.</span></div>
<h2>Business events</h2><div class="panel events" id="events"><span class="muted">No transition proven yet in this run.</span></div>
<h2>Failed tests</h2><div class="panel" id="fails"><span class="muted">No failed test.</span></div>`;
  return renderPage({ key: "live", file: "live.html", label: "Tests", title: "Tests, live", body, css, script }, "");
}
