import type { App, UseCase } from "../type.js";
import { complexityOf, DEFAULT_THRESHOLD, KINDS, WEIGHTS } from "../complexity.js";
import { actorLabel } from "./index.js";
import { areaOf, classLabel } from "./area.js";
import { esc, pageHead, linkify, type View } from "./page.js";
import { factsOf } from "./sequence.js";

const complexityCss = `
.filters{display:flex;flex-wrap:wrap;gap:.5em;align-items:center;margin:0 0 1em}
.filters input,.filters select{font:inherit;border:1px solid var(--line);background:var(--node);color:var(--fg);border-radius:.5em;padding:.25em .7em;max-width:100%}
.filters input[type=number]{width:5em}
.formula{border:1px solid var(--line);border-radius:.7em;padding:.6em 1em;margin:0}.formula ul{margin:.3em 0;padding-left:1.3em}
th button{font:inherit;font-weight:600;color:inherit;background:none;border:0;padding:0;cursor:pointer}th button[aria-sort=ascending]::after{content:" ▲"}th button[aria-sort=descending]::after{content:" ▼"}
td.num{text-align:right;font-variant-numeric:tabular-nums}
.barcell{min-width:10em}.bar{display:flex;align-items:center;gap:.5em;text-decoration:none}.bar i{display:block;height:1.1em;border-radius:.3em;background:var(--accent);border-left:2px solid var(--accent)}.bar b{font-variant-numeric:tabular-nums}
tr.over .bar i{background:var(--timed)}tr.over .bar b{color:var(--timed)}tr[hidden]{display:none}.flag{color:var(--timed);font-weight:600}
`;

const complexityScript = `
(() => {
  const body = document.querySelector("#rows"), rows = [...body.children], th = [...document.querySelectorAll("th button")];
  const limit = document.getElementById("limit"), actor = document.getElementById("f-actor"), entity = document.getElementById("f-entity"), count = document.getElementById("count");
  const has = (list, v) => v === "" || list.split("|").includes(v);
  const apply = () => {
    const t = Number(limit.value); let shown = 0, over = 0;
    for (const r of rows) {
      const ok = (actor.value === "" || r.dataset.actor === actor.value) && has(r.dataset.entities, entity.value);
      r.hidden = !ok; const hot = Number(r.dataset.score) >= t && limit.value !== "";
      r.classList.toggle("over", hot); r.querySelector(".flag").hidden = !hot;
      if (ok) { shown++; if (hot) over++; }
    }
    count.textContent = shown + " of " + rows.length + " use cases · " + over + " at or above " + (limit.value === "" ? "-" : t);
  };
  th.forEach((b, i) => b.addEventListener("click", () => {
    const dir = b.getAttribute("aria-sort") === "descending" ? "ascending" : "descending";
    th.forEach((x) => x.removeAttribute("aria-sort")); b.setAttribute("aria-sort", dir);
    const key = (r) => { const v = r.children[i].dataset.v; return i < 3 ? v.toLowerCase() : Number(v); };
    rows.sort((a, c) => (key(a) < key(c) ? -1 : key(a) > key(c) ? 1 : 0) * (dir === "ascending" ? 1 : -1));
    rows.forEach((r) => body.appendChild(r));
  }));
  [limit, actor, entity].forEach((e) => e.addEventListener("input", apply));
  apply();
})();`;

export const complexityView: View = {
  key: "complexity",
  cards: (app) => {
    const over = app.useCases.filter((u) => complexityOf(app, u).score >= DEFAULT_THRESHOLD).length;
    return [{ href: "complexity.html", label: "Complexity", summary: `${app.useCases.length} use cases ranked by how much they do · ${over} at or above ${DEFAULT_THRESHOLD}` }];
  },
  pages: (app, links) => {
    const rows = app.useCases.map((u) => ({ u, c: complexityOf(app, u), f: factsOf(app, u) })).sort((a, b) => b.c.score - a.c.score);
    const max = Math.max(1, ...rows.map((r) => r.c.score));
    const distinct = (pick: (r: (typeof rows)[number]) => string[]): string[] => [...new Set(rows.flatMap(pick))].sort();
    const select = (id: string, all: string, values: string[], text: (v: string) => string): string =>
      `<select id="${id}" aria-label="${esc(all)}"><option value="">${esc(all)}</option>${values.map((v) => `<option value="${esc(v)}">${esc(text(v))}</option>`).join("")}</select>`;
    const entityTitle = (name: string): string => app.entities.find((e) => e.name === name)?.title || name;
    const open = (u: UseCase): string => (links.has("sequence") ? `sequence.html#${esc(u.name)}` : "");
    const formula = `<div class="formula"><b>Score</b> = ${KINDS.map((k) => `${WEIGHTS[k.kind]} × ${k.label.toLowerCase()}`).join(" + ")}
<ul>${KINDS.map((k) => `<li><b>${esc(k.label)}</b> (weight ${WEIGHTS[k.kind]}): ${esc(k.what)}</li>`).join("")}</ul>
<span class="muted">Counted from the flow the Sequence page draws, and from the markers written inside the use case function. A use case at or above the threshold is flagged.</span></div>`;
    const bar = (u: UseCase, score: number): string => {
      const inner = `<i style="width:${Math.round((score / max) * 100)}%"></i><b>${score}</b>`;
      return open(u) === "" ? `<span class="bar">${inner}</span>` : `<a class="bar" href="${open(u)}" title="Open the sequence">${inner}</a>`;
    };
    const areaCell = (u: UseCase): string => {
      const area = areaOf(app, u);
      if (area === undefined) return `<td data-v="(no area)"><span class="flag">no area</span></td>`;
      const name = links.has("areas") ? `<a href="areas.html#${esc(area.name)}">${esc(area.name)}</a>` : esc(area.name);
      return `<td data-v="${esc(area.name)}">${name} <span class="muted">${esc(classLabel(area))}</span></td>`;
    };
    const tr = ({ u, c, f }: (typeof rows)[number]): string =>
      `<tr data-actor="${esc(f.actor)}" data-entities="${esc(f.entities.join("|"))}" data-score="${c.score}"><td data-v="${esc(u.title)}">${linkify(u.title)} <span class="muted"><code>${esc(u.name)}</code></span> <span class="flag" hidden>complex</span></td><td data-v="${esc(f.actor)}">${esc(f.actor)}</td>${areaCell(u)}<td class="barcell" data-v="${c.score}">${bar(u, c.score)}</td>${KINDS.map((k) => `<td class="num" data-v="${c.counts[k.kind]}">${c.counts[k.kind]}</td>`).join("")}</tr>`;
    const heads = ["Use case", "Actor", "Area", "Score", ...KINDS.map((k) => k.label)];
    const body = `${pageHead("Complexity of use cases", `<p>One row per use case, the most complex first. Read from the code. Open a bar to see the sequence of its use case.</p>${formula}`)}
<div class="filters"><label>Threshold <input id="limit" type="number" min="0" value="${DEFAULT_THRESHOLD}"></label>${select("f-actor", "All actors", distinct((r) => [r.f.actor]), (v) => v)}${select("f-entity", "All entities", distinct((r) => r.f.entities), entityTitle)}<span id="count" class="muted"></span></div>
${rows.length === 0 ? `<p class="muted">No use case.</p>` : `<div class="scroll"><table><thead><tr>${heads.map((h) => `<th><button type="button">${esc(h)}</button></th>`).join("")}</tr></thead><tbody id="rows">${rows.map(tr).join("")}</tbody></table></div>`}`;
    return [{ key: "complexity", file: "complexity.html", label: "Complexity", title: "Complexity of use cases", body, css: complexityCss, script: complexityScript }];
  },
};
