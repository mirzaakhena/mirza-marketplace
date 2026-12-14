---
type: bug
priority: high
lane: strict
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
Fix `packages/express` so the application decides what a business refusal answers, and so an error that is not a refusal never reaches the caller and is logged. The application decides both the status and the body of a refusal. A refusal is only a thrown value whose kind is in the status map (validation, not_found, conflict, tech_debt, plus what a route adds); everything else is hidden and logged, and the application may choose the body the caller gets for it. Errors outside a route are hidden and logged too.

## Done when
- [x] The application can set, in one place for all its routes, the status and body of a business refusal; a test shows a refusal answered with a status and a code the application chose.
- [x] A thrown value that is not a business refusal answers 500 with `{"message": "internal error"}`, or the body the application chose, and holds no part of the error (no message, name or stack); a test proves it for an Error, an Error with an unknown `kind`, and a thrown string, from the use case and from the `request` and `context` functions of the route.
- [x] The same unexpected error is logged in full on the server, by a log function the application may replace; a test shows the log receives the original value, and that a business refusal is not logged.
- [x] When the application's refusal or log function itself throws, the caller still gets a 500 that holds no part of any error and the request does not hang; a test shows it.
- [x] The package offers one function the application mounts after its routes, so that a broken JSON body, a body that is too large and an unknown path answer without any error text or stack trace; an unexpected error there is logged in full; a test shows each case.
- [x] A route written as before still compiles and answers a success and a refusal as before; the `Route` type keeps its fields.
- [x] `packages/express/README.md` and the package row in `docs/konsep/controller.md` describe the new behaviour; `npm run typecheck && npm test && npm run build` passes.

## Out of scope
- Changing the Nukitu application (it adopts the package in its own repository).
- Taking the actor from a session (`mountActor` of Nukitu).

<!-- k2:record — written by k2 only; do not edit by hand -->

## Questions
- Q1 [answered] What does the application's refusal function decide? A: only the body, the status still comes from the status map. B: status and body, from the thrown refusal (an application can then answer 401 or 403 for some codes, as Nukitu does). Recommended: B.
  → B: the application decides status and body. Owner: "saya setuju" (to the recommended option). (owner, 2026-12-09)
- Q2 [answered] Which thrown values count as a business refusal (shown to the caller)? A: only those whose kind is in the status map (validation, not_found, conflict, tech_debt, plus what a route adds); everything else is hidden. B: anything with a text kind. Recommended: A, because an unknown error from a library may also carry a kind.
  → A: only kinds in the status map are shown; everything else is hidden. Owner: "saya setuju" (to the recommended option). (owner, 2026-12-09)
- Q3 [answered] What does the caller get for an unexpected error, and where is it logged? A: fixed 500 body {message: 'internal error'}, logged with console.error unless the application gives its own log function; the body is not configurable. B: same, and the application may also choose the body (Nukitu answers {kind: 'internal', code: 'internal_error'}). Recommended: B.
  → B: hidden and logged, and the application may choose the body. Owner: "saya setuju" (to the recommended option). (owner, 2026-12-09)
- Q4 [answered] Errors outside a route (broken JSON body, body too large, unknown path) are answered by Express itself, which can show a stack trace outside production. A: leave that out of this ticket. B: the package also offers one function the application mounts after its routes that hides and logs them (as Nukitu's own does). Recommended: B, it is the same leak; it adds one Done when line.
  → B: the package also hides and logs errors outside a route. Owner: "saya setuju" (to the recommended option). (owner, 2026-12-09)

## Assumptions
- A1 [unseen] The application's choices are passed to mount as an optional extra argument; the Route type keeps its fields, and a refusal the application does not shape still answers {message} with the status map of today.
  Why: Existing controllers and the modeler's skeletons use mount and Route; Nukitu imports the Route type.
  If wrong: Move the option into Route.
- A2 [technical] The application's choices are one Answers object (refusal, internal, outside, log) that it writes once and passes as the optional third argument of every mount and to mountFallback
  Why: Matches A1; explicit at each call so a reviewer sees which answers a route uses; Route keeps its fields
  If wrong: Register the Answers object once on the app (e.g. mountFallback(app, answers) storing it) and read it per request

## Decisions
- Lane strict: error contents can leak to callers. First in the order, as the owner asked.
- Errors outside a route keep their usual status (unknown path 404, broken JSON 400, body too large 413, anything else 500) with a fixed text of the package; the application can choose these bodies in the same place as its other answers, as Nukitu's own version answers codes there. Headers already sent are passed on to Express.
- Red-proof: own-key kind lookup, unknown kind hidden, fixed internal body, logging of unexpected errors, log throw guard, log rejection guard, send fallback, refusal function guard, Response-to-JSON guard, expose check outside routes, 404 handler, outside function guard, headers-sent log and pass-on, refusal shaping, refusal not logged, refusal result copy, all red
- Outside a route, a 4xx status is kept only when the error marks itself expose: true (as body parsing does for broken and too large bodies, also 415); any other error is unexpected, 500 and logged. Caller-fault 4xx answers are not logged.
- Every failure of the application's own answer functions (throw, invalid status, body not JSON) falls back to the package's fixed 500 body and is logged; routes are also safe without mountFallback, which is tested both ways.
- Red-proof: own-key kind lookup, unknown kind hidden, fixed internal body, logging of unexpected errors, log throw and rejection guards, send fallback, refusal and outside function guards, Response-to-JSON guard, expose check, router URIError 400, 404 handler, headers-sent log and pass-on, refusal shaping, refusal not logged, refusal result copy, promise check on refusal and outside, rejection catch and throw in that check, await of request and context, all red
- Outside a route, the router's URIError with status 400 (broken %-escape in a path parameter) keeps 400 unlogged; status on any other error without expose is not trusted. refusal and outside must answer synchronously: a returned promise is a failure (fixed 500, logged) and its rejection is caught and logged; request and context results are awaited so an async one rejects into the route's error path.

## Handoff
skeleto-express now separates business refusals from everything else. A thrown value is a refusal only when its kind is an own key of the route's status map or DEFAULT_STATUS; the application shapes status and body via an optional Answers object (refusal, internal, outside, log) passed as mount's third argument and to the new mountFallback, mounted after all routes for unknown paths, broken or too large JSON bodies, broken path %-escapes and errors outside routes. Everything else answers 500 with a fixed or app-chosen body and is logged. refusal and outside must be synchronous; a promise from them is a logged failure. Must not break: no error text in any answer, no unhandled rejection from app callbacks, routes safe without mountFallback, Route fields and two-argument mount unchanged.

## Review
- 2026-12-09 strict, round 1, at 7daef0e: sent back.
  1: met. answers.test.ts 'a business refusal' asserts exact 409/401/410 and application-chosen {kind, code} bodies over three routes with one Answers object; package tests 45/45 in a copy
  2: met. Error, unknown kind, inherited kind and thrown string, each from use case, request and context, assert exactly 500 {message:'internal error'}. Mutations went red: unknown kind treated as refusal (6 fail), error text put in the internal body (30 fail)
  3: met. The same tests assert the identical original value is logged once; refusals assert an empty log. Removing log() from unexpected(): 17 fail
  4: met for the refusal and log functions (throw, nothing, bad status, rejecting log, with and without mountFallback). Rethrowing instead of the refusal guard: 3 fail. The outside function is covered only for a synchronous throw, see KIND B
  5: NOT met, two bugs in mountFallback (KIND A, KIND B). The three named cases themselves are correct and tested; dropping the expose check: 1 fail
  6: met. Route fields unchanged, example/src/controller/shelf.ts unchanged and compiles, example.test.ts still answers 200/400/404 with {message}
  7: README and the docs/konsep/controller.md row describe the behaviour; typecheck/test/build passed per the brief. The README sentence 'When one of these functions throws ... the caller gets 500' is false for an async outside (KIND B)
  KIND A, a caller's own error answered as a server error: route path '/book/:id' behind mountFallback, GET /book/% or GET /book/%E0%A4%A answers 500 {"message":"internal error"} and logs a full stack ('skeleto-express: unexpected error on GET /book/% URIError: Failed to decode param ... status: 400'). Without mountFallback Express answers 400. Cause: callerStatus() (packages/express/src/route.ts) requires expose === true, and the router's param-decoding URIError carries status/statusCode 400 but no expose. This also contradicts the ticket Decision 'Errors outside a route keep their usual status'. Any anonymous caller can produce 500s and error-log entries. Fix: keep 400 for that error (a URIError with status 400) without trusting status on arbitrary errors, add a test, and check README wording
  KIND B, an application callback that is async is not contained: Answers.outside is typed (status) => unknown, so 'outside: async () => { throw ... }' compiles; GET /nowhere then answers 404 {} and raises an unhandled rejection, which ends a Node process by default, so any anonymous caller can stop the server. Only log() handles a returned thenable. Instances: outside (type allows it); refusal only from untyped JS (answer.status undefined gives the fixed 500, the rejection is still unhandled). Fix: treat a thenable returned by outside/refusal as a failure with its rejection caught (or await it), or type outside so a promise does not compile and still guard it; add a test
  note: with mountFallback mounted, OPTIONS on a known path answers 404 instead of Express's automatic 200 with Allow; usual for a catch-all 404, worth one README sentence while editing
- 2026-12-09 strict, round 2, at 95b141e: passed.
  1: carried; only the promise check was added. 'a business refusal' (409/401/410, application bodies) green in 55/55
  2: re-proven after the new await: 55/55; unknown kind shown as refusal 6 red; dropping await on request 1 red
  3: removing log() from unexpected() 21 red; refusal tests assert an empty log
  4: async refusal (rejects, resolves) probed: 500 internal error, process survives. No promise check 4 red; no rejection catch 3 red
  5: round 1 bugs fixed: bad %-escape 400 unlogged; async outside 500, logged, server up. Bad gzip/encoding/charset/params keep 4xx unlogged. Mutating the URIError case: 1 red each way
  6: Route fields and example controller unchanged; example tests green; typecheck and build passed per the brief
  7: README and controller.md row match the probed behaviour; full command passed per the brief
  note: a promise nested as refusal's body is not detected, only a returned promise is
  note: README row for outside(status) omits the bad %-escape and 415 cases it also shapes
