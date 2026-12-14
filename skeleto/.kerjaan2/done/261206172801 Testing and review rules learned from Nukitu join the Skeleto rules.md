---
type: task
priority: medium
lane: standard
labels: []
blocked_by: []
related: []
touches: []
created: 2026-12-06 17:28
---

## Background
The workers and reviewers of the application Nukitu, built on Skeleto, recorded lessons that apply to any application built on Skeleto. The owner asked for the general ones to become rules in the one rule set of Skeleto (the practice documents under docs/ and their list in REVIEW_CHECKLIST.md, with the copy the skill carries), so the rules are applied to Nukitu afterwards and the work there continues. The lessons come from the Nukitu foreman (written in Indonesian, summarised here):

1. Tests share no state: a test file that shares one store or backend makes tests depend on order ("put it last"). Each test prepares its own state and passes when run alone; integration tests are split per area.
2. Tests do not depend on the wall clock: the time is fixed or set by the test; a test that passes at noon and fails at night is a defect.
3. An invariant is tested at other times, not at one fixed time (for example after moving the clock past a deadline, and on a freshly started backend); one source of truth for a computed figure. (Written for money in Nukitu.)
4. A guard test calls what it guards itself; a test that only reads the rest of the tests is empty when run alone and cannot fail.
5. Every new branch has a test proven able to fail (by breaking the code), also a branch on the client or screen side; a use case test and a reading of the code are not enough for a screen branch.
6. Every nested field coming over HTTP is validated (null, text, negative, infinite number) as a coded validation error naming the field, not a 500 or a null or negative value. (Specific to the HTTP edge.)
7. A use case per actor refuses an actor id it does not know (coded not_found) instead of answering for any id. (Specific.)
8. A Decision in the code holds only the owner's words; a choice that is still an open question is written as a Recommendation or Assumption, never as "decided by the owner".
9. An assumption that narrows a Done when is not an owner decision; a comparison test must not make the two sides equal (reordering, dropping a column) until the difference disappears.
10. A new warning from the explorer's check, caused by a change, means the check is not clean (for example a union member without a title, a title over the limit).
11. A display rule (number format) is applied through one formatter and looked up in every formatter the screens use, not only in the function with the same name. (Specific.)
12. An assert.ok without a message that fails can make `tsx --test` spin at 100% CPU with no output: always give a message.
13. Save CPU: while working run only the affected tests (skeleto-explorer affected), the whole suite once at the final gate.

## Request
Turn the lessons into rules of the Skeleto rule set. The owner's condition: the rules must hold for any application built on Skeleto, not only Nukitu. A lesson that is too specific (some of 3, 6, 7, 11 may be) is not written as a rule: raise it to the foreman with `k2 ask`, who discusses it with the owner first. The foreman's recommendation: write 1, 2, 4, 5, 8, 9 and 10 as numbered rules in the fitting practice document (check which of them an existing rule already covers, and widen that rule instead of duplicating it); write 12 and 13 as working notes in the skeleto skill, not as rules of the application; leave 3, 6, 7 and 11 to Nukitu, and ask about any that you think is general after all.

Added by the owner while the ticket was in flight: one more general rule, to the effect of: "When a rule is specific to one project only (for example about formatting, validation of nested input and the like), that rule MUST be written in the CLAUDE.md of that project." It gives lessons 3, 6, 7 and 11 their home: they go in the CLAUDE.md of the application, not in the Skeleto rule set. Word it as a numbered rule, in the document that fits it.

## Done when
- [x] Each of the lessons 1, 2, 4, 5, 8, 9 and 10 is in the rule set exactly once, as a numbered rule with its level (mandatory or optional) and who checks it, in the practice document that fits it, and listed in REVIEW_CHECKLIST.md; a lesson an existing rule already covers widens that rule and gets no second number.
- [x] No rule written for this ticket names Nukitu, money or HTTP; each reads right for an application of any kind, and gives a short reason and an example.
- [x] Lessons 12 and 13 are written as working notes in the skeleto skill.
- [x] The rule that a rule specific to one project must be written in that project's CLAUDE.md is in the rule set as a numbered rule (mandatory), listed in REVIEW_CHECKLIST.md, and its reason names lessons of the kind 3, 6, 7 and 11 as examples without naming Nukitu.
- [x] Lessons 3, 6, 7 and 11 are not made rules; each is listed in the ticket's handoff with the reason, or raised as a question.
- [x] The copy of the checklist and documents that the skill carries is in step with the originals, and the repository's own tests, typecheck and build pass.
- [x] The handoff lists, per lesson, the rule number it became or why it did not become one, so the foreman can report it to the Nukitu session.

## Out of scope
Applying the rules to Nukitu; the lessons about the kerjaan2 plugin itself.

<!-- k2:record — written by k2 only; do not edit by hand -->

## Assumptions
- A1 [unseen] Lesson 2 widens UC-14 (use-case.md) to every test of the application instead of a new number, since UC-14 already said tests fix every unpredictable value
  Why: Done when asks to widen a rule that already covers a lesson instead of adding a second number
  If wrong: Move the wider wording into a new KOM rule and restore UC-14 to use case tests only
- A2 [unseen] Lesson 9 is split: its first half (an assumption narrowing what was asked is not a decision) joins lesson 8 in widened UTG-6; its second half (comparison tests) is the new KOM-18
  Why: The two halves are about different things: decision markers in code and how tests compare
  If wrong: Merge KOM-18 into another rule or move the first half into UTG-7
- A3 [unseen] Lesson 5 is a new rule KOM-17 and DEV-14 only points to it, rather than widening DEV-14
  Why: DEV-14 defines when Core is done; lesson 5 applies to every new branch in any area and to the caller side
  If wrong: Fold KOM-17 into DEV-14 and drop the number
- A4 [unseen] KOM-19 lets a new check warning stay when the code is right as it is, with a written reason in place and a report to the owner
  Why: Some warnings flag only a possible mistake; the skill already sent warnings to the owner
  If wrong: Remove the exception sentence from KOM-19, its checklist row and the skill line
- A5 [unseen] The owner's rule on project-specific rules is DEV-24 in docs/proses/pengembangan.md, checked by the reviewer
  Why: It is about where an application keeps its rules while it is built, a process matter visible in the repo
  If wrong: Move it to utang-teknis.md or komponen.md under a new number and update the checklist and the numbering test

## Decisions
- 2026-12-06 the owner changed what this ticket asks for: Owner: add a general rule that a rule specific to one project must be written in that project's CLAUDE.md (formatting, validation of nested input and the like)

## Handoff
Lessons turned into Skeleto rules (Indonesian, docs/ + REVIEW_CHECKLIST.md; skill copies are symlinks). Per lesson: 1 -> KOM-15 (tests own their state, pass alone); 2 -> UC-14 widened to every test, no wall clock; 4 -> KOM-16 (guard test runs what it guards); 5 -> KOM-17 (each new branch has a test proven to fail, caller side included; DEV-14 points to it); 8 -> UTG-6 widened (Decision holds only the owner's answer); 9 -> first half in UTG-6 (narrowing assumption stays Assumption), second half KOM-18 (comparison tests not normalised); 10 -> KOM-19 (no new check warnings); 12, 13 -> skill 'Catatan kerja'. New owner rule DEV-24: project-specific rules go in the app's CLAUDE.md. 3, 6, 7, 11 are not rules: they depend on one app's numbers, input shape, actors or screens, so under DEV-24 they belong in that app's CLAUDE.md (DEV-24 uses them as examples, unnamed). Must not break: checklist rows equal headings word for word; numbering test lists DEV-24.

## Review
- 2026-12-06 standard, round 1, at ab8cbfc: passed.
  1: diff read: KOM-15/16/17/18/19 new, UC-14 and UTG-6 widened, all Wajib with checker and checklist rows; readme+skill tests pass 47/47; cross-referenced rules exist
  2: grep Nukitu/money/uang/HTTP in new text: none; generic library examples, reasons present
  3: SKILL.md Catatan kerja holds assert.ok message and affected-tests-only
  4: DEV-24 Wajib/Reviewer in pengembangan.md and checklist; reason names 3,6,7,11 kinds unnamed
  5: 3,6,7,11 not rules; handoff gives reasons (DEV-24)
  6: skill docs and checklist are symlinks; skill.test passes; full gate not re-run (recorded passed)
  7: handoff maps lessons 1-13
  note: wording quality judged by reading only; no stale old UC-14 title remains
