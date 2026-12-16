/** The values the words of a rejection need, such as `{ available: 3 }`. */
export type BusinessErrorFill = Readonly<Record<string, string | number | boolean | readonly string[]>>;

/**
 * A rejection the business gives; `gap` is the id of the open question (only with `tech_debt`).
 * `code` is its fixed name, `field` the input that was rejected, `fill` the values the caller needs to word it; each is present only when given.
 */
export class BusinessError extends Error {
  readonly kind: string;
  declare readonly gap?: string;
  declare readonly code?: string;
  declare readonly field?: string;
  declare readonly fill?: BusinessErrorFill;

  constructor(kind: string, message: string, gap?: string, code?: string, field?: string, fill?: BusinessErrorFill) {
    super(message);
    this.name = "BusinessError";
    this.kind = kind;
    if (gap !== undefined) this.gap = gap;
    if (code !== undefined) this.code = code;
    if (field !== undefined) this.field = field;
    if (fill !== undefined) this.fill = fill;
  }
}
