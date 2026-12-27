/** Kind of refusal */
export type BusinessErrorKind =
  /** The input breaks a rule */
  | "validation"

  /** It does not exist for this caller */
  | "not_found"

  /** The current state does not allow it */
  | "conflict"

  /** Not built or not decided yet */
  | "tech_debt";

/** The typed values the words of a refusal need, such as `{ available: 3 }`. */
export type BusinessErrorFill = Readonly<Record<string, string | number | boolean | readonly string[]>>;

/** The one error the business throws: entities, use cases and gateways name its kind and nothing about who called them. */
export class BusinessError extends Error {
  readonly kind: BusinessErrorKind;
  /** The id of the gap a `tech_debt` refusal reached, so that the debt can be counted at run time; used with that kind only. */
  declare readonly gap?: string;
  /** The fixed name of this refusal, by which the caller picks its own words. */
  declare readonly code?: string;
  /** The input that was refused, when the refusal is about one input. */
  declare readonly field?: string;
  /** The values the caller needs to put into those words. */
  declare readonly fill?: BusinessErrorFill;

  constructor(kind: BusinessErrorKind, message: string, gap?: string, code?: string, field?: string, fill?: BusinessErrorFill) {
    super(message);
    this.name = "BusinessError";
    this.kind = kind;
    if (gap !== undefined) this.gap = gap;
    if (code !== undefined) this.code = code;
    if (field !== undefined) this.field = field;
    if (fill !== undefined) this.fill = fill;
  }
}
