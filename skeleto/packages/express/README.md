# skeleto-express

The HTTP edge of an application built on Skeleto, kept outside the core (the core knows nothing about HTTP). Private for now: installed by `skills/skeleto/scripts/install.sh`.

`mount(router, route, answers?)` mounts one route that calls one use case and answers its Response as JSON with 200. A thrown value is a **business refusal** only when its `kind` is in the status map: `validation` 400, `not_found` 404, `conflict` 409, `tech_debt` 501, plus what the route adds or overrides with `status`. A refusal answers `{ message }` with the status of its kind, plus its `code` (text), `field` (text) and `fill` (object) when it has them and no other field, unless the application shapes it. Anything else thrown by the use case or by the route's `request` and `context` functions, including an `Error` whose `kind` is not in the map and a thrown string, is **hidden and logged**: the caller gets 500 with `{ "message": "internal error" }`, holding no message, name or stack of the error, and the original value goes to the log.

`mountFallback(router, answers?)` is mounted after every route. An unknown path answers 404, a broken JSON body 400, a body too large 413 and a path parameter with a broken %-escape 400, each with a fixed body and no error text, and none is logged; any other error that reaches it answers 500 like an unexpected error in a route, and is logged. An error raised after the answer has started is logged and passed on to Express, which closes the connection. Because it answers every path no route took, an `OPTIONS` request to a known path also answers 404, instead of the 200 with `Allow` that Express sends without it.

The application writes its `answers` once and passes the same object to every `mount` and to `mountFallback`:

| Field | Decides | Default |
| --- | --- | --- |
| `refusal(refusal, status)` | the status and body of a business refusal; `status` is the one its kind has in the map | that status and `{ message }`, plus `code`, `field`, `fill` when present |
| `internal` | the body of every unexpected error (status 500); it must hold nothing of the error | `{ "message": "internal error" }` |
| `outside(status)` | the body of an unknown path or a broken or too large body | `{ message: <HTTP status text> }` |
| `log(error, http)` | where an unexpected error goes, in full; a refusal is never logged | `console.error` |

`refusal` and `outside` answer synchronously. When one of these functions throws, returns a promise (its rejection is caught and logged), or answers something that cannot be sent (a status HTTP does not have, a body that is not JSON), the failure is logged and the caller gets 500 with `{ "message": "internal error" }`.

The controller of an area is a plain function, `src/controller/<area>.ts`, with no Skeleto marker; see `example/` for a running one, and `docs/konsep/controller.md` for the rules.
