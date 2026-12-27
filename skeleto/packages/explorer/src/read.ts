import { dirname, relative, resolve } from "node:path";
import { Node, Project, SyntaxKind, ts } from "ts-morph";
import type { FunctionDeclaration, JSDoc, SourceFile, TypeAliasDeclaration, TypeNode } from "ts-morph";
import { readDecorators } from "../../../src/decorator.js";
import { readAreas } from "./area.js";
import { ID_ALPHABET, ID_LENGTH } from "./id.js";
import { readContracts } from "./contract.js";
import { flowOfUseCase } from "./flow.js";
import { listSourceFiles } from "./source.js";
import type { App, CommentMarker, DomainFunction, Entity, EntityImport, Field, Gateway, Member, Reference, State, Titled, UseCase, ValueType } from "./type.js";

const MAIN_MARKERS = ["UseCase", "Gateway", "Config", "Wrapper"];

/** The first line of a JSDoc description is the display title; the rest is the explanation. */
export function splitDescription(text: string): Titled {
  const lines = text.split("\n").map((line) => line.replace(/^\s*\*? ?/, "").trimEnd());
  while (lines.length > 0 && lines[0] === "") lines.shift();
  const title = lines.shift() ?? "";
  return { title: title.trim(), description: lines.join("\n").trim(), ...((lines[0] ?? "") === "" ? {} : { continued: true as const }) };
}

/** Only the block right above a declaration counts, as in the core scan: an earlier one (a file header, say) is not about it. */
function lastDoc(docs: JSDoc[]): JSDoc | undefined {
  return docs[docs.length - 1];
}

function describe(docs: JSDoc[]): Titled {
  return splitDescription(lastDoc(docs)?.getDescription() ?? "");
}

export type MarkerReading = { present: boolean; data: Record<string, unknown>; problems: string[] };

/** The data of the marker `name` in the block above a declaration, read by the core's own reader of markers (src/decorator.ts). */
export function marker(docs: JSDoc[], name: string): MarkerReading {
  const doc = lastDoc(docs);
  if (doc === undefined) return { present: false, data: {}, problems: [] };
  const reading = readDecorators(doc.getText());
  const found = reading.decorators.find((decorator) => decorator.name === name);
  if (found === undefined) return { present: false, data: {}, problems: [] };
  const problems = reading.problems.filter((problem) => problem.startsWith(`@${name} `));
  const data = found.data;
  if (data === undefined || (typeof data === "object" && data !== null && !Array.isArray(data))) return { present: true, data: (data ?? {}) as Record<string, unknown>, problems };
  if (problems.length === 0) problems.push(`@${name} data is not a JSON object`);
  return { present: true, data: {}, problems };
}

/** The names of the additional markers (`@Transaction`, `@Logging`) in the block above a declaration, in the order written: every marker that is not a main one. */
function additionalMarkers(docs: JSDoc[]): string[] {
  const doc = lastDoc(docs);
  return doc === undefined ? [] : readDecorators(doc.getText()).decorators.map((decorator) => decorator.name).filter((name) => !MAIN_MARKERS.includes(name));
}

function isLiteralUnion(node: Node | undefined): boolean {
  if (node === undefined || !Node.isUnionTypeNode(node)) return false;
  const types = node.getTypeNodes();
  return types.length > 1 && types.every((type) => Node.isLiteralTypeNode(type) && Node.isStringLiteral(type.getLiteral()));
}

/** The members of a string-literal union, each with the JSDoc comment written before it. */
function unionMembers(alias: TypeAliasDeclaration): Member[] {
  const node = alias.getTypeNode();
  if (node === undefined) return [];
  const members: Member[] = [];
  for (const match of node.getFullText().matchAll(/(?:(\/\*\*[\s\S]*?\*\/)\s*)?\|?\s*"([^"]*)"/g)) {
    const text = match[1] === undefined ? "" : match[1].replace(/^\/\*\*/, "").replace(/\*\/$/, "");
    members.push({ name: match[2] ?? "", ...splitDescription(text) });
  }
  return members;
}

function isComponent(fn: FunctionDeclaration): boolean {
  return MAIN_MARKERS.some((name) => marker(fn.getJsDocs(), name).present);
}

/** Reads the application under `directory` into plain data: files by the core's `DEFAULT_EXCLUDE`, meaning from JSDoc markers and comments only. */
export function readApp(directory: string): App {
  const root = resolve(directory);
  const project = new Project({ skipAddingFilesFromTsConfig: true, skipFileDependencyResolution: true });
  const files = listSourceFiles(root).map((path) => ({ path, file: project.addSourceFileAtPath(`${root}/${path}`) }));

  // Plain top-level functions (not components): the domain logic a use case may call, such as `approve(loan, now)` in an entity file.
  const domainFunctions: DomainFunction[] = [];
  for (const { path, file } of files) {
    const entityAlias = file.getTypeAliases().find((alias) => marker(alias.getJsDocs(), "Entity").present);
    for (const fn of file.getFunctions()) {
      const name = fn.getName();
      if (name === undefined || isComponent(fn)) continue;
      const module = entityAlias ? describe(entityAlias.getJsDocs()).title || entityAlias.getName() : (path.replace(/^.*\//, "").replace(/\.ts$/, ""));
      domainFunctions.push({ name, file: path, ...describe(fn.getJsDocs()), module, isEntity: entityAlias !== undefined });
    }
  }
  const domainNames = domainFunctions.map((fn) => fn.name);

  const app: App = { areas: readAreas(files.map(({ path }) => path), (path) => files.find((f) => f.path === path)?.file.getFullText() ?? ""), useCases: [], gateways: [], entities: [], states: [], valueTypes: [], domainFunctions, markers: [], references: [], contracts: [], entityImports: [], layerImports: [], unpredictable: [] };
  const aliases = new Map(files.flatMap(({ file }) => file.getTypeAliases().map((alias) => [alias.getName(), alias] as const)));
  for (const { path, file } of files) {
    for (const alias of file.getTypeAliases()) readAlias(alias, path, app);
    for (const fn of file.getFunctions()) {
      const useCase = marker(fn.getJsDocs(), "UseCase");
      if (useCase.present) app.useCases.push(readUseCase(fn, path, useCase, domainNames, aliases));
      const gateway = marker(fn.getJsDocs(), "Gateway");
      if (gateway.present) app.gateways.push(readGateway(fn, path, gateway, aliases));
    }
    app.markers.push(...readMarkers(file, path));
    app.references.push(...readReferences(file, path));
    if (path.startsWith("entity/")) app.entityImports.push(...readImports(file, path, root));
    if (path.startsWith("usecase/") || path.startsWith("controller/")) app.layerImports.push(...readImports(file, path, root));
    if (path.startsWith("entity/") || path.startsWith("usecase/")) app.unpredictable.push(...readUnpredictable(file, path));
  }
  for (const gateway of app.gateways) {
    const alias = aliases.get(gateway.returns);
    if (alias !== undefined) gateway.mentions = contractMentions(alias);
  }
  app.contracts = readContracts(files, app);
  return app;
}

function readAlias(alias: TypeAliasDeclaration, path: string, app: App): void {
  const docs = alias.getJsDocs();
  const name = alias.getName();
  const state = marker(docs, "State");
  const entity = marker(docs, "Entity");
  if (state.present) {
    const item: State = { name, file: path, ...describe(docs), data: state.data, problems: state.problems, members: unionMembers(alias) };
    app.states.push(item);
  } else if (isLiteralUnion(alias.getTypeNode())) {
    // A union of string literals without @State is a value type: a named set of values a field may hold.
    const item: ValueType = { name, file: path, ...describe(docs), members: unionMembers(alias) };
    app.valueTypes.push(item);
  }
  if (entity.present) app.entities.push({ name, file: path, ...describe(docs), data: entity.data, problems: entity.problems, fields: readFields(alias) } satisfies Entity);
}

function readFields(alias: TypeAliasDeclaration): Field[] {
  const literal = alias.getTypeNode();
  if (literal === undefined || !Node.isTypeLiteral(literal)) return [];
  const fields: Field[] = [];
  for (const member of literal.getMembers()) {
    if (!Node.isPropertySignature(member)) continue;
    const docs = member.getJsDocs();
    const ref = marker(docs, "Ref");
    fields.push({
      name: member.getName(),
      type: member.getTypeNode()?.getText() ?? "?",
      optional: member.hasQuestionToken(),
      ...describe(docs),
      ...(ref.present ? { ref: ref.data } : {}),
      problems: ref.problems,
    });
  }
  return fields;
}

function readUseCase(fn: FunctionDeclaration, path: string, useCase: MarkerReading, domainNames: string[], aliases: Map<string, TypeAliasDeclaration>): UseCase {
  const params = fn.getParameters().map((p) => ({ name: p.getName(), type: p.getTypeNode()?.getText() ?? "?" }));
  const names = params.map((p) => p.name);
  const calls = fn
    .getDescendantsOfKind(SyntaxKind.CallExpression)
    .flatMap((call) => {
      const target = call.getExpression();
      // A gateway is a function the use case takes as a parameter and calls as `findLoan(ctx, id)`.
      return Node.isIdentifier(target) && names.includes(target.getText()) ? [{ start: call.getStart(), param: target.getText(), method: target.getText(), line: call.getStartLineNumber() }] : [];
    })
    .sort((a, b) => a.start - b.start)
    .map(({ param, method, line }) => ({ param, method, line }));
  const { flow, unusedSteps } = flowOfUseCase(fn, names, domainNames);
  return {
    name: fn.getName() ?? "",
    file: path,
    ...describe(fn.getJsDocs()),
    data: useCase.data,
    problems: useCase.problems,
    params,
    returns: fn.getReturnTypeNode()?.getText() ?? "?",
    additional: additionalMarkers(fn.getJsDocs()),
    calls,
    flow,
    risk: useCase.data.risk === true,
    planned: /TechDebt Planned/.test(fn.getText()),
    skeleton: isSkeleton(fn),
    unusedSteps,
    ...returnProblem(fn, aliases),
  };
}

/** Why the return type of an action is not a type alias of `ActionHandler<Request, Response>` (ACT-4), with the line it is written on; nothing when it is one. Only the written form is read. */
function returnProblem(fn: FunctionDeclaration, aliases: Map<string, TypeAliasDeclaration>): { returnProblem?: { line: number; problem: string } } {
  const node = fn.getReturnTypeNode();
  const bad = (problem: string) => ({ returnProblem: { line: (node ?? fn).getStartLineNumber(), problem } });
  if (node === undefined) return bad("no return type is written");
  if (!Node.isTypeReference(node)) return bad(`${Node.isFunctionTypeNode(node) ? "a function type" : Node.isTypeLiteral(node) ? "an object type" : "a type"} written inline, not a named alias`);
  const name = node.getTypeName().getText();
  if (name === "ActionHandler") return bad("ActionHandler written inline, not as a named alias of it");
  const alias = node.getTypeArguments().length === 0 ? aliases.get(name) : undefined;
  if (alias === undefined) return bad(`a type that is not a type alias of ActionHandler declared in this application`);
  const target = alias.getTypeNode();
  if (target === undefined || !Node.isTypeReference(target) || target.getTypeName().getText() !== "ActionHandler") return bad(`an alias of ${target?.getText() ?? "nothing"}, not of ActionHandler`);
  const count = target.getTypeArguments().length;
  return count === 2 ? {} : bad(`an alias of ActionHandler with ${count} type argument(s), which must be the Request and the Response`);
}

/** The function a use case returns has exactly one statement, `throw new BusinessError("tech_debt", ...)` with no third argument (`gap`). Found by class name and kind, not by the message. */
function isSkeleton(fn: FunctionDeclaration): boolean {
  const returned = fn.getDescendantsOfKind(SyntaxKind.ReturnStatement).map((r) => r.getExpression()).find((e) => e !== undefined && (Node.isArrowFunction(e) || Node.isFunctionExpression(e)));
  if (returned === undefined || !(Node.isArrowFunction(returned) || Node.isFunctionExpression(returned))) return false;
  const body = returned.getBody();
  const statements = Node.isBlock(body) ? body.getStatements() : [];
  const only = statements.length === 1 ? statements[0] : undefined;
  const thrown = only !== undefined && Node.isThrowStatement(only) ? only.getExpression() : undefined;
  if (thrown === undefined || !Node.isNewExpression(thrown) || thrown.getExpression().getText() !== "BusinessError") return false;
  const [kind, , gap] = thrown.getArguments();
  return gap === undefined && kind !== undefined && Node.isStringLiteral(kind) && kind.getLiteralValue() === "tech_debt";
}

/** The `kind` of a gateway marker: the text when it is one, the printed form of any other value, nothing when the key is absent. */
function kindOf(data: Record<string, unknown>): { kind?: string } {
  const kind = data.kind;
  return kind === undefined ? {} : { kind: typeof kind === "string" ? kind : JSON.stringify(kind) };
}

function readGateway(fn: FunctionDeclaration, path: string, gateway: MarkerReading, aliases: Map<string, TypeAliasDeclaration>): Gateway {
  return { name: fn.getName() ?? "", file: path, ...describe(fn.getJsDocs()), data: gateway.data, problems: gateway.problems, params: fn.getParameters().map((p) => ({ name: p.getName(), type: p.getTypeNode()?.getText() ?? "?" })), returns: fn.getReturnTypeNode()?.getText() ?? "?", mentions: [], ...kindOf(gateway.data), ...returnProblem(fn, aliases) };
}

/** The type names written in the type arguments of a gateway contract (`ActionHandler<string, Loan | undefined>` gives `string`, `Loan`, `undefined`). Only the written names; what they stand for is not looked up. */
function contractMentions(alias: TypeAliasDeclaration): string[] {
  const reference = alias.getTypeNode();
  if (reference === undefined || !Node.isTypeReference(reference) || reference.getTypeName().getText() !== "ActionHandler") return [];
  const names = new Set<string>();
  for (const argument of reference.getTypeArguments()) {
    // type names only: the property names of an object type (`{ loanId: string }`) are not types
    for (const reference of [argument, ...argument.getDescendantsOfKind(SyntaxKind.TypeReference)]) if (Node.isTypeReference(reference)) names.add(reference.getTypeName().getText());
  }
  return [...names];
}

const COMMENT = /^\s*\/\/\s*(?:(Assumption|Recommendation|Decision|Gap|TechDebt)\s+|(Step):\s*)(.*)$/;

/**
 * The comment markers: `// Gap <id>: question`, `// Assumption|Recommendation <id>: text`, `// Decision <id> (<origin>): question => decision`, `// Step: words`, and the debts
 * `// TechDebt Planned <layer>: reason`, `// TechDebt Shortcut <milestone>: reason`, where the milestone is `MS-<digits>` or the fixed word `release`. The older `// TechDebt <id>: question` and `// TechDebt Shortcut: reason` are still read.
 * Only the first line of a comment is read; a marker is one line.
 */
function readMarkers(file: SourceFile, path: string): CommentMarker[] {
  const markers: CommentMarker[] = [];
  file.getFullText().split("\n").forEach((line, index) => {
    const match = COMMENT.exec(line);
    if (match === null) return;
    const kind = match[1] ?? match[2] ?? "";
    const rest = match[3] ?? "";
    const owner = file.getDescendantAtPos(file.compilerNode.getPositionOfLineAndCharacter(index, line.length))
      ?.getAncestors()
      .find((ancestor) => Node.isFunctionDeclaration(ancestor) || Node.isTypeAliasDeclaration(ancestor));
    const name = owner !== undefined && (Node.isFunctionDeclaration(owner) || Node.isTypeAliasDeclaration(owner)) ? owner.getName() : undefined;
    const where = { file: path, line: index + 1, ...(name === undefined ? {} : { owner: name }) };
    if (kind === "Step") {
      markers.push({ kind: "Step", text: rest, ...where });
    } else if (kind === "TechDebt") {
      const planned = /^Planned\s+(\S+?):\s*(.*)$/.exec(rest);
      const shortcut = /^Shortcut(?:\s+(MS-\d+|release))?:\s*(.*)$/.exec(rest);
      const gap = /^(\S+?):\s*(.*)$/.exec(rest);
      if (planned) markers.push({ kind: "Planned", layer: planned[1], text: planned[2] ?? "", ...where });
      else if (shortcut) markers.push({ kind: "Shortcut", ...(shortcut[1] === undefined ? {} : { milestone: shortcut[1] }), text: shortcut[2] ?? "", ...where });
      else if (gap) markers.push({ kind: "Gap", id: gap[1], text: gap[2] ?? "", ...where });
      else markers.push({ kind: "Malformed", text: `TechDebt ${rest}`, ...where });
    } else if (kind === "Decision") {
      const parsed = /^(\S+)\s+\(([^)]*)\):\s*(.*)$/.exec(rest);
      if (parsed === null) {
        markers.push({ kind: "Malformed", text: `Decision ${rest}`, ...where });
        return;
      }
      const arrow = (parsed[3] ?? "").indexOf("=>");
      const body = parsed[3] ?? "";
      const text = (arrow < 0 ? body : body.slice(0, arrow)).trim();
      markers.push({ kind: "Decision", id: parsed[1], origin: parsed[2] ?? "", text, ...(arrow < 0 ? {} : { decision: body.slice(arrow + 2).trim() }), ...where });
    } else {
      const parsed = /^(\S+?):\s*(.*)$/.exec(rest);
      if (parsed) markers.push({ kind: kind as "Gap" | "Assumption" | "Recommendation", id: parsed[1], text: parsed[2] ?? "", ...where });
      else markers.push({ kind: "Malformed", text: `${kind} ${rest}`, ...where });
    }
  });
  return markers;
}

/** `(:<id>)` where an id is the shape of src/id.ts is a reference; the colon keeps `f(ABC123)` from being one. A `(<id>)` after a name is a call and is not read. */
const REFERENCE = new RegExp(`(?<![\\w$])\\((:?)([${ID_ALPHABET}]{${ID_LENGTH}})\\)`, "g");

function readReferences(file: SourceFile, path: string): Reference[] {
  return file.getFullText().split("\n").flatMap((line, index) => [...line.matchAll(REFERENCE)].map((match) => ({ id: match[2] ?? "", file: path, line: index + 1, colon: match[1] === ":" })));
}

/** The module a node imports, when it is one of the ways to write an import: `import`, `export from`, `import x = require()`, `import()` as a call or inside a type, and `require()`. */
function importedBy(node: Node): Node | undefined {
  if (Node.isImportDeclaration(node) || Node.isExportDeclaration(node)) return node.getModuleSpecifier();
  if (Node.isImportEqualsDeclaration(node)) {
    const reference = node.getModuleReference();
    return Node.isExternalModuleReference(reference) ? reference.getExpression() : undefined;
  }
  if (Node.isImportTypeNode(node)) {
    const argument = node.getArgument();
    return Node.isLiteralTypeNode(argument) ? argument.getLiteral() : argument;
  }
  if (!Node.isCallExpression(node)) return undefined;
  const called = node.getExpression();
  return called.getKind() === SyntaxKind.ImportKeyword || called.getText() === "require" ? node.getArguments()[0] : undefined;
}

function readImports(file: SourceFile, path: string, root: string): EntityImport[] {
  return file.getDescendants().flatMap((node) => {
    const module = importedBy(node);
    if (module === undefined) return [];
    const text = Node.isStringLiteral(module) || Node.isNoSubstitutionTemplateLiteral(module) ? module.getLiteralValue() : undefined;
    const target = text !== undefined && /^\.\.?(\/|$)/.test(text) ? relative(root, resolve(root, dirname(path), text)).replaceAll("\\", "/") : undefined;
    return [{ file: path, line: node.getStartLineNumber(), specifier: text ?? module.getText(), ...(target === undefined ? {} : { target }) }];
  });
}

/** `new Date()` without an argument, `Date.now()`, `Math.random()` and `randomUUID()`: values a test cannot fix. Read from the calls, so a comment or a string does not count. */
function readUnpredictable(file: SourceFile, path: string): App["unpredictable"] {
  const found = file.getDescendants().flatMap((node) => {
    const now = Node.isNewExpression(node) && node.getExpression().getText() === "Date" && node.getArguments().length === 0;
    const call = Node.isCallExpression(node) && /^(Date\.now|Math\.random|performance\.now|(crypto\.)?randomUUID)$/.test(node.getExpression().getText());
    return now || call ? [{ file: path, line: node.getStartLineNumber(), text: node.getText() }] : [];
  });
  return found;
}

/** TypeScript text as JavaScript, by the compiler `ts-morph` carries: the one place the viewer needs it, to put a module of its own inside a page. Kept here because only the reader modules import `ts-morph`. */
export function toJavaScript(text: string): string {
  return ts.transpileModule(text, { compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.ESNext } }).outputText;
}
