import type { App, FlowNode } from "./type.js";

function list(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function text(value: unknown): string {
  return typeof value === "string" ? value : JSON.stringify(value) ?? "?";
}

function countCalls(nodes: FlowNode[]): number {
  let total = 0;
  for (const node of nodes) {
    if (node.kind === "call") total++;
    else if (node.kind === "loop") total += countCalls(node.body);
    else if (node.kind === "alt") total += node.branches.reduce((sum, branch) => sum + countCalls(branch.body), 0);
  }
  return total;
}

/** What was read, as lines of text. It only describes: nothing here judges the reading, and a key it does not know is shown as written. */
export function printApp(app: App): string {
  const lines: string[] = [];
  function section(name: string, count: number): void {
    lines.push(`${lines.length === 0 ? "" : "\n"}${name} (${count})`);
  }

  section("Use cases", app.useCases.length);
  for (const useCase of app.useCases) {
    lines.push(`  ${useCase.name}: ${useCase.title}${useCase.planned ? " [planned]" : ""}`);
    lines.push(`    actor: ${useCase.data.actor === undefined ? "-" : text(useCase.data.actor)}  file: ${useCase.file}  calls in flow: ${countCalls(useCase.flow)}`);
    for (const raw of list(useCase.data.transitions)) {
      const t = (typeof raw === "object" && raw !== null ? raw : {}) as Record<string, unknown>;
      const from = list(t.from).length > 0 ? list(t.from).map(text).join(" | ") : t.from === undefined || t.from === null ? "(birth)" : text(t.from);
      lines.push(`    transition: ${text(t.state)} ${from} -> ${text(t.to)}${t.main === true ? " (main)" : ""}`);
    }
  }

  section("Gateways", app.gateways.length);
  for (const gateway of app.gateways) lines.push(`  ${gateway.name}: ${gateway.title}  system: ${gateway.data.system === undefined ? "-" : text(gateway.data.system)}  returns: ${gateway.returns}`);

  section("Entities", app.entities.length);
  for (const entity of app.entities) {
    lines.push(`  ${entity.name}: ${entity.title}  file: ${entity.file}`);
    for (const field of entity.fields) {
      const ref = field.ref === undefined ? "" : `  -> ${text(field.ref.entity)}`;
      lines.push(`    ${field.name}${field.optional ? "?" : ""}: ${field.type}${field.title === "" ? "" : `  "${field.title}"`}${ref}`);
    }
    for (const rule of list(entity.data.invariants)) lines.push(`    rule: ${text(rule)}`);
  }

  section("States", app.states.length);
  for (const state of app.states) {
    lines.push(`  ${state.name}: ${state.title}  of: ${state.data.entity === undefined ? "-" : text(state.data.entity)}  file: ${state.file}`);
    lines.push(`    members: ${state.members.map((member) => member.name).join(", ")}`);
    for (const phase of list(state.data.phases)) {
      const p = (typeof phase === "object" && phase !== null ? phase : {}) as Record<string, unknown>;
      lines.push(`    phase ${text(p.title)}: ${list(p.members).map(text).join(", ")}`);
    }
    for (const timed of list(state.data.timed)) {
      const t = (typeof timed === "object" && timed !== null ? timed : {}) as Record<string, unknown>;
      lines.push(`    timed: ${text(t.from)} -> ${text(t.to)} when ${text(t.when)}`);
    }
    const derived = state.data.derivedFrom;
    if (typeof derived === "object" && derived !== null) lines.push(`    derived from: ${text((derived as Record<string, unknown>).state)}`);
  }

  section("Value types", app.valueTypes.length);
  for (const valueType of app.valueTypes) lines.push(`  ${valueType.name}: ${valueType.title === "" ? "(no title)" : valueType.title}  values: ${valueType.members.map((member) => member.name).join(", ")}`);

  section("Domain functions", app.domainFunctions.length);
  for (const fn of app.domainFunctions) lines.push(`  ${fn.name}  in: ${fn.module}  file: ${fn.file}`);

  section("Comment markers", app.markers.length);
  for (const marker of app.markers) {
    const what = marker.kind === "Planned" || marker.kind === "Shortcut" ? `TechDebt ${marker.kind}` : marker.kind;
    lines.push(`  ${what}${marker.id === undefined ? "" : ` ${marker.id}`}${marker.layer === undefined ? "" : ` ${marker.layer}`}${marker.milestone === undefined ? "" : ` ${marker.milestone}`}${marker.origin === undefined ? "" : ` (${marker.origin})`}: ${marker.text}${marker.decision === undefined ? "" : ` => ${marker.decision}`}  (${marker.file}:${marker.line}${marker.owner === undefined ? "" : ` ${marker.owner}`})`);
  }
  return `${lines.join("\n")}\n`;
}
