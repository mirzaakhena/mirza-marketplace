import { posix } from "node:path";
import { TITLE_LIMIT } from "../check/title.js";
import { plural, relation, snake, sql, words } from "./name.js";
import type { Column, Stored } from "./stored.js";

/** An entity to write, with the unique keys the caller gave, as fields. */
export type Plan = Stored & { uniques: string[][]; /** Whether it gets the list of everybody's rows. */ fullList: boolean };

/** A gateway that finds the rows of one relation. */
type List = { name: string; column: Column };

function lists(plan: Plan): List[] {
  return plan.columns.filter((column) => column.ref).map((column) => ({ name: `Find${plural(plan.entity)}By${relation(column.field)}`, column }));
}

/** The gateway that finds every row. */
export function fullList(plan: Stored): string {
  return `FindAll${plural(plan.entity)}`;
}

/** The contracts written for an entity, in the order of the file. */
export function contractsOf(plan: Plan): string[] {
  return [`Find${plan.entity}`, ...lists(plan).map((list) => list.name), ...(plan.fullList ? [fullList(plan)] : []), `Insert${plan.entity}`, `Save${plan.entity}`, `Remove${plan.entity}`];
}

function importPath(from: string, file: string): string {
  const path = posix.relative(from, file).replace(/\.ts$/, ".js");
  return path.startsWith(".") ? path : `./${path}`;
}

/** A whole number is a bigint, which refuses a fraction; the driver returns it as text. */
const isWhole = (column: Column): boolean => column.kind === "number" && !column.fractional;

function columnType(column: Column): string {
  if (column.kind === "number") return column.fractional ? "double precision" : "bigint";
  return column.kind === "json" ? "jsonb" : column.kind;
}

export function migrationText(plan: Plan): string {
  const line = (column: Column): string => {
    const name = sql(column.name);
    const parts = [name, columnType(column), column.field === "id" ? "PRIMARY KEY" : column.optional ? "" : "NOT NULL"];
    if (column.ref || column.field === "id") parts.push(`CHECK (${name} <> '')`);
    if (isWhole(column)) parts.push(`CHECK (${name} BETWEEN ${Number.MIN_SAFE_INTEGER} AND ${Number.MAX_SAFE_INTEGER})`);
    return parts.filter((part) => part !== "").join(" ");
  };
  const column = (field: string): Column => plan.columns.find((item) => item.field === field) as Column;
  const keys = plan.uniques.map((fields) => `UNIQUE (${fields.map((field) => sql(column(field).name)).join(", ")})`);
  const indexes = lists(plan).filter((list) => !plan.uniques.some((fields) => fields[0] === list.column.field));
  const table = sql(plan.table);
  const notes = [`-- ${plan.entity}, ${plan.file}`];
  if (plan.columns.some(isWhole)) notes.push("-- A bigint keeps to the whole numbers JavaScript holds exactly, so none is rounded when it is read.");
  return `${notes.join("\n")}
CREATE TABLE ${table} (
${[...plan.columns.map(line), ...keys].map((text) => `  ${text}`).join(",\n")}
);
${indexes.map((list) => `CREATE INDEX ON ${table} (${sql(list.column.name)});\n`).join("")}`;
}

export function contractText(plan: Plan): string {
  const { entity } = plan;
  const one = words(entity);
  const many = words(plural(entity));
  const taken = plan.uniques.map((fields) => `, or when another one has the same ${fields.map((field) => `\`${field}\``).join(" and ")}`).join("");
  const found = lists(plan).map(
    ({ name, column }) => `/** Finds the ${many} with this \`${column.field}\`, ordered by id; an empty list when there are none, and for an empty id. */
export type ${name} = ActionHandler<string, ${entity}[]>;

`,
  );
  if (plan.fullList) found.push(`/** Finds all ${many}, ordered by id: everybody's data. For an administrator or a scheduled job, or when these are open to all; for the rows of one owner, use or write a gateway with a filter. */
export type ${fullList(plan)} = ActionHandler<void, ${entity}[]>;

`);
  return `import type { ActionHandler } from "skeleto";
import type { ${entity} } from "${importPath("gateway", plan.file)}";

/** Finds one ${one} by its id; \`undefined\` when there is none. */
export type Find${entity} = ActionHandler<string, ${entity} | undefined>;

${found.join("")}/** Adds a new ${one}. A \`conflict\` when its id is taken${taken}. */
export type Insert${entity} = ActionHandler<${entity}, void>;

/** Writes every field of ${/^[aeiou]/.test(one) ? "an" : "a"} ${one} that is already stored; \`not_found\` when it is not${taken === "" ? "" : `. A \`conflict\`${taken.replace(", or", "")}; when two are saved with it at the same moment, the later one fails with the error of Postgres and its transaction cannot go on`}. It does not notice a change made since the ${one} was read: the last one to save wins. */
export type Save${entity} = ActionHandler<${entity}, void>;

/** Removes one ${one} by its id; does nothing when there is none. */
export type Remove${entity} = ActionHandler<string, void>;
`;
}

/** A text in the generated TypeScript: in backticks only when it holds a quote. */
function quoted(text: string): string {
  return text.includes('"') ? `\`${text}\`` : `"${text}"`;
}

/** The shortest of the titles that fits the limit of \`check\`, or the last one. */
function title(...titles: string[]): string {
  return titles.find((text) => text.length <= TITLE_LIMIT) ?? titles[titles.length - 1] ?? "";
}

export function implementationText(plan: Plan): string {
  const { entity, columns } = plan;
  const table = sql(plan.table);
  const one = words(entity);
  const many = words(plural(entity));
  const row = `${entity}Row`;
  const camel = snake(entity).replace(/_(\w)/g, (_, letter: string) => letter.toUpperCase());
  const [toEntity, toValues] = [`${camel}Of`, `${camel}Values`];
  const others = columns.slice(1);

  const typeOf = (column: Column): string => column.plainType ?? (column.optional ? `NonNullable<${entity}["${column.field}"]>` : `${entity}["${column.field}"]`);
  const rowType = (column: Column): string => {
    const type = isWhole(column) ? "string" : typeOf(column);
    return `  ${column.name}: ${type}${column.optional ? " | null" : ""};${isWhole(column) ? " // the driver returns a bigint as text" : ""}`;
  };
  const read = (column: Column): string => {
    const value = isWhole(column) ? `Number(row.${column.name})${column.narrow ? ` as ${typeOf(column)}` : ""}` : `row.${column.name}`;
    return column.optional ? `    ...(row.${column.name} === null ? {} : { ${column.field}: ${value} }),` : `    ${column.field}: ${value},`;
  };
  const write = (column: Column): string => {
    // The driver would write a Date in local time, which puts a date from before time zones had whole minutes seconds off, and only warns about an invalid one.
    if (column.kind === "timestamptz") return `    entity.${column.field}${column.optional ? "?" : ""}.toISOString(),`;
    if (column.kind !== "json") return `    entity.${column.field},`;
    return column.numbers.length === 0 ? `    JSON.stringify(entity.${column.field}),` : `    jsonOf(entity.${column.field}, Number.${column.fractional ? "isFinite" : "isSafeInteger"}),`;
  };
  const jsonOf = `
/** The JSON of a nested value. A number that is not \`allowed\` stops it: JSON itself would write NaN as null. */
function jsonOf(value: unknown, allowed: (item: number) => boolean): string | undefined {
  return JSON.stringify(value, (key, item: unknown) => {
    if (typeof item === "number" && !allowed(item)) throw new Error(\`\${key}: the number \${item} cannot be stored\`);
    return item;
  });
}
`;
  const gateway = (name: string, heading: string, kind: "read" | "write", body: string): string => `
/**
 * ${heading}
 *
 * @Gateway {"system": "Postgres", "kind": "${kind}"}
 */
export function impl${name}(database: Database): ${name} {
  return async (ctx${name === fullList(plan) ? "" : kind === "read" || name.startsWith("Remove") ? ", id" : ", entity"}) => {
${body}
  };
}
`;
  const finds = lists(plan).map(({ name, column }) =>
    gateway(
      name,
      title(`Find ${many} by ${words(relation(column.field))}`, `Find by ${words(relation(column.field))}`),
      "read",
      `    const { rows } = await database(ctx).query<${row}>(${quoted(`SELECT * FROM ${table} WHERE ${sql(column.name)} = $1 ORDER BY id`)}, [id]);
    return rows.map(${toEntity});`,
    ),
  );
  if (plan.fullList) {
    finds.push(
      gateway(
        fullList(plan),
        title(`Find all ${many}`, "Find all"),
        "read",
        `    const { rows } = await database(ctx).query<${row}>(${quoted(`SELECT * FROM ${table} ORDER BY id`)}, []);
    return rows.map(${toEntity});`,
      ),
    );
  }
  const refused = (kind: string, words_: string, code: string): string => `    if (rows.length === 0) throw new BusinessError("${kind}", \`${words_}\`, undefined, "${plan.table}_${code}");`;
  // Postgres ends the transaction on a broken unique key, and a caller that goes on after the `conflict` would lose all it wrote without a word. So the key is looked at in the same statement, before it breaks.
  const place = (field: string): number => columns.findIndex((column) => column.field === field) + 1;
  const sameKeys = plan.uniques.map((fields) => fields.map((field) => `other.${sql(columns[place(field) - 1]?.name ?? "")} = $${place(field)}`).join(" AND "));
  const unique = sameKeys.length === 0 ? "" : `
         AND NOT EXISTS (SELECT FROM ${table} other WHERE other.id <> $1 AND (${sameKeys.join(" OR ")}))`;
  const storedAnyway = `    if (rows.length === 0 && (await database(ctx).query(${quoted(`SELECT id FROM ${table} WHERE id = $1`)}, [entity.id])).rows.length > 0) {
      throw new BusinessError("conflict", \`another ${one} has the same unique key as \${entity.id}\`, undefined, "${plan.table}_already_exists");
    }
`;
  const same = plan.uniques.length === 0 ? "" : ", or another one has the same unique key";
  return `import type { Database } from "../../config.js";
import { BusinessError } from "../../entity/error.js";
import type { ${entity} } from "${importPath("gateway/postgres", plan.file)}";
import type { ${contractsOf(plan).join(", ")} } from "../${plan.table}.js";

/** A row of the table \`${plan.table}\`. */
type ${row} = {
${columns.map(rowType).join("\n")}
};

function ${toEntity}(row: ${row}): ${entity} {
  return {
${columns.map(read).join("\n")}
  };
}

/** The values of a row, in the order the statements below number them. */
function ${toValues}(entity: ${entity}): unknown[] {
  return [
${columns.map(write).join("\n")}
  ];
}
${columns.some((column) => column.kind === "json" && column.numbers.length > 0) ? jsonOf : ""}${gateway(
    `Find${entity}`,
    title(`Find ${one}`, "Find one"),
    "read",
    `    const { rows } = await database(ctx).query<${row}>(${quoted(`SELECT * FROM ${table} WHERE id = $1`)}, [id]);
    return rows[0] && ${toEntity}(rows[0]);`,
  )}${finds.join("")}${gateway(
    `Insert${entity}`,
    title(`Insert ${one}`, "Insert one"),
    "write",
    `    const { rows } = await database(ctx).query(
      \`INSERT INTO ${table} (${columns.map((column) => sql(column.name)).join(", ")})
       VALUES (${columns.map((_, at) => `$${at + 1}`).join(", ")})
       ON CONFLICT DO NOTHING
       RETURNING id\`,
      ${toValues}(entity),
    );
${refused("conflict", `${one} \${entity.id} already exists${same}`, "already_exists")}`,
  )}${gateway(
    `Save${entity}`,
    title(`Save ${one}`, "Save one"),
    "write",
    `    const { rows } = await database(ctx).query(
      \`UPDATE ${table}
       SET ${others.length === 0 ? "id = $1" : others.map((column, at) => `${sql(column.name)} = $${at + 2}`).join(", ")}
       WHERE id = $1${unique}
       RETURNING id\`,
      ${toValues}(entity),
    );
${plan.uniques.length === 0 ? "" : storedAnyway}${refused("not_found", `${one} \${entity.id} does not exist`, "not_found")}`,
  )}${gateway(`Remove${entity}`, title(`Remove ${one}`, "Remove one"), "write", `    await database(ctx).query(${quoted(`DELETE FROM ${table} WHERE id = $1`)}, [id]);`)}`;
}
