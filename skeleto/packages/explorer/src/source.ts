import { readdirSync } from "node:fs";
import { join } from "node:path";
import { DEFAULT_EXCLUDE } from "../../../src/type.js";

/**
 * The `.ts` files under `root`, as paths relative to it with `/` as the separator, in path order.
 * The rules are those of the core scan: an entry without `*` is a folder or file name at any depth, one starting with `*` is the ending of
 * a file name. The core does not export its walker (and stays unchanged), so the explorer walks the tree itself, and never follows links.
 */
export function listSourceFiles(root: string): string[] {
  const files: string[] = [];
  function walk(folder: string): void {
    for (const entry of readdirSync(join(root, folder), { withFileTypes: true })) {
      const path = folder === "" ? entry.name : `${folder}/${entry.name}`;
      if (entry.isDirectory()) {
        if (!DEFAULT_EXCLUDE.includes(entry.name)) walk(path); // `*` entries are file endings and never match a folder
      } else if (entry.isFile() && entry.name.endsWith(".ts") && !isExcluded(entry.name)) files.push(path);
    }
  }
  walk("");
  return files.sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
}

function isExcluded(fileName: string): boolean {
  return DEFAULT_EXCLUDE.some((entry) => (entry.startsWith("*") ? fileName.endsWith(entry.slice(1)) : entry === fileName));
}
