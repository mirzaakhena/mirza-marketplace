import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { toJavaScript } from "../read.js";

/**
 * The text of a module of this folder, ready to be put inside a page's script, so that the page runs the very code the build runs instead of a copy of it.
 * Imports are dropped (the caller defines the names the module uses), `export` is dropped, and TypeScript is turned into JavaScript.
 * Built, the module is a `.js` next to this file; run from source it is the `.ts`, which `toJavaScript` turns into JavaScript.
 */
export function moduleSource(name: string): string {
  const built = fileURLToPath(new URL(`./${name}.js`, import.meta.url));
  const js = existsSync(built)
    ? readFileSync(built, "utf8")
    : toJavaScript(readFileSync(fileURLToPath(new URL(`./${name}.ts`, import.meta.url)), "utf8"));
  return js
    .replace(/^import .*$/gm, "")
    .replace(/^\/\/# sourceMappingURL=.*$/gm, "")
    .replace(/^export /gm, "")
    .replace(/<\/script/gi, "<\\/script");
}
