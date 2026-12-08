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
- [x] A list in a file at the repository root, in plain Indonesian, names every rule not marked Mesin and says: machine can judge it, only part of it (which part), or no, with one line why; it ends with the proposed order of the next moves.
- [x] `check` reports an error for a file in the entity folder that imports from outside the entity folder, naming file and import; a test shows it, and shows that imports between entity files pass.
- [x] `check` reports an error for a debt, decision, assumption or recommendation marker that names a ticket, naming file and line; a test shows each form that counts and one number that does not.
- [x] ENT-4 is marked Mesin in `REVIEW_CHECKLIST.md`; UTG-1 stays a Reviewer row with a note on the part `check` refuses.
- [x] The text of ENT-4 and of the ticket sentence in UTG-1 is no longer than before and points to `check`.
- [x] The examples in the repository pass `check`; `npm run typecheck && npm test && npm run build` passes.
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
- A3 [technical] The README and express examples failed check before this ticket (no actor, no gateway kind, titles ending in a full stop, no area file); they were given these so the repository's examples pass check
  Why: Done when asks that the examples pass check
  If wrong: Revert the example edits in README.md, the docs excerpts and packages/express/example
- A4 [technical] A 12-digit number counts as a board ticket id only when it reads as a date and time (yymmddhhmmss), so amounts and phone numbers are not refused
  Why: The rule moved only as far as a machine can judge without guessing
  If wrong: Change the second pattern in check/ticket.ts to any 12 digits
- A5 [technical] An entity may reach another entity file only by a relative path; a path alias is refused, and so is an import whose path is not written as text
  Why: Only a relative path shows where it points
  If wrong: Resolve aliases in readImports in packages/explorer/src/read.ts

## Decisions
- Lane standard: new check errors. Waits for 261208220201, so the count is of the rules that remain.
- Correction to the record: the answers on this ticket dated 2026-12-09 were decided by the foreman, not by the owner, although the board tags them (owner).

## Manual checks
- M1 [waiting] (item 7) 1. Open ATURAN_BISA_MESIN.md at the root of the repository.
  2. Read 'Hasil hitungan' (12 Bisa, 43 Sebagian, 53 Tidak).
  3. Look at any group table: each rule has a short reminder, a verdict and one reason.
  4. Read 'Usulan urutan pemindahan berikutnya' at the end. You should be able to name which numbered move you want next.

## Handoff
check now errors on any import in entity/ that is not a relative path into entity/ (ENT-4; check/entity.ts, App.entityImports) and on a TechDebt, Decision, Assumption or Recommendation comment naming a ticket (UTG-1; check/ticket.ts). ENT-4 is a Mesin row. README and express examples now carry actor, kind, titles without full stop and an area file, so they pass check; docs excerpt them verbatim. ATURAN_BISA_MESIN.md lists which of the other rules a machine can judge and in what order to move them; later moves are new tickets.

## Review
- 2026-12-09 standard, round 1, at 238ee11: passed.
  1: a script over REVIEW_CHECKLIST.md and ATURAN_BISA_MESIN.md found 108 rows not Mesin (ENT-4 included), all listed once, none extra, each with a reason (12 Bisa, 43 Sebagian, 53 Tidak); read in plain Indonesian, ends with a seven-step order
  2: CLI check on a fixture reported entity/bad.ts with line and import for node:crypto, ../gateway and a template-literal import(); imports and re-exports between entity files, also into and out of a subfolder, passed
  3: same CLI run gave errors with file and line for TechDebt (gap, Planned, Shortcut), Decision, Assumption and Recommendation naming tiket, issue, #n and a 12-digit board id; 250000000000, a Step and a plain comment were not refused; the new tests assert these
  4: checklist diff shows ENT-4 as Mesin and UTG-1 still Reviewer, naming what check refuses and what is left
  5: measured against main: ENT-4 body 247 to 108 characters, UTG-1 ticket sentence 245 to 171 (wc, newline included); both name check
  6: CLI check exits 0 with warnings only on packages/explorer/example, the extracted README example and packages/express/example/src (the README example of main gives 9 errors, so A3 holds); typecheck, test and build passed at submit on this content
  7: owner line; M1 steps can be followed from a cold start and say what to see
  note: a triple-slash reference directive in an entity file is not read as an import
  note: A5 (relative paths only between entity files) is kept as technical, as Skeleto itself follows only relative imports; the ENT-4 checklist row states it

## Follow-ups
- F1 [open] The ticket-number check of skeleto-explorer (packages/explorer/src/check/ticket.ts, UTG-1) reads the words tiket, ticket and issue followed by a number as a ticket, so an ordinary business sentence in a marker such as '// Assumption K7M2QF: the desk may issue 2 cards' is an error. The other way round, '// Assumption K7M2QG: see ticket: 12' passes because a colon between the word and the number is not accepted. Narrow the verb case and accept the colon.
- F2 [ticketed] The ticket-number check refuses ordinary wording and misses some ticket references
  → 261209051901
