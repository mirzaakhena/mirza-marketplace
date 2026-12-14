import type { Check, Finding } from "../check.js";
import { USECASE_FOLDER } from "../area.js";

/** The classes of an area: Core is the purpose of the application, Supporting is needed but not what makes it worth building, Generic is a solved problem that can be bought or reused. */
export const AREA_CLASSES = ["Core", "Supporting", "Generic"];

/** Areas live in code: every folder under `usecase/` has a file named like it, whose `@Area` marker says exactly one class. A use case outside any area folder is only a warning. */
export const checkAreas: Check = (app) => {
  const findings: Finding[] = [];
  for (const area of app.areas) {
    if (area.file === undefined) {
      findings.push({ severity: "error", file: area.folder, message: `${area.name}: the area folder has no area file; add ${area.folder}/${area.name}.ts with the title, the reason and @Area {"class": ...}` });
      continue;
    }
    for (const problem of area.problems) findings.push({ severity: "error", file: area.file, message: `${area.name}: ${problem}` });
    if (area.class === undefined) findings.push({ severity: "error", file: area.file, message: `${area.name}: the area file has no class; write @Area {"class": "Core"} (or Supporting, Generic) in its first JSDoc block` });
    else if (!AREA_CLASSES.includes(area.class)) findings.push({ severity: "error", file: area.file, message: `${area.name}: the class is ${area.class}, which is not known; it must be exactly one of ${AREA_CLASSES.join(", ")}` });
  }
  const loose = new RegExp(`^${USECASE_FOLDER}/[^/]+\\.ts$`);
  for (const useCase of app.useCases) {
    if (loose.test(useCase.file)) findings.push({ severity: "warning", file: useCase.file, message: `${useCase.name}: the use case is not inside an area folder; move it to ${USECASE_FOLDER}/<area>/` });
  }
  return findings;
};
