import type { Check, Finding } from "../check.js";
import type { Shape } from "../type.js";

const BUILT_IN = new Set(["Date", "Map", "Set", "WeakMap", "WeakSet", "RegExp", "Promise", "Error", "Function", "Symbol"]);

/** What in a shape is not plain, with where: the field path and the line. A name the application declares as a plain type was written out by the reader, once per contract, so only the leaves are judged. */
function violations(shape: Shape, path: string, file: string): { path: string; line: number; file: string; what: string }[] {
  const at = (what: string) => [{ path, line: shape.line, file, what }];
  switch (shape.kind) {
    case "plain":
      return [];
    case "list":
      return violations(shape.item, `${path}[]`, file);
    case "either":
      return shape.members.flatMap((member) => violations(member, path, file));
    case "object":
      return shape.fields.flatMap((field) => violations(field.shape, `${path}.${field.name}`, file));
    case "alias":
      return violations(shape.shape, path, shape.file);
    case "function":
      return at("a function");
    case "other":
      return at(`${shape.text}, which is not one of the plain forms`);
    case "name":
      // A name written out earlier in the contract was judged there: judging it again at every use would list the same line once per path to it.
      if (shape.declared === "recursive" || shape.declared === "written" || shape.declared === "value") return [];
      if (shape.declared === "unknown" && !BUILT_IN.has(shape.name)) return at(`${shape.name}, a type that is not declared as plain in this application`);
      return at(shape.declared === "unknown" ? `${shape.name}, a built-in object (write a date as ISO text)` : `${shape.name}, ${{ class: "a class", entity: "an entity", gateway: "a gateway" }[shape.declared]}`);
  }
}

/** UC-21: the Request and the Response of a use case (the two arguments of its `ActionHandler`, whatever they are named) are plain data: text, number, boolean, lists, nested plain objects, and named values. */
export const checkContracts: Check = (app) => {
  const findings: Finding[] = [];
  for (const contract of app.contracts) {
    for (const found of violations(contract.shape, "", contract.file)) {
      findings.push({ severity: "error", file: found.file, message: `${contract.useCase}: ${contract.name}${found.path} (line ${found.line}) holds ${found.what}; a Request and a Response hold plain data only (UC-21)` });
    }
  }
  return findings;
};
