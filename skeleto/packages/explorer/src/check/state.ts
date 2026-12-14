import { isObject, textsOf } from "./util.js";
import type { Check, Finding } from "../check.js";

export const checkStates: Check = (app) => {
  const findings: Finding[] = [];
  const entityNames = new Set(app.entities.map((entity) => entity.name));
  const states = new Map(app.states.map((state) => [state.name, state]));
  const membersOf = (name: string): string[] => states.get(name)?.members.map((member) => member.name) ?? [];
  const add = (severity: Finding["severity"], file: string, message: string): void => void findings.push({ severity, file, message });
  /** Members a state is known to reach: the `to` of a transition or of a timed rule, and the values of a derivation. */
  const reached = new Map<string, Set<string>>(app.states.map((state) => [state.name, new Set<string>()]));
  const markReached = (state: string, members: string[]): void => members.forEach((member) => reached.get(state)?.add(member));

  for (const state of app.states) {
    const { data, name, file } = state;
    const members = membersOf(name);
    const entity = data.entity;
    if (typeof entity !== "string" || !entityNames.has(entity)) add("error", file, `${name}: @State entity ${JSON.stringify(entity ?? null)} is not an entity of this application`);

    const seen = new Set<string>();
    const phases = Array.isArray(data.phases) ? data.phases : [];
    for (const phase of phases) {
      if (!isObject(phase)) continue;
      const title = phase.title;
      const label = typeof title === "string" && title.trim() !== "" ? `phase "${title}"` : "a phase";
      if (typeof title !== "string" || title.trim() === "") add("error", file, `${name}: a phase has no title`);
      for (const member of textsOf(phase.members)) {
        if (!members.includes(member)) add("error", file, `${name}: ${label} lists "${member}", which is not a member of ${name}`);
        else if (seen.has(member)) add("error", file, `${name}: member "${member}" is listed twice in the phases (${label})`);
        seen.add(member);
      }
    }
    if (phases.length > 0) for (const member of members) if (!seen.has(member)) add("warning", file, `${name}: member "${member}" is in no phase`);

    const timed = Array.isArray(data.timed) ? data.timed : [];
    for (const rule of timed) {
      if (!isObject(rule)) continue;
      for (const key of ["from", "to"]) {
        for (const member of textsOf(rule[key])) if (!members.includes(member)) add("error", file, `${name}: timed "${key}" names "${member}", which is not a member of ${name}`);
      }
      markReached(name, textsOf(rule.to));
    }

    const derived = data.derivedFrom;
    if (isObject(derived)) {
      const source = typeof derived.state === "string" ? derived.state : undefined;
      const sourceMembers = source === undefined ? [] : membersOf(source);
      if (source === undefined || !states.has(source)) add("error", file, `${name}: derivedFrom state ${JSON.stringify(derived.state ?? null)} is not a state of this application`);
      const map = isObject(derived.map) ? derived.map : {};
      for (const [from, to] of Object.entries(map)) {
        if (source !== undefined && states.has(source) && !sourceMembers.includes(from)) add("error", file, `${name}: derivedFrom map names "${from}", which is not a member of ${source}`);
        if (typeof to !== "string" || !members.includes(to)) add("error", file, `${name}: derivedFrom map sends "${from}" to ${JSON.stringify(to)}, which is not a member of ${name}`);
        else markReached(name, [to]);
      }
      if (source !== undefined && states.has(source)) for (const member of sourceMembers) if (!(member in map)) add("error", file, `${name}: derivedFrom map has no entry for ${source} member "${member}"`);
    }
  }

  for (const useCase of app.useCases) {
    const transitions = Array.isArray(useCase.data.transitions) ? useCase.data.transitions : [];
    for (const transition of transitions) {
      if (!isObject(transition)) continue;
      const stateName = transition.state;
      if (typeof stateName !== "string" || !states.has(stateName)) {
        add("error", useCase.file, `${useCase.name}: transition names state ${JSON.stringify(stateName ?? null)}, which does not exist`);
        continue;
      }
      for (const key of ["from", "to"]) {
        for (const member of textsOf(transition[key])) if (!membersOf(stateName).includes(member)) add("error", useCase.file, `${useCase.name}: transition ${key} "${member}" is not a member of ${stateName}`);
      }
      markReached(stateName, textsOf(transition.to));
      if (isObject(states.get(stateName)?.data.derivedFrom)) add("warning", useCase.file, `${useCase.name}: writes a transition on ${stateName}, which is derived and cannot be written`);
    }
  }

  for (const state of app.states) {
    for (const member of state.members) if (!reached.get(state.name)?.has(member.name)) add("error", state.file, `${state.name}: member "${member.name}" is never reached`);
  }
  return findings;
};
