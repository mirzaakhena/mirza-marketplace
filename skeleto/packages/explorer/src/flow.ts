import { Node, SyntaxKind } from "ts-morph";
import type { FunctionDeclaration, Statement } from "ts-morph";
import type { FlowNode } from "./type.js";

const STEP_COMMENT = /^\/\/\s*Step:\s*(.*?)\s*$/;

function squash(text: string, max = 70): string {
  const flat = text.replace(/\s+/g, " ").trim();
  return flat.length > max ? `${flat.slice(0, max - 1)}…` : flat;
}

type Used = { count: number };

/**
 * The `// Step: <words>` comment directly above a statement (no blank line between), or undefined.
 * The structure always comes from the code; the comment only supplies the words a business reader would use for it.
 */
function stepOf(stmt: Node, used: Used): string | undefined {
  const text = stmt.getSourceFile().getFullText();
  let boundary = stmt.getStart();
  const ranges = stmt.getLeadingCommentRanges();
  for (let i = ranges.length - 1; i >= 0; i--) {
    const range = ranges[i];
    if (range === undefined) break;
    if (/\n\s*\n/.test(text.slice(range.getEnd(), boundary))) return undefined; // a blank line: the comment is not about this statement
    const match = STEP_COMMENT.exec(range.getText());
    if (match !== null) {
      used.count++;
      return match[1] ?? "";
    }
    boundary = range.getPos(); // other comments (Decision, TechDebt) may sit between the Step and its statement
  }
  return undefined;
}

function insideNestedFunction(call: Node, top: Node): boolean {
  for (let at = call.getParent(); at !== undefined && at !== top; at = at.getParent()) {
    if (Node.isArrowFunction(at) || Node.isFunctionExpression(at)) return true;
  }
  return false;
}

/**
 * Calls on the dependencies (`findLoan(ctx, id)`, a gateway the use case takes as a parameter) and on domain functions (`approve(loan, now)`) inside a node, in the order they run:
 * an inner call finishes before the call it is an argument of, so they are ordered by where they end. Nested functions are not followed.
 */
function dependencyCalls(node: Node, params: string[], domainNames: string[]): Extract<FlowNode, { kind: "call" }>[] {
  const found: { end: number; node: Extract<FlowNode, { kind: "call" }> }[] = [];
  const calls = node.getDescendantsOfKind(SyntaxKind.CallExpression);
  if (Node.isCallExpression(node)) calls.unshift(node); // the node may itself be the call, as in `switch (stageOf(x))`
  for (const call of calls) {
    if (call !== node && insideNestedFunction(call, node)) continue;
    const callee = call.getExpression();
    if (Node.isIdentifier(callee) && params.includes(callee.getText())) {
      found.push({ end: call.getEnd(), node: { kind: "call", param: callee.getText(), method: callee.getText(), line: call.getStartLineNumber() } });
    } else if (Node.isIdentifier(callee) && domainNames.includes(callee.getText())) {
      found.push({ end: call.getEnd(), node: { kind: "call", domain: true, method: callee.getText(), line: call.getStartLineNumber() } });
    }
  }
  return found.sort((a, b) => a.end - b.end).map((f) => f.node);
}

function bodyOf(statement: Statement): Statement[] {
  return Node.isBlock(statement) ? statement.getStatements() : [statement];
}

function flowOf(statements: Statement[], params: string[], used: Used, depth: number, domainNames: string[]): FlowNode[] {
  const nodes: FlowNode[] = [];
  const inner = (list: Statement[]): FlowNode[] => flowOf(list, params, used, depth + 1, domainNames);
  for (const stmt of statements) {
    const step = stepOf(stmt, used);
    if (Node.isIfStatement(stmt)) {
      nodes.push(...dependencyCalls(stmt.getExpression(), params, domainNames)); // the condition runs before either branch
      const branches: { label: string; worded?: true; body: FlowNode[] }[] = [];
      for (let current = stmt, first = true; ; first = false) {
        const words = first ? step : stepOf(current, used);
        const label = words ?? squash(current.getExpression().getText());
        const elseCalls = first ? [] : dependencyCalls(current.getExpression(), params, domainNames);
        branches.push({ label, ...(words === undefined ? {} : { worded: true as const }), body: [...elseCalls, ...inner(bodyOf(current.getThenStatement()))] });
        const other = current.getElseStatement();
        if (other === undefined) break;
        if (Node.isIfStatement(other)) {
          current = other;
          continue;
        }
        branches.push({ label: "otherwise", body: inner(bodyOf(other)) });
        break;
      }
      nodes.push({ kind: "alt", branches });
    } else if (Node.isForStatement(stmt) || Node.isForOfStatement(stmt) || Node.isForInStatement(stmt) || Node.isWhileStatement(stmt) || Node.isDoStatement(stmt)) {
      const body = stmt.getStatement();
      const header = squash(stmt.getText().slice(0, body.getStart() - stmt.getStart()));
      const headerCalls = dependencyCalls(stmt, params, domainNames).filter((call) => call.line < body.getStartLineNumber());
      nodes.push({ kind: "loop", label: step ?? header, body: [...headerCalls, ...inner(bodyOf(body))] });
    } else if (Node.isThrowStatement(stmt)) {
      const thrown = stmt.getExpression();
      const arg = Node.isNewExpression(thrown) ? thrown.getArguments()[0] : undefined;
      // the kind of error is the class thrown, with its first argument when that is a plain string next to a message (`BusinessError("tech_debt", ...)`)
      const second = Node.isNewExpression(thrown) ? thrown.getArguments()[1] : undefined;
      const kind = Node.isNewExpression(thrown) ? thrown.getExpression().getText() : undefined;
      const code = arg !== undefined && second !== undefined && Node.isStringLiteral(arg) ? `(${arg.getLiteralText()})` : "";
      // with a code, the words are the message after it
      const message = code === "" ? arg : second;
      nodes.push({
        kind: "throw",
        text: step ?? `error: ${message ? squash(message.getText().replace(/^[`"']|[`"']$/g, ""), 50) : squash(thrown.getText(), 50)}`,
        line: stmt.getStartLineNumber(),
        ...(step === undefined ? {} : { worded: true as const }),
        ...(kind === undefined ? {} : { error: `${kind}${code}` }),
      });
    } else if (Node.isContinueStatement(stmt)) nodes.push({ kind: "jump", text: step ?? "continue with the next one" });
    else if (Node.isBreakStatement(stmt)) nodes.push({ kind: "jump", text: step ?? "leave the loop" });
    else if (Node.isBlock(stmt)) nodes.push(...flowOf(stmt.getStatements(), params, used, depth, domainNames));
    else if (Node.isTryStatement(stmt)) {
      // try/catch is a frame with two branches; a try with only a finally is just its statements, followed by the finally
      const tried = inner(stmt.getTryBlock().getStatements());
      const caught = stmt.getCatchClause();
      if (caught) nodes.push({ kind: "alt", frameKind: "try", branches: [{ label: step ?? "try", ...(step === undefined ? {} : { worded: true as const }), body: tried }, { label: "on failure", body: inner(caught.getBlock().getStatements()) }] });
      else nodes.push(...tried);
      const finalBlock = stmt.getFinallyBlock();
      if (finalBlock) nodes.push(...flowOf(finalBlock.getStatements(), params, used, depth, domainNames));
    } else if (Node.isSwitchStatement(stmt)) {
      // one branch per case; cases that fall through to the next share its branch; the `break` that ends a case is not a jump
      const expression = squash(stmt.getExpression().getText(), 40);
      nodes.push(...dependencyCalls(stmt.getExpression(), params, domainNames));
      const branches: { label: string; worded?: true; body: FlowNode[] }[] = [];
      let pending: string[] = [];
      for (const clause of stmt.getClauses()) {
        // the expression is named once, on the first case
        pending.push(Node.isDefaultClause(clause) ? "otherwise" : `${branches.length === 0 && pending.length === 0 ? `${expression} = ` : ""}${squash(clause.getExpression().getText(), 30)}`);
        const all = clause.getStatements();
        if (all.length === 0) continue;
        branches.push({ label: pending.join(" or "), body: inner(all.filter((x, i) => !(i === all.length - 1 && Node.isBreakStatement(x)))) });
        pending = [];
      }
      if (pending.length > 0) branches.push({ label: pending.join(" or "), body: [] });
      const first = branches[0];
      if (step !== undefined && first !== undefined) first.label = `${step}: ${first.label}`;
      nodes.push({ kind: "alt", frameKind: "switch", branches });
    } else if (Node.isExpressionStatement(stmt) || Node.isVariableStatement(stmt) || Node.isReturnStatement(stmt)) {
      const calls = dependencyCalls(stmt, params, domainNames);
      if (calls.length > 0) calls.forEach((call, i) => nodes.push(i === 0 && step !== undefined ? { ...call, step } : call));
      else if (step !== undefined) nodes.push({ kind: "note", text: step });
      if (Node.isReturnStatement(stmt) && depth > 0) nodes.push({ kind: "jump", text: "done" });
    }
  }
  return nodes;
}

/** The flow of a use case: the statements of the function it returns. `unusedSteps` counts `// Step:` comments that did not land on a statement. */
export function flowOfUseCase(fn: FunctionDeclaration, params: string[], domainNames: string[]): { flow: FlowNode[]; unusedSteps: number } {
  const returned = fn.getBody()?.getDescendantsOfKind(SyntaxKind.ReturnStatement).find((s) => {
    const value = s.getExpression();
    return s.getParent() === fn.getBody() && value !== undefined && (Node.isArrowFunction(value) || Node.isFunctionExpression(value));
  });
  const value = returned?.getExpression();
  const inner = value !== undefined && (Node.isArrowFunction(value) || Node.isFunctionExpression(value)) ? value.getBody() : undefined;
  if (inner === undefined || !Node.isBlock(inner)) return { flow: [], unusedSteps: 0 };
  const used: Used = { count: 0 };
  const flow = flowOf(inner.getStatements(), params, used, 0, domainNames);
  const total = (fn.getText().match(/\/\/\s*Step:/g) ?? []).length;
  return { flow, unusedSteps: total - used.count };
}
