import type { App } from "../type.js";
import { esc, pageHead, type View } from "./page.js";
import { tabScript } from "./style.js";

/** `anyone` is the one actor name that is not a person; every other actor is shown as written. */
export function actorLabel(actor: unknown): string {
  return actor === "anyone" ? "Anyone" : typeof actor === "string" && actor !== "" ? actor : "?";
}

/** The build status filter sits over the tabs' tables and holds for every tab at once. It is hidden until its script runs, so a page without script shows no button that does nothing. */
const statusCss = `.status{display:flex;flex-wrap:wrap;align-items:center;gap:.4em;margin:.6em 0}.status[hidden]{display:none}.status button{font:inherit;border:1px solid var(--line);background:var(--node);color:var(--fg);border-radius:1em;padding:.2em .8em;cursor:pointer}
.status button[aria-pressed=true]{background:var(--fg);color:var(--bg);border-color:var(--fg)}td.c-status{white-space:nowrap}`;

/** Shows the rows of one build status in every tab; a tab left without a row says so in place of its table. Runs in the page, so it is text. */
const statusScript = `
(() => {
  const bar = document.querySelector(".status"); if (bar === null) return;
  const buttons = [...bar.querySelectorAll("button[data-show]")], panels = [...document.querySelectorAll("section[data-tab]")];
  const nothing = { built: "No use case of this actor is built yet.", planned: "Every use case of this actor is built." };
  const show = (want) => {
    buttons.forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.show === want)));
    panels.forEach((panel) => {
      let left = 0;
      panel.querySelectorAll("tr[data-status]").forEach((row) => { row.hidden = want !== "all" && row.dataset.status !== want; if (!row.hidden) left++; });
      panel.querySelector(".scroll").hidden = left === 0;
      const none = panel.querySelector("p.none"); none.hidden = left > 0; none.textContent = left > 0 ? "" : nothing[want];
    });
  };
  buttons.forEach((b) => b.addEventListener("click", () => show(b.dataset.show)));
  bar.hidden = false; show("all");
})();`;

const statusBar = `<div class="status" role="group" aria-label="Build status" hidden><span class="muted">Status</span>${[["all", "All"], ["built", "Built"], ["planned", "Not built yet"]].map(([value, label]) => `<button type="button" data-show="${value}" aria-pressed="${value === "all"}">${label}</button>`).join("")}</div>`;

/** The index is the Actors page: one tab per actor, each a table of that actor's use cases. The other views are reached from the top bar, so no cards here. */
export const indexView: View = {
  key: "index",
  cards: () => [{ href: "index.html", label: "Actors", summary: "" }],
  pages: (app: App, links) => {
    const groups = new Map<string, App["useCases"]>();
    for (const useCase of app.useCases) groups.set(actorLabel(useCase.data.actor), [...(groups.get(actorLabel(useCase.data.actor)) ?? []), useCase]);
    const useCaseLink = (name: string, title: string): string => (links.has("sequence") ? `<a href="sequence.html#${esc(name)}">${esc(title)}</a>` : esc(title));
    const actors = [...groups.keys()].sort();
    const tab = (i: number): string => `actor-${i}`;
    const row = (u: App["useCases"][number]): string => {
      const unbuilt = u.planned || u.skeleton;
      return `<tr data-status="${unbuilt ? "planned" : "built"}"><td>${useCaseLink(u.name, u.title)}</td><td><code>${esc(u.name)}</code></td><td class="c-status">${unbuilt ? '<span class="warn">Not built yet</span>' : "Built"}</td></tr>`;
    };
    const body = `${pageHead("Actors", `<p>Every page is read from the code. ${app.entities.length} entities, ${app.states.length} states, ${app.useCases.length} use cases, ${app.gateways.length} gateways.</p>`)}
${actors.length === 0 ? `<p class="muted">No use case.</p>` : `<div class="tabs" role="tablist">${actors.map((a, i) => `<button role="tab" data-tab="${tab(i)}"${i === 0 ? ' data-first="1"' : ""} aria-selected="false">${esc(a)}<span class="n">${groups.get(a)?.length ?? 0}</span></button>`).join("")}</div>
${statusBar}
${actors.map((a, i) => `<section data-tab="${tab(i)}"><div class="scroll"><table><thead><tr><th>Use case</th><th>Name</th><th>Status</th></tr></thead><tbody>${(groups.get(a) ?? []).map(row).join("")}</tbody></table></div><p class="muted none" hidden></p></section>`).join("")}`}`;
    return [{ key: "index", file: "index.html", label: "Actors", title: "Actors", body, css: statusCss, script: actors.length === 0 ? undefined : `${tabScript}${statusScript}` }];
  },
};
