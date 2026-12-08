---
type: task
priority: high
lane: standard
blocked_by: [261208220201]
related: [261202074101]
touches: [packages/explorer/src/check, packages/explorer/test, docs/konsep/entity.md, docs/proses/utang-teknis.md, REVIEW_CHECKLIST.md, test/readme.test.ts]
created: 2026-12-08 23:32
---

## Background
The owner, 2026-12-08, asked "aturan sampai ke agent lewat jalan apa?" answered "B": move rules into the checker step by step, then shorten the documents. The audit (AUDIT_PEMAKAIAN.md) found the rule documents rarely opened, and 100 of 134 rules depend on a reviewer.

Broker note: a rule moves only when a machine can judge it without guessing. How many can is not yet counted; that count comes first. First candidates named by the audit: an entity imports nothing outside entities (ENT-4), and a marker names no ticket number (UTG-1).

## Request
First count which of the rules marked Reviewer or Proses a machine can judge without guessing, and write that list down. Then move the first two candidates into `skeleto-explorer check`: ENT-4 (an entity imports nothing outside entities) and the ticket-number part of UTG-1 (a marker names no ticket), and shorten their documents to the rule and its reason.

## Done when
- [ ] A list in a file at the repository root, in plain Indonesian, names every rule not marked Mesin and says: machine can judge it, only part of it (which part), or no, with one line why; it ends with the proposed order of the next moves.
- [ ] `check` reports an error for a file in the entity folder that imports from outside the entity folder, naming file and import; a test shows it, and shows that imports between entity files pass.
- [ ] `check` reports an error for a debt, decision, assumption or recommendation marker that names a ticket, naming file and line; a test shows each form that counts and one number that does not.
- [ ] ENT-4 is marked Mesin in `REVIEW_CHECKLIST.md`; UTG-1 stays a Reviewer row with a note on the part `check` refuses.
- [ ] The text of ENT-4 and of the ticket sentence in UTG-1 is no longer than before and points to `check`.
- [ ] The examples in the repository pass `check`; `npm run typecheck && npm test && npm run build` passes.
- [ ] (owner) The list is clear enough to decide which rules move next.

## Out of scope
- Moving any other rule (each becomes its own ticket after the owner reads the list).
- Fixing the Nukitu application.

<!-- k2:record — written by k2 only; do not edit by hand -->

## Questions
- Q1 [answered] How far does this ticket go? A: write the list of machine-judgeable rules and move ENT-4 and the ticket part of UTG-1; later moves are new tickets after you read the list. B: only the list. C: move every judgeable rule at once. Recommended: A.
  → Foreman's decision, not asked of the owner (technical, settled by a recorded decision or an existing rule): A: list which rules a machine can judge and move the two named ones now; the owner chose to move step by step. (owner, 2026-12-09)
- Q2 [answered] ENT-4: may an entity file import a library or a Node built-in (Nukitu's password entity imports node:crypto)? A: no, only other files in the entity folder, type-only imports included. B: Node built-ins and libraries are allowed; only gateway, config, use case, controller and Skeleto are refused. Recommended: A, it is what the rule says today.
  → Foreman's decision, not asked of the owner (technical, settled by a recorded decision or an existing rule): A: no, as ENT-4 says today. (owner, 2026-12-09)
- Q3 [answered] What counts as a marker naming a ticket? Your own answers in Decision lines sometimes carry one (for example 'Q1 261204211304'). A: refuse the words tiket, ticket or issue followed by a number, a bare 12-digit board id, and #<number>, in all four markers. B: the same, but Decision lines are left alone. Recommended: A, as the rule says no marker.
  → Foreman's decision, not asked of the owner (technical, settled by a recorded decision or an existing rule): A: all markers, Decision lines included, as UTG-1 has it. (owner, 2026-12-09)

## Assumptions
- A1 [unseen] The new findings are errors, not warnings, and apply to existing applications at once; Nukitu fixes its own code (one entity file imports node:crypto, some markers name tickets).
  Why: Machine rules are errors, and the owner does not want backward compatibility.
  If wrong: Change the severity to warning.
- A2 [unseen] UTG-1 stays a Reviewer row with a note, since check covers only part of it.
  Why: A checklist row is Mesin only when the whole rule is machine-checked.
  If wrong: Edit the row.

## Decisions
- Lane standard: new check errors. Waits for 261208220201, so the count is of the rules that remain.
- Correction to the record: the answers on this ticket dated 2026-12-09 were decided by the foreman, not by the owner, although the board tags them (owner).
