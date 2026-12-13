import { esc, pageHead, type View } from "./page.js";

/** Column sizes: the use case and the place keep their own width (a file path breaks only at a slash), the reason takes what is left. */
const css = `.scroll th.c-id,.scroll td.c-id{white-space:nowrap;width:1%}.scroll th.c-where,.scroll td.c-where{min-width:15em;width:1%}.scroll th.c-text,.scroll td.c-text{min-width:16em}.scroll th{white-space:nowrap}
.scroll td code{overflow-wrap:normal;word-break:normal}`;

/** A path may break only after a slash, so a location stays readable instead of splitting letter by letter. */
const path = (p: string): string => esc(p).replace(/\//g, "/<wbr>");

/**
 * A use case marked `"risk": true` needs a passing transition test (UC-19, UC-22); the tests write result files that `build` reads. This page lists the
 * risky use cases without one. It was a tab of the label queue; the labels and their queue now belong to agent-tickets (`agt labels`).
 */
export const unprovenView: View = {
  key: "unproven",
  cards: (_app, unproven) => [{
    href: "unproven.html",
    label: "Not proven",
    summary: unproven.length === 0 ? "Every risky use case has a passing transition test." : `${unproven.length} risky use ${unproven.length === 1 ? "case has" : "cases have"} no passing transition test.`,
    hot: unproven.length > 0,
  }],
  pages: (_app, links) => {
    const rows = links.unproven.map(({ useCase, reason }) => `<tr id="unproven-${esc(useCase.name)}"><td class="c-id">${esc(useCase.title)}<br><code>${esc(useCase.name)}</code></td><td class="c-text">${esc(reason)}</td><td class="c-where"><span class="muted"><code>${path(useCase.file)}</code></span></td></tr>`);
    const list = rows.length === 0
      ? `<p class="muted">Every risky use case has a passing transition test.</p>`
      : `<div class="scroll"><table><thead><tr><th class="c-id">Use case</th><th class="c-text">Why</th><th class="c-where">Where</th></tr></thead><tbody>${rows.join("")}</tbody></table></div>`;
    const body = `${pageHead("Not proven", `<p>A risky use case (marked <code>"risk": true</code>) without a passing transition test. Read from the code and the transition test results.</p>`)}\n${list}`;
    return [{ key: "unproven", file: "unproven.html", label: "Not proven", title: "Not proven", body, css }];
  },
};
