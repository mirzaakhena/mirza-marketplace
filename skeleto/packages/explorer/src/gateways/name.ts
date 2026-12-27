/** Every name the generator makes, from the name of an entity or a field. */

/** `FineMovement` and `fineMovement` give `fine_movement`, `SMSMessage` gives `sms_message`. */
export function snake(name: string): string {
  return name.replace(/([A-Z]+)([A-Z][a-z])/g, "$1_$2").replace(/([a-z0-9])([A-Z])/g, "$1_$2").toLowerCase();
}

/** `Category` gives `Categories`, `Box` gives `Boxes`, `Loan` gives `Loans`: spelling only, so an irregular word (`Person`) gets the plain rule (`Persons`). */
export function plural(name: string): string {
  if (/[^aeiou]y$/i.test(name)) return `${name.slice(0, -1)}ies`;
  return /(s|x|z|ch|sh)$/i.test(name) ? `${name}es` : `${name}s`;
}

/** What a `@Ref` field points at, by the name of the field and not of the entity, so two fields to one entity differ: `fromAccountId` gives `FromAccount`. */
export function relation(field: string): string {
  const name = field.replace(/(?<=.)I[dD]$/, "");
  return name.charAt(0).toUpperCase() + name.slice(1);
}

/** The words of a name, for a title or a comment: `FineMovement` gives `fine movement`. */
export function words(name: string): string {
  return snake(name).replaceAll("_", " ");
}

/** The words Postgres 17 does not take as a table or column name without quotes: `pg_get_keywords()` classes R and T, and two of class C that fail in an expression. The Postgres test compares it with the server. */
export const QUOTED = new Set(
  (
    "all analyse analyze and any array as asc asymmetric authorization binary both case cast check collate collation column concurrently constraint create cross current_catalog " +
    "current_date current_role current_schema current_time current_timestamp current_user default deferrable desc distinct do else end except false fetch for foreign freeze from full grant " +
    "group having ilike in initially inner intersect into is isnull join lateral leading left like limit localtime localtimestamp natural not notnull null offset on only or order outer " +
    "overlaps placing primary references returning right select session_user similar some symmetric system_user table tablesample then to trailing true union unique user using variadic " +
    "verbose when where window with bigint bit"
  ).split(" "),
);

/** The columns Postgres itself puts on every table. */
const SYSTEM_COLUMNS = ["tableoid", "xmin", "cmin", "xmax", "cmax", "ctid"];

/** A name as written in SQL: in quotes only when Postgres needs them. */
export function sql(name: string): string {
  return QUOTED.has(name) ? `"${name}"` : name;
}

/** Why a table or column name cannot be used; nothing when it can. Postgres cuts a longer name off without an error, and two could then become one. */
export function badName(name: string, what: "table" | "column"): string | undefined {
  if (!/^[a-z_][a-z0-9_]*$/.test(name)) return `"${name}" is not a plain ${what} name (letters, digits and _ only)`;
  if (name.length > 63) return `the ${what} name "${name}" is longer than the 63 characters Postgres keeps`;
  return what === "column" && SYSTEM_COLUMNS.includes(name) ? `"${name}" is a column Postgres keeps for itself` : undefined;
}
