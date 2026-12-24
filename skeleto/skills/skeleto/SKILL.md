---
name: skeleto
description: Build, change or review a TypeScript application on Skeleto, the binding framework that wires functions marked with the JSDoc markers @Config, @Wrapper, @UseCase and @Gateway. Use it when the user wants to start a new application with Skeleto from a story, is interviewing for or designing business areas, use cases, entities, gateways or a glossary for a Skeleto application, is writing or changing code in a repository that uses the `skeleto` package, or is reviewing a change in such a repository.
---

# Skeleto

Skeleto gives AI-written code **one standard structure guarded by the machine**, so humans can review quickly and the business is built from its most important part first. This skill is the entry point. The rules are not written here: they all live in `docs/`, and the files in this folder link there.

| File in this skill folder | What it holds |
| --- | --- |
| [docs/README.md](docs/README.md) | the map of the rule documents; read it first |
| [docs/](docs/) | **the only rule set** for applications; every rule is numbered (`DEV-1`, `UC-9`, `GW-6`, ...) |
| [REVIEW_CHECKLIST.md](REVIEW_CHECKLIST.md) | every rule in one list, its level, and who checks it (machine, reviewer, owner); also the gap test to copy |
| [README.md](README.md) | the Skeleto API and **the only complete runnable example** (section *Example*) |
| [scripts/install.sh](scripts/install.sh) | installs Skeleto and `skeleto-explorer` into an application |

The documents in `docs/` and `REVIEW_CHECKLIST.md` are written in Indonesian; quote their section headings as written. If this skill and `docs/` differ, `docs/` applies.

## First decide the situation

| Situation | Start from |
| --- | --- |
| A new application, or a large new part | **Start from the proposal approved by the owner** (see below), then [docs/proses/pengembangan.md](docs/proses/pengembangan.md), from entities and use cases (DEV-7). **No application code yet** until the saturation point is reached (DEV-11). |
| Changing an existing application | the use cases the change touches; read the rules for your scope in the next table |
| Reviewing a change | [REVIEW_CHECKLIST.md](REVIEW_CHECKLIST.md): how to review and the finding format are at its top |

## Starting point: the proposal approved by the owner

This skill does not interview from a user story and does not build prototypes: that stage is outside Skeleto and is handled by the **front-stage skill** (its rules are in [docs/proses/tahap-depan.md](docs/proses/tahap-depan.md)). This skill starts from its result, the **proposal approved by the owner**: code skeletons for entities and use cases that the owner examined through `skeleto-explorer build`, plus area files in the code (the area classification with its reasons, comments only, DEV-5) and a REST controller skeleton per area (`src/controller/<area>.ts`, DEV-17). From that proposal the work continues per [docs/proses/pengembangan.md](docs/proses/pengembangan.md) (from entities and use cases). If there is no proposal approved by the owner yet, the front stage is done first; do not guess.

## What to read for what

Rules are read **by scope**: whoever writes a use case reads the use case rules, plus the general rules in `komponen.md`. There is no need to read everything at once.

| Working on | Read |
| --- | --- |
| The stage before the proposal: interview, area classification, draft, prototype, controller skeleton, saturation point, glossary (to understand where the proposal came from; done by the front-stage skill) | [docs/proses/tahap-depan.md](docs/proses/tahap-depan.md) |
| From entities and use cases: skeletons, draft archive, order of work, Core first, gaps in code | [docs/proses/pengembangan.md](docs/proses/pengembangan.md) |
| Business objects, their rules, business errors | [docs/konsep/entity.md](docs/konsep/entity.md) |
| Business operations and their tests | [docs/konsep/use-case.md](docs/konsep/use-case.md), [docs/teknis/action.md](docs/teknis/action.md) |
| Database, outside services, clock, new ids, concurrent changes | [docs/konsep/gateway.md](docs/konsep/gateway.md), [docs/teknis/action.md](docs/teknis/action.md) |
| HTTP, CLI, jobs: the ways into a use case; REST controllers are written as skeletons from the start in `src/controller/<area>.ts` on top of the `skeleto-express` package; the split of work between frontend and backend (CTL-2, CTL-7, CTL-8) | [docs/konsep/controller.md](docs/konsep/controller.md) |
| Names, files, test location (the `test/` folder mirrors `src/`), markers, integration tests (apply to every component) | [docs/teknis/komponen.md](docs/teknis/komponen.md) |
| Transactions, audit: concerns across use cases | [docs/teknis/wrapper.md](docs/teknis/wrapper.md) |
| Connections, settings, logger | [docs/teknis/config.md](docs/teknis/config.md) |
| Why use case and gateway are built-in kinds | [docs/teknis/use-case-gateway-bawaan.md](docs/teknis/use-case-gateway-bawaan.md) |
| Gaps, stubs, shortcuts, obsolete code | [docs/proses/utang-teknis.md](docs/proses/utang-teknis.md) |

## Do not forget

This summary is only a reminder and a pointer; the rules, their reasons and their examples are in the documents named. What the machine guards (`check`, startup) is not repeated here.

**Process**

- **Skeleto starts from entities and use cases.** The user story, area classification and prototype are outside Skeleto and only bound by minimal constraints (DEV-16); entities and use cases are inferred by an agent from the prototype code and decided by the owner. The proposal approved by the owner holds the entity and use case skeletons, the area files, and a REST controller skeleton per area that already calls its use cases; there is no API contract document (DEV-17).
- **The owner decides.** Agents propose; area classifications and new terms apply once the owner accepts them, and the decision is recorded in a file, not in the conversation (DEV-4, DEV-5, DEV-9).
- **Order of work:** interview from the user story (DEV-1, DEV-2), area classification (DEV-3), plaintext draft (DEV-20), prototype outside Skeleto with minimal constraints (DEV-16, DEV-17), or in a stricter shape if the owner decides its code is carried on into the application (DEV-25 to DEV-31), saturation point (DEV-18), code skeletons with inline documentation (DEV-19, DEV-14), then the draft is archived (DEV-20), then use cases are built in the DEV-22 order. **No code** before the saturation point (DEV-11).
- **Core first, one use case at a time** (DEV-7, DEV-13). Supporting and Generic are built in full after Core is done, in the DEV-22 order; one session per area at a time, in parallel only for different Supporting and Generic areas (DEV-13).
- **Things shared between areas** (DEV-32): first look for a field or entity that already means the same; only the session of its home area changes it, other sessions write `// Recommendation <id>`.
- **Use case order** (DEV-22): Core queries, Core commands, Supporting queries, Supporting commands, Generic queries, Generic commands. Query or command is read from `@Transaction` (the modeler writes it in the skeleton on use cases that change data). Queries by area, then name; Core commands by the state map (birth from `null`, the main path `main: true` in the order of the `@State` members, branches, then those without `transitions`). The complexity score does not decide the order. What is not decided yet is made a dummy labeled `TechDebt Planned <layer>`.
- **Shape of the gateway implementation** (DEV-23): before building the first gateway, look for "Gateway implementation: real database or memory?" in `src/config.ts`; if it is not there, first write it as a gap label and ask the owner one question, once per application (a real database or memory); once answered, turn it into a `Decision` label (UTG-1), with per-entity exceptions if the owner names them. The memory gateway (`src/gateway/memory/<entity snake>.ts`) is always built for use case tests; if the answer is a database, also build `src/gateway/<technology>/<entity snake>.ts` with the same contract and wire that one in `main.ts`.
- **Data principles** (owner decision, 2026-12-05; the full wording is in `docs/README.md`, section "Prinsip data"): (1) the backend does not have to hold data, and its data does not have to come from the prototype; the database may be empty. (2) What is tested is logic, not data: when the application runs, every agreed rule must work correctly (Contract stages, an Offer not answered before its deadline, money held and released, who may see what). (3) Every test prepares its own fabricated data, only to bring the system into a given condition; that data is not a reference, only a test tool. Flows, rules and the screen wording are still taken from the prototype; its values are not.
- **Files in the application repository**, with fixed names and locations: area files in the code (`src/usecase/<area>/<area>.ts`, comments only: classification, reason, owner decisions; DEV-5), `docs/GLOSSARY.md`, `docs/arsip/` (drafts). There is no separate classification document.

**Code** (its forms, examples and the complete runnable example are in the rules and [README.md](README.md))

- **One straight line:** controller -> use case -> gateway -> config (UC-4, GW-12). Skeleto rejects anything else at startup.
- **JSON markers.** `@UseCase` states one actor, or `anyone` (UC-17), and its transitions (UC-18); `@Gateway` states its outside system (GW-16) and its kind `read`, `write` or `effect` (GW-17); `@Entity` holds invariants (ENT-10); `@State` holds phases, times and `derivedFrom` (ENT-11, ENT-12, ENT-13, ENT-6); `@Ref` points to an entity through an id field (ENT-14). Marker data is empty or one JSON object with known keys (KOM-14); markers come after the description, one per line (KOM-9).
- **The display title** is the first line of the JSDoc, the explanation after one blank line (KOM-13).
- **Named value types:** unions of literals get a name and are not written in the field (ENT-15); dependencies are always named aliases (KOM-4).
- **Business steps** in a use case are written `// Step: <words>` right above their statement (UC-20).
- **One action shape:** every `@UseCase` and `@Gateway` returns an alias of `ActionHandler<Request, Response>`; any other shape is forbidden (ACT-4).
- **Transition test skeleton before code (UC-23):** before writing the code of a use case, write in `test/usecase/<area>/<use case snake>.test.ts` one `test.todo` for every `transitions` entry of `@UseCase`, named `<UseCase>: <State> <from> -> <to>` (birth is `(none)`, several `from` joined with `|`). You write it. When the use case is built, replace every `test.todo` with an `assertTransition` test (UC-22).
- **Pure contract**: Request and Response hold only text, numbers, booleans, lists, simple objects and named values; dates are written as ISO text (UC-21).
- **Do not invent business rules.** A condition the owner has not answered becomes a **gap**, written as a gap label (DEV-10, UTG-1), and its branch rejects with `tech_debt` carrying that id (UTG-2). Answered gaps, assumptions, recommendations, decisions and `(:<id>)` references are agent-tickets code labels: their form and rules are in the agent-tickets spec, chapter "Code labels", and are checked by `agt labels` (UTG-1).
- **`Planned` skeleton:** a use case not filled in yet holds exactly one `throw new BusinessError("tech_debt", ...)` without `gap`, labeled `// TechDebt Planned <layer>: <reason>` (UTG-5).
- **Notifications through an `effect` gateway from the start (GW-18):** a use case that will trigger a notification calls an `effect` gateway (one per entity is suggested, `Publish<Entity>Event`) after its state change, with a first, empty implementation labeled `// TechDebt Planned Notifications: <what is not sent yet>`. A skeleton labeled `Planned Notifications` by the modeler means you write the gateway and its call when you build that use case, then remove the label from the use case and put it on the still-empty gateway implementation; a built use case may no longer carry that label. Moving to an outbox or a broker later does not change the use case.
- **Label ids are made by the tool, not written by hand:** `agt label-id` (agent-tickets).
- **`Decision` is only for the owner's answer** (an agent-tickets label rule, UTG-1): your own choices, including those that narrow what was asked, are written as `Assumption` or `Recommendation`, never as "decided by the owner".
- **Rules specific to one application** (display formats, nested input validation, and the like) are written in that application's `CLAUDE.md`, not in Skeleto's `docs/` and not only in the conversation (DEV-24).
- **Quote rules by their number** when explaining a decision to the owner or writing a review finding.

**Tests** (apply to every application test)

- Every test prepares its own state and passes alone, in any order; there is no shared storage or backend. `Skeleto.start` twice for the same folder gives the same container, so a test that starts the application starts a new container through a symbolic link to the source folder (KOM-15).
- Time and random values are set by the test, never taken from the wall clock (UC-14).
- A guard test runs what it guards itself, and does not read the results of other tests (KOM-16).
- Every new branch, also in controllers and screens, has a test you saw fail after temporarily breaking the branch; name the breakage in the change notes (KOM-17).
- A comparison test is not made to agree (reordered, columns dropped) until the difference disappears (KOM-18).

## Installing Skeleto into an application

Run from the root of the application repository, after the saturation point is reached (DEV-11):

```sh
sh <this skill folder>/scripts/install.sh
```

`<this skill folder>` is the folder this `SKILL.md` is in (Claude Code calls it the skill's base directory when the skill is loaded): `~/.claude/skills/skeleto` when that is a link to `skills/skeleto` in a clone of the repository, or `skills/skeleto` inside the plugin folder when installed as a plugin. The script finds the repository three levels above `scripts/` by physical path (`../../..`), so it needs the whole repository and does not work from a copy of the skill detached from it. With the plugin, the script builds and writes `node_modules` and `dist` inside the installed plugin folder; reinstalling or updating the plugin deletes them.

The script builds Skeleto and `skeleto-explorer` from the repository this skill is in, packs both into `vendor/` (`skeleto-<version>.tgz`, `skeleto-explorer-<version>.tgz`), installs them, then installs `tsx`, `typescript` and `@types/node` as devDependencies. The application runs with `tsx`, because Skeleto scans `.ts` files as they are (README, section *Runtime*). Use TypeScript `strict`, ESM, and `module`/`moduleResolution` `NodeNext`, as in the README example.

The script also writes the application's `npm test` with the live test viewer reporter (`skeleto-explorer/reporter`) beside the usual terminal output: every `npm test` prints one line `Live tests: http://127.0.0.1:<port>/`, and that page shows the progress of the tests and stops when they finish. `SKELETO_LIVE=0` switches it off (for example in CI). Test code is not changed.

## Explorer

The `skeleto-explorer` commands (their output text is English by default):

- `skeleto-explorer check <dir>`: a report of errors and warnings from the code. Run it before saying you are done; errors are fixed, new warnings your change caused are fixed too (KOM-19), and warnings that are genuinely right are left with a written reason and reported to the owner.
- `skeleto-explorer query <question>`: **ask it before grepping or opening files to learn what the application does.** It reads `src` on every call (about a second) and answers in short text with the files to open next. Questions: `overview` (start here), `find <words...>`, `usecase <name>`, `entity <name>`, `impact <entity or state>`, `rejections [--actor <name>] [--usecase <name>]`. It knows entities, use cases, gateways, states and comment markers, not controllers or routes. An installation that answers with the usage text and no `query` line is older than the command: run `scripts/install.sh` again.
- `skeleto-explorer snapshot [dir] [-o <file>]`: the same knowledge as one `snapshot.json`, when the owner asks for a file to open or hand over; `query ... --from <file>` reads it. It holds the application's business logic, so do not commit it to a public repository.
- `skeleto-explorer build <dir> <out>`: the static viewer pages the owner reads; run it when the owner wants to see the result.
- `skeleto-explorer affected <dir> <changed file>...`: the affected test files, one per line, computed from the code every time. **While working, run only those tests** (`affected src $(git diff --name-only)`, then `tsx --test` over the list); the full suite and the integration test (`main.test.ts`) only at the final gate (review or merge). A file no test's import trace reaches and that is not in an area folder (for example `src/config.ts`), a file outside the graph, or a deleted file prints every test, with one line of reason on stderr; with no affected test nothing is run.
- The gap test in [REVIEW_CHECKLIST.md](REVIEW_CHECKLIST.md) (section *Tes celah*) is copied to the project root as `gaps.test.ts` and only runs `check`. Code labels are not checked by `check`, but by agent-tickets' `agt labels` (UTG-1). The test of one code file is written in `test/` at the path mirroring `src/` (`src/usecase/a/b.ts` is tested by `test/usecase/a/b.test.ts`), not next to its code (KOM-8).

## Working notes

These notes are a way of working, not application rules; reviewers do not quote them.

- **Always give `assert.ok` a message**: `assert.ok(found, "the loan is in the list")`. A failing `assert.ok` without a message can make `tsx --test` spin at 100% CPU with no output at all, because it tries to build a message from its source text; with a message, the failure prints at once.
- **Save CPU**: while working, run only the affected tests (`npx skeleto-explorer affected src $(git diff --name-only)`, then `tsx --test` over the list; see the section *Explorer*). The full suite runs once, at the final gate before handing the work over.

## Before saying you are done

- The application starts: `Skeleto.start` reports every structure error at once, before any application file is imported. Those errors are fixed, not worked around.
- `skeleto-explorer check src` with no errors and no new warnings (KOM-19), and the tests pass, including the integration test (KOM-11) and the gap test.
- Every gap and stub left behind has a debt label ([docs/proses/utang-teknis.md](docs/proses/utang-teknis.md)).
