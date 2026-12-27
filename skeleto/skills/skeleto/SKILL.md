---
name: skeleto
description: Build, change or review a TypeScript application on Skeleto, the binding framework that wires functions marked with the JSDoc markers @Config, @Wrapper, @UseCase and @Gateway. Use it when the user wants to start a new application with Skeleto from a story, is interviewing for or designing business areas, use cases, entities, gateways or a glossary for a Skeleto application, is writing or changing code in a repository that uses the `skeleto` package, or is reviewing a change in such a repository. Not for a repository whose CLAUDE.md says that its backend is written the naive way; use the naive skill there.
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

One line per reminder; read the rule before acting on it. What the machine guards (`check`, startup) is not repeated here.

**Process**

- The front stage is outside Skeleto; start from the proposal the owner approved, and write no application code before the saturation point (DEV-11, DEV-16, DEV-17).
- The owner decides, you propose; a decision is recorded in a file, not in the conversation (DEV-4, DEV-5, DEV-9).
- Core first, one use case at a time, one session per area (DEV-7, DEV-13), in the order of DEV-22.
- Before adding something shared between areas, look for one that already means the same (DEV-32).
- Gateways go straight to the real database, no in-memory gateway; ask which database once; the stand-in is SQLite (DEV-23, GW-14).
- Data in the prototype is not truth; test logic with data each test fabricates (`docs/README.md`, section "Prinsip data").
- Rules specific to one application go in that application's `CLAUDE.md` (DEV-24).

**Code**

- One straight line: controller -> use case -> gateway -> config (UC-4, GW-12, CTL-1).
- Markers are JSON, after the description, with known keys only (KOM-9, KOM-14, UC-17, UC-18, GW-16, GW-17); the first JSDoc line is the title (KOM-13).
- Every action returns an alias of `ActionHandler<Request, Response>` (ACT-4); Request and Response are pure data (UC-21).
- The caller's identity comes from the session, never from the request (CTL-9).
- Do not invent business rules: an unanswered condition is a gap, and its branch rejects with `tech_debt` (DEV-10, UTG-1, UTG-2). Label ids come from `agt label-id`; `Decision` is only the owner's answer.
- A use case not built yet is a `Planned` skeleton (UTG-5).
- A use case that will notify someone calls an `effect` gateway from the start (GW-18).

**Tests**

- Before the code of a use case, one `test.todo` per transition; replaced by `assertTransition` when built (UC-19, UC-23).
- Each test prepares its own state and passes alone; a test that starts the application gets its own container (KOM-15).
- The test sets time and random values (UC-14); a gateway that locks or guards uniqueness is tested on the real database (GW-19).
- Every new branch has a test; business rejections, risky use cases and guard tests are also seen to fail (KOM-17).
- Guard and comparison tests are not weakened to pass (KOM-16, KOM-18).

Quote rules by their number when explaining a decision or writing a review finding.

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
