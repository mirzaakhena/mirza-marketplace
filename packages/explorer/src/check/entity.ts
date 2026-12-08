import type { Check } from "../check.js";

/** ENT-4: a file of `entity/` imports only other files of `entity/`, type-only imports included. A package or a built-in is outside too, and so is a path alias: only a relative path shows where it points. */
export const checkEntityImports: Check = (app) =>
  app.entityImports
    .filter(({ target }) => target !== "entity" && target?.startsWith("entity/") !== true)
    .map(({ file, line, specifier }) => ({ severity: "error", file, message: `${file}:${line}: imports "${specifier}", which is outside the entity folder; an entity imports only files of entity/, by a relative path (ENT-4)` }));
