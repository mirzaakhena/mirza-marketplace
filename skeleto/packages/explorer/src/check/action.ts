import type { Check, Finding } from "../check.js";

/** ACT-4: every use case and gateway returns a type alias of `ActionHandler<Request, Response>`; any other form is an error, so the shape a reviewer and the tools read is always the same one. */
export const checkActions: Check = (app) => {
  const findings: Finding[] = [];
  for (const [marker, actions] of [["@UseCase", app.useCases], ["@Gateway", app.gateways]] as const) {
    for (const action of actions) {
      if (action.returnProblem === undefined) continue;
      findings.push({
        severity: "error",
        file: action.file,
        message: `${action.name}: the ${marker} function's return type (line ${action.returnProblem.line}) is ${action.returnProblem.problem}; it must be a type alias of ActionHandler<Request, Response> (ACT-4)`,
      });
    }
  }
  return findings;
};
