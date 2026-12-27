/** Plain data the reader returns. Nothing here holds a ts-morph node, so views and checks never need to know TypeScript. */

/** The first line of a JSDoc description is the display title; the rest is the explanation. */
export type Titled = {
  title: string;
  description: string;
  /** True when the line after the title is not blank: the title runs over more than one line. Only written when true. */
  continued?: true;
};

export type Located = Titled & {
  name: string;
  /** Path relative to the directory read, with `/` as the separator. */
  file: string;
  /** Data of the marker as written. A key the reader does not know is kept as it is; only `check` judges keys. */
  data: Record<string, unknown>;
  /** What could not be read from the marker: invalid JSON, or data that is not a JSON object. */
  problems: string[];
};

export type Param = { name: string; type: string };

/** One step of the order a use case works in, read from its code. `// Step:` comments word it; the structure always comes from the code. */
export type FlowNode =
  | { kind: "call"; param?: string; domain?: true; method: string; line: number; step?: string }
  | { kind: "note"; text: string }
  | { kind: "throw"; text: string; line: number; /** True when `text` is a `// Step:` on the throw itself. */ worded?: true; /** The class thrown, with the code of a `BusinessError("code", ...)`. */ error?: string }
  | { kind: "jump"; text: string }
  | { kind: "loop"; label: string; body: FlowNode[] }
  | { kind: "alt"; frameKind?: "try" | "switch"; branches: { label: string; /** True when `label` is a `// Step:` comment, not the text of the code. */ worded?: true; body: FlowNode[] }[] };

export type UseCase = Located & {
  params: Param[];
  /** The return type as written: the name other components take this use case by (a dependency on it is a rule violation). */
  returns: string;
  /** Names of the additional markers (`Transaction`, `Logging`), in the order written; the main marker is not among them. */
  additional: string[];
  /** Calls on the dependencies (`method` is the name of the function the use case takes), in the order written (branches are not followed; see `flow` for that). */
  calls: { param: string; method: string; line: number }[];
  flow: FlowNode[];
  /** True when the marker says `"risk": true`: the use case touches money, a balance, a payment or a cancellation, and needs a transition test (UC-19, UC-22). */
  risk: boolean;
  /** True when a `// TechDebt Planned` comment sits inside: the use case is a skeleton, not built yet. */
  planned: boolean;
  /** True when the returned function only throws `BusinessError("tech_debt", ...)` without `gap`: a skeleton, which must be `Planned`. */
  skeleton: boolean;
  /** `// Step:` comments that did not land on a statement. */
  unusedSteps: number;
  /** Only when the return type is not a type alias of `ActionHandler<Request, Response>` (ACT-4): the line it is written on and what is wrong with it. */
  returnProblem?: { line: number; problem: string };
};

export type Gateway = Located & {
  /** The parameters as written, by name and type: a gateway that takes another gateway breaks the dependency rule. */
  params: Param[];
  returns: string;
  /** Type names written in the type arguments of the `ActionHandler` contract type `returns` names, when the application declares it. Names only; the bodies of the gateway are not read. */
  mentions: string[];
  /** The `kind` the marker says (`read`, `write`, `effect`, GW-17) as written; undefined when it says none. A value of another type is kept as the text it would print, so the check can name it. */
  kind?: string;
  /** As on a use case: only when the return type is not a type alias of `ActionHandler<Request, Response>` (ACT-4). */
  returnProblem?: { line: number; problem: string };
};

export type Field = Titled & {
  name: string;
  type: string;
  optional: boolean;
  /** The data of `@Ref` when the field has one. */
  ref?: Record<string, unknown>;
  problems: string[];
};

export type Entity = Located & { fields: Field[] };

export type Member = Titled & { name: string };

/** A type alias of string literals marked `@State`. */
export type State = Located & { members: Member[] };

/** A named union of string literals without `@State`: the set of values a field may hold. */
export type ValueType = Titled & { name: string; file: string; members: Member[] };

/** A top-level function that is not a component: logic a use case may call. `module` is the title of the entity in its file, or the file name. */
export type DomainFunction = Titled & { name: string; file: string; module: string; isEntity: boolean };

/** A comment marker. A `Decision` is `<id> (<origin>): <question> => <decision>`. A `Gap` is `<id>: question`; a `TechDebt` is `Planned` (`Planned <layer>: reason`) or `Shortcut` (`Shortcut <milestone>: reason`). */
export type CommentMarker = {
  kind: "Gap" | "Planned" | "Shortcut" | "Decision" | "Assumption" | "Recommendation" | "Step" | "Malformed";
  id?: string;
  layer?: string;
  /** Of a `Shortcut`: the milestone it is due at, `MS-<digits>` or `release`. */
  milestone?: string;
  /** Of a `Decision`: what it came from (`TechDebt`, `Assumption` or `Recommendation`, as written); `text` is then that question or statement. */
  origin?: string;
  /** Of a `Decision`: the answer after `=>`; absent when the comment has no `=>`. */
  decision?: string;
  text: string;
  file: string;
  line: number;
  /** The function or type the comment sits in. */
  owner?: string;
};

/** A `(:<id>)` written in the code is a reference to a gap, decision, assumption or recommendation; `colon: false` is a `(<id>)` without the colon, which is not a reference. */
export type Reference = { id: string; file: string; line: number; colon: boolean };

/** The form a type is written in, as far as `check` judges a use case contract (UC-21). Names and kinds only; nothing of how the compiler sees the type. */
export type Shape = { line: number } & (
  | { kind: "plain"; text: string }
  | { kind: "list"; item: Shape }
  | { kind: "object"; fields: { name: string; line: number; shape: Shape }[] }
  | { kind: "either"; members: Shape[] }
  | { kind: "function" }
  /** A name of a plain type declared in the application, written out: `file` is where it is declared. */
  | { kind: "alias"; name: string; file: string; shape: Shape }
  /**
   * `declared` is what the name stands for in the application: an entity, a gateway contract, a named value (state or value type), a class, a type that refers
   * back to itself, a plain type already written out earlier in the same contract (its first `alias` holds the fields), or nothing the reader knows.
   */
  | { kind: "name"; name: string; declared: "entity" | "gateway" | "value" | "class" | "recursive" | "written" | "unknown" }
  | { kind: "other"; text: string }
);

/** The Request or the Response of a use case: the first or the second type argument of the `ActionHandler` it returns. `name` is the argument as written (or the alias and the role when it is not a name), `line` where it is written. */
export type Contract = { useCase: string; name: string; role: "Request" | "Response"; file: string; line: number; shape: Shape };

/** A folder directly under `usecase/`. Its file is `usecase/<name>/<name>.ts`, comments only: a JSDoc block with the title, the reason and `@Area {"class": ...}`. */
export type Area = Titled & {
  name: string;
  /** The folder, relative to the directory read: `usecase/<name>`. */
  folder: string;
  /** The area file; undefined when the folder has none. */
  file?: string;
  /** The `class` the marker says, as written (a value of another type is kept as the text it would print); undefined when the file says none. Only `check` judges it. */
  class?: string;
  /** What could not be read from the marker: invalid JSON, or data that is not a JSON object. */
  problems: string[];
};

/** An import written in a file of the `entity/` folder, in any form (ENT-4). `target` is where a relative `specifier` points, relative to the directory read; absent for a package, a built-in or a path that is not written as text. */
export type EntityImport = { file: string; line: number; specifier: string; target?: string };

export type App = {
  areas: Area[];
  useCases: UseCase[];
  gateways: Gateway[];
  entities: Entity[];
  states: State[];
  valueTypes: ValueType[];
  domainFunctions: DomainFunction[];
  markers: CommentMarker[];
  references: Reference[];
  /** Request and Response types of the use cases, in the order of the use cases. */
  contracts: Contract[];
  entityImports: EntityImport[];
  /** The imports of the files of `usecase/` and `controller/`, for the direction between layers (UC-9, CTL-1). */
  layerImports: EntityImport[];
  /** Readings of the clock or of randomness written in `entity/` and `usecase/`, which must come from a gateway (UC-10). */
  unpredictable: { file: string; line: number; text: string }[];
};
