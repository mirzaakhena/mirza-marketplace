import type { App, Area, UseCase } from "../type.js";
import { actorLabel } from "./index.js";
import { esc, pageHead, linkify, type View } from "./page.js";
import { tabScript } from "./style.js";

const CLASSES = ["Core", "Supporting", "Generic"];

/** The area a use case sits in: the folder right under `usecase/` that holds its file. */
export function areaOf(app: App, useCase: UseCase): Area | undefined {
  return app.areas.find((area) => useCase.file.startsWith(`${area.folder}/`));
}

/** How the class of an area is written wherever it is shown; a class that is missing or not known is shown as it is, and `check` is what reports it. */
export function classLabel(area: Area): string {
  return area.class ?? "no class";
}

/** Rows that stay short while closed, so all areas of a tab fit on one screen. `.tabs` sets `display`, which would beat the `hidden` attribute, hence the last rule. */
const areaCss = `b.class{font-size:.7em;border:1px solid var(--line);border-radius:.5em;padding:.1em .6em;vertical-align:middle}p.reason{white-space:normal}
details.area{border:1px solid var(--line);border-radius:.7em;margin:.5em 0;padding:0 1em}details.area>summary{cursor:pointer;padding:.6em 0}details.area>summary h2{display:inline;margin:0 .6em 0 .3em;font-size:1.05em}details.area>summary:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
details.area[open]{padding-bottom:.4em}details.area[open]>summary{border-bottom:1px solid var(--line);margin-bottom:.6em}.tabs[hidden]{display:none}`;

/**
 * The actor tabs inside each area, and a link to an area opening its row. Each area keeps its own choice, so its buttons carry no `data-tab`, which belongs to the class tabs.
 * Without script the tabs stay hidden and every actor shows under its own heading. Runs in the page, so it is text; it follows `tabScript`, which has shown the class tab by then.
 */
const areaScript = `
(() => {
  document.querySelectorAll("details.area").forEach((area) => {
    const bar = area.querySelector(".tabs"); if (bar === null) return;
    const tabs = [...bar.querySelectorAll("button[data-actor]")], panels = [...area.querySelectorAll("div[data-actor]")];
    const show = (id) => { panels.forEach((p) => { p.hidden = p.dataset.actor !== id; }); tabs.forEach((t) => t.setAttribute("aria-selected", String(t.dataset.actor === id))); };
    tabs.forEach((t) => t.addEventListener("click", () => show(t.dataset.actor)));
    panels.forEach((p) => { p.querySelector("h4").hidden = true; });
    bar.hidden = false; show(tabs[0].dataset.actor);
  });
  const fromHash = () => { const el = document.getElementById(decodeURIComponent(location.hash.slice(1))); const area = el && el.closest("details.area"); if (area) { area.open = true; el.style.scrollMarginTop = (document.querySelector("nav.top").offsetHeight + 8) + "px"; el.scrollIntoView(); } };
  window.addEventListener("hashchange", fromHash); fromHash();
})();`;

/** The areas: each a row that opens to its class, the reason, the owner decisions written in its file, and its use cases by actor; an area without use cases is assumed to exist already. */
export const areaView: View = {
  key: "areas",
  cards: (app) => {
    const count = (name: string): number => app.areas.filter((area) => area.class === name).length;
    const summary = app.areas.length === 0 ? "No area file yet." : `${app.areas.length} ${app.areas.length === 1 ? "area" : "areas"}: ${count("Core")} Core, ${count("Supporting")} Supporting, ${count("Generic")} Generic`;
    return [{ href: "areas.html", label: "Areas", summary }];
  },
  pages: (app, links) => {
    const link = (u: UseCase): string => (links.has("sequence") ? `<a href="sequence.html#${esc(u.name)}">${esc(u.title)}</a>` : esc(u.title));
    const item = (u: UseCase): string => `<li>${link(u)}${u.planned ? ' <span class="muted">(not built yet)</span>' : ""}</li>`;
    // Groups are sorted by label like the tabs of the Actors page, so both pages list the actors in one order.
    const byActor = (list: UseCase[]): string => {
      const groups = new Map<string, UseCase[]>();
      for (const u of list) groups.set(actorLabel(u.data.actor), [...(groups.get(actorLabel(u.data.actor)) ?? []), u]);
      const actors = [...groups.keys()].sort();
      const count = (a: string): number => groups.get(a)?.length ?? 0;
      const tabs = actors.map((a, i) => `<button type="button" role="tab" data-actor="${i}" aria-selected="false">${esc(a)}<span class="n">${count(a)}</span></button>`).join("");
      const panels = actors.map((a, i) => `<div role="tabpanel" data-actor="${i}"><h4>${esc(a)} <span class="muted">${count(a)}</span></h4><ul class="plain">${(groups.get(a) ?? []).map(item).join("")}</ul></div>`).join("");
      return `<div class="tabs" role="tablist" aria-label="Actor" hidden>${tabs}</div>${panels}`;
    };
    const section = (area: Area): string => {
      const useCases = app.useCases.filter((u) => areaOf(app, u) === area);
      const decisions = app.markers.filter((m) => m.kind === "Decision" && m.file === area.file);
      return `<details class="area" id="${esc(area.name)}"><summary><h2>${esc(area.title || area.name)} <span class="muted id">${esc(area.name)}</span> <b class="class">${esc(classLabel(area))}</b></h2><span class="muted">${useCases.length} ${useCases.length === 1 ? "use case" : "use cases"}</span></summary>
${area.file === undefined ? `<p class="warn">This folder has no area file.</p>` : area.description === "" ? `<p class="muted">No reason written.</p>` : `<p class="reason">${linkify(area.description).replace(/\n/g, "<br>")}</p>`}
${decisions.length === 0 ? "" : `<h3>Decisions</h3><ul class="plain">${decisions.map((m) => `<li><code class="id">${esc(m.id ?? "")}</code> ${linkify(m.text)}${m.decision === undefined ? "" : ` <b>=></b> ${linkify(m.decision)}`}</li>`).join("")}</ul>`}
<h3>Use cases</h3>${useCases.length === 0 ? `<p class="muted">No use cases yet, assumed to exist.</p>` : byActor(useCases)}</details>`;
    };
    // An area whose class is missing or not one of the three still gets a tab, so it cannot drop out of sight; that tab shows only when it has something.
    const tabs = [...CLASSES.map((id) => ({ id, label: id, list: app.areas.filter((a) => a.class === id) })), { id: "none", label: "No class", list: app.areas.filter((a) => !CLASSES.includes(a.class ?? "")) }].filter((t) => t.id !== "none" || t.list.length > 0);
    const firstFilled = tabs.find((t) => t.list.length > 0)?.id;
    const nav = `<div class="tabs" role="tablist">${tabs.map((t) => `<button role="tab" data-tab="${t.id}"${t.id === firstFilled ? ' data-first="1"' : ""} aria-selected="false">${t.label}<span class="n">${t.list.length}</span></button>`).join("")}</div>`;
    const panels = tabs.map((t) => `<section data-tab="${t.id}">${t.list.length === 0 ? `<p class="muted">No ${t.id === "none" ? "unclassified" : t.label} area yet.</p>` : t.list.map(section).join("")}</section>`).join("");
    const body = `${pageHead("Areas", `<p>Each folder under <code>usecase/</code> is an area, classified Core, Supporting or Generic in its own file, <code>usecase/&lt;area&gt;/&lt;area&gt;.ts</code>. Read from those comments.</p>`)}${app.areas.length === 0 ? `<p class="muted">No area folder.</p>` : nav + panels}`;
    return [{ key: "areas", file: "areas.html", label: "Areas", title: "Areas", body, script: `${tabScript}${areaScript}`, css: areaCss }];
  },
};
