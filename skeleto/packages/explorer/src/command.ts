import { affectedTests } from "./affected.js";
import { checkApp, printFindings } from "./check.js";
import { checkTests, checkTransitionTests } from "./check/tests.js";
import { buildViewer } from "./build.js";
import { printApp } from "./print.js";
import { readApp } from "./read.js";
import { writeFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { generateGateways } from "./gateways/generate.js";
import { gatewayUse, printGatewayUse } from "./gateways/use.js";
import { answer, QueryError } from "./query.js";
import { loadSnapshot, staleness, takeSnapshot } from "./snapshot.js";

export type Outcome = { code: number; out: string; err: string };

const USAGE = [
  "usage: skeleto-explorer <command>",
  "  read [dir] [--json]   print what is read from the code of dir (default: src), as text or JSON",
  "  check <dir>           report errors and warnings found in the code of dir; exit code 1 on errors",
  "  build <dir> <out>     write the viewer pages (static HTML, read from the code of dir) into the folder out",
  "  affected <dir> <file>...  print the test files affected by the changed files (area tests plus tests reaching them by imports); the reason to run all goes to stderr",
  "  snapshot [dir] [-o file]  write everything read from the code of dir (default: src) into one JSON file (default: snapshot.json)",
  "  gateways <dir> [--only A,B | --skip A,B] [--unique Entity:field,field]... [--fractional Entity.field,...] [--no-full-list A,B]",
  "        write, once, the table, the gateway contracts and the Postgres gateways of every @Entity with an `id` into dir; never overwrites",
  "  gateway-use <dir> [--full-list-actor A,B] [--open Entity,...] [--json]",
  "        print the gateways no built use case asks for, and the use cases that ask for everybody's data while their actor is not allowed to; exit code 1 on the second",
  "  query <question> [--dir dir | --from file]  answer a question as text, from the code of dir (default: src) or from a snapshot file",
  "        overview | find <words...> | usecase <name> | entity <name> | impact <entity or state> | rejections [--actor name] [--usecase name]",
].join("\n");

/** Runs one command line. It only returns what to print and the exit code, so tests need no child process for most cases. */
export function run(args: string[], progress?: (line: string) => void): Outcome {
  const [command, ...rest] = args;
  if (command === "build") return runBuild(rest, progress);
  if (command === "check") return runCheck(rest);
  if (command === "affected") return runAffected(rest);
  if (command === "snapshot") return runSnapshot(rest);
  if (command === "query") return runQuery(rest);
  if (command === "gateways") return runGateways(rest);
  if (command === "gateway-use") return runGatewayUse(rest);
  if (command !== "read") return { code: 2, out: "", err: `${USAGE}\n` };
  const json = rest.includes("--json");
  const rest2 = rest.filter((arg) => arg !== "--json");
  const unknown = rest2.filter((arg) => arg.startsWith("-"));
  if (unknown.length > 0 || rest2.length > 1) return { code: 2, out: "", err: `${USAGE}\n` };
  try {
    const app = readApp(rest2[0] ?? "src");
    return { code: 0, out: json ? `${JSON.stringify(app, null, 2)}\n` : printApp(app), err: "" };
  } catch (error) {
    return { code: 1, out: "", err: `skeleto-explorer read: ${error instanceof Error ? error.message : String(error)}\n` };
  }
}

function runCheck(args: string[]): Outcome {
  if (args.length !== 1 || args[0]?.startsWith("-")) return { code: 2, out: "", err: `${USAGE}\n` };
  try {
    const app = readApp(args[0] ?? "");
    const findings = [...checkApp(app), ...checkTests(args[0] ?? ""), ...checkTransitionTests(app, args[0] ?? "")];
    return { code: findings.some((finding) => finding.severity === "error") ? 1 : 0, out: printFindings(findings), err: "" };
  } catch (error) {
    return { code: 1, out: "", err: `skeleto-explorer check: ${error instanceof Error ? error.message : String(error)}\n` };
  }
}

/** `build <dir> <out>`: the viewer pages, as static HTML in out. The code of dir is only read. */
function runBuild(args: string[], progress?: (line: string) => void): Outcome {
  if (args.length !== 2 || args.some((arg) => arg.startsWith("-"))) return { code: 2, out: "", err: `${USAGE}\n` };
  try {
    const files = buildViewer(args[0] ?? "", args[1] ?? "", progress);
    return { code: 0, out: `${files.map((file) => `${args[1]}/${file}`).join("\n")}\n`, err: "" };
  } catch (error) {
    return { code: 1, out: "", err: `skeleto-explorer build: ${error instanceof Error ? error.message : String(error)}\n` };
  }
}

/** `affected <dir> <file>...`: one test path per line, relative to the current folder; nothing printed and exit 0 when no test is affected. */
function runAffected(args: string[]): Outcome {
  if (args.length < 2 || args.some((arg) => arg.startsWith("-"))) return { code: 2, out: "", err: `${USAGE}\n` };
  try {
    const { tests, reason } = affectedTests(args[0] ?? "", args.slice(1));
    return { code: 0, out: tests.map((test) => `${test}\n`).join(""), err: reason === undefined ? "" : `skeleto-explorer affected: ${reason}\n` };
  } catch (error) {
    return { code: 1, out: "", err: `skeleto-explorer affected: ${error instanceof Error ? error.message : String(error)}\n` };
  }
}

/** Splits the arguments into the values of the flags named and the rest; undefined when a flag is unknown, repeated or has no value. */
function parseFlags(args: string[], names: string[]): { flags: Map<string, string>; rest: string[] } | undefined {
  const flags = new Map<string, string>();
  const rest: string[] = [];
  for (let i = 0; i < args.length; i++) {
    const arg = args[i] ?? "";
    if (!arg.startsWith("-")) rest.push(arg);
    else {
      const value = args[++i];
      if (!names.includes(arg) || flags.has(arg) || value === undefined || value.startsWith("-")) return undefined;
      flags.set(arg, value);
    }
  }
  return { flags, rest };
}

function runSnapshot(args: string[]): Outcome {
  const parsed = parseFlags(args, ["-o"]);
  if (parsed === undefined || parsed.rest.length > 1) return { code: 2, out: "", err: `${USAGE}\n` };
  const file = parsed.flags.get("-o") ?? "snapshot.json";
  try {
    const text = `${JSON.stringify(takeSnapshot(parsed.rest[0] ?? "src"))}\n`;
    writeFileSync(file, text);
    return { code: 0, out: `${file} (${Math.ceil(Buffer.byteLength(text) / 1024)} KB)\n`, err: "" };
  } catch (error) {
    return { code: 1, out: "", err: `skeleto-explorer snapshot: ${error instanceof Error ? error.message : String(error)}\n` };
  }
}

/** `gateways <dir>`: the one command that writes into the code of an application. Exit 1, with nothing written, on any problem or clash. */
function runGateways(args: string[]): Outcome {
  const list = { type: "string", multiple: true, default: [] as string[] } as const;
  try {
    const { positionals, values } = parseArgs({ args, allowPositionals: true, options: { only: list, skip: list, unique: list, fractional: list, "no-full-list": list } });
    if (positionals.length !== 1 || (values.only.length > 0 && values.skip.length > 0)) return { code: 2, out: "", err: `${USAGE}\n` };
    return { code: 0, out: generateGateways(positionals[0] ?? "", { only: names(values.only), skip: names(values.skip), unique: values.unique, fractional: names(values.fractional), noFullList: names(values["no-full-list"]) }, new Date()), err: "" };
  } catch (error) {
    return failed("gateways", error);
  }
}

/** The names of an option that may be repeated and may hold several, parted by commas. */
function names(given: string[]): string[] {
  return given.flatMap((text) => text.split(",").map((name) => name.trim()));
}

/** Exit 2 with the usage for wrong options, as `parseArgs` reports them; exit 1 for anything else. */
function failed(command: string, error: unknown): Outcome {
  const message = error instanceof Error ? error.message : String(error);
  const misused = error instanceof TypeError && "code" in error && String(error.code).startsWith("ERR_PARSE_ARGS");
  return { code: misused ? 2 : 1, out: "", err: `skeleto-explorer ${command}: ${message}\n${misused ? `${USAGE}\n` : ""}` };
}

/** `gateway-use <dir>`: exit 1 only when a use case asks for everybody's data without being allowed to; gateways nobody asks for are no error. */
function runGatewayUse(args: string[]): Outcome {
  const list = { type: "string", multiple: true, default: [] as string[] } as const;
  try {
    const { positionals, values } = parseArgs({ args, allowPositionals: true, options: { "full-list-actor": list, open: list, json: { type: "boolean" } } });
    if (positionals.length !== 1) return { code: 2, out: "", err: `${USAGE}\n` };
    const use = gatewayUse(positionals[0] ?? "", { actors: names(values["full-list-actor"]), open: names(values.open) });
    return { code: use.fullLists.length > 0 ? 1 : 0, out: values.json === true ? `${JSON.stringify(use, null, 2)}\n` : printGatewayUse(use), err: "" };
  } catch (error) {
    return failed("gateway-use", error);
  }
}

/** How many names each question takes after it, as [least, most]. */
const QUESTIONS: Record<string, [number, number]> = { overview: [0, 0], find: [1, Infinity], usecase: [1, 1], entity: [1, 1], impact: [1, 1], rejections: [0, 0] };

function runQuery(args: string[]): Outcome {
  const parsed = parseFlags(args, ["--dir", "--from", "--actor", "--usecase"]);
  if (parsed === undefined) return { code: 2, out: "", err: `${USAGE}\n` };
  const { flags } = parsed;
  const [command = "", ...names] = parsed.rest;
  const arity = Object.hasOwn(QUESTIONS, command) ? QUESTIONS[command] : undefined;
  if (arity === undefined || names.length < arity[0] || names.length > arity[1] || (command !== "rejections" && (flags.has("--actor") || flags.has("--usecase")))) return { code: 2, out: "", err: `${USAGE}\n` };
  try {
    const dir = flags.get("--dir") ?? "src";
    const from = flags.get("--from");
    const snapshot = from === undefined ? takeSnapshot(dir) : loadSnapshot(from);
    const stale = from === undefined ? undefined : staleness(snapshot, dir);
    const err = stale === undefined ? "" : `skeleto-explorer query: warning: ${stale}\n`;
    return { code: 0, out: answer(snapshot, { command, args: names, actor: flags.get("--actor"), useCase: flags.get("--usecase") }), err };
  } catch (error) {
    return { code: 1, out: "", err: `skeleto-explorer query: ${error instanceof QueryError || error instanceof Error ? error.message : String(error)}\n` };
  }
}
