import { affectedTests } from "./affected.js";
import { checkApp, printFindings } from "./check.js";
import { checkTests } from "./check/tests.js";
import { buildViewer } from "./build.js";
import { printApp } from "./print.js";
import { readApp } from "./read.js";

export type Outcome = { code: number; out: string; err: string };

const USAGE = [
  "usage: skeleto-explorer <command>",
  "  read [dir] [--json]   print what is read from the code of dir (default: src), as text or JSON",
  "  check <dir>           report errors and warnings found in the code of dir; exit code 1 on errors",
  "  build <dir> <out>     write the viewer pages (static HTML, read from the code of dir) into the folder out",
  "  affected <dir> <file>...  print the test files affected by the changed files (area tests plus tests reaching them by imports); the reason to run all goes to stderr",
].join("\n");

/** Runs one command line. It only returns what to print and the exit code, so tests need no child process for most cases. */
export function run(args: string[], progress?: (line: string) => void): Outcome {
  const [command, ...rest] = args;
  if (command === "build") return runBuild(rest, progress);
  if (command === "check") return runCheck(rest);
  if (command === "affected") return runAffected(rest);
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
    const findings = [...checkApp(app), ...checkTests(args[0] ?? "")];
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
