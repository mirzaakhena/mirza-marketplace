---
type: bug
priority: high
lane: strict
labels: []
blocked_by: []
related: [261208233201]
touches: [packages/express/src, packages/express/test, packages/express/README.md, docs/konsep/controller.md]
created: 2026-12-08 23:38
---

## Background
The owner, 2026-12-08, on the HTTP connection (skeleto-express): "A" = fix the package. Today it answers a refusal with a sentence only, so Nukitu, which needs a code, wrote its own version. For an unexpected error it sends the original error message to the caller, which can leak internals; Nukitu's own version hides it and logs it.

## How to reproduce
Mount a route whose use case throws `new Error("password for db is hunter2")` and call it: `packages/express/src/route.ts` answers 500 with `{"message": "password for db is hunter2"}` and logs nothing.

## Request
Fix `packages/express` so the application decides what a business refusal answers, and so an error that is not a refusal never reaches the caller and is logged. The choices still open are the questions of this ticket; their answers are part of this request.

## Done when
- [ ] The application can set, in one place for all its routes, the status and body of a business refusal; a test shows a refusal answered with a code the application chose.
- [ ] A thrown value that is not a business refusal answers 500 with a fixed body that holds no part of the error (no message, name or stack); a test proves it for an Error, an Error with an unknown `kind`, and a thrown string, from the use case and from the `request` and `context` functions of the route.
- [ ] The same unexpected error is logged in full on the server, by a log function the application may replace; a test shows the log receives the original value, and that a business refusal is not logged.
- [ ] When the application's refusal or log function itself throws, the caller still gets the fixed 500 body and the request does not hang; a test shows it.
- [ ] A route written as before still compiles and answers a success and a refusal as before; the `Route` type keeps its fields.
- [ ] `packages/express/README.md` and the package row in `docs/konsep/controller.md` describe the new behaviour; `npm run typecheck && npm test && npm run build` passes.

## Out of scope
- Changing the Nukitu application (it adopts the package in its own repository).
- Taking the actor from a session (`mountActor` of Nukitu).

<!-- k2:record — written by k2 only; do not edit by hand -->

## Questions
- Q1 [blocking] What does the application's refusal function decide? A: only the body, the status still comes from the status map. B: status and body, from the thrown refusal (an application can then answer 401 or 403 for some codes, as Nukitu does). Recommended: B.
- Q2 [blocking] Which thrown values count as a business refusal (shown to the caller)? A: only those whose kind is in the status map (validation, not_found, conflict, tech_debt, plus what a route adds); everything else is hidden. B: anything with a text kind. Recommended: A, because an unknown error from a library may also carry a kind.
- Q3 [blocking] What does the caller get for an unexpected error, and where is it logged? A: fixed 500 body {message: 'internal error'}, logged with console.error unless the application gives its own log function; the body is not configurable. B: same, and the application may also choose the body (Nukitu answers {kind: 'internal', code: 'internal_error'}). Recommended: B.
- Q4 [blocking] Errors outside a route (broken JSON body, body too large, unknown path) are answered by Express itself, which can show a stack trace outside production. A: leave that out of this ticket. B: the package also offers one function the application mounts after its routes that hides and logs them (as Nukitu's own does). Recommended: B, it is the same leak; it adds one Done when line.

## Assumptions
- A1 [unseen] The application's choices are passed to mount as an optional extra argument; the Route type keeps its fields, and a refusal the application does not shape still answers {message} with the status map of today.
  Why: Existing controllers and the modeler's skeletons use mount and Route; Nukitu imports the Route type.
  If wrong: Move the option into Route.

## Decisions
- Lane strict: error contents can leak to callers. First in the order, as the owner asked.
