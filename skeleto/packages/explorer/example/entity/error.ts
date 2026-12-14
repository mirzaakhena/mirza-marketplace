/** A rejection the business gives; `gap` is the id of the open question (only with `tech_debt`). */
export class BusinessError extends Error {
  readonly kind: string;
  readonly gap?: string;

  constructor(kind: string, message: string, gap?: string) {
    super(message);
    this.name = "BusinessError";
    this.kind = kind;
    if (gap !== undefined) this.gap = gap;
  }
}
