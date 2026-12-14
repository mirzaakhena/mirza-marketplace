/** Why the business refused an operation; the controller decides what each kind means over HTTP. */
export class BusinessError extends Error {
  readonly kind: "validation" | "not_found" | "conflict" | "tech_debt";

  constructor(kind: BusinessError["kind"], message: string) {
    super(message);
    this.name = "BusinessError";
    this.kind = kind;
  }
}
