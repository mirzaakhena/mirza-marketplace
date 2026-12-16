/** Why the business refused an operation; the controller decides what each kind means over HTTP. */
export class BusinessError extends Error {
  readonly kind: "validation" | "not_found" | "conflict" | "tech_debt";
  declare readonly code?: string;
  declare readonly field?: string;
  declare readonly fill?: Readonly<Record<string, string | number | boolean | readonly string[]>>;

  constructor(kind: BusinessError["kind"], message: string, gap?: string, code?: string, field?: string, fill?: BusinessError["fill"]) {
    super(message);
    this.name = "BusinessError";
    this.kind = kind;
    if (code !== undefined) this.code = code;
    if (field !== undefined) this.field = field;
    if (fill !== undefined) this.fill = fill;
  }
}
