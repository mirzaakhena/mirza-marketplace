# skeleto-explorer

Reads a Skeleto application from its code and comments into plain data. It is a separate, private package in this repository (the core is unchanged
and `npm pack` of the core does not contain it). Everything it knows comes from TypeScript files: JSDoc markers and `//` comments. It reads no
documentation or configuration file of the application, and it never starts the application. Every command only reads the code of an application, except `gateways`, which writes new files into it.

```
skeleto-explorer read [dir] [--json]   print what is read (default dir: src), as text or JSON; reports no findings
skeleto-explorer check <dir>           report errors and warnings; exit code 1 on errors, warnings do not change it
skeleto-explorer build <dir> <out>     write the viewer pages (static HTML) into out, read from the code of dir
skeleto-explorer affected <dir> <file>...  print the test files affected by the changed files, one per line (see Affected tests below)
skeleto-explorer snapshot [dir] [-o file]  write what is read, with the test results, into one JSON file (default: src, snapshot.json)
skeleto-explorer query <question> [--dir dir | --from file]  answer a question about the application as text (see Snapshot and query below)
skeleto-explorer gateways <dir> [options]  write the tables and the Postgres gateways of the stored entities into dir, once (see Generating gateways below)
skeleto-explorer gateway-use <dir> [options]  list the gateways no use case asks for, and the use cases that ask for everybody's data without being allowed to (see Use of gateways below)
```

The code labels (`TechDebt`, `Gap`, `Assumption`, `Recommendation`, `Decision`, their ids, `(:<id>)` references and the owner queue) belong to
agent-tickets: its spec, chapter "Code labels" (rules LBL-...), and its tool `agt labels`, which checks them and makes their ids. The explorer
still reads label comments as data (for skeletons, complexity and the views), but it neither checks them nor lists them as a queue.

`check` also warns about a use case importing a gateway implementation, the configs or a controller (UC-9), a controller importing a gateway (CTL-1), a use case or entity reading the clock or randomness (UC-10), and a `@Ref` to an entity that does not exist (ENT-14). It reports an error for a built use case with `transitions` whose mirrored test file does not call `assertTransition` (UC-19).

## The reader

`src/read.ts`, `src/flow.ts`, `src/contract.ts`, `src/affected.ts` and `src/gateways/stored.ts` are the only files that import `ts-morph`; everything else takes the plain data they return (`src/type.ts`).

- Files: the `.ts` files under the directory, with the core's `DEFAULT_EXCLUDE` (no option to change it). `src/source.ts` walks the tree because the core does not export its walker.
- Markers: read by the core's own `../../src/decorator.ts`, so the explorer and the core agree on what a marker is. Only the JSDoc block right above a declaration counts. A change in that file is
  caught by the explorer tests, which `npm test` at the root runs after the core tests. The explorer build compiles it along (`dist/src/decorator.js`).
- Titles: the first line of a JSDoc description is the title, the rest is the explanation.
- Output: use cases (actor, transitions, title, flow), gateways (system), entities (fields, types, `@Ref`, invariants), states (members, phases, timed, derived), value types
  (a union of string literals without `@State`), domain functions (top-level functions that are not components), and comment markers
  (`Gap`, `Assumption`, `Recommendation`: `<id>: text`; `TechDebt`: `Planned <layer>: reason` / `Shortcut <milestone>: reason` (`MS-<digits>` or the fixed word `release`), and the older `TechDebt <id>: question`, read as a `Gap`; `Decision`: `<id> (<origin>): question => decision`; `// Step: words`).
- Keys are kept as written. The data of a marker is `data`; what could not be read (invalid JSON, data that is not an object) is `problems` of that component. Nothing is judged here.

`example/` is a library-loan application, copied from the prototype (skeleto-lab, commit `ede93f5`). It is only ever read, never started, and it is the input of the tests;
`test/example.expected.json` is what the reader must return for it (`UPDATE_GOLDEN=1 npx tsx --test test/read.test.ts` rewrites it after an intended change).

## Rules for `check` (owner, 2026-12-02), for tickets 261201211201 and 261201211202

Implemented in `src/check.ts` and one file per group under `src/check/` (`keys.ts`, `actor.ts`, `state.ts` by ticket 261201211201: the key list, rules 4 to 6 and everything about states; ticket 261201211202 adds `title.ts`, `value.ts`, `step.ts` to the list in `check.ts`). Everything checked is an error (non-zero exit) except six warnings:

1. a field without a title;
2. a value type, or a value, without a title;
3. a title longer than 40 characters after trimming (exactly 40 is fine) on what the viewer shows as a name: an entity, a field, a use case, a gateway, a state, a state member, a value type or a value;
4. an actor used by one use case only;
5. a use case that writes a transition on a derived state;
6. a state member that is in no phase.

A state that nothing leaves is a legitimate dead end and is not reported; only a state that is never reached is.

Known keys; any other key is an error:

| Marker | Keys |
| --- | --- |
| `@UseCase` | `actor`, `transitions` (each: `state`, `from`, `to`, `main`, `when`), `risk` (`true` or `false`; anything else is an error) |
| `@Gateway` | `system` |
| `@Entity` | `invariants` |
| `@State` | `entity`, `timed` (each: `from`, `to`, `when`), `phases` (each: `title`, `members`), `derivedFrom` (`state`, `map`) |
| `@Ref` | `entity` |

Titles (`title.ts`): the title is the first line of the JSDoc. For a state member, an entity, a use case and a gateway a missing or empty title, a title ending with a full stop, a title that runs over more than one line (the line after it must be blank), and two members of one state with the same title are errors. A field, a value type or a value without a title is a warning. So is a title over 40 characters on what the viewer shows as a name (an entity, a field, a use case, a gateway, a state, a state member, a value type, a value); the title of an ordinary function (without a marker, such as `new<Entity>`) is not measured.
Skeletons (`skeleton.ts`, UTG-5): a `@UseCase` whose returned function holds exactly one statement, `throw new BusinessError("tech_debt", ...)` without a `gap` argument, must carry `// TechDebt Planned <layer>: <reason>`, otherwise it is an error; `tech_debt` with a `gap` is a refusal in a branch and not a skeleton. It is found by class name and kind, not by the message.
Values (`value.ts`): literal values written on a field (`kind: "a" | "b"`) and two value types with one name are errors.
Steps (`step.ts`): a `// Step:` must be directly above a statement of a use case (other comments may stand between, a blank line may not).
Actions (`check/action.ts`, ACT-4, ticket 261202155703): the return type of every `@UseCase` and `@Gateway` function must be a named type alias of `ActionHandler<Request, Response>` with two type arguments; a plain function type, an object with methods, a type written inline, `ActionHandler` written inline, an alias of another type or alias, or a type the application does not declare is an error naming the function, the type, the file and the line.
Kinds (`check/kind.ts`, GW-17, ticket 261202154301): every `@Gateway` must state a known `kind` (`read`, `write` or `effect`); a missing or unknown `kind` is an error. A test fixture that adds a `@Gateway` must give it a `kind`, otherwise it adds a GW-17 error and the test fails for a reason it is not about.
Contracts (`contract.ts`, UC-21, ticket 261201203304): the Request and the Response of a use case (the two type arguments of the `ActionHandler` alias it returns, whatever they are named; ACT-4) must be plain: text, number, boolean, lists, nested plain objects, and named values (a state or value type); an entity, a gateway contract, `Date`, `Map`, `Set`, any class, a function, or a type the application does not declare is an error naming the use case, the type and field path, the file and the line. Types the application declares as plain are followed into. The reader keeps the written form of each in `contracts`.
Areas (`check/area.ts`, DEV-5, ticket 261204091901): every folder under `usecase/` is an area and must hold a file named like it (`usecase/loan/loan.ts`) whose first JSDoc block carries `@Area {"class": ...}` with `class` exactly `Core`, `Supporting` or `Generic`; a folder without that file, a missing class, a class that is not one of the three, and an invalid `@Area` marker are errors naming the area. A use case directly in `usecase/` is a warning. `@Area` is read from the comment by `src/area.ts` (no `ts-morph`) and is not a marker of the core. The viewer shows the areas on the Areas page, under a tab per class: each area is a row, closed at first, with its class and number of use cases, that opens to its reason, decisions and use cases in a tab per actor; a link to `areas.html#<area>` opens that row. It also names the area on each use case.
Tests (`check/tests.ts`, owner 2026-12-04, ticket 261204091903): the tests of an application live in `test/` beside `src/`, at the path of the code they test (`src/usecase/a.ts` and `test/usecase/a.test.ts`); `check <dir>` looks in `<dir>/../test` when `<dir>` is named `src`. A `*.test.ts` still inside `src/` is an error naming its new place; a `*.test.ts` under `test/` without a source file at the mirrored path is an orphan error. `main.test.ts` at the project root and helper files that are not tests are not checked; a source file without a test is not reported.
Affected tests (`affected.ts`, owner 2026-12-04, ticket 261204091906): `affected <dir> <file>...` prints the tests affected by the changed files, computed from the code on every run and never stored: (a) every test under `test/usecase/<area>/` for a changed file in `src/usecase/<area>/`, and (b) every test that reaches a changed file through imports, directly or through other files (this catches entities and gateways across areas). A changed test prints itself. A deleted file, a file that is not `.ts`, a `.ts` file outside `src/` and `test/`, and a source file that no test reaches by imports and that is in no area (`src/config.ts`, `src/wrappers.ts`, `src/main.ts`) print every test, with one reason line on stderr. Nothing affected prints nothing and exits 0. `main.test.ts` is never printed: it runs only at the final gate with the whole suite.
Entity imports (`check/entity.ts`, ENT-4, ticket 261208233201): a file under `entity/` imports only files under `entity/`, by a relative path. Every form counts (`import`, `import type`, `export from`, `import()`, `require`); a package, a Node built-in, a path alias and a path that is not written as text are errors naming the file, the line and the import.

The warnings and the exit code: `check` exits 1 when there is an error, and 0 with only warnings.

## Snapshot and query

`query` is for an agent (or a person) exploring an application without reading it file by file. Every answer is short text and names the file to open next.

```
skeleto-explorer query overview                          areas, actors, progress, entities, states
skeleto-explorer query find <words...>                   search names, titles, descriptions, fields, comment markers; every word must match
skeleto-explorer query usecase <name>                    actor, status, contract, transitions, dependencies, flow, notes (`impl` may be left out)
skeleto-explorer query entity <name>                     fields, rules, states, who refers to it, which use cases touch it
skeleto-explorer query impact <entity or state>          the use cases that touch the entity, or that change the state
skeleto-explorer query rejections [--actor a] [--usecase u]  the rules that refuse, with their conditions
```

It reads the code of `--dir` (default `src`) on every call, so the answer is never older than the code. `--from <file>` answers from a snapshot instead, and warns on stderr when the code of `--dir` has changed since the snapshot was taken.

`snapshot` writes one minified JSON file (`src/snapshot.ts`, `schemaVersion` 1) holding what the viewer pages need: what `read` returns, the transition test results, which use cases have a mirrored test, and the commit. One fact is stored once: contracts are type text on their use case, named types are written once in `types`, and whatever can be computed is not stored. It holds no source code, but it does hold the business logic of the application (titles, rules, flows, notes). Contracts lose the line of each field, so a snapshot is not an input for `check`. `test/snapshot.test.ts` keeps the promise that every viewer page built from a snapshot equals the page built from the code.

## Generating gateways

**This command writes into the code of the application**; it is the only one that does. It is run once, when the entities are there and before the use cases are written. What it writes is ordinary code from then on, to be changed by hand.

```
skeleto-explorer gateways src --unique WalletMovement:orderId,kind --fractional Place.latitude,Place.longitude
```

| Option | Meaning |
| --- | --- |
| `--only A,B` | only these entities; the way to serve an application that is partly built. Not together with `--skip` |
| `--skip A,B` | every stored entity but these; a skipped one may then be nested in another |
| `--unique Entity:field,field` | a unique key; may be repeated. A table of money movements needs one on its source |
| `--fractional Entity.field,...` | number fields that may hold a fraction |
| `--no-full-list A,B` | entities that get no `FindAll<Entity>s`, because they hold secrets: credentials, sessions, reset or verification codes |

For every stored entity it writes `migration/<yyyymmddhhmm>_<entity>.sql` (UTC, no BEGIN or COMMIT), the contracts in `gateway/<entity>.ts` and the implementations in `gateway/postgres/<entity>.ts`:

| Gateway | Behaviour |
| --- | --- |
| `Find<Entity>` | by id; `undefined` when there is none |
| `Find<Entity>sBy<Relation>` | one for each `@Ref` field, ordered by id, not limited in number. The relation is the field name without `Id` (`fromAccountId` gives `FromAccount`) |
| `FindAll<Entity>s` | every row, ordered by id, not limited in number: everybody's data, for an administrator, a scheduled job, or data open to all |
| `Insert<Entity>` | `BusinessError` of kind `conflict` when the id or a unique key is taken; the transaction stays usable |
| `Save<Entity>` | the whole row; `not_found` when it is not stored, so it never creates. `conflict` when another row has the same unique key, and the transaction stays usable; only when two transactions take that key at the same moment does the later one get the error of Postgres, which ends its transaction. The last one to save wins |
| `Remove<Entity>` | by id; does nothing when there is none |

The files import `Database` from `src/config.ts`, `(ctx) => { query(text, values) }` as `pg` has it, and `BusinessError` from `src/entity/error.ts`. The summary says when one of them is still missing.

- **Which entities.** An `@Entity` with an `id` is stored. One without is taken as part of another entity and is reported as left out.
- **Everybody's rows only by name.** `FindAll<Entity>s` is the one list without a filter. The summary names each, to be checked for secrets, and `gateway-use` watches who asks for one. Every other list has one required filter, compared with `=`, so an absent one finds nothing. An id and a `@Ref` cannot be stored empty (a check in the table), so an empty text finds nothing either.
- **Nothing is overwritten.** The contracts, functions and tables it would make are compared with every top-level name, component and `.sql` file under `dir`, whatever the file is called. When a file cannot be written, the ones this run made are taken away again. On any clash it writes nothing, names every clash and the entities that have none, and exits 1. A table a later migration drops still counts. Migrations kept outside `dir` are not seen.
- **Names.** Snake case, singular tables, quotes only for the words Postgres reserves. Plurals by spelling: a consonant and `y` gives `ies`; `s`, `x`, `z`, `ch`, `sh` give `es`; anything else `s`.
- **Tables.** No foreign keys, so a test can insert one row without the rows it points at; an index on each `@Ref`. A unique key does not guard a row in which one of its fields is absent. So a movement that can come from several sources, each an optional field, gets one key per source: `--unique WalletMovement:orderId,kind --unique WalletMovement:payoutId,kind`.

| Field | Column | |
| --- | --- | --- |
| text, literals, a branded text | `text` | |
| `boolean` | `boolean` | |
| `Date` | `timestamptz` | |
| number | `bigint` | whole, within what JavaScript holds exactly; anything else is an error and is never rounded. The summary lists each one |
| number named in `--fractional` | `double precision` | |
| nested object, list | `jsonb` | numbers inside follow the same rule; naming the field in `--fractional` allows fractions in all of it |
| optional | nullable | comes back as absent, not as `undefined` |

Any other type stops the command with the entity and the field: `null` in a field of its own, `Map`, `unknown`, a `Date` inside a nested value (it would come back as text), or an entity with its own table nested in another. An entity that is not written as one object type stops it too, and so does a `@Ref` that belongs to no field: behind another field on the same line, in a `//` comment, or inside a nested object. A type that comes from an import that cannot be read (a path alias of `tsconfig.json`, say) is reported with that import. A `dir` without `entity/` but with `src/entity/` is refused. A `@Ref` to a list of ids is stored without a gateway, and reported.

The tests against a real Postgres are skipped unless `TEST_DATABASE_URL` names one (each test makes and drops its own schema):

```
docker run -d --rm --name skeleto-gateways-test -e POSTGRES_PASSWORD=test -p 127.0.0.1::5432 postgres:17-alpine
TEST_DATABASE_URL=postgres://postgres:test@$(docker port skeleto-gateways-test 5432)/postgres npm test
```

## Use of gateways

`gateways` writes every standard gateway, needed or not. `gateway-use` shows at the end what to clear away, and all along who reads everybody's data. It only reads.

```
skeleto-explorer gateway-use src --full-list-actor Admin,Scheduler --open Region
```

1. **Gateways no built use case asks for** (takes as a parameter). While use cases are planned the list is not final, and the output says so; a gateway a planned one asks for is marked. When a controller, a test or a script of the project names the gateway, the file is shown with it: look there before removing it. The project is the folder above `src`; for a `dir` of another name it is `dir` itself. Folders `node_modules`, `dist`, `build`, hidden ones and other repositories are not read.
2. **Use cases that ask for a full list while their actor is not allowed to.** Allowed are the actors in `--full-list-actor`, as `@UseCase` writes them, and the lists of which every entity is in `--open`; `--open` also takes the name of a gateway, for a list that holds no entity. Without options nobody is allowed. Planned use cases count too.

A full list is known by its contract, not by its name: a gateway that is not a `write` or an `effect`, whose request may be left empty (`void`, or only optional fields), and whose answer is a list, or an object around a list of entities. When a type in the contract cannot be read, it is reported as one that may be a full list.

The exit code is 1 when the second list is not empty, and 0 when only the first one is. `--json` prints the same as data. Not seen: a gateway that takes a filter and does not use it, or a limit and no owner; a use case that passes an id its caller does not own; a gateway reached by a name put together while running, or from outside the project.

## Transition tests (UC-19, UC-22)

A use case that touches money, a balance, a payment or a cancellation is marked `"risk": true` in its `@UseCase` JSON, and needs a test that proves its marker. The package exports a test helper
as the subpath `skeleto-explorer/transition` (built JavaScript with type declarations, from `src/transition.ts`):

```
await assertTransition({ root, useCase: "implPayFine", name: "an unpaid fine", state: "FineStatus", observe, act });
```

- `root` is the directory of the application code (the one `check` and `build` read); `useCase` is the function name; `state` is the union that moves, and may be a derived state.
- `observe` reads the current value of that state from the in-memory gateways the test set up (`undefined` when the thing does not exist yet); `act` runs the use case. The helper observes, acts, observes again, and asserts that the move is one the marker writes: `before` is in `from` (a missing `from` is a birth), `after` is `to`. A use case that changes nothing is `from` equal to `to`.
- A derived state is checked through the transitions written on its source: `from` and `to` go through the `derivedFrom` map.
- Every transition of the marker needs at least one passing case. The result file of a use case is merged by case name, so its tests may be spread over any number of test files.

Where the result goes, without configuration: `<root>/../.skeleto/transitions/<useCase>.json`, next to the directory read and outside it (it is git-ignored). Its shape:

```
{ "useCase": "implPayFine",
  "transitions": <the `transitions` of the marker the tests read>,
  "cases": [ { "name": "...", "state": "FineStatus", "before": "Unpaid", "after": "Paid", "passed": true, "entry": 0, "message"?: "..." } ] }
```

A failed case is written too (`passed: false`, with `message`) and then thrown. `entry` is the index of the matched transition of the marker.

Order: run the tests first, then `build`. `npm test` removes `.skeleto` before it runs, so a result of a test that no longer exists is never read. `build` marks every risky use case
without a passing result, on `unproven.html` and in the summary of its card on `index.html`. A use case counts as unproven when there is no result, when its marker changed after the
test ran (the result holds the `transitions` it read), when a case failed, or when a transition of the marker has no passing case. `check` never reads the result files: it only checks the key `risk`.
`test/example_transition.test.ts` runs `ReturnBook`, `PayFine` and `CancelReservation` of the example on its own in-memory gateways (the example is still never started as an application); `WaiveFine` is marked
risky on purpose and has no test, so the viewer shows both kinds.

## The viewer (`build`)

`build <dir> <out>` reads the code of `dir` and writes static HTML pages into `out`; it never starts the application. Code is in `src/build.ts` (the list of views) and
`src/view/` (`page.ts` shell and links, `style.ts` colours, top bar, tabs, pan and zoom frame, `index.ts`, `unproven.ts`). A view is `{ key, cards, pages }`; a ticket that adds a view appends it to `VIEWS` in `build.ts`.

- `index.html`: the Actors page, one tab per actor with a table of that actor's use cases and whether each is built or not built yet; a filter shows all, only the built or only the not built ones (a use case links to `sequence.html#<name>`
  only when that view is built).
- `unproven.html` (Not proven): the risky use cases that no passing transition test proves, each with why and where it sits.
- `plan.html`: every use case in the order of work (DEV-22: Core, Supporting, Generic, queries before commands, commands by the state map), with a status computed at each build: Planned (skeleton), Built, Failing (with the reason from the result files) or Proven; a use case without transitions is done once built with its mirrored test. A summary per phase and status sits on top; an area without an area file or valid class puts its use cases in the last phase, Unclassified, with a warning.
- `entity.html`: one diagram of every entity (boxes with their fields, a wire from each `@Ref` row to the entity it points at, boxes can be folded) and one card at a time: fields, value types with their values, rules it keeps, states it owns, and who refers to it. `src/view/entity.ts` searches the order of the boxes; `entity-diagram.ts` and `wires.ts` are also put inside the page as text (`inline.ts`) so that folding redraws with the same code.
- `rejections.html`: every `throw` a built use case can reach (`src/view/rejection.ts`), once, with its condition, error, use case and `file:line`; filtered by actor, entity and text, grouped by entity or use case. A rule without a `// Step:` on the `throw` or its `if` is flagged "no business wording yet" and counted. A click opens the sequence at that branch (`sequence.html#<use case>/<line>`). Throws inside domain functions are not followed.
- Every page has the same top bar, which links to all pages and marks the open one. A `(:<id>)` in a comment is shown as the bare id.
- Light and dark colours follow the reader's own setting; no external address, no fixed width.

## The live test viewer (`skeleto-explorer/reporter`)

A node:test reporter that serves a page while the tests run, separate from the static viewer (`src/reporter.ts`, page in `src/view/live.ts`). Test files are not changed.

- It sits beside the terminal reporter: `tsx --test --test-reporter=spec --test-reporter-destination=stdout --test-reporter=skeleto-explorer/reporter --test-reporter-destination=stdout 'test/**/*.test.ts'`. `skills/skeleto/scripts/install.sh` writes that as the `npm test` of an application. The core's own `npm test` does not use it.
- It prints one line, `Live tests: http://127.0.0.1:<port>/`, on a free port (`SKELETO_LIVE_PORT` chooses one), opens no browser, and stops serving when the run ends. `SKELETO_LIVE=0` turns it off (CI).
- The page shows one box per test, grouped by test file: grey not run yet, blinking blue running, green passed, red failed, yellow skipped or todo. A click shows name, group, status, duration and the failure message under the boxes; failed tests are also listed in one panel. It updates by server-sent events and follows the running test (a checkbox turns that off).
- Business events (ticket 261204092302): node runs each test file in a child process, so the reporter reads what `assertTransition` already writes, `.skeleto/transitions/*.json` in the working directory (`SKELETO_LIVE_RESULTS` names another folder), every 100 ms and once more at the end. Each case written since the run began shows in a "Business events" panel as a sentence: `PayFine: FineStatus Unpaid -> Paid proven`, or `... not proven` with the helper's message. Cases carry `at` (written time) so results of earlier runs are not announced again; a result written by an older helper has no `at` and is ignored. Test files do not change.
- The reporter is loaded by node before tsx can read `.ts`, so the package exports the built file (`dist/.../reporter.js`); run `npm run build` first when using it from this repository.
