import { resolve } from "node:path";
import { Node, Project, ts } from "ts-morph";
import type { Identifier, SourceFile, Symbol as TypeSymbol, Type, TypeAliasDeclaration } from "ts-morph";
import { marker } from "../read.js";
import { listSourceFiles } from "../source.js";
import { badName, snake } from "./name.js";

export type ColumnKind = "text" | "boolean" | "timestamptz" | "number" | "json";

export type Column = {
  field: string;
  name: string;
  kind: ColumnKind;
  optional: boolean;
  /** The type as the entity writes it, when it is a basic one (`string`, `Date`); otherwise undefined, and the field is reached as `Entity["field"]`. */
  plainType?: string;
  /** A number of a narrower type (`1 | 2`, a branded number), which `Number(...)` must be told it is. */
  narrow: boolean;
  /** A `@Ref` that holds one id: it gets a gateway of its own. */
  ref: boolean;
  /** Where the numbers are: the field itself, or places inside a `json` column such as `lines[].price`. */
  numbers: string[];
  /** The caller said its numbers may be fractions; otherwise they are whole. */
  fractional: boolean;
};

export type Stored = { entity: string; file: string; table: string; columns: Column[]; /** `@Ref` fields that hold more than one id. */ manyRefs: string[] };

/** What the generator needs to know of an application. `names` is every top-level name and every component, with where it is. */
export type Source = { entities: { name: string; file: string }[]; stored: Stored[]; withoutId: string[]; problems: string[]; names: Map<string, string>; exported: (file: string, name: string) => boolean };

/** Which entities to read, and the number fields (`Entity.field`) that may hold a fraction. */
export type Reading = { wanted: (entity: string) => boolean; skipped: (entity: string) => boolean; fractional: Set<string> };

function openFiles(directory: string): { path: string; file: SourceFile }[] {
  const root = resolve(directory);
  const project = new Project({
    skipAddingFilesFromTsConfig: true,
    compilerOptions: { strict: true, target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.NodeNext, moduleResolution: ts.ModuleResolutionKind.NodeNext, types: [] },
  });
  return listSourceFiles(root).map((path) => ({ path, file: project.addSourceFileAtPath(`${root}/${path}`) }));
}

/** Names the generated files use for something else. */
const TAKEN = ["ActionHandler", "BusinessError", "Database", "Date", "JSON", "Number"];

/**
 * Reads the entities with the type checker, unlike `readApp`, which reads names only: a column must know what `Address` or `Pick<Loan, "id">` stands for.
 * Whatever has no certain column is a problem naming the entity and the field.
 */
export function readStored(directory: string, reading: Reading): Source {
  const files = openFiles(directory);
  const source: Source = { entities: [], stored: [], withoutId: [], problems: [], names: new Map(), exported: (path, name) => files.find((item) => item.path === path)?.file.getExportedDeclarations().has(name) ?? false };
  const aliases: { alias: TypeAliasDeclaration; path: string }[] = [];
  for (const { path, file } of files) {
    for (const [name, line] of namesOf(file)) if (!source.names.has(name)) source.names.set(name, `${path}:${line}`);
    for (const alias of file.getTypeAliases()) if (marker(alias.getJsDocs(), "Entity").present) aliases.push({ alias, path });
    for (const other of file.getInterfaces()) if (reading.wanted(other.getName()) && marker(other.getJsDocs(), "Entity").present) source.problems.push(`${other.getName()} (${path}): an entity is a type alias, not an interface`);
  }
  source.entities = aliases.map(({ alias, path }) => ({ name: alias.getName(), file: path }));
  const hasTable = new Set(aliases.filter(({ alias }) => !reading.skipped(alias.getName()) && alias.getType().getProperty("id") !== undefined).map(({ alias }) => alias.getName()));
  for (const { alias, path } of aliases) {
    const name = alias.getName();
    if (!reading.wanted(name)) continue;
    const problem = (text: string): void => void source.problems.push(`${name} (${path}): ${text}`);
    const type = alias.getType();
    if (!type.isObject() || type.isArray() || type.isTuple() || type.getStringIndexType() !== undefined || alias.getTypeParameters().length > 0) {
      problem(`it is not written as one object type, so its fields are not certain${type.isAny() ? missingImport(alias.getTypeNode()) : ""}`);
      continue;
    }
    if (!hasTable.has(name)) {
      source.withoutId.push(name);
      continue;
    }
    if (!alias.isExported()) problem("it is not exported");
    if (TAKEN.includes(name)) problem("the generated files use this name for something else");
    const table = snake(name);
    const bad = badName(table, "table");
    if (bad !== undefined) problem(bad);
    for (const { text, line } of looseRefs(alias)) problem(`the ${text} on line ${line} belongs to no field; put it in a comment of its own, on the line above its field`);
    source.stored.push({ entity: name, file: path, table, ...readColumns(alias, hasTable, reading.fractional, problem) });
  }
  return source;
}

/** The top-level names of a file, and the component names: the return type of a marked function is the name Skeleto wires it by. */
function namesOf(file: SourceFile): [string, number][] {
  const declared = [...file.getTypeAliases(), ...file.getInterfaces(), ...file.getClasses(), ...file.getEnums(), ...file.getFunctions(), ...file.getVariableDeclarations()];
  const names: [string, number][] = declared.map((node) => [node.getName() ?? "", node.getStartLineNumber()]);
  for (const fn of file.getFunctions()) {
    const returned = fn.getReturnTypeNode();
    if (returned !== undefined && ["Config", "Wrapper", "UseCase", "Gateway"].some((kind) => marker(fn.getJsDocs(), kind).present)) names.push([returned.getText().replace(/^Promise<(.*)>$/s, "$1"), returned.getStartLineNumber()]);
  }
  for (const name of file.getExportDeclarations().flatMap((node) => node.getNamedExports())) names.push([name.getAliasNode()?.getText() ?? name.getName(), name.getStartLineNumber()]);
  return names;
}

function readColumns(alias: TypeAliasDeclaration, hasTable: Set<string>, fractional: Set<string>, problem: (text: string) => void): { columns: Column[]; manyRefs: string[] } {
  const columns: Column[] = [];
  const manyRefs: string[] = [];
  for (const property of alias.getType().getProperties()) {
    const field = property.getName();
    const fail = (text: string): void => problem(`${field}: ${text}`);
    const declaration = property.getDeclarations().find(Node.isPropertySignature);
    const type = property.getTypeAtLocation(alias);
    const written = declaration?.getTypeNode()?.getText() ?? type.getText(alias);
    const optional = property.isOptional();
    const name = snake(field);
    const bad = badName(name, "column");
    if (bad !== undefined) fail(bad);
    const twin = columns.find((column) => column.name === name);
    if (twin !== undefined) fail(`its column "${name}" is already the column of ${twin.field}`);

    const members = membersOf(type);
    const kinds = new Set(members.filter((member) => !member.isUndefined()).map(kindOf));
    const numbers: string[] = [];
    const kind = kinds.size === 1 ? [...kinds][0] : undefined;
    if (members.some((member) => member.isNull())) fail(`\`${written}\` may be null, which a table cannot tell from absent; write the field as optional (\`${field}?\`)`);
    else if (!optional && members.some((member) => member.isUndefined())) fail(`\`${written}\` may be undefined; write the field as optional (\`${field}?\`)`);
    else if (kind === undefined) fail(`no column type is known for \`${written}\`${type.isAny() ? missingImport(declaration) : ""}`);
    else if (kind === "json") {
      const refused = jsonProblem(type, declaration ?? alias, field, hasTable, numbers, new Set());
      if (refused !== undefined) fail(refused);
    }
    if (kind === "number") numbers.push(field);

    const isRef = declaration !== undefined && marker(declaration.getJsDocs(), "Ref").present;
    if (isRef && kind === "json") manyRefs.push(field);
    else if (isRef && kind !== undefined && kind !== "text") fail(`a @Ref holds the id of an entity, which is text, not \`${written}\``);
    if (field === "id" && kind !== undefined && (kind !== "text" || optional)) fail(`the id must be text and always present, not \`${optional ? "optional " : ""}${written}\``);
    columns.push({ field, name, kind: kind ?? "text", optional, ...(["string", "number", "boolean", "Date"].includes(written) ? { plainType: written } : {}), narrow: kind === "number" && members.some((member) => !member.isUndefined() && !member.isNumber()), ref: isRef && kind === "text" && field !== "id", numbers, fractional: fractional.has(`${alias.getName()}.${field}`) });
  }
  // `id` first, whatever the order in the entity: the statements number their values from it.
  return { columns: [...columns.filter((column) => column.field === "id"), ...columns.filter((column) => column.field !== "id")], manyRefs };
}

function membersOf(type: Type): Type[] {
  return type.isUnion() ? type.getUnionTypes() : [type];
}

/** The column one member of a type goes into; undefined when it is not certain. What is inside a `json` is judged by `jsonProblem`. */
function kindOf(type: Type): ColumnKind | undefined {
  if (type.isString() || type.isStringLiteral() || type.isTemplateLiteral()) return "text";
  if (type.isIntersection()) {
    const parts = type.getIntersectionTypes();
    const basic = parts.find((part) => !part.isObject()); // a branded id, `string & { ... }`, is text
    return basic === undefined ? (parts.some((part) => kindOf(part) !== "json") ? undefined : "json") : basic.isString() || basic.isNumber() ? kindOf(basic) : undefined;
  }
  if (type.isBoolean() || type.isBooleanLiteral()) return "boolean";
  if (type.isNumber() || type.isNumberLiteral()) return "number";
  if (isLibrary(type)) return type.getSymbol()?.getName() === "Date" ? "timestamptz" : undefined;
  return type.isObject() ? "json" : undefined;
}

/** A type declared outside the application's own files (`Date`, `Map`), except the lists. */
function isLibrary(type: Type): boolean {
  if (type.isArray() || type.isReadonlyArray() || type.isTuple()) return false;
  return type.getSymbol()?.getDeclarations().some((node) => (Node.isInterfaceDeclaration(node) || Node.isClassDeclaration(node)) && node.getSourceFile().isDeclarationFile()) ?? false;
}

/** Why a nested value would not come back from JSON as it went in, with the path to it; nothing when it would. The numbers met on the way are added to `numbers`. */
function jsonProblem(type: Type, at: Node, path: string, hasTable: Set<string>, numbers: string[], open: Set<ts.Type>): string | undefined {
  if (type.isUnion()) return first(type.getUnionTypes(), (member) => jsonProblem(member, at, path, hasTable, numbers, open));
  const entity = type.getAliasSymbol()?.getName() ?? "";
  if (hasTable.has(entity)) return `${path} holds ${entity}, which has a table of its own; refer to it with a @Ref, or leave ${entity} out with --skip`;
  const kind = type.isNull() || type.isUndefined() ? "text" : kindOf(type);
  if (kind === "number" && !numbers.includes(path)) numbers.push(path);
  if (kind === "timestamptz") return `${path} is a Date inside a nested value, which would come back as text; give it a field or an entity of its own`;
  if (kind !== "json") return kind === undefined ? `no column type is known for \`${type.getText(at)}\` at ${path}${type.isAny() ? missingImport(at) : ""}` : undefined;
  if (open.has(type.compilerType)) return undefined; // a type that holds itself: this level is already being read
  const inside = new Set(open).add(type.compilerType);
  const deeper = (item: Type, where: string, from = at): string | undefined => jsonProblem(item, from, where, hasTable, numbers, inside);
  const items = type.isTuple() ? type.getTupleElements() : type.isArray() || type.isReadonlyArray() ? [type.getArrayElementTypeOrThrow()] : undefined;
  if (items !== undefined) return first(items, (item) => (membersOf(item).some((member) => member.isUndefined()) ? `${path}[] may hold undefined, which JSON turns into null` : deeper(item, `${path}[]`)));
  const isClass = type.getSymbol()?.getDeclarations().some(Node.isClassDeclaration) ?? false;
  const index = type.getStringIndexType() ?? type.getNumberIndexType();
  const properties = type.getProperties();
  if (isClass || type.getCallSignatures().length > 0 || (index === undefined && properties.length === 0)) return `no column type is known for \`${type.getText(at)}\` at ${path}`;
  if (index !== undefined) {
    const refused = deeper(index, `${path}[key]`);
    if (refused !== undefined) return refused;
  }
  return first(properties, (property: TypeSymbol) => deeper(property.getTypeAtLocation(at), `${path}.${property.getName()}`, property.getDeclarations()[0]));
}

/** The `@Ref` markers written inside an entity that `readColumns` does not find on a field: one behind the field before it on the same line, in a `//` comment, or inside a nested object. */
function looseRefs(alias: TypeAliasDeclaration): { text: string; line: number }[] {
  const read = new Set(alias.getType().getProperties().flatMap((property) => property.getDeclarations()).filter(Node.isPropertySignature).map((node) => node.getJsDocs().at(-1)?.getStart()));
  return [...alias.getText().matchAll(/\/\*[\s\S]*?\*\/|\/\/.*/g)].flatMap((comment) => {
    const ref = /^[\s/*]*(@Ref\b[^\n]*?)\s*(?:\*\/)?$/m.exec(comment[0]);
    const start = alias.getStart() + comment.index;
    return ref === null || read.has(start) ? [] : [{ text: ref[1] ?? "@Ref", line: alias.getSourceFile().getLineAndColumnAtPos(start + ref.index + ref[0].indexOf("@Ref")).line }];
  });
}

/** Which import leaves a written type unknown (`any`), as the end of a sentence; followed through the application's own aliases, and empty when no import is to blame. */
function missingImport(at: Node | undefined, seen = new Set<Node>()): string {
  if (at === undefined || seen.has(at)) return "";
  seen.add(at);
  const say = (name: string, specifier: string, node: Node): string => `, because the import of ${name} from ${specifier} (${node.getSourceFile().getBaseName()}:${node.getStartLineNumber()}) cannot be read`;
  for (const node of [at, ...at.getDescendants()]) {
    if (Node.isImportTypeNode(node) && node.getType().isAny()) return say(node.getQualifier()?.getText() ?? "a type", node.getArgument().getText(), node);
    if (!Node.isTypeReference(node) || !node.getType().isAny()) continue;
    const name = node.getTypeName();
    const root: Identifier | undefined = Node.isIdentifier(name) ? name : name.getFirstDescendantByKind(ts.SyntaxKind.Identifier);
    for (const declared of root?.getSymbol()?.getDeclarations() ?? []) {
      const imported = declared.getFirstAncestorByKind(ts.SyntaxKind.ImportDeclaration);
      if (imported !== undefined && !Node.isTypeAliasDeclaration(declared)) {
        const target = root?.getSymbol()?.getAliasedSymbol()?.getDeclarations().find(Node.isTypeAliasDeclaration);
        const deeper = missingImport(target, seen);
        return deeper === "" ? say(name.getText(), imported.getModuleSpecifier().getText(), imported) : deeper;
      }
      const deeper = Node.isTypeAliasDeclaration(declared) ? missingImport(declared.getTypeNode(), seen) : "";
      if (deeper !== "") return deeper;
    }
  }
  return "";
}

function first<T>(items: T[], find: (item: T) => string | undefined): string | undefined {
  for (const item of items) {
    const found = find(item);
    if (found !== undefined) return found;
  }
  return undefined;
}

/** Of a gateway contract: the file it is written in, the entities its answer holds, and whether it gives a list without being asked for anything in particular. */
export type Answer = { file: string; entities: string[]; full: "yes" | "no" | "unknown" };

/** Every `ActionHandler<Request, Response>` alias, by name, judged by its types and not by its name: `unknown` when a type it is written with cannot be read. */
export function readAnswers(directory: string): Map<string, Answer> {
  const files = openFiles(directory);
  const entities = new Set(files.flatMap(({ file }) => file.getTypeAliases()).filter((alias) => marker(alias.getJsDocs(), "Entity").present).map((alias) => alias.getName()));
  const answers = new Map<string, Answer>();
  for (const { path, file } of files) {
    for (const alias of file.getTypeAliases()) {
      const node = alias.getTypeNode();
      if (!Node.isTypeReference(node) || node.getTypeName().getText() !== "ActionHandler") continue;
      const [request, response] = node.getTypeArguments().map((argument) => argument.getType());
      if (request === undefined || response === undefined) continue;
      const [nothing, list] = [asksNothing(request), isList(response, node, entities)];
      const full = nothing === false || list === false ? "no" : nothing === true && list === true ? "yes" : "unknown";
      answers.set(alias.getName(), { file: path, entities: [...entitiesIn(response, node, entities)], full });
    }
  }
  return answers;
}

/** True for a request that may be left empty: `void`, or an object without a required field. Undefined when it cannot be read. */
function asksNothing(request: Type): boolean | undefined {
  if (request.isAny() || request.isUnknown()) return undefined;
  return membersOf(request).some((member) => member.isVoid() || member.isUndefined() || member.isNull() || member.isNever() || (member.isObject() && member.getCallSignatures().length === 0 && member.getProperties().every((property) => property.isOptional())));
}

const COLLECTIONS = ["Set", "ReadonlySet", "Map", "ReadonlyMap", "Iterable", "AsyncIterable"];

/** The types a list holds; undefined when it is no list. */
function itemsOf(type: Type): Type[] | undefined {
  if (type.isTuple()) return type.getTupleElements();
  if (type.isArray() || type.isReadonlyArray()) return type.getTypeArguments();
  return isLibrary(type) && COLLECTIONS.includes(type.getSymbol()?.getName() ?? "") ? type.getTypeArguments() : undefined;
}

/** True for a list, and for an object around a list of entities (`{ items: Loan[], total: number }`). One entity that has lists of its own is not a list. Undefined when it cannot be read. */
function isList(response: Type, at: Node, entities: Set<string>): boolean | undefined {
  if (response.isAny() || response.isUnknown()) return undefined;
  return membersOf(response).some((member) => {
    if (itemsOf(member) !== undefined) return true;
    if (!member.isObject() || isLibrary(member) || entities.has(member.getAliasSymbol()?.getName() ?? "")) return false;
    return member.getProperties().some((property) => membersOf(property.getTypeAtLocation(at)).some((held) => (itemsOf(held) ?? []).some((item) => entitiesIn(item, at, entities).size > 0)));
  });
}

/** The entities a type holds, at any depth; an entity is not opened further. */
function entitiesIn(type: Type, at: Node, entities: Set<string>, found = new Set<string>(), seen = new Set<ts.Type>()): Set<string> {
  if (seen.has(type.compilerType)) return found;
  seen.add(type.compilerType);
  const name = type.getAliasSymbol()?.getName() ?? "";
  if (entities.has(name)) return found.add(name);
  const inside = type.isUnion() ? type.getUnionTypes() : itemsOf(type) ?? (type.isObject() && !isLibrary(type) ? type.getProperties().map((property) => property.getTypeAtLocation(at)) : []);
  for (const part of inside) entitiesIn(part, at, entities, found, seen);
  return found;
}
