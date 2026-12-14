import type { Check, Finding } from "../check.js";

/** The kinds a gateway may state (GW-17): `read` changes nothing, `write` changes data inside the transaction, `effect` changes something outside it. */
const KINDS = ["read", "write", "effect"];

/** GW-17 and UC-16: every gateway states a known `kind`, and a use case that takes a `write` or `effect` gateway carries `@Transaction`, and one with `@Transaction` that takes only `read` gateways is warned about. */
export const checkKind: Check = (app) => {
  const findings: Finding[] = [];
  const kindOf = new Map<string, string>();
  for (const gateway of app.gateways) {
    if (gateway.kind === undefined) findings.push({ severity: "error", file: gateway.file, message: `${gateway.name}: @Gateway has no "kind"; it must be one of ${KINDS.join(", ")} (GW-17)` });
    else if (!KINDS.includes(gateway.kind)) findings.push({ severity: "error", file: gateway.file, message: `${gateway.name}: @Gateway "kind" is ${gateway.kind}, which is not known; it must be one of ${KINDS.join(", ")} (GW-17)` });
    else kindOf.set(gateway.returns, gateway.kind);
  }
  for (const useCase of app.useCases) {
    if (useCase.additional.includes("Transaction")) {
      // @Transaction marks a command (DEV-22), so one that only reads is probably a mark left over or put on a query by mistake; a use case with no gateway yet (a skeleton) is not judged.
      const kinds = useCase.params.map((param) => kindOf.get(param.type));
      if (kinds.length > 0 && kinds.every((kind) => kind === "read")) findings.push({ severity: "warning", file: useCase.file, message: `${useCase.name}: has @Transaction but takes only read gateways, so it is a query and the mark does not make it a command (UC-16, DEV-22)` });
      continue;
    }
    for (const param of useCase.params) {
      const kind = kindOf.get(param.type);
      if (kind === "write" || kind === "effect") {
        const gateway = app.gateways.find((g) => g.returns === param.type);
        findings.push({ severity: "error", file: useCase.file, message: `${useCase.name}: takes the ${kind} gateway ${gateway?.name ?? param.type} but has no @Transaction (UC-16)` });
      }
    }
  }
  return findings;
};
