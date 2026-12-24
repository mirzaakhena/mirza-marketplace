import type { Check, Finding } from "../check.js";

const warning = (file: string, line: number, message: string): Finding => ({ severity: "warning", file, message: `${file}:${line}: ${message}` });

/**
 * Three things that can be seen in the text: a layer importing what it must not (UC-9, CTL-1), a use case or entity reading the clock or randomness itself (UC-10),
 * and a `@Ref` naming an entity that does not exist (ENT-14). Warnings, so that an application that already has one still passes while it is mended.
 */
export const checkLayers: Check = (app) => [
  ...app.layerImports.flatMap(({ file, line, specifier, target }) => {
    if (target === undefined) return [];
    if (file.startsWith("controller/")) return target.startsWith("gateway/") ? [warning(file, line, `imports "${specifier}": a controller calls use cases, never a gateway (CTL-1)`)] : [];
    const implementation = /^gateway\/[^/]+\/./.test(target) || /^(controller\/|config(\.js)?$)/.test(target);
    return implementation ? [warning(file, line, `imports "${specifier}": a use case knows only entities and gateway contracts (UC-9)`)] : [];
  }),
  ...app.unpredictable.map(({ file, line, text }) => warning(file, line, `\`${text}\` reads the clock or randomness: ask a gateway for it, once, at the start of the use case (UC-10)`)),
  ...app.entities.flatMap((entity) =>
    entity.fields.flatMap((field) => {
      const target = field.ref?.entity;
      if (typeof target !== "string" || app.entities.some((other) => other.name === target)) return [];
      return [{ severity: "warning" as const, file: entity.file, message: `${entity.name}.${field.name}: @Ref names "${target}", and there is no such @Entity (ENT-14)` }];
    }),
  ),
];
