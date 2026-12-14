import type { Check, Finding } from "../check.js";

const LITERAL = /^(?:"[^"]*"|'[^']*')$/;

/** A field type that is two or more string literals joined by `|` (`undefined` or `null` next to them does not make it less so). */
function isLiteralUnion(type: string): boolean {
  return type.split("|").filter((part) => LITERAL.test(part.trim())).length >= 2;
}

export const checkValues: Check = (app) => {
  const findings: Finding[] = [];
  for (const entity of app.entities) {
    for (const field of entity.fields) {
      if (isLiteralUnion(field.type)) {
        findings.push({ severity: "error", file: entity.file, message: `${entity.name}.${field.name}: type ${field.type} lists literal values on the field; give the set a name as a value type` });
      }
    }
  }
  const files = new Map<string, string[]>();
  for (const valueType of app.valueTypes) files.set(valueType.name, [...(files.get(valueType.name) ?? []), valueType.file]);
  for (const [name, where] of files) {
    if (where.length > 1) findings.push({ severity: "error", file: where[1] ?? "", message: `${name}: the value type is declared ${where.length} times (${where.join(", ")})` });
  }
  return findings;
};
