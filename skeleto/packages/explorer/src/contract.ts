import { Node, SyntaxKind } from "ts-morph";
import type { SourceFile, TypeNode } from "ts-morph";
import type { App, Contract, Shape } from "./type.js";

/** What the reader needs to know to say what a type name stands for; the judging is `check/contract.ts`. */
type Index = { aliases: Map<string, { file: string; source: SourceFile; node: TypeNode }>; classes: Set<string>; kinds: Map<string, "entity" | "gateway" | "value"> };

/** The Request and the Response of each use case, the two type arguments of the `ActionHandler` alias it returns (ACT-4), as the shape they are written in. Their names are free. */
export function readContracts(files: { path: string; file: SourceFile }[], app: App): Contract[] {
  const index: Index = { aliases: new Map(), classes: new Set(), kinds: new Map() };
  for (const { path, file } of files) {
    for (const alias of file.getTypeAliases()) {
      const node = alias.getTypeNode();
      if (node !== undefined && !index.aliases.has(alias.getName())) index.aliases.set(alias.getName(), { file: path, source: file, node });
    }
    for (const declared of file.getClasses()) if (declared.getName() !== undefined) index.classes.add(declared.getName() ?? "");
  }
  for (const entity of app.entities) index.kinds.set(entity.name, "entity");
  for (const gateway of app.gateways) index.kinds.set(gateway.returns, "gateway");
  for (const named of [...app.states, ...app.valueTypes]) index.kinds.set(named.name, "value");
  const contracts: Contract[] = [];
  for (const useCase of app.useCases) {
    if (useCase.returnProblem !== undefined) continue;
    const returned = files.find((candidate) => candidate.path === useCase.file)?.file.getFunction(useCase.name)?.getReturnTypeNode();
    const alias = returned !== undefined && Node.isTypeReference(returned) ? index.aliases.get(returned.getTypeName().getText()) : undefined;
    const handler = alias?.node;
    if (alias === undefined || returned === undefined || handler === undefined || !Node.isTypeReference(handler)) continue;
    const arguments_ = handler.getTypeArguments();
    for (const [at, role] of (["Request", "Response"] as const).entries()) {
      const node = arguments_[at];
      if (node === undefined) continue;
      // A name the application declares is read through its declaration, so the finding points at where the Request or the Response is written.
      const name = Node.isTypeReference(node) && node.getTypeArguments().length === 0 ? node.getText() : undefined;
      const declared = name === undefined || index.kinds.has(name) || index.classes.has(name) ? undefined : index.aliases.get(name);
      if (name !== undefined && declared !== undefined) {
        contracts.push({ useCase: useCase.name, name, role, file: declared.file, line: declared.node.getParentOrThrow().getStartLineNumber(), shape: shapeOf(declared.node, index, new Set([name]), new Set([name])) });
      } else {
        contracts.push({ useCase: useCase.name, name: name ?? `${returned.getText()} ${role}`, role, file: alias.file, line: node.getStartLineNumber(), shape: shapeOf(node, index, new Set(), new Set()) });
      }
    }
  }
  return contracts;
}

/**
 * `open` holds the names being written out on the current path; `written` every name already written out in this contract, so each is written out once and
 * a later use is only its name: written out on every use, types that hold the next one twice grow the shape as 2^depth.
 */
function shapeOf(node: TypeNode, index: Index, open: Set<string>, written: Set<string>): Shape {
  const line = node.getStartLineNumber();
  const text = node.getText();
  const more = (child: TypeNode): Shape => shapeOf(child, index, open, written);
  if (Node.isParenthesizedTypeNode(node)) return more(node.getTypeNode());
  if (Node.isTypeOperatorTypeNode(node)) return more(node.getTypeNode());
  if (Node.isArrayTypeNode(node)) return { kind: "list", line, item: more(node.getElementTypeNode()) };
  if (Node.isTupleTypeNode(node)) return { kind: "list", line, item: { kind: "either", line, members: node.getElements().map((element) => more(element as TypeNode)) } };
  if (Node.isUnionTypeNode(node) || Node.isIntersectionTypeNode(node)) return { kind: "either", line, members: node.getTypeNodes().map(more) };
  if (Node.isFunctionTypeNode(node) || Node.isConstructorTypeNode(node)) return { kind: "function", line };
  if (Node.isLiteralTypeNode(node) || Node.isTemplateLiteralTypeNode(node)) return { kind: "plain", line, text };
  if (Node.isTypeLiteral(node)) {
    const fields: Extract<Shape, { kind: "object" }>["fields"] = [];
    for (const member of node.getMembers()) {
      const at = member.getStartLineNumber();
      if (Node.isPropertySignature(member)) fields.push({ name: member.getName(), line: at, shape: member.getTypeNode() === undefined ? { kind: "other", line: at, text: "?" } : more(member.getTypeNodeOrThrow()) });
      else if (Node.isIndexSignatureDeclaration(member)) fields.push({ name: "[index]", line: at, shape: more(member.getReturnTypeNodeOrThrow()) });
      else fields.push({ name: Node.isMethodSignature(member) ? member.getName() : "(call)", line: at, shape: { kind: "function", line: at } });
    }
    return { kind: "object", line, fields };
  }
  if (Node.isTypeReference(node)) {
    const name = node.getTypeName().getText();
    const args = node.getTypeArguments();
    if ((name === "Array" || name === "ReadonlyArray") && args.length === 1) return { kind: "list", line, item: more(args[0] as TypeNode) };
    if (name === "Record" && args.length === 2) return { kind: "object", line, fields: [{ name: "[index]", line, shape: more(args[1] as TypeNode) }] };
    const kind = index.kinds.get(name);
    const alias = index.aliases.get(name);
    if (kind === undefined && alias !== undefined && args.length === 0 && !index.classes.has(name)) {
      if (open.has(name)) return { kind: "name", line, name, declared: "recursive" };
      if (written.has(name)) return { kind: "name", line, name, declared: "written" };
      written.add(name);
      return { kind: "alias", line, name, file: alias.file, shape: shapeOf(alias.node, index, new Set([...open, name]), written) };
    }
    const declared = kind ?? (index.classes.has(name) ? "class" : "unknown");
    return { kind: "name", line, name, declared };
  }
  const keyword = ["string", "number", "boolean", "null", "undefined", "never", "void"];
  return keyword.includes(text) ? { kind: "plain", line, text } : { kind: "other", line, text };
}
