---
type: feature
priority: medium
lane: standard
labels: []
blocked_by: [261204091903, 261204104801]
related: [261204091906, 261204091903]
touches: [docs/konsep/use-case.md, docs/README.md, REVIEW_CHECKLIST.md, skills/skeleto/SKILL.md, test/readme.test.ts, TEMUAN.md]
created: 2026-12-04 09:23
---

## Background

Split from 261204091906 (owner decision 2026-12-04). The owner chose (Q1) that the agent, guided by the `skeleto` skill, writes test skeletons from a use case's `transitions` before writing its code; there is no generator command (a code generator was cancelled before, 261118104605). Machines guard the result on the checking side (the plan page, 261204091905, and the live test viewer, where a todo test is yellow). Shape (Q2): one node:test `test.todo` per transition, named `<UseCase>: <State> <from> -> <to>`, not counted as failed, replaced by a real `assertTransition` test when the use case is built. Tests live in the mirrored test folder (`test/usecase/<area>/<use case snake>.test.ts`, decided in 261204091903).

## Request

The rules and the `skeleto` skill tell the agent to write, before a use case's code, one `test.todo` per transition of its `@UseCase` marker in its mirrored test file, and to replace each with an `assertTransition` test when the use case is built.

## Done when

- [x] (owner) The wording of the new rule (when the skeleton is written, its file, the one-todo-per-transition shape and name, and its replacement when the use case is built) is approved by the owner.
- [x] The rule is written in docs/ next to the transition test rule of use cases, with an example that is an excerpt of a real file or a whole `*.test.ts` file at a new path (so it is type-checked and run by test/readme.test.ts), and docs/README.md and REVIEW_CHECKLIST.md list it.
- [x] `skills/skeleto/SKILL.md` tells the agent to write the skeleton before the use case code, and states that there is no generator command.
- [x] The decision is recorded in TEMUAN.md.
- [x] Typecheck, tests, and build pass.
- [x] Aturan dan skill tidak menyebut perintah pembangkit yang tidak ada: cukup dinyatakan bahwa kerangka tes ditulis agent yang dipandu skill `skeleto`.

## Out of scope

A generator command; running only affected tests (261204091906); showing todo tests in the live viewer (261204091907).

<!-- k2:record — written by k2 only; do not edit by hand -->

## Questions
- Q1 [answered] Who writes the test skeletons from a use case's transitions? Options: (a) an explorer command, e.g. 'skeleto-explorer test-skeleton <dir> <use case>', writing one assertTransition case per transition into the mirrored test file; deterministic, but it is a code generator, which ticket 261118104605 cancelled because skeletons are written by the LLM; (b) the agent, guided by the skeleto skill, writes them before the use case code, and check (or 261201204107) shows transitions without a test. Recommended: (b), consistent with the earlier cancellation and with the modeler writing all other skeletons; mechanical help stays on the checking side.
  → saya setuju (b) (agent menulis kerangka tes dari transitions sebelum kode use case, dipandu skill skeleto; mesin menjaga di sisi pemeriksaan lewat halaman rencana; tidak ada perintah pembangkit) (owner, 2026-12-04)
- Q2 [answered] What does a skeleton test look like before the code exists, so the run stays green? Recommended: one node:test 'test.todo' per transition, named '<from> -> <to>', with the assertTransition call written inside, so it reports as todo (not failed) until the agent fills observe and act. Alternative: a failing test, so the gap is loud.
  → setuju (satu test.todo per transisi, bernama '<UseCase>: <State> <from> -> <to>'; tidak dihitung gagal; kuning di viewer tes langsung; diganti tes assertTransition saat use case dibangun) (owner, 2026-12-04)

## Assumptions
- A1 [unseen] A birth (from null) is written '(none)' in the todo name, and a transition entry with several from values is one todo with the values joined by '|', as assertTransition already formats them in its messages (packages/explorer/src/transition.ts).
  Why: Keeps one spelling of transitions across helper, live viewer and skeleton
  If wrong: Rename the todos
- A2 [unseen] Rule number UC-23, checklist checker is Reviewer (not Mesin)
  Why: No machine check of todo names exists yet; plan page only shows them
  If wrong: Renumber or switch the row to Mesin once a check exists

## Decisions
- Lane standard: provisional; its content waits for the owner's decision on who writes test skeletons
- Waits for 261204091903 (skeletons go in the mirrored test folder) and for the owner's decision on who writes them; stays in backlog until answered
- Lane standard: rule text, skill and a docs example test file run by test/readme.test.ts; both blockers done, owner answered who writes
- 2026-12-04 moved to todo: Owner asked to keep going (wave 2, 2026-12-04); all questions answered
- 2026-12-04 the owner changed what this ticket asks for: Pemilik: '5. setuju tanpa kalimat pembangkit' (kalimat UC-23 disetujui, tetapi kalimat 'Tidak ada perintah pembangkit' dan sebutan serupa di skill dibuang).

## Manual checks
- M1 [ok] (item 1) 1. Open docs/konsep/use-case.md and read rule UC-23 and its example.
  2. Read the matching row in REVIEW_CHECKLIST.md and the new bullet in skills/skeleto/SKILL.md. You should see the skeleton written before the use case code, in test/usecase/<area>/<use case snake>.test.ts, one test.todo per transition named '<UseCase>: <State> <from> -> <to>', replaced by an assertTransition test when built; approve or edit the wording.
  Checked by owner, 2026-12-04

## Handoff
Added rule UC-23 (docs/konsep/use-case.md): before a use case's code, the agent writes one test.todo per transition in test/usecase/<area>/<snake>.test.ts, named '<UseCase>: <State> <from> -> <to>', replaced by assertTransition tests when built. Listed in docs/README.md, REVIEW_CHECKLIST.md (Wajib, reviewer), the skeleto skill (no generator command) and TEMUAN.md section 30. test/readme.test.ts now expects the new example test file and 2 todos. Birth is written (none), several from values joined by |. Do not add a generator command.

## Review
- 2026-12-04 standard, round 1, at d466cfc: sent back.
  1: (owner) not blocking; M1 gives cold-start steps ending in what to see and approve.
  2: FAIL. Placement, docs/README.md, REVIEW_CHECKLIST.md fine; the file is type-checked and run (tsx --test --test-name-pattern=docs test/readme.test.ts in a copy: ok 9, pass 14 fail 0). But the example's second todo 'RequestLoan: BookAvailability Available|Reserved -> Reserved' (docs/konsep/use-case.md:268) is wrong: (a) BookAvailability has no member Reserved, only Available and OnLoan (entity.md:231, packages/explorer/example/entity/book.ts:41); (b) BookAvailability is derivedFrom LoanStage, and UC-18 forbids a use case writing transitions on a derived state, so no marker can hold this entry.
  2 (cont.): (c) the file takes the mirrored path of the real packages/explorer/example/usecase/loan/request_loan.ts and claims to be written from its marker, but that marker (line 16) has one transition, LoanStage null -> Requested. Fix: every todo must match a real transition entry of the use case whose mirrored path it takes; keep the RequestLoan birth alone, and show the '|' form with a use case that has it, e.g. ReturnBook LoanStage Borrowed|Overdue -> Returned (return_book.ts:14) in test/usecase/loan/return_book.test.ts; update the file list and 'todo 2' in test/readme.test.ts.
  3: SKILL.md bullet says write the skeleton before the use case code and that there is no generator command (read in diff).
  4: TEMUAN.md section 30 records Q1, Q2, A1 with date and ticket (read in diff).
  5: board records typecheck/test/build passed on 555419991a; docs tests rerun in a copy pass.
  note: SKILL.md, checklist, README and TEMUAN spell names, (none) and | consistently with packages/explorer/src/transition.ts:71-72; no other instance found.
- 2026-12-04 standard, round 2, at 83f9176: passed.
  1: (owner) not blocking; M1 has cold-start steps ending in what to see and approve.
  2: round-1 finding fixed: each todo matches its real marker (request_loan.ts:16 birth; return_book.ts:14 Borrowed|Overdue -> Returned), no derived state. Rerun in a copy: tsx --test --test-name-pattern=docs test/readme.test.ts -> ok 9, pass 14, fail 0.
  3: carried; SKILL.md untouched since d466cfc (by reading).
  4: carried; TEMUAN.md untouched since d466cfc (by reading).
  5: board records typecheck/test/build passed on 72585bccd5; docs tests rerun in a copy pass.
- 2026-12-04 standard, round 2, at 634af58: passed.
  1: (owner) checked by owner 2026-12-04 (M1 ok).
  2: UC-23 and its two example files are unchanged in content since round 2 apart from the dropped sentence; rerun in a copy: tsx --test --test-name-pattern=docs test/readme.test.ts -> ok 9, pass 14, fail 0.
  3: SKILL.md bullet says write the skeleton before the use case code ('Kamu yang menulisnya'); the 'no generator command' half is superseded by the owner's 2026-12-04 decision 'setuju tanpa kalimat pembangkit' (Decisions).
  4: TEMUAN.md section 31 (renumbered after merging main) records Q1, Q2, A1 (by reading).
  5: board records typecheck/test/build passed on 6f8288b851; docs tests rerun in a copy pass.
  6: grep -rni 'pembangkit|test-skeleton|generator command' over skills, agents, docs, REVIEW_CHECKLIST.md finds nothing; only KOM-12 'generator' (generated code, unrelated).
  note: TEMUAN section 31 still says 'Tidak ada perintah pembangkit' as part of the Q1 record and does not record the owner's approval of the wording; fine for a decision log.
