import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { readApp } from "./read.js";
import { mirroredTests } from "./plan.js";
import { readResults, resultsDir, unprovenRisky } from "./result.js";
import { navBar, renderPage, type Page, type View } from "./view/page.js";
import { areaView } from "./view/area.js";
import { actorView } from "./view/actor.js";
import { componentView } from "./view/component.js";
import { complexityView } from "./view/complexity.js";
import { entityView } from "./view/entity.js";
import { impactView } from "./view/impact.js";
import { indexView } from "./view/index.js";
import { planView } from "./view/plan.js";
import { unprovenView } from "./view/unproven.js";
import { rejectionView } from "./view/rejection.js";
import { sequenceView } from "./view/sequence.js";

/** Every view, in the order of the top bar. A ticket that adds a view (state map, sequence, entity diagram) appends it here and nothing else in the shell changes. */
export const VIEWS: View[] = [indexView, areaView, unprovenView, planView, actorView, sequenceView, entityView, impactView, complexityView, rejectionView, componentView];

/** Reads the code of `root` and writes one static HTML page per page of every view into `out`. It never starts the application; returns the files written. */
export function buildViewer(root: string, out: string, progress: (line: string) => void = () => {}): string[] {
  progress(`reading ${root}`);
  const app = readApp(root);
  // The result files of the transition tests sit next to `root`; no result at all is the same as no test, so every risky use case shows as unproven.
  const results = readResults(resultsDir(root));
  const unproven = unprovenRisky(app, results);
  const mirrored = mirroredTests(root, app);
  const cards = VIEWS.flatMap((view) => view.cards(app, unproven, results));
  const pages: Page[] = [];
  const keys = new Set(VIEWS.map((view) => view.key));
  for (const view of VIEWS) {
    progress(`building ${view.key}`); // before the view runs: a slow one is named while it works
    pages.push(...view.pages(app, { has: (key) => keys.has(key), cards, unproven, results, mirrored }));
  }
  mkdirSync(out, { recursive: true });
  return pages.map((page) => {
    writeFileSync(join(out, page.file), renderPage(page, navBar(cards, page.file)));
    progress(`wrote ${page.file}`);
    return page.file;
  });
}
