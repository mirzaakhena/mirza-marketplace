import { checkAreas } from "./check/area.js";
import { checkActions } from "./check/action.js";
import { checkActors } from "./check/actor.js";
import { checkKind } from "./check/kind.js";
import { checkKeys } from "./check/keys.js";
import { checkContracts } from "./check/contract.js";
import { checkEntityImports } from "./check/entity.js";
import { checkIds } from "./check/id.js";
import { checkStates } from "./check/state.js";
import { checkSkeletons } from "./check/skeleton.js";
import { checkSteps } from "./check/step.js";
import { checkTickets } from "./check/ticket.js";
import { checkTitles } from "./check/title.js";
import { checkValues } from "./check/value.js";
import type { App } from "./type.js";

/** One thing `check` found. Errors make the exit code non-zero; warnings are only shown. */
export type Finding = { severity: "error" | "warning"; file: string; message: string };

/** A group of checks: it only reads the plain data and returns every finding, never throws. */
export type Check = (app: App) => Finding[];

/** The groups, one file each under `check/`. Another ticket adds its groups here; none of them depends on another. */
const CHECKS: Check[] = [checkKeys, checkActors, checkStates, checkTitles, checkValues, checkIds, checkSteps, checkSkeletons, checkContracts, checkActions, checkKind, checkAreas, checkEntityImports, checkTickets];

export function checkApp(app: App): Finding[] {
  return CHECKS.flatMap((check) => check(app));
}

/** The findings as lines, errors first in the order found, then a summary line. */
export function printFindings(findings: Finding[]): string {
  const lines = findings.map((finding) => `${finding.severity} ${finding.file}: ${finding.message}`);
  const errors = findings.filter((finding) => finding.severity === "error").length;
  lines.push(`${errors} error(s), ${findings.length - errors} warning(s)`);
  return `${lines.join("\n")}\n`;
}
