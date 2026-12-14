import { readDecorators } from "../../../src/decorator.js";
import type { Area } from "./type.js";

/** The folder that holds the use cases; an area is a folder directly under it. */
export const USECASE_FOLDER = "usecase";

/** Splits a description like the reader does: the first line is the title, the rest the reason. Kept here so this file needs no `ts-morph`. */
function split(text: string): { title: string; description: string; continued?: true } {
  const lines = text.split("\n").map((line) => line.replace(/^\s*\*? ?/, "").trimEnd());
  while (lines.length > 0 && lines[0] === "") lines.shift();
  const title = lines.shift() ?? "";
  return { title: title.trim(), description: lines.join("\n").trim(), ...((lines[0] ?? "") === "" ? {} : { continued: true as const }) };
}

/** The first JSDoc block of an area file: the file holds comments only, so there is no declaration to sit above. */
function readFile(text: string): Pick<Area, "title" | "description" | "continued" | "class" | "problems"> {
  const block = /\/\*\*[\s\S]*?\*\//.exec(text)?.[0];
  if (block === undefined) return { title: "", description: "", problems: [] };
  const reading = readDecorators(block);
  const tagAt = block.split("\n").findIndex((line) => /^[\s*]*@[A-Za-z]/.test(line));
  const prose = tagAt < 0 ? block : block.split("\n").slice(0, tagAt).join("\n");
  const found = reading.decorators.find((decorator) => decorator.name === "Area");
  const problems = reading.problems.filter((problem) => problem.startsWith("@Area "));
  const data = found?.data;
  if (found !== undefined && (typeof data !== "object" || data === null || Array.isArray(data)) && problems.length === 0) problems.push("@Area data is not a JSON object");
  const value = typeof data === "object" && data !== null && !Array.isArray(data) ? (data as Record<string, unknown>).class : undefined;
  return { ...split(prose.replace(/^\s*\/\*+/, "")), ...(value === undefined ? {} : { class: typeof value === "string" ? value : JSON.stringify(value) }), problems };
}

/**
 * The areas: every folder directly under `usecase/` that holds a `.ts` file, with its area file (`usecase/<name>/<name>.ts`) read when there is one.
 * Given the paths (relative to the directory read, `/` as the separator) and a way to get the text of one; a folder is an area whatever its area file says.
 */
export function readAreas(paths: string[], textOf: (path: string) => string): Area[] {
  const names = [...new Set(paths.flatMap((path) => { const found = new RegExp(`^${USECASE_FOLDER}/([^/]+)/`).exec(path); return found?.[1] === undefined ? [] : [found[1]]; }))];
  return names.sort().map((name) => {
    const folder = `${USECASE_FOLDER}/${name}`;
    const file = `${folder}/${name}.ts`;
    return paths.includes(file) ? { name, folder, file, ...readFile(textOf(file)) } : { name, folder, title: "", description: "", problems: [] };
  });
}
