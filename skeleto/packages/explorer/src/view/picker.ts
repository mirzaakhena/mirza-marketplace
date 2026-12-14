import { esc } from "./page.js";

/**
 * The states page: the menu on the left chooses one state type, the actor buttons of that state type light up one actor's moves and fade the rest.
 * Both choices are in the address (`#LoanStage&actor=Name`) so a link or a reload keeps them. Runs in the page, so it is text.
 */
export const actorScript = `
(() => {
  const tabs = [...document.querySelectorAll("[role=tab][data-state]")], panels = [...document.querySelectorAll("section[data-state]")];
  if (tabs.length === 0) return;
  const list = (el) => { try { return JSON.parse(el.dataset.actors ?? "[]"); } catch (e) { return []; } };
  const read = () => {
    let state = "", actor = "";
    for (const part of location.hash.slice(1).split("&")) { if (part.startsWith("actor=")) actor = decodeURIComponent(part.slice(6)); else if (part !== "") state = decodeURIComponent(part); }
    return { state: panels.some((p) => p.dataset.state === state) ? state : panels[0].dataset.state, actor };
  };
  const show = (state, wanted) => {
    const panel = panels.find((p) => p.dataset.state === state);
    const actor = [...panel.querySelectorAll("button[data-actor]")].some((b) => b.dataset.actor === wanted) ? wanted : "";
    panels.forEach((p) => { p.hidden = p !== panel; });
    tabs.forEach((t) => t.setAttribute("aria-selected", String(t.dataset.state === state)));
    document.querySelectorAll(".canvas svg").forEach((svg) => {
      svg.classList.toggle("pick", actor !== "");
      svg.querySelectorAll(".e,.snode").forEach((el) => el.classList.toggle("mine", actor !== "" && list(el).includes(actor)));
    });
    document.querySelectorAll("tr[data-actor]").forEach((row) => { row.classList.toggle("faded", actor !== "" && row.dataset.actor !== actor); });
    document.querySelectorAll("button[data-actor]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.actor === actor)));
    document.querySelectorAll("button[data-clear]").forEach((b) => b.setAttribute("aria-pressed", String(actor === "")));
    return actor;
  };
  const apply = () => { const now = read(); show(now.state, now.actor); };
  const set = (state, actor) => { const shown = show(state, actor); history.replaceState(null, "", location.pathname + location.search + "#" + encodeURIComponent(state) + (shown === "" ? "" : "&actor=" + encodeURIComponent(shown))); };
  tabs.forEach((t) => t.addEventListener("click", () => set(t.dataset.state, read().actor)));
  document.querySelectorAll("button[data-actor]").forEach((b) => b.addEventListener("click", () => set(read().state, b.getAttribute("aria-pressed") === "true" ? "" : b.dataset.actor)));
  document.querySelectorAll("button[data-clear]").forEach((b) => b.addEventListener("click", () => set(read().state, "")));
  window.addEventListener("hashchange", apply);
  document.querySelectorAll(".picker").forEach((p) => { p.hidden = false; }); apply();
})();`;

export const actorCss = `
.picker{display:flex;flex-wrap:wrap;gap:.5em;margin:1em 0}.picker button{font:inherit;padding:.3em .8em;border:1px solid var(--fg);border-radius:1em;background:var(--node);color:var(--fg);cursor:pointer}
.picker button[aria-pressed=true]{background:var(--fg);color:var(--bg)}
svg.pick .e{opacity:.1}svg.pick .e.mine{opacity:1}svg.pick .e.mine .wire{stroke-width:2.8}svg.pick .snode{opacity:.3}svg.pick .snode.mine{opacity:1}
tr.faded{opacity:.35}
`;

/** The actor picker, hidden until its script runs so that a page without script shows no buttons that do nothing; none when there is no actor to pick. */
export function pickerHtml(actors: string[]): string {
  return actors.length === 0 ? "" : `<div class="picker" role="group" aria-label="Actor" hidden><button type="button" data-clear="1" aria-pressed="true">Everyone</button>${actors.map((a) => `<button type="button" data-actor="${esc(a)}" aria-pressed="false">${esc(a)}</button>`).join("")}</div>`;
}
