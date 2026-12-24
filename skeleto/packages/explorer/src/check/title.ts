import type { Check, Finding } from "../check.js";
import type { Titled } from "../type.js";

/** A title may be 40 characters; exactly 40 is fine. */
export const TITLE_LIMIT = 40;

type Item = Titled & { who: string; file: string; what: string };

export const checkTitles: Check = (app) => {
  const findings: Finding[] = [];
  const add = (severity: Finding["severity"], file: string, message: string): void => void findings.push({ severity, file, message });
  const items: Item[] = [];
  const keep = (who: string, file: string, what: string, titled: Titled): Item => {
    const item = { who, file, what, ...titled };
    items.push(item);
    return item;
  };

  /** The rules of a title that must be there: the display text of an entity, a use case, a gateway and a member of a state. */
  const required = (item: Item): void => {
    if (item.title === "") add("error", item.file, `${item.who}: ${item.what} has no title (the first line of its JSDoc)`);
    else if (item.title.endsWith(".")) add("error", item.file, `${item.who}: the title "${item.title}" of ${item.what} ends with a full stop`);
    if (item.continued === true) add("error", item.file, `${item.who}: the title of ${item.what} runs over more than one line; one line, then a blank line, then the explanation`);
  };
  /** A title that helps but may be left out: a missing one is a warning. */
  const optional = (item: Item): void => {
    if (item.title === "") add("warning", item.file, `${item.who}: ${item.what} has no title`);
  };

  for (const entity of app.entities) required(keep(entity.name, entity.file, "the entity", entity));
  for (const useCase of app.useCases) required(keep(useCase.name, useCase.file, "the use case", useCase));
  for (const gateway of app.gateways) required(keep(gateway.name, gateway.file, "the gateway", gateway));
  for (const state of app.states) {
    keep(state.name, state.file, "the state", state);
    const seen = new Set<string>();
    for (const member of state.members) {
      required(keep(state.name, state.file, `member "${member.name}"`, member));
      if (member.title === "") continue;
      if (seen.has(member.title)) add("error", state.file, `${state.name}: the title "${member.title}" is on more than one member (member "${member.name}" and another)`);
      seen.add(member.title);
    }
  }
  // A field may go without a title (KOM-13): a warning for each `id` buried the warnings that matter. A title it does have is still measured.
  for (const entity of app.entities) for (const field of entity.fields) keep(`${entity.name}.${field.name}`, entity.file, "the field", field);
  for (const valueType of app.valueTypes) {
    optional(keep(valueType.name, valueType.file, "the value type", valueType));
    for (const member of valueType.members) optional(keep(valueType.name, valueType.file, `value "${member.name}"`, member));
  }

  // Only what the viewer shows as a name is kept in `items`; the title of an ordinary function is only a hover note, so it is not measured (owner, 2026-12-08).
  for (const item of items) {
    const length = Array.from(item.title).length;
    if (length > TITLE_LIMIT) add("warning", item.file, `${item.who}: the title of ${item.what} has ${length} characters; ${TITLE_LIMIT} is the most`);
  }
  return findings;
};
