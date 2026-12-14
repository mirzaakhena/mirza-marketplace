import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { checkApp } from "../src/check.js";
import type { Finding } from "../src/check.js";
import { readApp } from "../src/read.js";

// A fixture that adds a @Gateway must give it a `kind` (read, write or effect): `check` reports a gateway without one as an error (GW-17), which would fail the test for an unrelated reason.
/** Writes the files to a temporary directory, reads and checks them, and removes the directory. */
export function checkFiles(files: Record<string, string>): Finding[] {
  const root = mkdtempSync(join(tmpdir(), "explorer-check-"));
  try {
    for (const [path, text] of Object.entries(files)) {
      mkdirSync(dirname(join(root, path)), { recursive: true });
      writeFileSync(join(root, path), text);
    }
    return checkApp(readApp(root));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

/** The alias of ActionHandler a use case or gateway of a fixture returns (ACT-4); the Request and the Response are not what the fixture is about. */
export function actionAlias(name: string): string {
  return `export type ${name}Action = ActionHandler<void, void>;\n`;
}

export function useCase(name: string, data: string): string {
  return `/**\n * Title of ${name}\n *\n * @UseCase ${data}\n */\nexport function ${name}(): ${name}Action {\n  return () => {};\n}\n${actionAlias(name)}`;
}

export function messages(findings: Finding[], severity: Finding["severity"]): string[] {
  return findings.filter((finding) => finding.severity === severity).map((finding) => finding.message);
}
