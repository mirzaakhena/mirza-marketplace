import type { App, FlowNode, UseCase } from "./type.js";

/**
 * The formula of the complexity score, in one place: what each kind of item is worth. The score of a use case is the sum of (count x weight).
 * To weigh one kind more, change its number here; the page prints the formula from this table, so it cannot drift from the numbers.
 */
export const WEIGHTS = {
  branch: 1,
  loop: 1,
  gateway: 1,
  domain: 1,
  rejection: 1,
  open: 1,
} as const;

export type Kind = keyof typeof WEIGHTS;

/** The words the page uses for each kind, in the order of its columns. */
export const KINDS: { kind: Kind; label: string; what: string }[] = [
  { kind: "branch", label: "Branches", what: "each `if` or `else if`, and each `switch`" },
  { kind: "loop", label: "Loops", what: "each `for`, `for...of`, `for...in`, `while` and `do`" },
  { kind: "gateway", label: "Gateway calls", what: "each call on a gateway the use case depends on" },
  { kind: "domain", label: "Domain calls", what: "each call of a domain function" },
  { kind: "rejection", label: "Rejections", what: "each `throw`" },
  { kind: "open", label: "Open notes", what: "each `Assumption` and each `TechDebt` (gap, planned, shortcut) written inside the use case" },
];

/** The score at or above which a use case is marked complex, until the reader changes it on the page. */
export const DEFAULT_THRESHOLD = 15;

export type Complexity = { counts: Record<Kind, number>; score: number };

/** An `if` chain has one branch per `if` and `else if`; the closing `else` is the way out of the chain, not a decision of its own. A `try` decides nothing here. */
function countFlow(flow: FlowNode[], counts: Record<Kind, number>): void {
  for (const node of flow) {
    if (node.kind === "call") counts[node.domain === true ? "domain" : "gateway"]++;
    else if (node.kind === "throw") counts.rejection++;
    else if (node.kind === "loop") {
      counts.loop++;
      countFlow(node.body, counts);
    } else if (node.kind === "alt") {
      if (node.frameKind === "switch") counts.branch++;
      else if (node.frameKind === undefined) counts.branch += node.branches.length - (node.branches.length > 1 && node.branches[node.branches.length - 1]?.label === "otherwise" ? 1 : 0);
      for (const branch of node.branches) countFlow(branch.body, counts);
    }
  }
}

/** The complexity of one use case, read from the flow a reader sees and from the markers whose owner is the use case function. */
export function complexityOf(app: App, useCase: UseCase): Complexity {
  const counts: Record<Kind, number> = { branch: 0, loop: 0, gateway: 0, domain: 0, rejection: 0, open: 0 };
  countFlow(useCase.flow, counts);
  counts.open = app.markers.filter((m) => m.owner === useCase.name && (m.kind === "Assumption" || m.kind === "Gap" || m.kind === "Planned" || m.kind === "Shortcut")).length;
  const score = KINDS.reduce((sum, k) => sum + counts[k.kind] * WEIGHTS[k.kind], 0);
  return { counts, score };
}
