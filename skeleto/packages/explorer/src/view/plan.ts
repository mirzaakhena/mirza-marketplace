import { PHASES, STATUSES, planOf, unclassifiedAreas, type PlanItem, type Status } from "../plan.js";
import { actorLabel } from "./index.js";
import { esc, pageHead, type View } from "./page.js";
import { tabScript } from "./style.js";

const CSS = `
.sum{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(8em,100%),1fr));gap:.6em;margin:.5em 0 1em}.sum div{border:1px solid var(--line);border-radius:.7em;padding:.5em .8em;background:var(--node)}.sum b{display:block;font-size:1.3em}.sum span{color:var(--muted);font-size:.85em}
.badge{display:inline-block;border:1px solid var(--line);border-radius:.5em;padding:0 .5em;font-size:.85em;white-space:nowrap}.s-Planned{color:var(--plan)}.s-Built{color:var(--accent)}.s-Failing{color:var(--bad);border-color:var(--bad);font-weight:600}.s-Proven{color:var(--good);border-color:var(--good)}
td.n{color:var(--muted);width:1%}
.progress{border:1px solid var(--line);border-radius:.7em;padding:.6em .9em;background:var(--node);margin:.5em 0 1em}.progress .row{display:flex;justify-content:space-between;gap:1em;align-items:baseline}.progress b{font-size:1.3em}
.bar{height:.9em;border-radius:.5em;background:var(--line);overflow:hidden;margin-top:.4em}.bar i{display:block;height:100%;background:var(--good);border-radius:.5em 0 0 .5em}.bar i.all{border-radius:.5em}
`;
/** A link in the phase table to the tab the address already names fires no hashchange (another tab may be open), so one is sent. Runs after `tabScript`, in the page, so it is text. */
const planScript = `
document.addEventListener("click", (e) => { const link = e.target.closest('a[href^="#"]'); if (link && link.hash === location.hash) window.dispatchEvent(new HashChangeEvent("hashchange")); });`;
const COLOURS = `:root{--bad:#c62828;--good:#2e7d32}@media (prefers-color-scheme:dark){:root:not([data-theme=light]){--bad:#ff7b72;--good:#56d364}}:root[data-theme=dark]{--bad:#ff7b72;--good:#56d364}`;

const slug = (phase: string): string => phase.replace(/ /g, "-");

/** The plan: every use case in the order of work (DEV-22), with where it stands. All of it is computed from the code and the result files at every build; nothing is written by hand. */
export const planView: View = {
  key: "plan",
  cards: (app, _unproven, results) => {
    const items = planOf(app, results, new Set());
    return [{ href: "plan.html", label: "Plan", summary: `${items.length} use cases in the order of work; ${items.filter((i) => i.status === "Planned").length} still skeletons`, hot: items.some((i) => i.status === "Failing") }];
  },
  pages: (app, links) => {
    const items = planOf(app, links.results, links.mirrored);
    const link = (u: PlanItem["useCase"]): string => (links.has("sequence") ? `<a href="sequence.html#${esc(u.name)}">${esc(u.title)}</a>` : esc(u.title));
    const count = (list: PlanItem[], status: Status): number => list.filter((i) => i.status === status).length;
    const done = items.filter((i) => i.done).length;
    // 100% when no use case is "Not built yet" any more: the same meaning as the Actors page (a skeleton, `planned` or `skeleton`)
    const unbuilt = items.filter((i) => i.useCase.planned || i.useCase.skeleton).length;
    const percent = items.length === 0 ? 100 : Math.floor(((items.length - unbuilt) / items.length) * 100);
    const progress = `<div class="progress"><div class="row"><span>Progress: ${items.length - unbuilt} of ${items.length} use cases built</span><b>${percent}%</b></div><div class="bar" role="progressbar" aria-label="Build progress" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${percent}"><i${percent === 100 ? ' class="all"' : ""} style="width:${percent}%"></i></div><span class="muted">${unbuilt === 0 ? "Nothing is Not built yet." : `${unbuilt} Not built yet.`} 100% means every use case is built.</span></div>`;
    const { areas, loose } = unclassifiedAreas(app);
    const warnings = [
      ...(areas.length === 0 ? [] : [`${areas.length === 1 ? "The area" : "The areas"} ${areas.map((a) => `<code>${esc(a.name)}</code>`).join(", ")} ${areas.length === 1 ? "has" : "have"} no area file or no valid class (Core, Supporting or Generic), so ${areas.length === 1 ? "its" : "their"} use cases are in the last phase, Unclassified.`]),
      ...(loose === 0 ? [] : [`${loose} use ${loose === 1 ? "case is" : "cases are"} outside any area folder, so in the last phase, Unclassified.`]),
    ];
    const summary = `<div class="sum"><div><b>${items.length}</b><span>use cases</span></div><div><b>${done}</b><span>done (proven, or built and tested with nothing to prove)</span></div>${STATUSES.map((s) => `<div><b class="s-${s}">${count(items, s)}</b><span>${s}</span></div>`).join("")}</div>`;
    const phaseTable = `<div class="scroll"><table><thead><tr><th>Phase</th><th>Use cases</th>${STATUSES.map((s) => `<th>${s}</th>`).join("")}</tr></thead><tbody>${PHASES.map((phase) => {
      const list = items.filter((i) => i.phase === phase);
      return `<tr><td><a href="#${slug(phase)}">${phase}</a></td><td>${list.length}</td>${STATUSES.map((s) => `<td>${count(list, s)}</td>`).join("")}</tr>`;
    }).join("")}</tbody></table></div>`;
    const firstFilled = PHASES.find((phase) => items.some((i) => i.phase === phase));
    const tabs = `<div class="tabs" role="tablist">${PHASES.map((phase) => `<button role="tab" data-tab="${slug(phase)}"${phase === firstFilled ? ' data-first="1"' : ""} aria-selected="false">${phase}<span class="n">${items.filter((i) => i.phase === phase).length}</span></button>`).join("")}</div>`;
    const section = (phase: (typeof PHASES)[number]): string => {
      const list = items.filter((i) => i.phase === phase);
      const rows = list.map((i, index) => `<tr id="${esc(i.useCase.name)}"><td class="n">${index + 1}</td><td>${link(i.useCase)}<br><code>${esc(i.useCase.name)}</code></td><td>${esc(i.area || "none")}</td><td>${esc(actorLabel(i.useCase.data.actor))}</td><td><span class="badge s-${i.status}">${i.status}</span>${i.reason === undefined ? "" : `<br><span class="${i.status === "Failing" ? "s-Failing" : "muted"}">${esc(i.reason)}</span>`}</td></tr>`);
      return `<section id="${slug(phase)}" data-tab="${slug(phase)}"><h2>${phase} <span class="muted">${list.length}</span></h2>${list.length === 0 ? `<p class="muted">Nothing in this phase.</p>` : `<div class="scroll"><table><thead><tr><th>#</th><th>Use case</th><th>Area</th><th>Actor</th><th>Status</th></tr></thead><tbody>${rows.join("")}</tbody></table></div>`}</section>`;
    };
    const body = `${pageHead("Plan", `<p>Every use case in the order of work: Core, then Supporting, then Generic, queries before commands (a command is a use case marked <code>@Transaction</code>). Inside a phase a query follows its area and name, and a command follows the state map (birth, main path, branch), then its area and name. Computed from the code and the transition test results at every build.</p>`)}
${warnings.map((w) => `<p class="warn">${w}</p>`).join("")}${progress}${summary}${phaseTable}${tabs}
${PHASES.map(section).join("")}`;
    return [{ key: "plan", file: "plan.html", label: "Plan", title: "Plan", body, css: COLOURS + CSS, script: `${tabScript}${planScript}` }];
  },
};
