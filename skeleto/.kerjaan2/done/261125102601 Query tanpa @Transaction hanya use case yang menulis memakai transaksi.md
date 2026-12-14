---
type: feature
priority: high
lane: standard
labels: [rule-change]
blocked_by: []
related: [261123140801]
touches: [docs/konsep/use-case.md, docs/konsep/gateway.md, docs/teknis/config.md, docs/teknis/wrapper.md, docs/README.md, REVIEW_CHECKLIST.md, README.md]
created: 2026-11-25 10:26
---

## Background

Today every use case must carry `@Transaction`, queries included (UC-16, owner's decision of 2026-11-22, when the old rule B10 was split into UC-7 and UC-16). It is held in place mechanically: the `Database` config refuses to give a gateway anything when no transaction is open, so a use case without `@Transaction` fails at its first gateway call (GW-5, CFG-2). The nukitu session explained this to the owner when the owner noticed a read-only use case marked `@Transaction`.

On 2026-11-25 the owner decided to change the rule: **a use case that depends only on gateways whose contract reads (a query, UC-7) does not use `@Transaction`; only a use case that writes does.** No new marker such as `@ReadOnly` is introduced; the marker is simply left off queries.

For how gateways reach the data, the owner pointed to `getDataSourceFromContext` in `~/Workspace/review-skeleto/example/demo_10_restapi/src/infrastructure/transaction.ts` (line 38): one function for every gateway, read or write, that hands over the transaction carried by the context when there is one, and the plain data source when there is none. A gateway that reads inside a writing use case therefore still reads inside that use case's transaction (what UC-12 and GW-6 to GW-8 rely on for their locks), and a query reads without one.

Consequence the owner accepted with that choice: a writing use case that forgets `@Transaction` no longer fails at its first gateway call; its gateways would quietly write without a transaction. The guard moves from the machine to the reviewer.

## Request

Skeleto's rules say, in one consistent way across every document, that only a use case that writes uses `@Transaction`, that a query does not, and that a gateway reaches its data through the context's transaction when one is open and directly otherwise. The runnable example and the review checklist follow the new rule, and nothing in the rule set still says that every use case needs `@Transaction` or that a gateway fails without a transaction.

## Done when

- [x] UC-16 says that a use case that writes (depends on at least one gateway whose contract writes) carries `@Transaction`, and that a query (UC-7) does not; its reason names what the transaction protects (several writes together, the locks of read-decide-write, effects waiting for commit) and says that a forgotten `@Transaction` is caught by the reviewer, not at startup.
- [x] GW-5 and CFG-2 describe the config function in the shape of `getDataSourceFromContext`: the transaction from the context when there is one, otherwise the plain connection; their reasons no longer say that a use case without `@Transaction` fails at its first gateway call.
- [x] No document under `docs/`, nor `README.md` or `REVIEW_CHECKLIST.md`, still states that every use case or every query needs `@Transaction`, or that a gateway fails without a transaction (checked by searching the words).
- [x] The README example follows the rule and still runs: its config hands over the transaction or the connection, and its query use case, if it has one, carries no `@Transaction`.
- [x] `REVIEW_CHECKLIST.md` has the new wording of UC-16 word for word as its title, still checked by the reviewer.
- [x] `docs/README.md` records the change as the owner's decision of 2026-11-25, beside the note on the 2026-11-22 split of B10.
- [x] `npm run typecheck`, `npm test` and `npm run build` pass.

## Out of scope

- Changing nukitu: it adapts in its own session once this rule lands (the foreman tells it).
- A marker for read-only transactions (`@ReadOnly` or similar): the owner decided against it.
- Any machine check in Skeleto's code of which use cases write: Skeleto does not read gateway contracts.

<!-- k2:record — written by k2 only; do not edit by hand -->

## Handoff
UC-16 now says only a use case that writes carries @Transaction; queries do not. GW-5, CFG-2 and the README config follow getDataSourceFromContext: Database hands over the context transaction, else the plain connection (Connection is now Transaction-shaped with begin; direct writes apply at once, locks are no-ops). README container listing shows Database depending on Connection. Docs record the 2026-11-25 decision. Must not break: readme tests that match the UC-16 title and the printed container lines.

## Review
- 2026-11-25 standard, round 1, at 2fec45b: passed.
  1: UC-16 in docs/konsep/use-case.md: writer carries @Transaction, query (UC-7) not; reason names grouped writes, read-decide-write locks, effects awaiting commit, reviewer catches a forgotten marker. Heading pinned by readme test 'docs/ states the decisions of 2026-11-22 and 2026-11-25' (passed).
  2: GW-5 and CFG-2 say context transaction if any, else plain connection; excerpt is ctx.data.transaction ?? connection; 'first gateway call' failure wording gone (grep).
  3: grepped all tracked .md incl. docs/, README, checklist, SKILL.md for every-use-case/termasuk query/fails-without-transaction wording; only the historical 2026-11-22 note remains, followed by the 2026-11-25 change.
  4: test/readme.test.ts in archive copy via k2 test: 36/36 pass incl. exact printed output. Ran extracted README config: Database gives connection without tx, context tx with one; direct writes apply at once. No query use case in example.
  5: checklist UC-16 title equals heading word for word, Wajib/Reviewer; readme checklist test passed.
  6: docs/README.md line 134 records the 2026-11-25 owner decision right after the 2026-11-22 B10 split sentence.
  7: k2 recorded typecheck/test/build pass on 11e28ad961; I reran the readme tests only (pass).
  note: docs/teknis/action.md table row Transaksi still says a gateway works inside the context transaction; now true only in a writing use case. Not blocking; worth aligning.
  note: repo offers no checks beyond the package.json scripts.
