---
type: task
priority: medium
lane: light
labels: []
blocked_by: []
related: []
touches: []
created: 2026-11-25 10:30
---

## Background

Ticket 261125102601 changed UC-16 (owner's decision, 2026-11-25): only a use case that writes carries `@Transaction`; a query does not, and a gateway reaches its data through the context's transaction when one is open and directly otherwise (GW-5, CFG-2). Its reviewer noted that the table of context uses in the action document still has a row "Transaksi" saying, for the gateway, that it works inside the transaction carried by the context, which is now true only in a writing use case.

## Request

That row says what is now true: the use case that writes declares the transaction with `@Transaction`, and a gateway uses the context's transaction when one is open and reaches its data directly when not (a query).

## Done when

- [x] The "Transaksi" row of the context table in the action document matches the new UC-16, GW-5 and CFG-2, and no longer says that a gateway always works inside a transaction.
- [x] `npm run typecheck`, `npm test` and `npm run build` pass.

<!-- k2:record — written by k2 only; do not edit by hand -->

## Handoff
Only the Transaksi row in docs/teknis/action.md changed: use case that writes declares @Transaction (query does not); gateway uses the context's transaction when one is open and reaches its data directly otherwise. Matches UC-16, GW-5, CFG-2. Nothing else touched.
