---
type: task
priority: low
lane: standard
blocked_by: []
related: []
touches: []
created: 2026-12-09 11:51
---

## Background
Relayed on 2026-12-09 by the Nukitu session (nukitu-5f), who says the owner asked for this lesson to be sent to Skeleto. It is a proposal, not a decision; the owner has not confirmed it in the Skeleto session.

The proposal: an application should use PostgreSQL from the moment the real backend is written, not memory first and moved later. Reasons given: memory is not honest about concurrency (locks and refusals get designed twice); gateways filtering arrays in JS must be translated to real tables, indexes and paging; tests that pass on memory do not guarantee PostgreSQL (constraints, lock order, money number types); starting with PostgreSQL is cheap now. In Nukitu the move was gradual, so one use case touched memory and PostgreSQL at once, and the transaction wrapper had to run two transactions and join their fate; "memory stays for use case tests" would mean every gateway has two implementations forever.

Suggested pattern: memory is fine in the prototype phase and thrown away; once entities are stable and the real backend is written, go straight to PostgreSQL; gateways take their connection from the context, with a simple transaction wrapper (begin, put the connection on a copy of the context, commit or roll back, effects after commit, join an open transaction when nested); memory only for static reference data and system gateways (clock, new id); if a move cannot be avoided, set its end point.

Code in Nukitu: src/wrappers.ts (transaction wrapper), src/config.ts, src/postgres.ts.

Broker note: this touches the rule that the owner is asked once per application whether gateways are a real database or memory (DEV-23) and the rule that dummy gateways in memory are allowed during development (GW-14), both of which the owner just chose to keep. The example demo_10_restapi is not in this repository: the Nukitu session says it is in an older Skeleto on GitHub (mirzaakhena/skeleto, branch main, folder example/demo_10_restapi; files src/infrastructure/transaction.ts, src/app/gateway.ts, src/app/usecase.ts). Not read by the foreman.

## Request

## Done when
