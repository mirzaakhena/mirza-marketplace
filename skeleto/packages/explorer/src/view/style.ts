/**
 * The dark values of some colour tokens, for both ways to be dark: the system says so and the reader has not chosen light, or the reader chose dark (`data-theme` on `<html>`, set by `themeHead`).
 * Every page's colours go through this, so no colour is readable in one theme only.
 */
export function dark(vars: string): string {
  return `@media (prefers-color-scheme:dark){:root:not([data-theme=light]){${vars}}}:root[data-theme=dark]{${vars}}`;
}

/** Styles shared by every page: colour tokens (light, and dark by the reader's own setting), the page frame, the top bar, tabs and tables. No fixed widths: everything wraps or scrolls inside its own box. */
export const baseCss = `
:root{color-scheme:light dark;--bg:#fafaf8;--fg:#1d2733;--muted:#68717d;--node:#fff;--line:#c8cdd4;--accent:#1f6feb;--timed:#b45309;--plan:#8a8f98}
${dark("--bg:#14171c;--fg:#e6e9ee;--muted:#98a1ad;--node:#1c2129;--line:#3a4250;--accent:#6aa2ff;--timed:#f0a85c;--plan:#7a828d")}
:root[data-theme=light]{color-scheme:light}:root[data-theme=dark]{color-scheme:dark}
*{box-sizing:border-box}
body{margin:0;background:var(--bg);color:var(--fg);font:15px/1.5 system-ui,sans-serif;overflow-wrap:break-word}main{max-width:75em;margin:0 auto;padding:1.5em 1em}
h1{font-size:1.45em;margin:0 0 .2em}h2{font-size:1.2em;margin:1.6em 0 .5em}h3{font-size:1em;margin:1em 0 .2em}p.sub{color:var(--muted);margin:0 0 1.2em}
a{color:var(--accent)}.muted{color:var(--muted)}.warn{color:var(--timed)}code{font-size:.9em}code.id{white-space:nowrap;overflow-wrap:normal}
.scroll{overflow-x:auto}table{border-collapse:collapse;width:100%;font-size:.93em}td,th{border-bottom:1px solid var(--line);padding:.4em .6em;text-align:left;vertical-align:top}th{color:var(--muted);font-weight:600}
tr:target td{background:color-mix(in srgb,var(--accent) 14%,transparent)}
nav.top{position:sticky;top:0;z-index:20;display:flex;align-items:center;flex-wrap:wrap;gap:.15em;padding:.3em 1em;background:var(--bg);border-bottom:1px solid var(--line);font-size:.93em}
nav.top a{color:var(--fg);text-decoration:none;padding:.4em .8em;border-radius:.5em}
nav.top a:hover{background:var(--line)}nav.top a.brand{font-weight:700;margin-right:.5em}nav.top a.on{background:var(--line);font-weight:600}
.pagehead{position:relative;display:flex;flex-wrap:wrap;gap:.3em 1em;align-items:center;margin:0 0 .8em}.pagehead h1{margin:0}
details.about-box summary{font:inherit;border:1px solid var(--line);background:var(--node);color:var(--fg);border-radius:.5em;padding:.25em .7em;cursor:pointer;list-style:none}details.about-box summary::-webkit-details-marker{display:none}
details.about-box[open] summary{border-color:var(--accent);color:var(--accent)}
details.about-box>div{position:absolute;top:calc(100% + .4em);left:0;z-index:10;display:flex;flex-direction:column;gap:.6em;padding:.8em;inline-size:min(40em,100%);max-height:60vh;overflow:auto;border:1px solid var(--line);border-radius:.7em;background:var(--node);box-shadow:0 6px 20px rgba(0,0,0,.12);font-size:.93em}
details.about-box p,details.about-box .legend{margin:0}
.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(16em,100%),1fr));gap:.8em}
.card{display:block;border:1px solid var(--line);border-radius:.8em;padding:.9em 1em;background:var(--node);color:inherit;text-decoration:none}.card:hover{border-color:var(--accent)}.card b{display:block;font-size:1.05em}.card span{color:var(--muted);font-size:.87em}.card.hot{border-color:var(--timed)}
nav.top button.theme{margin-left:auto;font:inherit;border:1px solid var(--line);background:var(--node);color:var(--fg);border-radius:.5em;padding:.3em .8em;cursor:pointer}nav.top button.theme:hover{border-color:var(--accent)}nav.top button.theme:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
ul.plain{margin:.2em 0 .8em;padding-left:1.3em}

.tabs{display:flex;flex-wrap:wrap;gap:.4em;margin:1.2em 0 .6em}.tabs button{font:inherit;border:1px solid var(--line);background:var(--node);color:var(--fg);border-radius:.6em;padding:.3em .8em;cursor:pointer}
.tabs button[aria-selected=true]{border-color:var(--accent);font-weight:600}.tabgroup{display:flex;flex-wrap:wrap;align-items:center;gap:.4em}.tabgroup{margin-right:1.2em}.tabs .gl{color:var(--muted);font-size:.87em;font-weight:600}.tabs .n{color:var(--muted);margin-left:.4em}
`;

/** The frame that pans and zooms a diagram: a stage inside a canvas, and the toolbar over it. Pages with a diagram add this and `panZoomScript`. */
export const panZoomCss = `
.canvas{position:relative;overflow:hidden;cursor:grab;user-select:none;touch-action:none;border:1px solid var(--line);border-radius:.8em;background:var(--node)}.canvas.dragging{cursor:grabbing}.stage{transform-origin:0 0;width:max-content}.stage svg{display:block}
.canvas[data-fill]{height:100%;min-height:16em}.canvas:fullscreen{height:100vh;border-radius:0}.canvas.full{position:fixed;inset:0;z-index:100;height:100vh;border-radius:0}
.toolbar{position:absolute;top:.5em;right:.5em;display:flex;gap:.25em;z-index:2;cursor:default}.toolbar button{font:.8em system-ui,sans-serif;border:1px solid var(--line);background:var(--node);color:var(--fg);border-radius:.5em;padding:.2em .6em;cursor:pointer}
`;

/**
 * Pan by dragging, zoom with the buttons or pinch (ctrl/cmd + wheel), and start fitted to the frame. Works on every `.canvas` of the page.
 * `data-maxh` on the canvas caps its height (default 720). A canvas with `data-fill` is sized by CSS instead (it fills its parent), starts at a readable size
 * (at least 60%, never past 100%) rather than squeezed whole, and gets a full-screen button; "fit" still fits the whole diagram. Runs in the page, so it is text.
 */
export const panZoomScript = `
(() => {
  const init = (host) => {
    const stage = host.querySelector(".stage"); if (!stage) return;
    let s = 1, x = 0, y = 0, moved = false, drag = null, touched = false;
    host.insertAdjacentHTML("beforeend", '<div class="toolbar"><button data-z="out" title="Zoom out">-</button><button data-z="pct" title="Actual size (100%)">100%</button><button data-z="in" title="Zoom in">+</button><button data-z="fit" title="Fit to frame">fit</button>' + (host.hasAttribute("data-fill") ? '<button data-z="full" title="Full screen (Esc to leave)">full screen</button>' : "") + "</div>");
    const bar = host.querySelector(".toolbar"), pct = bar.querySelector('[data-z="pct"]');
    const size = () => { const svg = [...stage.querySelectorAll("svg")].find((v) => v.getClientRects().length > 0); return svg ? { w: +svg.getAttribute("width"), h: +svg.getAttribute("height") } : { w: 1, h: 1 }; };
    const apply = () => { stage.style.transform = "translate(" + x + "px," + y + "px) scale(" + s + ")"; pct.textContent = Math.round(s * 100) + "%"; };
    const zoomAt = (factor, px, py) => { touched = true; const ns = Math.min(3, Math.max(0.2, s * factor)); x = px - (px - x) * (ns / s); y = py - (py - y) * (ns / s); s = ns; apply(); };
    const fill = host.hasAttribute("data-fill");
    const fit = (whole) => {
      if (host.clientWidth < 50) return; touched = false; const { w, h } = size(); s = Math.min(1, (host.clientWidth - 8) / w); x = 4; y = 4;
      if (!fill) host.style.height = Math.min(Math.max(h * s + 8, 220), +(host.dataset.maxh || 720)) + "px";
      else if (whole === true) { s = Math.min(1, s, (host.clientHeight - 8) / h); x = Math.max(4, (host.clientWidth - w * s) / 2); } else s = Math.max(s, 0.6);
      apply();
    };
    host._fit = () => { if (!touched) fit(); };
    const full = () => { const on = document.fullscreenElement === host || host.classList.contains("full"); if (on) { if (document.fullscreenElement) document.exitFullscreen(); host.classList.remove("full"); } else if (host.requestFullscreen) host.requestFullscreen().catch(() => host.classList.add("full")); else host.classList.add("full"); };
    document.addEventListener("keydown", (e) => { if (e.key === "Escape") host.classList.remove("full"); });
    bar.addEventListener("pointerdown", (e) => e.stopPropagation());
    bar.addEventListener("click", (e) => {
      const z = e.target.dataset.z; if (!z) return; const cx = host.clientWidth / 2, cy = host.clientHeight / 2;
      if (z === "in") zoomAt(1.25, cx, cy); else if (z === "out") zoomAt(0.8, cx, cy); else if (z === "pct") zoomAt(1 / s, cx, cy); else if (z === "full") full(); else fit(true);
    });
    host.addEventListener("pointerdown", (e) => { if (e.button !== 0) return; drag = { px: e.clientX, py: e.clientY, x, y }; moved = false; });
    window.addEventListener("pointermove", (e) => {
      if (drag === null) return; const dx = e.clientX - drag.px, dy = e.clientY - drag.py;
      if (!moved && Math.hypot(dx, dy) < 4) return; moved = true; touched = true; host.classList.add("dragging"); x = drag.x + dx; y = drag.y + dy; apply();
    });
    window.addEventListener("pointerup", () => { drag = null; host.classList.remove("dragging"); });
    host.addEventListener("click", (e) => { if (moved) { e.stopPropagation(); e.preventDefault(); moved = false; } }, true);
    host.addEventListener("wheel", (e) => { if (!e.ctrlKey && !e.metaKey) return; e.preventDefault(); const r = host.getBoundingClientRect(); zoomAt(Math.exp(-e.deltaY * 0.01), e.clientX - r.left, e.clientY - r.top); }, { passive: false });
    new ResizeObserver(() => host._fit()).observe(host);
    fit();
  };
  document.querySelectorAll(".canvas").forEach(init);
})();`;

/**
 * Tabs for a page of sections: `[role=tab][data-tab=<id>]` buttons choose one `section[data-tab=<id>]`. An address that names something inside a hidden section
 * (`#N7FR0Z`) opens that section. Without script every section stays visible. Runs in the page, so it is text.
 */
export const tabScript = `
(() => {
  const tabs = [...document.querySelectorAll("[role=tab][data-tab]")], panels = [...document.querySelectorAll("section[data-tab]")];
  if (tabs.length === 0) return;
  const show = (id) => { panels.forEach((p) => { p.hidden = p.dataset.tab !== id; }); tabs.forEach((t) => t.setAttribute("aria-selected", String(t.dataset.tab === id))); };
  const fromHash = () => { const el = document.getElementById(decodeURIComponent(location.hash.slice(1))); const panel = el && el.closest("section[data-tab]"); if (panel) { show(panel.dataset.tab); el.scrollIntoView(); } };
  tabs.forEach((t) => t.addEventListener("click", () => show(t.dataset.tab)));
  window.addEventListener("hashchange", fromHash);
  show(tabs.find((t) => t.dataset.first === "1")?.dataset.tab ?? tabs[0].dataset.tab); fromHash();
})();`;

/** The look of a wired diagram (`wires.ts`): paper with a grid, boxes with a hard shadow, and the four wire kinds, in both colour schemes. */
export const wireCss = `
:root{--paper:#f3efe6;--grid:#e4dfd3;--k-main:#5d9a3a;--k-use:#4a72b8;--k-timed:#b45309;--k-planned:#8a8f98}
${dark("--paper:#1a1e25;--grid:#232831;--k-main:#8cc66a;--k-use:#7fa4e6;--k-timed:#f0a85c;--k-planned:#7a828d")}
.canvas{background-color:var(--paper);background-image:linear-gradient(var(--grid) 1px,transparent 1px),linear-gradient(90deg,var(--grid) 1px,transparent 1px);background-size:24px 24px}
svg text{fill:var(--fg);font:12px ui-monospace,SFMono-Regular,Menlo,monospace}.colhead{font-size:12px;font-weight:700;fill:var(--muted);text-transform:uppercase;letter-spacing:.03em}.colno{fill:var(--fg)}
.snode .shadow{fill:var(--fg)}.snode .box{fill:var(--node);stroke:var(--fg);stroke-width:1.6}.snode .nm{font-size:13px;font-weight:700}.snode .sb{fill:var(--muted);font-size:11px}
.bd rect{fill:var(--paper);stroke:var(--fg);stroke-width:1.2}.bd text{font-size:10.5px;font-weight:700}.bd.warn rect{stroke:var(--k-timed)}.bd.warn text{fill:var(--k-timed)}
.e .ins{fill:none;stroke:var(--paper);stroke-width:7;stroke-linecap:round}.e .wire{fill:none;stroke-width:2}
.k-main .wire{stroke:var(--k-main)}.k-use .wire{stroke:var(--k-use)}.k-timed .wire{stroke:var(--k-timed);stroke-dasharray:6 4}.k-planned .wire{stroke:var(--k-planned);stroke-dasharray:2 4}
.m-main{fill:var(--k-main)}.m-use{fill:var(--k-use)}.m-timed{fill:var(--k-timed)}.m-planned{fill:var(--k-planned)}
.e .no{fill:var(--node);stroke-width:1.5}.k-main .no{stroke:var(--k-main)}.k-use .no{stroke:var(--k-use)}.k-timed .no{stroke:var(--k-timed)}.k-planned .no{stroke:var(--k-planned)}.notext{font-size:10px;font-weight:800}
svg.focus .e{opacity:.13}svg.focus .e.on{opacity:1}svg.focus .e.on .wire{stroke-width:2.8}svg.focus .snode{opacity:.45}svg.focus .snode.hot{opacity:1}
`;

/** Pointing at a box lights up its wires and the boxes at their other ends. Runs in the page, so it is text. */
export const focusScript = `
(() => {
  document.querySelectorAll(".canvas").forEach((host) => {
    const clear = () => { const svg = host.querySelector("svg"); if (svg === null) return; svg.classList.remove("focus"); svg.querySelectorAll(".hot,.on").forEach((el) => el.classList.remove("hot", "on")); };
    host.addEventListener("mouseover", (event) => {
      const svg = host.querySelector("svg"); const node = event.target.closest(".snode"); clear(); if (node === null || svg === null) return;
      svg.classList.add("focus"); node.classList.add("hot"); const key = node.dataset.key;
      svg.querySelectorAll(".e").forEach((e) => { if (e.dataset.from !== key && e.dataset.to !== key) return; e.classList.add("on"); svg.querySelectorAll(".snode").forEach((n) => { if (n.dataset.key === e.dataset.from || n.dataset.key === e.dataset.to) n.classList.add("hot"); }); });
    });
    host.addEventListener("mouseleave", clear);
  });
})();`;

/** Runs in the head, before the first paint, so a chosen theme is on `<html>` before anything is drawn (no flash of the other one). A browser that refuses storage just follows the system. */
export const themeHead = `try{var t=localStorage.getItem("skeleto-theme");if(t==="light"||t==="dark")document.documentElement.dataset.theme=t}catch(e){}`;

/** Runs right after the top bar: labels the theme button with what it will switch to, and on click switches and remembers the choice. Without script the button stays hidden. */
export const themeScript = `
(() => {
  const button = document.querySelector("button.theme"); if (button === null) return;
  const root = document.documentElement, media = window.matchMedia("(prefers-color-scheme:dark)");
  const current = () => root.dataset.theme ?? (media.matches ? "dark" : "light");
  const label = () => { const next = current() === "dark" ? "light" : "dark"; button.textContent = next === "dark" ? "Dark theme" : "Light theme"; button.title = "Switch to the " + next + " theme"; button.setAttribute("aria-label", button.title); };
  button.addEventListener("click", () => {
    const next = current() === "dark" ? "light" : "dark"; root.dataset.theme = next; label();
    try { localStorage.setItem("skeleto-theme", next); } catch (e) {}
  });
  media.addEventListener("change", label);
  button.hidden = false; label();
})();`;

/** Runs right after the top bar: a click outside an open About box closes it. Runs in the page, so it is text. */
export const aboutScript = `
(() => {
  document.addEventListener("click", (e) => { document.querySelectorAll("details.about-box[open]").forEach((d) => { if (!d.contains(e.target)) d.removeAttribute("open"); }); });
})();`;
