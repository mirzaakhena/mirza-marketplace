import { readdirSync, statSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { Node, Project } from "ts-morph";
import type { FunctionDeclaration, JSDocableNode, ModuleDeclaration, SourceFile, TypeNode } from "ts-morph";
import { readDecorators } from "./decorator.js";
import { DEFAULT_EXCLUDE } from "./type.js";
import type { Decorator, FuncMetadata } from "./type.js";

export type ScannedFunction = {
  metadata: FuncMetadata;
  /** Absolute path of the file that declares the function. */
  filePath: string;
  /** Name under which the file exports the function. */
  functionName: string;
  /** True for a config declared `Promise<X>`: its result is waited for, and the finished value is the instance. */
  awaited: boolean;
};

export type ScanResult = {
  /** Every component found, files in sorted path order and functions in source order. Only meaningful when `errors` is empty. */
  functions: ScannedFunction[];
  /** One message per mistake; each names the function or the type at fault. */
  errors: string[];
};

const MAIN_DECORATORS = ["Config", "Wrapper", "UseCase", "Gateway"];

/**
 * Reads every `.ts` file under the directory that is not excluded, as text, and returns its components. No file is imported or run, and
 * no type is resolved: only the written text of return and parameter type annotations is used. Mistakes are collected, never thrown.
 */
export function scanDirectory(directory: string, allowedDecorators?: string[], exclude: readonly string[] = DEFAULT_EXCLUDE): ScanResult {
  const root = resolve(directory);
  const errors: string[] = [];
  // An entry is one name, or `*` and the ending of a file name. Anything else would match nothing, and so quietly scan what it meant to leave out.
  const usable = exclude.filter((entry) => typeof entry === "string" && /^\*?[^*/\\]+$/.test(entry));
  for (const entry of exclude) {
    if (!usable.includes(entry)) errors.push(`exclude entry ${JSON.stringify(entry)}: must be a folder or file name, or "*" followed by the ending of file names`);
  }
  // Sorted, so that messages and the creation order of components do not depend on the file system.
  const paths = listFiles(root, "", usable, errors).sort();
  // Without these two switches ts-morph would follow imports and a tsconfig, and so read files outside the directory.
  const project = new Project({ skipAddingFilesFromTsConfig: true, skipFileDependencyResolution: true });

  const functions: ScannedFunction[] = [];
  const firstByName = new Map<string, string>();

  for (const path of paths) {
    const filePath = join(root, path);
    let declarations: FunctionDeclaration[];
    try {
      // getFunctions() yields the top-level declarations only, so nested functions, arrow functions and methods never get here.
      const sourceFile = project.addSourceFileAtPath(filePath);
      declarations = sourceFile.getFunctions();
      if (allowedDecorators) reportMisplaced(sourceFile, (name, message) => errors.push(`${name} (${path}): ${message}`));
    } catch (error) {
      // One unreadable file must not hide the mistakes of all the others.
      errors.push(`${path}: file cannot be read: ${error instanceof Error ? error.message : String(error)}`);
      continue;
    }
    for (const declaration of declarations) {
      const functionName = declaration.getName() ?? "(anonymous)";
      const where = `${functionName} (${relative(root, filePath)})`;
      const read = readFunction(declaration, project, allowedDecorators, (message) => errors.push(`${where}: ${message}`));
      if (!read) continue;
      const { metadata, awaited } = read;
      const first = firstByName.get(metadata.name);
      if (first) errors.push(`${metadata.name}: returned by both ${first} and ${where}; a type name can have one component only`);
      else if (metadata.name !== "") firstByName.set(metadata.name, where);
      functions.push({ metadata, filePath, functionName, awaited });
    }
  }
  return { functions, errors };
}

/**
 * Lists the `.ts` files below the folder, as paths relative to the root. The walk is done here because the recursive listing of
 * node follows links to folders, and so never ends on a link that points back to a parent folder. Only names below the root are
 * compared with the exclusions, and an excluded folder is not entered at all.
 */
function listFiles(root: string, folder: string, exclude: readonly string[], errors: string[]): string[] {
  const found: string[] = [];
  try {
    for (const entry of readdirSync(join(root, folder), { withFileTypes: true })) {
      // Always "/", never the separator of the operating system: paths are sorted as text, and "\\" sorts after letters and digits where "/" sorts before them.
      const path = folder === "" ? entry.name : `${folder}/${entry.name}`;
      if (exclude.some((name) => (name.startsWith("*") ? !entry.isDirectory() && entry.name.endsWith(name.slice(1)) : name === entry.name))) continue;
      // A folder may be named like a .ts file, so the kind of the entry decides, never its name.
      if (entry.isDirectory()) found.push(...listFiles(root, path, exclude, errors));
      // A link is read when it leads to a file; one that leads to a folder or to nothing (an editor's lock file, say) is skipped.
      else if (path.endsWith(".ts") && (entry.isFile() || statSync(join(root, path), { throwIfNoEntry: false })?.isFile())) found.push(path);
    }
  } catch (error) {
    errors.push(`${join(root, folder)}: directory cannot be read: ${error instanceof Error ? error.message : String(error)}`);
  }
  return found;
}

/** Returns undefined for a function that is not a component. A component with mistakes is still returned, so that all its mistakes are found. */
function readFunction(
  declaration: FunctionDeclaration,
  project: Project,
  allowedDecorators: string[] | undefined,
  report: (message: string) => void,
): { metadata: FuncMetadata; awaited: boolean } | undefined {
  // Only the block right above the function counts; an earlier one (a file header, say) is not about this function.
  const jsDoc = declaration.getJsDocs().at(-1);
  if (!jsDoc) return undefined;
  const { decorators, tags, problems } = readDecorators(jsDoc.getText());
  const [mainDecorator, ...otherMains] = decorators.filter((decorator) => MAIN_DECORATORS.includes(decorator.name));
  // Without the list nobody has said which markers exist, so a function without a main marker is left alone in silence.
  if (allowedDecorators) {
    for (const tag of tags) {
      const meant = [...MAIN_DECORATORS, ...allowedDecorators].find((name) => String(name).toLowerCase() === tag.toLowerCase());
      if (meant) report(`has the tag @${tag}, which is read as a standard JSDoc tag and ignored; a marker starts with an uppercase letter, write @${meant}`);
    }
    if (!mainDecorator && decorators.length > 0) {
      report(`has ${decorators.map((decorator) => `@${decorator.name}`).join(", ")} but no main marker; exactly one of ${MAIN_DECORATORS.map((name) => `@${name}`).join(", ")} is needed`);
    }
  }
  if (!mainDecorator) return undefined;

  problems.forEach(report);
  if (otherMains.length > 0) {
    report(`has more than one main marker (${[mainDecorator, ...otherMains].map((decorator) => `@${decorator.name}`).join(", ")}); exactly one is allowed`);
  }
  const dataProblem = checkMainData(mainDecorator);
  if (dataProblem) report(dataProblem);

  const additionalDecorators = decorators.filter((decorator) => !MAIN_DECORATORS.includes(decorator.name));
  for (const decorator of additionalDecorators) {
    if (allowedDecorators && !allowedDecorators.includes(decorator.name)) {
      report(`@${decorator.name} is not an allowed marker (allowed: ${allowedDecorators.map((name) => `@${name}`).join(", ") || "none"})`);
    }
  }

  // A default export has no name to import it by, so only the plain `export function` form counts, one way only.
  if (!declaration.hasExportKeyword() || declaration.hasDefaultKeyword()) {
    const listed = declaration.getSourceFile().getExportDeclarations().some((list) => list.getNamedExports().some((entry) => entry.getName() === declaration.getName()));
    report(
      listed
        ? `is marked @${mainDecorator.name} and exported through an export list; only the form "export function ${declaration.getName()}" counts, write that`
        : `is marked @${mainDecorator.name} but is not exported by name`,
    );
  }
  // Without a body there is nothing to call: the import would give no function, and startup would fail after earlier configs were built.
  if (declaration.hasDeclareKeyword() || !declaration.hasBody()) report(`is marked @${mainDecorator.name} but is declared without a body (declare); a component needs a function with a body`);
  const returnType = declaration.getReturnTypeNode();
  // Decided by what is written, never by what a type resolves to: only a literal `Promise<X>` is a promise here, and it is opened once.
  const promised = Node.isTypeReference(returnType) && returnType.getTypeName().getText() === "Promise" ? returnType.getTypeArguments() : [];
  const awaited = promised.length === 1;
  // The inner name is used for every kind, so that a wrapper or action declared this way gives the one mistake below and no "unknown component" after it.
  const name = (awaited ? promised[0]?.getText() : returnType?.getText()) ?? "";
  if (name === "") report(`is marked @${mainDecorator.name} but has no return type annotation`);
  if (awaited && mainDecorator.name !== "Config") {
    report(`is marked @${mainDecorator.name} but returns ${returnType?.getText()}; only a @Config may be asynchronous, a @${mainDecorator.name} must return ${name} itself`);
  } else if (returnType && (mainDecorator.name === "UseCase" || mainDecorator.name === "Gateway")) {
    const problem = actionProblem(returnType, project);
    if (problem) report(`is marked @${mainDecorator.name} and returns ${name}, which is ${problem}; it must be a type alias of ActionHandler<Request, Response>`);
  }

  const dependencies: string[] = [];
  for (const parameter of declaration.getParameters()) {
    // `this` only types the receiver; it is not passed as an argument, so it is no dependency and must not shift the others.
    if (parameter.getName() === "this") continue;
    const type = parameter.getTypeNode()?.getText();
    if (type === undefined) report(`parameter ${parameter.getName()} has no type annotation`);
    else dependencies.push(type);
  }
  return { metadata: { name, dependencies, mainDecorator, additionalDecorators }, awaited: awaited && mainDecorator.name === "Config" };
}

/**
 * Why the declaration behind the return type of an action is not `type Name = ActionHandler<Request, Response>`; undefined when it is. This is the
 * one place where a type declaration is opened, and only to see whether the top of an alias is `ActionHandler` with two type arguments. What
 * Request and Response are is never read, nor is any field, and an alias is not followed further, so an alias of an alias is refused.
 */
function actionProblem(returnType: TypeNode, project: Project): string | undefined {
  if (!Node.isTypeReference(returnType)) {
    return `${Node.isFunctionTypeNode(returnType) ? "a function type" : Node.isTypeLiteral(returnType) ? "an object type" : "a type"} written inline, not a named alias`;
  }
  const name = returnType.getTypeName().getText();
  if (name === "ActionHandler") return "ActionHandler written directly, not as a named alias of it";
  if (returnType.getTypeArguments().length > 0) return "a generic type, not a named alias";
  const file = returnType.getSourceFile();
  let declaredIn = file;
  let declaredName = name;
  if (!findType(file, name)) {
    const imported = file.getImportDeclarations().flatMap((entry) => entry.getNamedImports().map((named) => ({ entry, named }))).find(({ named }) => (named.getAliasNode()?.getText() ?? named.getName()) === name);
    if (!imported) return "a type that cannot be found: it is neither declared in its file nor imported by name";
    const from = imported.entry.getModuleSpecifierValue();
    const base = resolve(dirname(file.getFilePath()), from.replace(/\.js$/, ""));
    // Only a relative path is followed, as a .ts file, in the way TypeScript writes it with NodeNext (`./x.js` for x.ts).
    const target = from.startsWith(".") ? [`${base}.ts`, join(base, "index.ts")].map((path) => project.addSourceFileAtPathIfExists(path)).find(Boolean) : undefined;
    if (!target) return `imported from ${JSON.stringify(from)}, which is not a relative path to a .ts file that can be found`;
    declaredIn = target;
    declaredName = imported.named.getName();
  }
  const declaration = findType(declaredIn, declaredName);
  if (!declaration) return `imported from a file that declares no type named ${declaredName}`;
  if (!Node.isTypeAliasDeclaration(declaration)) return `${Node.isInterfaceDeclaration(declaration) ? "an interface" : Node.isClassDeclaration(declaration) ? "a class" : "an enum"}, not a type alias of ActionHandler`;
  const target = declaration.getTypeNode();
  if (!target || !Node.isTypeReference(target)) {
    return `an alias of ${target === undefined ? "nothing" : Node.isFunctionTypeNode(target) ? "a function type" : Node.isTypeLiteral(target) ? "an object type" : "a type"}, not of ActionHandler`;
  }
  if (target.getTypeName().getText() !== "ActionHandler") return `an alias of ${target.getTypeName().getText()}, not of ActionHandler`;
  const count = target.getTypeArguments().length;
  return count === 2 ? undefined : `an alias of ActionHandler with ${count} type argument(s), which must be the Request and the Response`;
}

function findType(file: SourceFile, name: string): Node | undefined {
  return file.getTypeAlias(name) ?? file.getInterface(name) ?? file.getClass(name) ?? file.getEnum(name);
}

/**
 * Reports a main marker on something that can never be a component: an exported constant of the file, a function inside a
 * namespace, or a method of a class. Such a block is otherwise skipped, and a wrapper written that way would be missing from every action without a word.
 */
function reportMisplaced(sourceFile: SourceFile, report: (name: string, message: string) => void): void {
  function check(node: JSDocableNode, name: string, what: string): void {
    const marker = readDecorators(node.getJsDocs().at(-1)?.getText() ?? "").decorators.find((decorator) => MAIN_DECORATORS.includes(decorator.name));
    if (marker) report(name, `is marked @${marker.name} but is ${what}; only top-level function declarations can be components`);
  }
  function enter(namespace: ModuleDeclaration): void {
    // A namespace declared without a body has no statements to ask for.
    if (!namespace.hasBody()) return;
    for (const declaration of namespace.getFunctions()) check(declaration, declaration.getName() ?? "(anonymous)", `a function inside the namespace ${namespace.getName()}`);
    namespace.getModules().forEach(enter);
  }
  for (const statement of sourceFile.getVariableStatements()) {
    if (statement.hasExportKeyword()) check(statement, statement.getDeclarations().map((declaration) => declaration.getName()).join(", "), "an exported constant");
  }
  sourceFile.getModules().forEach(enter);
  for (const declaration of sourceFile.getClasses()) {
    for (const method of declaration.getMethods()) check(method, `${declaration.getName() ?? "(anonymous)"}.${method.getName()}`, "a method of a class");
  }
}

function checkMainData(decorator: Decorator): string | undefined {
  const data: unknown = decorator.data;
  if (data === undefined) return undefined;
  const written = typeof data === "string" ? data : JSON.stringify(data);
  // Actions may carry one JSON object; what its keys mean is for the explorer, so only the shape is checked here.
  const isObject = typeof data === "object" && data !== null && !Array.isArray(data);
  if (isObject && (decorator.name === "UseCase" || decorator.name === "Gateway")) return undefined;
  if (decorator.name === "UseCase" || decorator.name === "Gateway") return `@${decorator.name} takes no data or one JSON object, but has ${written}`;
  return `@${decorator.name} takes no data, but has ${written}`;
}
