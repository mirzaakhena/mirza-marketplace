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
  +-- HTTP adapter   (production; the only place that knows URLs, headers, status codes)
```

The test of the separation: if the real backend answered raw data tomorrow, how many view files would have to change? The right answer is none.

Screen tests use their own fakes of the contract, not the mock adapter, and the finished application has no demo mode: a demo is run from a git tag. The backend rules in the Skeleto `docs/` win over this skill if they differ.

## The rules

### FE-1. One contract per actor per area, apart from the mock
Screens reach data only through the contract. The contract and its types live where deleting the mock does not delete them, and import nothing from the mock. One method is one use case. Operations no screen triggers (a payout when work completes, an expiry, a scheduler) belong to a `System` actor with a contract of its own. One door per area: when the new contract exists, the old way to the same data is removed, not kept beside it.

### FE-2. Every method names its refusals in its type
A union of codes per method, each with its `field` (when it belongs to one input) and typed `fill` (the values its sentence needs, such as `available: number`), written in the order they are checked. Never `code: string`. Let the compiler prove the union complete; do not cast into it. A code that cannot be reached through the method is not listed.

### FE-3. One failure shape
One result envelope and one refusal shape (`kind`, `code`, `field`, `fill`) for every method. `null`, `undefined` or an empty list never mean "not found". A business refusal is an answer; a transport failure (network down, timeout, 5xx) is a rejected call. Screens handle the two differently.

### FE-4. The contract carries facts, the screen writes the words
No titles, details, success messages, reasons a button is disabled, or time labels ("Yesterday") arrive as ready text. Values and codes arrive. Every variable inside a sentence the user sees must be a field of some result. Time crosses as an instant; the time zone and "what counts as today" are decided by screen logic from a clock the contract exposes. There is one mapping from refusal code to sentence, in the frontend.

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

## Mode A: building a new frontend

1. List the screens and, per screen, its states: loading, empty, data, refused, failed, signed out.
2. Build views against hard-coded view models. Iterate the look with the user here; it is cheap.
3. When a flow is agreed, write the contract for it (FE-1, FE-2, FE-3, FE-8) **before** writing mock behavior.
4. Implement the mock behind the contract, rules as pure functions, including every refusal (FE-5, FE-6).
5. Write screen logic: formatting, code -> sentence, enum -> label, freshness (FE-4, FE-7).
6. Run the cross-area sweep (below) and the checks (below).

Follow the rules from the first commit. They are cheap while writing and expensive afterwards.

## Mode B: cleaning up an existing frontend

This is a refactor. **What the user sees does not change**: same screens, same text, same flows. A bug or an open business question you find is recorded for the owner (in the project's own way: a ticket, a `Gap` label), not fixed silently.

Order of work:

1. **Baseline.** Typecheck and tests green before the first edit. Capture the visible text of every screen in scope, in each reachable state, with a browser. Keep it outside the repository.
2. **Foundation, once, serial.** What every area shares: the result and refusal types, where contracts live, the freshness mechanism, the session input, the clock, the place for code -> sentence and enum -> label mappings. Areas are not started in parallel before this is merged.
3. **One area at a time, or a few in parallel.** For each area: contract, mock behind it, screens moved onto it, old door removed. One commit or ticket per area. Areas that edit the same large file do not run at the same time.
4. **Compare the screens with the baseline, in a browser, before an area is called done.** This step is mandatory. Green typecheck and green tests do not prove it: in the first application this was done on, a screen printed the raw code `processing` while the typecheck and all 1,992 tests were green. Look especially at history and log rows, disabled-button reasons, success messages, and dates.
5. **Cross-area sweep**, after all areas.

Tests may change where an API changed. An assertion about behavior or visible text is never deleted or weakened to get green.

## Cross-area sweep

An agent working on one area cannot see who else reads that area's data: a balance column in a list of another area, a badge, a home card, a report, a log. A rule inside the area does not fix this; in trials it was missed every time. So it is a step of its own, done by someone looking at all areas at once:

1. For each entity of each area, search every screen, read and aggregate that shows or counts its data.
2. Each such reader goes through a contract method that exists. Add the method or the field where it is missing.
3. Re-check FE-6 across areas: find every read that still writes.
4. Re-check lists that screens count or sum from: they are either declared whole, or the aggregate is its own field, so that paging later does not silently change a number.

## Checks before calling it done

- [ ] No screen imports the mock; no contract imports the mock. A test guards both.
- [ ] No `code: string` in a contract; no cast into a refusal type.
- [ ] No display text, formatted date or formatted money in any contract result.
- [ ] No enum value printed without its label mapping.
- [ ] Every refusal code has a sentence; the mapping is typed so a missing one fails the typecheck.
- [ ] No read path writes, in any area.
- [ ] Every command names its stale reads; every screen rereads after its own command.
- [ ] Every method names its callers, including view-as and read-only.
- [ ] No name or comment in the code refers to these rule numbers, this skill or the cleanup: the code reads as ordinary product code.
- [ ] Typecheck and tests green, and (mode B) the screens match the baseline.
