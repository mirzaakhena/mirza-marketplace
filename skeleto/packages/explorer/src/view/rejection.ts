import type { App, FlowNode, UseCase } from "../type.js";
import { esc, pageHead, linkify, type View } from "./page.js";
import { factsOf } from "./sequence.js";

/** One `throw` a built use case can reach, worded for a business reader. */
export type Rejection = { useCase: UseCase; line: number; title: string; condition: string; worded: boolean; error: string };

type Branch = { label: string; worded: boolean };

/**
 * Every `throw` in the flow of a use case, once, in the order written. The condition is the chain of branches it sits in (an `if`, `else`, `case`, `catch`); a throw outside every
 * branch is unconditional. A rule is worded when a `// Step:` comment sits on the throw or on the branch it is in; its title is then that Step, otherwise the text the code gives.
 */
export function rejectionsOf(useCase: UseCase): Rejection[] {
  const found: Rejection[] = [];
  const walk = (nodes: FlowNode[], within: Branch[]): void => {
    for (const n of nodes) {
      if (n.kind === "throw") {
        const wording = within.filter((b) => b.worded).at(-1);
        const title = n.worded === true ? n.text : (wording?.label ?? n.text);
        found.push({ useCase, line: n.line, title, condition: within.length === 0 ? "always" : within.map((b) => b.label).join(" and "), worded: n.worded === true || wording !== undefined, error: n.error ?? "" });
      } else if (n.kind === "loop") walk(n.body, within);
      else if (n.kind === "alt") for (const b of n.branches) walk(b.body, [...within, { label: b.label, worded: b.worded === true }]);
    }
  };
  walk(useCase.flow, []);
  return found;
}

/** A use case that is not built yet only throws "not built yet"; that is a gap, not a rule, and the Sequence page draws no flow for it either. */
function rulesOf(app: App): Rejection[] {
  return app.useCases.filter((u) => !u.planned && !u.skeleton).flatMap(rejectionsOf);
}

const rejectionCss = `
.filters{display:flex;flex-wrap:wrap;gap:.5em;align-items:center;margin:0 0 1em}
.filters input,.filters select{font:inherit;border:1px solid var(--line);background:var(--node);color:var(--fg);border-radius:.5em;padding:.25em .7em;max-width:100%}
.filters label{display:inline-flex;gap:.3em;align-items:center}
tr[hidden]{display:none}tr.grp th{text-align:left;background:var(--node);padding-top:.7em}.flag{color:var(--timed);font-weight:600}
`;

const rejectionScript = `
(() => {
  const body = document.getElementById("rows"), rows = [...body.children];
  const q = document.getElementById("q"), actor = document.getElementById("f-actor"), entity = document.getElementById("f-entity"), group = document.getElementById("f-group"), bare = document.getElementById("f-bare");
  const count = document.getElementById("count");
  const apply = () => {
    const shown = rows.filter((r) => (q.value === "" || r.dataset.text.includes(q.value.toLowerCase())) && (actor.value === "" || r.dataset.actor === actor.value)
      && (entity.value === "" || r.dataset.entities.split("|").includes(entity.value)) && (!bare.checked || r.dataset.worded === "no"));
    count.textContent = shown.length + " of " + rows.length + " rules";
    const out = [];
    const key = (r) => (group.value === "entity" ? r.dataset.entity : r.dataset.useCase);
    for (const k of group.value === "" ? [""] : [...new Set(shown.map(key))].sort()) {
      const mine = group.value === "" ? shown : shown.filter((r) => key(r) === k);
      if (group.value !== "") { const tr = document.createElement("tr"), th = document.createElement("th"); tr.className = "grp"; th.colSpan = 5; th.textContent = (k || "(no entity)") + " · " + mine.length; tr.appendChild(th); out.push(tr); }
      out.push(...mine);
    }
    body.replaceChildren(...out);
  };
  [q, actor, entity, group, bare].forEach((e) => e.addEventListener("input", apply));
  apply();
})();`;

export const rejectionView: View = {
  key: "rejections",
  cards: (app) => {
    const rules = rulesOf(app);
    return [{ href: "rejections.html", label: "Rejections", summary: `${rules.length} rules that refuse · ${rules.filter((r) => !r.worded).length} without business wording yet` }];
  },
  pages: (app, links) => {
    const rules = rulesOf(app).map((r) => ({ r, f: factsOf(app, r.useCase) }));
    const bare = rules.filter((x) => !x.r.worded).length;
    const distinct = (pick: (x: (typeof rules)[number]) => string[]): string[] => [...new Set(rules.flatMap(pick))].sort();
    const entityTitle = (name: string): string => app.entities.find((e) => e.name === name)?.title || name;
    const select = (id: string, all: string, options: [string, string][]): string => `<select id="${id}" aria-label="${esc(all)}"><option value="">${esc(all)}</option>${options.map(([v, t]) => `<option value="${esc(v)}">${esc(t)}</option>`).join("")}</select>`;
    const tr = ({ r, f }: (typeof rules)[number]): string => {
      const where = `${r.useCase.file}:${r.line}`;
      // a click on the rule opens the sequence of its use case with this branch marked (`#<use case>/<line>`)
      const title = links.has("sequence") ? `<a href="sequence.html#${esc(r.useCase.name)}/${r.line}" title="Open the sequence at this branch">${linkify(r.title)}</a>` : linkify(r.title);
      const first = f.entities[0] ?? "";
      return `<tr data-actor="${esc(f.actor)}" data-entities="${esc(f.entities.join("|"))}" data-entity="${esc(first === "" ? "" : entityTitle(first))}" data-use-case="${esc(r.useCase.title)}" data-worded="${r.worded ? "yes" : "no"}" data-text="${esc(`${r.title} ${r.condition} ${r.error} ${r.useCase.title} ${r.useCase.name} ${where}`.toLowerCase())}">`
        + `<td>${title}${r.worded ? "" : ' <span class="flag">no business wording yet</span>'}</td><td>${linkify(r.condition)}</td><td>${r.error === "" ? "" : `<code>${esc(r.error)}</code>`}</td>`
        + `<td>${linkify(r.useCase.title)} <span class="muted"><code>${esc(r.useCase.name)}</code></span></td><td><code>${esc(where)}</code></td></tr>`;
    };
    const warning = bare === 0 ? "" : `<p class="warn">${bare} of ${rules.length} rules have no business wording yet: no <code>// Step:</code> comment sits on the <code>throw</code> or on the <code>if</code> above it, so the page can only show the code.</p>`;
    const filters = `<div class="filters"><input id="q" type="search" placeholder="Search rules" aria-label="Search rules">${select("f-actor", "All actors", distinct((x) => [x.f.actor]).map((a) => [a, a]))}${select("f-entity", "All entities", distinct((x) => x.f.entities).map((e) => [e, entityTitle(e)]))}`
      + `${select("f-group", "No grouping", [["entity", "Group by entity"], ["useCase", "Group by use case"]])}<label><input id="f-bare" type="checkbox"> without wording only</label><span id="count" class="muted"></span></div>`;
    const heads = ["Rule", "Condition", "Error", "Use case", "Where"];
    const table = `<div class="scroll"><table><thead><tr>${heads.map((h) => `<th>${h}</th>`).join("")}</tr></thead><tbody id="rows">${rules.map(tr).join("")}</tbody></table></div>`;
    const body = `${pageHead("Rules that refuse", `<p>Every <code>throw</code> a use case can reach, with the condition it sits under. Read from the code; throws inside domain functions are not followed. Open a rule to see its use case at that branch.</p>`)}${warning}${
      rules.length === 0 ? '<p class="muted">No rule that refuses was found.</p>' : `${filters}${table}`}`;
    return [{ key: "rejections", file: "rejections.html", label: "Rejections", title: "Rules that refuse", body, css: rejectionCss, script: rules.length === 0 ? undefined : rejectionScript }];
  },
};
