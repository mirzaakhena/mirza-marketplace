import { existsSync, readdirSync, readFileSync } from "node:fs";
import { basename, dirname, join, relative, resolve } from "node:path";
import { readApp } from "../read.js";
import type { UseCase } from "../type.js";
import { readAnswers, type Answer } from "./stored.js";

/** Who may read everybody's rows, and whose rows are open to everybody: only the caller knows. */
export type Allowed = { actors: string[]; open: string[] };

export type GatewayUse = {
  gateways: number;
  /** Use cases that are still a skeleton: while there are any, `unused` is not final. */
  planned: string[];
  unused: { gateway: string; files: string[]; plannedBy: string[]; mentionedIn: string[] }[];
  fullLists: { useCase: string; actor: string; file: string; gateway: string; entities: string[]; certain: boolean }[];
  /** Names the caller gave that the code does not have; they allow nothing. */
  unknown: string[];
};

const short = (name: string): string => name.replace(/^impl(?=[A-Z])/, "");
const isBuilt = (useCase: UseCase): boolean => !useCase.planned && !useCase.skeleton;

/** Which gateways no built use case asks for, and which use cases ask for everybody's rows without being allowed to. Read from the code, nothing is changed. */
export function gatewayUse(directory: string, allowed: Allowed): GatewayUse {
  const app = readApp(directory);
  if (app.gateways.length === 0 && app.useCases.length === 0) throw new Error(`there is no use case and no gateway in ${directory}`);
  const answers = readAnswers(directory);
  const asks = (useCase: UseCase, contract: string): boolean => useCase.params.some((param) => param.type === contract);
  const contracts = [...new Set(app.gateways.map((gateway) => gateway.returns))];
  const texts = projectTexts(directory);

  const unused = contracts
    .filter((contract) => !app.useCases.some((useCase) => isBuilt(useCase) && asks(useCase, contract)))
    .map((contract) => {
      const mine = app.gateways.filter((gateway) => gateway.returns === contract);
      const declared = answers.get(contract)?.file;
      const files = [...new Set([...(declared === undefined ? [] : [declared]), ...mine.map((gateway) => gateway.file)])];
      const planned = app.useCases.filter((useCase) => asks(useCase, contract));
      const own = [...files, ...planned.map((useCase) => useCase.file)].map((file) => resolve(directory, file));
      const word = new RegExp(`\\b(?:${[contract, ...mine.map((gateway) => gateway.name)].map((name) => name.replace(/\W/g, "\\$&")).join("|")})\\b`);
      return { gateway: contract, files, plannedBy: planned.map((useCase) => short(useCase.name)), mentionedIn: texts.filter(({ path, text }) => !own.includes(path) && word.test(text)).map(({ path }) => relative(projectOf(directory), path)) };
    });

  const fullLists = app.useCases.flatMap((useCase) => {
    const actor = typeof useCase.data.actor === "string" ? useCase.data.actor : "";
    if (allowed.actors.includes(actor)) return [];
    return useCase.params.flatMap(({ type: gateway }) => {
      // A gateway that writes, or reaches outside, is not a list to read; one without a kind is an error of `check` and is looked at here.
      // So is a contract no gateway here answers to: it is not passed over in silence.
      const mine = app.gateways.filter((item) => item.returns === gateway);
      const reads = mine.length === 0 || mine.some((item) => item.kind !== "write" && item.kind !== "effect");
      const answer: Answer | undefined = answers.get(gateway);
      if (!reads || answer === undefined || answer.full === "no" || allowed.open.includes(gateway)) return [];
      if (answer.entities.length > 0 && answer.entities.every((entity) => allowed.open.includes(entity))) return [];
      return [{ useCase: short(useCase.name), actor, file: useCase.file, gateway, entities: answer.entities, certain: answer.full === "yes" }];
    });
  });

  const actors = new Set(app.useCases.map((useCase) => useCase.data.actor));
  const names = new Set([...app.entities.map((entity) => entity.name), ...contracts]);
  const unknown = [...allowed.actors.filter((actor) => !actors.has(actor)).map((actor) => `--full-list-actor ${actor}: no use case has this actor`), ...allowed.open.filter((name) => !names.has(name)).map((name) => `--open ${name}: there is no such entity or gateway`)];
  return { gateways: contracts.length, planned: app.useCases.filter((useCase) => !isBuilt(useCase)).map((useCase) => short(useCase.name)), unused, fullLists, unknown };
}

/** The project a source folder belongs to: the folder above `src`, or the folder itself. */
function projectOf(directory: string): string {
  const root = resolve(directory);
  return basename(root) === "src" ? dirname(root) : root;
}

/** The code files of the whole project, tests and scripts included, without what is installed or built. */
function projectTexts(directory: string): { path: string; text: string }[] {
  const walk = (folder: string): string[] =>
    readdirSync(folder, { withFileTypes: true }).flatMap((entry) => {
      const path = join(folder, entry.name);
      if (entry.isDirectory()) return entry.name.startsWith(".") || ["node_modules", "dist", "build"].includes(entry.name) || existsSync(join(path, ".git")) ? [] : walk(path);
      return entry.isFile() && /\.[cm]?[jt]sx?$/.test(entry.name) ? [path] : [];
    });
  return walk(projectOf(directory)).sort().map((path) => ({ path, text: readFileSync(path, "utf8") }));
}

export function printGatewayUse(use: GatewayUse): string {
  const lines = [`Gateways no built use case asks for (${use.unused.length} of ${use.gateways})`];
  if (use.planned.length > 0) lines.push(`Not final: ${use.planned.length} use case(s) still planned (${use.planned.join(", ")})`);
  for (const { gateway, files, plannedBy, mentionedIn } of use.unused) {
    lines.push(`  ${gateway}  ${files.join(", ")}`);
    if (plannedBy.length > 0) lines.push(`      planned use case(s) ask for it: ${plannedBy.join(", ")}`);
    if (mentionedIn.length > 0) lines.push(`      named in: ${mentionedIn.slice(0, 5).join(", ")}${mentionedIn.length > 5 ? `, and ${mentionedIn.length - 5} more` : ""}`);
  }
  lines.push("", `Use cases that ask for everybody's data and whose actor is not allowed to (${use.fullLists.length})`);
  for (const { useCase, actor, file, gateway, entities, certain } of use.fullLists) {
    lines.push(`  ${useCase} [${actor === "" ? "no actor" : actor}]  ${file}  asks for ${gateway} (${certain ? entities.join(", ") || "no entity in its answer" : "its contract cannot be read, so it may be a full list"})`);
  }
  if (use.unknown.length > 0) lines.push("", ...use.unknown.map((text) => `note: ${text}`));
  lines.push(
    "",
    "Not seen: a gateway that takes a filter and does not use it, or a limit and no owner; a use case that passes an id its caller does not own;",
    "a gateway reached by a name put together while running, or from outside this project.",
  );
  return `${lines.join("\n")}\n`;
}
