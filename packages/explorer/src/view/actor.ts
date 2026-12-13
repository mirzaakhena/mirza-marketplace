import type { App } from "../type.js";
import { esc, pageHead, type Card, type Page, type View } from "./page.js";
import { modelOf, sectionOf, stateCss, stateLegend } from "./state.js";
import { actorCss, actorScript } from "./picker.js";
import { focusScript, panZoomCss, panZoomScript, wireCss } from "./style.js";

/** Actors of every move of every state, in the order they first appear; Anyone and Time are actors like the others. */
function actorsOf(app: App): string[] {
  return [...new Set(app.states.flatMap((s) => modelOf(app, s).transitions.map((t) => t.actor)))].sort();
}

const FILE = "states.html";

/** Every state type on one page: a menu of their titles on the left and, on the right, the diagram, the numbered table and the notes of the chosen one, with a choice of actor
 * that lights up only that actor's moves. The state type is named in the address (`states.html#LoanStage`); none named means the first. Drawn from the code alone. */
export const actorView: View = {
  key: "allstates",
  cards: (app): Card[] => app.states.every((s) => s.members.length === 0) ? [] : [{ href: FILE, label: "State", summary: `Every state map, with a choice of actor to see which moves it can make · ${actorsOf(app).length} actors` }],
  pages: (app): Page[] => {
    const states = app.states.filter((s) => s.members.length > 0);
    if (states.length === 0) return [];
    const menu = states.map((s) => `<button role="tab" data-state="${esc(s.name)}" aria-selected="false">${esc(s.title || s.name)}</button>`).join("");
    const body = `${pageHead("States", `<p>Pick a state type on the left to see its diagram, its transitions and its states. Pick an actor to light up the moves it can make and fade every other move and every state it cannot reach or leave. Read from the code; Anyone is an actor like the rest, and Time stands for moves the clock makes.</p>${stateLegend}`)}
<div class="states-layout"><div class="tabs" role="tablist" aria-orientation="vertical">${menu}</div><div class="states-panels">${states.map((s) => sectionOf(app, s)).join("")}</div></div>`;
    const css = `${panZoomCss}${wireCss}${actorCss}${stateCss}
.states-layout{display:grid;grid-template-columns:minmax(12em,18em) minmax(0,1fr);gap:1.2em;align-items:start}
.states-layout .tabs{flex-direction:column;flex-wrap:nowrap;align-items:stretch;gap:.3em;margin:0;position:sticky;top:.5em;max-height:calc(100vh - 1em);overflow-y:auto}
.states-layout .tabs button{text-align:left;width:100%}.states-panels>section>h2{margin-top:0}.states-panels h3{margin-top:1.4em}
@media (max-width:46em){.states-layout{grid-template-columns:minmax(0,1fr)}.states-layout .tabs{position:static;max-height:16em}}`;
    return [{ key: "allstates", file: FILE, label: "States", title: "States", body, css, script: `${focusScript}${panZoomScript}${actorScript}` }];
  },
};
