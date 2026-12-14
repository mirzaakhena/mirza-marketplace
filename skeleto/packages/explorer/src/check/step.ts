import type { Check, Finding } from "../check.js";

/** `// Step:` must sit directly above a statement of a use case (comments such as Decision may stand between, a blank line may not). */
export const checkSteps: Check = (app) => {
  const findings: Finding[] = [];
  const useCases = new Set(app.useCases.map((useCase) => `${useCase.file}\0${useCase.name}`));
  for (const useCase of app.useCases) {
    if (useCase.unusedSteps > 0) {
      findings.push({ severity: "error", file: useCase.file, message: `${useCase.name}: ${useCase.unusedSteps} \`// Step:\` comment(s) are not directly above a statement (a blank line breaks it)` });
    }
  }
  for (const marker of app.markers) {
    if (marker.kind === "Step" && !useCases.has(`${marker.file}\0${marker.owner}`)) {
      findings.push({ severity: "error", file: marker.file, message: `${marker.file}:${marker.line}: \`// Step:\` is not inside a use case (${marker.owner ?? "no function"})` });
    }
  }
  return findings;
};
