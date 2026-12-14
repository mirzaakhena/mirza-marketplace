import type { Check } from "../check.js";

/** UTG-5: a skeleton (a use case that only throws `tech_debt` without a gap) must say so with `// TechDebt Planned <layer>`, so that it is counted. */
export const checkSkeletons: Check = (app) =>
  app.useCases
    .filter((useCase) => useCase.skeleton && !useCase.planned)
    .map((useCase) => ({
      severity: "error" as const,
      file: useCase.file,
      message: `${useCase.name} only throws BusinessError("tech_debt") without a gap, so it is a skeleton: mark it \`// TechDebt Planned <layer>: <reason>\` (UTG-5)`,
    }));
