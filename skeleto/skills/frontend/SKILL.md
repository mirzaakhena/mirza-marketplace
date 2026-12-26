---
name: frontend
description: Build a frontend, or clean up an existing one, so that its backend contract can be read directly from its code and a backend can be modeled and built from it. Framework and language independent. Use it when the user starts or extends a frontend or prototype that will later get a real backend, asks to clean up or refactor a frontend before backend work, or asks whether a frontend is ready for the modeler.
---

# A frontend that can be modeled

A frontend built on a mock backend is also the specification of the real backend: the `modeler` agent reads it and infers entities, use cases, refusals and routes. This skill says what the code must look like so that the reading needs no guessing, and how to get an existing frontend there without changing what its users see.

Everything below is satisfied **in code**: interfaces, types, doc comments, tests. Never add a documentation file that describes the contract.

## The shape

```
View            draws and captures input
  |  view model: formatted text, labels
Screen logic    loading/empty/failed, form state, date and money formatting, code -> sentence, enum -> label
  |  facts and codes
Backend contract  one interface per actor per business area      <- this is what the modeler reads
  |
  +-- mock adapter   (prototype only; deleted after integration)
  |     fetches from sample storage, asks the rules, stores the outcome
  |     +-- business rules   pure functions; the source of the backend's entities and use cases
  |     +-- sample data      invented people, amounts and dates
  |
  +-- HTTP adapter   (production; the only place that knows URLs, headers, status codes)
```

There are two kinds of logic, and they never share a file. **Screen logic** decides how something is shown and stays in the frontend. **Business rules** decide what is allowed and what it costs, and leave for the backend.

**Split files by what happens to them later, not by size.** A long mock cut into five files that each still mix rules and samples is as hard to take apart as one file. Each kind has one place from the first area on:

| Kind | For example | When the backend exists |
|---|---|---|
| View | `view/` | stays |
| Screen logic | `logic/` | stays |
| Contract | `contract/<actor>` | stays |
| Business rules | `rules` | moves to the backend: the rules become entities and use cases |
| Sample data | `sample` | deleted |
| Mock adapter | `mock` | deleted; the HTTP adapter takes its place |
| HTTP adapter | `http` | written at integration, stays |
| Assembly point | the start of each application | stays; changed once, from mock to HTTP |
| Shared by all areas | result envelope, clock type, session type, sentences and labels, UI parts | stays |

The names and folders are the project's choice, and so is one file or a small folder per kind. If the project keeps a map of its areas or a test of allowed files, that map has a place for every row. A map without a place for business rules pushes them into the mock.

The test of the separation: if the real backend answered raw data tomorrow, how many view files would have to change? The right answer is none.

Screen tests use their own fakes of the contract, not the mock adapter, and the finished application has no demo mode: a demo is run from a git tag. The backend rules in the [Skeleto docs](../../docs/README.md) win over this skill if they differ; the DEV, KOM and CTL numbers below are theirs.

## The rules

### FE-1. One contract per actor per area, apart from the mock
Screens reach data only through the contract. The contract and its types live where deleting the mock does not delete them, and import nothing from the mock. One method is one use case. Operations no screen triggers (a payout when work completes, an expiry, a scheduler) belong to a `System` actor with a contract of its own. One door per area: when the new contract exists, the old way to the same data is removed, not kept beside it.

### FE-2. Every method names its refusals in its type
A union of codes per method, each with its `field` (when it belongs to one input) and typed `fill` (the values its sentence needs, such as `available: number`), written in the order they are checked. Never `code: string`. Let the compiler prove the union complete; do not cast into it. A code that cannot be reached through the method is not listed.

### FE-3. One failure shape
One result envelope and one refusal shape (`kind`, `code`, `field`, `fill`) for every method. `null`, `undefined` or an empty list never mean "not found". A business refusal is an answer; a transport failure (network down, timeout, 5xx) is a rejected call. Screens handle the two differently.

### FE-4. The contract carries facts, the screen writes the words
No titles, details, success messages, reasons a button is disabled, or time labels ("Yesterday") arrive as ready text. Values and codes arrive. Every variable inside a sentence the user sees must be a field of some result. Time crosses as an instant; the time zone and "what counts as today" **for display** are decided by screen logic from a clock the contract exposes; a day boundary that refuses, counts or expires something is a business rule (FE-9). There is one mapping from refusal code to sentence, in the frontend.

### FE-5. One vocabulary of codes, from the mock to the screen
An enum value is a code, never display text. The mock stores the same values the contract carries, so there is no translation layer in between. This includes values inside `fill`, inside history and audit rows, and inside filters. Screens print an enum only through one value-to-label mapping.

### FE-6. Reads never write
Every change of data is a named operation, including the ones triggered by the system, by time, or by an operation of another area. The rule is about the data, not the area: no read **anywhere** may change it, so a home screen's read that settles a balance breaks it as much as the balance's own read.

### FE-7. How a screen becomes fresh is in the contract
Two different cases, both stated:
- **After my own command**: the command names the reads that are now stale, and the screen reads them again itself. It does not wait for a push.
- **After someone else's command**, or a system operation: the contract exposes a change subscription. The HTTP adapter will implement it with polling or push; screens do not know which.

### FE-8. Every method says who may call it, and how the backend knows
The one actor of each method (the actor of its contract, FE-1), and which kinds of session may use it: view-as, preview, read-only. What identifies the caller (role, own id, read-only mode) comes from the session and is named in the contract as session input; it is never a screen argument. Someone else's id is an explicit argument. A refusal that depends on the kind of session (such as `read_only`) is only declared together with the session input that lets a backend decide it. Effects a production backend must also have (a message to another person, an audit row, once-only semantics) are stated on the method, not left as something only the mock does.

### FE-9. Business rules live in files of their own; the mock only carries
A business rule is any decision the real backend must also make: what is refused and in which order, who may see or act on which record, limits, calculations, deadlines, the state a new record starts in, which state may follow which. It is a pure function in the rules file:

- everything it needs comes in as an argument, including the time, the limits the business can change and the facts of other areas; it returns a decision or a refusal code of the contract;
- it imports only types, contract codes, other rules files and plain helpers without state. Not the mock, the sample data, browser storage, the network, the clock, the session source, or the UI framework.

The mock does three things: fetch, ask the rule, store. An `if`, a filter, a default or a computed value in the mock that the real backend would also need belongs in the rules file. What stays in the mock is what only a prototype has: storage, artificial delay, switches that show a sample state.

Write **one rule function per command**. It takes the facts, runs every check in order, and returns either the refusal or the complete new state to store: status, deadline, counters and defaults included. Then the mock has nothing left to decide.

```ts
// rules
export const INVITATION_LASTS_MS = 60 * 60 * 1000
export const INVITATIONS_PER_DAY = 3

const isAlive = (i: Invitation, now: Instant) => i.expiresAt > now

interface Facts { ownerId: string; ownerZone: string; people: number; invitations: readonly Invitation[]; placeLimit: number }

/** A waiting invitation uses a place until it expires. The day is the owner's calendar day. */
export function decideInvitation(callerId: string, facts: Facts | undefined, now: Instant) {
  if (!facts || facts.ownerId !== callerId) return refused({ code: 'not_found' })
  const used = facts.people + facts.invitations.filter((i) => isAlive(i, now)).length
  if (used >= facts.placeLimit) return refused({ code: 'places_full', fill: { used, limit: facts.placeLimit } })
  const today = facts.invitations.filter((i) => sameDay(i.madeAt, now, facts.ownerZone)).length
  if (today >= INVITATIONS_PER_DAY) return refused({ code: 'daily_quota_used', fill: { limit: INVITATIONS_PER_DAY } })
  return accepted({ status: 'waiting', madeAt: now, expiresAt: plus(now, INVITATION_LASTS_MS) } as const)
}

// mock
const now = clock.now()
const decision = decideInvitation(session.id, readFacts(command.botId), now)
if (!decision.ok) return decision
store({ id: newId(), ...command, ...decision.data })
```

The mock hands over records, not counts: counting already decides what counts.

(`refused` and `accepted` build the one result envelope of FE-3.) Some questions this settles:

- **Who may see or act on which record** is a business rule: a function that selects the caller's own records, or answers `not_found` for someone else's. It is never only a filter inside the mock's fetch.
- **A fixed limit** is a named constant in the rules file. A limit the business can change is stored data and comes in as an argument; its first value is sample data.
- **When a day starts or a period ends**, once it refuses, counts or expires something, is a rule with the business time zone as an argument. How that moment is worded is screen logic (FE-4).
- **Facts of another area**: the mock fetches them, from that area's mock or shared sample storage, and passes them in. One mock may use another; no one else may.
- **What the system does by itself** (an expiry): the `System` operation calls the rule and stores the result. In a prototype a timer started at the assembly point calls it. A read that happens earlier shows the record as already expired, through the same rule, without storing anything (FE-6).

Screens do not import the rules: they ask through the contract, because in production the answer comes from the backend. A check that only saves the user a round trip (an empty field) is screen logic.

The rules files are the prototype's evidence, not the backend itself. The modeler reads them, the owner confirms each rule, and the backend is tested from the confirmed text (DEV-29). What the backend adds is not simulated in the prototype: transactions, two people acting at once, real sign-in and session checking, queries. Who may see what **is** decided in the prototype, as a rule.

### FE-10. One assembly point hands the screens everything from outside
Each application has one place, at its start, that makes the contracts, the clock, the session source, the read-only mode, the opening destination and any demo controls, and hands them to the screens. No screen imports the module that makes them, not even for a type, a helper or a label: those live with the contract or the screen logic. Only the assembly point changes when the HTTP adapter arrives.

## How much to build, and how much to prove

A prototype costs weeks when everything is built and everything is proven as if it were live. Settle both before the first area.

**The first stage.** Ask the owner for one sentence: who can do what from beginning to end when this stage is done. It is written in one place: the setting `current_stage` on an agent-tickets board, otherwise `CLAUDE.md`. Then:

- Core areas come first: what the product exists for. Managing, configuring, reporting and paying come after it, however easy they are to build.
- A screen, state or setting the sentence can stand without is written down for later, not built. Propose the cut yourself; an owner asked "do you want this too?" says yes.
- A new idea during the stage goes to the later list unless the owner changes the sentence.
- The frontend is finished as a whole before the backend starts: every screen and action agreed (DEV-18), then one integration (DEV-31), with no going back and forth. This is why the cut matters: what is let into the frontend is what the backend waits for.

**The proof.** The effort follows what survives. Until integration this table stands in place of KOM-17 for the contract, mock, screen logic and views:

| Part | Proof |
|---|---|
| Contract | the typecheck, and a reader who checks it method by method |
| Business rules | thorough and cheap: every refusal, every boundary, who may see which record; plain function calls without browser or storage |
| Mock | per command, one test that the main path stores its result and names its stale reads; per role, one test that another person's record is refused |
| Screen logic and view | per screen, the main path and one refusal, on a fake of the contract |
| The guards below | shown red once with a deliberate violation |

Not worth a test in a prototype: two tabs writing at once, storage versions, combinations of sample states, pixel positions, and the mock's own behavior beyond the row above. Tests are part of the cost: when there is far more test code than application code, and most of it exercises the mock, stop and cut.

One thing stays strict from the first day: **who may see what**, in every file it appears in. Where a role must never receive some data, the contract of that role has no field for it, its screens cannot reach the contract of a role that has, and a guard checks both. Where a role sees only its own records, that is a rule with tests (FE-9).

Money, login and personal data in the mock are samples. They do not make a prototype ticket risky by themselves. Changing a rule or a contract about them does deserve a careful reader.

## Mode A: building a new frontend

0. Settle three things with the owner and write them down (the stage in its own place, the rest in `CLAUDE.md`): whether this code is carried on into the application or thrown away after the backend is modeled (DEV-25; thrown away: the lighter shape of the `discovery` skill is enough, and this skill does not apply), the first stage (above), and the place of each kind of file (the shape). Write the guards in the first commit, before the first area.
1. List the screens the stage needs, and per screen the states a user of that stage can meet. Loading, failed and signed out are one shared component for all screens, not work per screen.
2. Build views against hard-coded view models. Iterate the look with the user here; it is cheap.
3. When a flow is agreed, write the contract for it (FE-1, FE-2, FE-3, FE-8) **before** writing mock behavior.
4. Write the rules as pure functions with their tests, every refusal included, then the mock that carries them (FE-5, FE-6, FE-9). Neither starts in the other's file "for now".
5. Write screen logic: formatting, code -> sentence, enum -> label, freshness (FE-4, FE-7). Hand it its contracts from the assembly point (FE-10).
6. Run the cross-area sweep (below) and the checks (below).

Follow the rules from the first commit. They are cheap while writing and expensive afterwards.

## Mode B: cleaning up an existing frontend

This is a refactor. **What the user sees does not change**: same screens, same text, same flows. A bug or an open business question you find is recorded for the owner (in the project's own way: a ticket, a `Gap` label), not fixed silently.

First find out which mixture it is, because the cost differs greatly:

- **Screens reach into the mock.** Every screen has to move, and every screen has to be compared. This is the expensive case; do it before the backend, in the order below.
- **Only the inside of the mock is mixed** (rules, samples and storage in one file, but every screen goes through the contract). Screens do not change, so there is nothing to compare in a browser and no project to start. Split an area when its next feature or its backend is worked on, starting with the areas of the current stage. New areas are born split.

Order of work, for the first case:

1. **Baseline.** Typecheck and tests green before the first edit. Capture the visible text of every screen in scope, in each reachable state, with a browser. Keep it outside the repository.
2. **Foundation, once, serial.** What every area shares: the result and refusal types, where contracts live, the freshness mechanism, the session input, the clock, the place for code -> sentence and enum -> label mappings. Areas are not started in parallel before this is merged.
3. **One area at a time, or a few in parallel.** For each area: contract, mock behind it, screens moved onto it, old door removed. One commit or ticket per area. Areas that edit the same large file do not run at the same time. An area with many operations is split by operation before it starts, not after an agent has filled its context with it.
4. **Compare the screens with the baseline, in a browser, before an area is called done.** Compare the screens the change touches, and all of them once at the end. This step is mandatory. Green typecheck and green tests do not prove it: in the first application this was done on, a screen printed the raw code `processing` while the typecheck and all 1,992 tests were green. Look especially at history and log rows, disabled-button reasons, success messages, and dates.
5. **Cross-area sweep**, after all areas.

Tests may change where an API changed. An assertion about behavior or visible text is never deleted or weakened to get green.

## Cross-area sweep

An agent working on one area cannot see who else reads that area's data: a balance column in a list of another area, a badge, a home card, a report, a log. A rule inside the area does not fix this; in trials it was missed every time. So it is a step of its own, done by someone looking at all areas at once:

1. For each entity of each area, search every screen, read and aggregate that shows or counts its data.
2. Each such reader goes through a contract method that exists. Add the method or the field where it is missing.
3. Re-check FE-6 across areas: find every read that still writes.
4. Re-check lists that screens count or sum from: they are either declared whole, or the aggregate is its own field, so that paging later does not silently change a number.

## Guards: tests that run with the others

What a machine can hold is not left to a reviewer. From the first commit on, a test fails with the file and the import chain when:

- a contract, screen logic or a view reaches the mock, the sample data or the rules, directly or through another file;
- a rules file reaches anything FE-9 does not allow;
- anything but the assembly point, another mock and the mock's own tests imports a mock or sample data;
- the contract, screen logic or views of one role reach data that role must never receive;
- a file lies outside the places the project's map names.

A machine cannot tell that a mock decides something. That is the reviewer's question for every change to a mock: **which `if`, filter, default or computed value here would the real backend also need?**

An existing project whose mocks are still mixed lists those areas in the guard as exceptions. The list only gets shorter.

## What goes in the project's `CLAUDE.md`

Only what is particular to the product: that this skill is followed, that the prototype is carried on (DEV-25), the place of each kind of file, the first stage when no board holds it, the product's privacy boundaries, its words. The general rules stay here. A copy in the project ages, and where it is shorter than the rule it is followed instead of the rule.

## Checks before calling it done

- [ ] No screen imports the mock; no contract imports the mock. Tests guard both.
- [ ] Business rules are in files of their own, pure, with the time and the changeable limits as arguments; the mock fetches, asks and stores.
- [ ] Who may see which record is a rule with tests; no role's contract has a field that role must never receive.
- [ ] No screen imports a rule; contracts, clock, session and read-only mode reach the screens from the assembly point only.
- [ ] Screen tests use fakes of the contract; deleting the mock would break only the assembly point and the mock's own tests.
- [ ] Nothing was built that the current stage can stand without; what was left out is written down.
- [ ] No `code: string` in a contract; no cast into a refusal type.
- [ ] No display text, formatted date or formatted money in any contract result.
- [ ] No enum value printed without its label mapping.
- [ ] Every refusal code has a sentence; the mapping is typed so a missing one fails the typecheck.
- [ ] No read path writes, in any area.
- [ ] Every command names its stale reads; every screen rereads after its own command.
- [ ] Every method names its callers, including view-as and read-only.
- [ ] No name or comment in the code refers to these rule numbers, this skill or the cleanup: the code reads as ordinary product code.
- [ ] Typecheck and tests green, and (mode B, when screens were moved) the screens match the baseline.
