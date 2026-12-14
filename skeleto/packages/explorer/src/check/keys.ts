import { isObject } from "./util.js";
import type { Check, Finding } from "../check.js";

/** The keys each marker knows, and for the lists inside a marker the keys of one item. Any other key is an error (also what the old `readTypeArguments` left). */
const UC_TRANSITION = ["state", "from", "to", "main", "when"];
const STATE_KEYS = ["entity", "timed", "phases", "derivedFrom"];
const LIST_ITEMS: Record<string, string[]> = { transitions: UC_TRANSITION, timed: ["from", "to", "when"], phases: ["title", "members"] };

function unknownKeys(data: Record<string, unknown>, known: string[]): string[] {
  return Object.keys(data).filter((key) => !known.includes(key));
}

export const checkKeys: Check = (app) => {
  const findings: Finding[] = [];
  function judge(file: string, who: string, marker: string, data: Record<string, unknown>, known: string[], problems: string[]): void {
    for (const problem of problems) findings.push({ severity: "error", file, message: `${who}: ${problem}` });
    for (const key of unknownKeys(data, known)) findings.push({ severity: "error", file, message: `${who}: @${marker} has unknown key "${key}" (known: ${known.join(", ")})` });
    for (const [key, itemKeys] of Object.entries(LIST_ITEMS)) {
      if (!known.includes(key) || data[key] === undefined) continue;
      const items = data[key];
      if (!Array.isArray(items)) {
        findings.push({ severity: "error", file, message: `${who}: @${marker} "${key}" must be a list` });
        continue;
      }
      items.forEach((item, index) => {
        if (!isObject(item)) return void findings.push({ severity: "error", file, message: `${who}: @${marker} "${key}" item ${index + 1} must be an object` });
        for (const bad of unknownKeys(item, itemKeys)) findings.push({ severity: "error", file, message: `${who}: @${marker} "${key}" item ${index + 1} has unknown key "${bad}" (known: ${itemKeys.join(", ")})` });
      });
    }
  }
  for (const useCase of app.useCases) {
    judge(useCase.file, useCase.name, "UseCase", useCase.data, ["actor", "transitions", "risk"], useCase.problems);
    if (useCase.data.risk !== undefined && typeof useCase.data.risk !== "boolean") findings.push({ severity: "error", file: useCase.file, message: `${useCase.name}: @UseCase "risk" must be true or false` });
  }
  for (const gateway of app.gateways) judge(gateway.file, gateway.name, "Gateway", gateway.data, ["system", "kind"], gateway.problems);
  for (const entity of app.entities) {
    judge(entity.file, entity.name, "Entity", entity.data, ["invariants"], entity.problems);
    for (const field of entity.fields) judge(entity.file, `${entity.name}.${field.name}`, "Ref", field.ref ?? {}, ["entity"], field.problems);
  }
  for (const state of app.states) {
    judge(state.file, state.name, "State", state.data, STATE_KEYS, state.problems);
    const derived = state.data.derivedFrom;
    if (isObject(derived)) for (const key of unknownKeys(derived, ["state", "map"])) findings.push({ severity: "error", file: state.file, message: `${state.name}: @State "derivedFrom" has unknown key "${key}" (known: state, map)` });
  }
  return findings;
};
