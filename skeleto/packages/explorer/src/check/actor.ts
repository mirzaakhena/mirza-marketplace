import type { Check, Finding } from "../check.js";

/** Two writings of one actor differ only in case or spacing: they are one name written in several ways. */
function normal(actor: string): string {
  return actor.trim().replace(/\s+/g, " ").toLowerCase();
}

export const checkActors: Check = (app) => {
  const findings: Finding[] = [];
  const byName = new Map<string, { spellings: Set<string>; useCases: string[] }>();
  for (const useCase of app.useCases) {
    const actor = useCase.data.actor;
    if (typeof actor !== "string" || actor.trim() === "") {
      findings.push({ severity: "error", file: useCase.file, message: `${useCase.name}: @UseCase needs "actor" as one text` });
      continue;
    }
    const entry = byName.get(normal(actor)) ?? { spellings: new Set<string>(), useCases: [] };
    entry.spellings.add(actor);
    entry.useCases.push(useCase.name);
    byName.set(normal(actor), entry);
  }
  const fileOf = (name: string): string => app.useCases.find((useCase) => useCase.name === name)?.file ?? "";
  for (const entry of byName.values()) {
    if (entry.spellings.size > 1) {
      const spellings = [...entry.spellings].map((spelling) => JSON.stringify(spelling)).join(", ");
      findings.push({ severity: "error", file: fileOf(entry.useCases[0] ?? ""), message: `actor written in several ways: ${spellings} (used by ${entry.useCases.join(", ")})` });
    }
  }
  if (byName.size > 1) {
    for (const entry of byName.values()) {
      const only = entry.useCases[0] ?? "";
      if (entry.useCases.length === 1) findings.push({ severity: "warning", file: fileOf(only), message: `${only}: actor ${JSON.stringify([...entry.spellings][0])} is used by this use case only` });
    }
  }
  return findings;
};
