---
type: task
priority: high
lane: standard
labels: []
blocked_by: []
related: []
touches: []
created: 2026-12-08 21:03
---

## Background
On 2026-12-08 the owner started redefining Skeleto from scratch and judging it item by item. Nobody knows which capabilities and rules are really used. The owner chose "A", the full audit: read the Skeleto repo, its ticket board, the agent transcripts on this machine (~/.claude/projects) and the Nukitu applications (~/Workspace/nukitu*, read only). This permission to read Nukitu replaces the earlier "do not involve nukitu".

The 13 capabilities under audit:

1. Automatic wiring, results kept in a container other tools can read
2. Structure guard at startup
3. Wrappers (transaction, audit)
4. Rule documents and review checklist, glossary included
5. Recording gaps, assumptions, recommendations and decisions in the code
6. Front stage: interview, area classification, prototype, proposal of entities and use cases
7. Code checker (skeleto-explorer check)
8. Viewer pages
9. Test aids: proof of state transitions, affected tests
10. Live test view
11. HTTP connection (skeleto-express)
12. Installer and skills
13. Standard shape of use cases and gateways (ActionHandler, Context)

## Request
A report the owner can read that says, for each of the 13 capabilities, whether real work shows it being used, ignored, broken or confusing to agents, and what it costs to carry (words an agent must read, code and tests to maintain). Numbered rules are counted one by one: which were ever cited, caught a mistake or were broken, and which show no trace at all. The audit only reads: no rule, code or other repository changes.

The report is in Bahasa Indonesia, in plain words (a rule code is always followed by what it says), at AUDIT_PEMAKAIAN.md in the repo root, with its counting script under audit/. It ends with a list of decisions for the owner, each with the situation, a real example, the options and what follows from each, and a recommendation. Transcripts are private: the report holds counts and short paraphrases, never secrets, credentials or personal data.

## Done when
- [x] AUDIT_PEMAKAIAN.md covers all 13 capabilities, each with evidence of use and cost, or says plainly that no evidence was found and what that does not prove.
- [x] Every number is labelled (what was counted, where, over which period) and running the script again reproduces it.
- [x] Mentions of a rule that come only from an agent loading the rule text are not counted as use; how they were told apart, and its limits, are stated.
- [x] Capabilities or parts found in the repo that the list of 13 misses are named.
- [x] The report ends with the owner's decision list, written in plain words.
- [x] Nothing outside AUDIT_PEMAKAIAN.md and audit/ changes, and no other repository or transcript is modified.
- [x] The repository's tests, typecheck and build pass.

<!-- k2:record — written by k2 only; do not edit by hand -->

## Assumptions
- A1 [unseen] The report names the Nukitu application folders and paraphrases a few owner messages, inside the Skeleto repository
  Why: The ticket asks for evidence from those applications; an earlier ticket removed references to other projects, so check before publishing the repository
  If wrong: Replace the folder names with the labels A1 to A4 in AUDIT_PEMAKAIAN.md and audit/
- A2 [unseen] Counting is frozen at 2026-12-08 14:00 UTC and at fixed commits; rules count as use only from 2026-11-23 on
  Why: Without a freeze a second run gives other numbers, and numbered rules did not exist before the third application
  If wrong: Change CUTOFF, SINCE and the commits at the top of audit/count.py and run it again

## Handoff
Added AUDIT_PEMAKAIAN.md (Indonesian usage audit of the 13 capabilities, rule-by-rule table, nine owner decisions) and audit/ (count.py, its output hasil.txt, review_findings.tsv with a hand judgement for every rule named in ticket reviews, follow-ups and review reports). No code, rule or other repository changed. The script is pinned to fixed commits and a transcript cutoff and only runs on this machine. The rule table and numbers in the report copy the script output: change them together.

## Review
- 2026-12-08 standard, round 1, at 12923b3: sent back.
  3: app files are counted unfiltered (count.py rule_table, in_code: no bulk or title filter). A3 arsip/backend/TINJAUAN-SKELETO-2026-11-28.md names 56 rules (limit 15) and is counted. Without it and title lines: GW-1, GW-2, GW-14, KOM-1, KOM-9, UC-1, UC-15, WRP-5 are 'tanpa jejak', UC-2 and UC-9 'di kode saja': 91/9/18 becomes 81/11/26 (before the next finding). Wrong in AUDIT line 10, line 54 (claims bulk lists are excluded), appendix, decision 1 (line 320, '18 aturan'), hasil.txt.
  1: that same file is an independent rule review with real 'Menyimpang' findings: UC-2 (tests), UC-3, UC-5, UC-8, UC-10, UC-13/14, ENT-2, ENT-3, GW-15, KOM-8, KOM-11, UC-16, DEV-4, DEV-10 (git show f559fd3:<that path> in nukitu-2612031930), fixed by tickets 261128203901 and 261130003102. Only ticket '## Review' sections were read, so UC-5, UC-8, ENT-2, ENT-3, UC-13, KOM-11 etc. are reported as never catching. Judge those rows by hand, fix 'menangkap' (14), section 4 and the appendix; check other reviews under A3 arsip/ too.
  1: false cause, AUDIT line 119: a ticket is said to be returned because of KOM-19 (no new warnings). That return (A4 261205055302 round 2) is dated 2026-12-05 and names KOM-13; KOM-19 exists only since 2026-12-06.
  2: output reproduces identically, but labels are wrong: (a) 228/219 is labelled 'touched src/usecase, entity or gateway' but the regex also takes src/app; as labelled A3 is 225 (lines 9, 84, hasil.txt). (b) skill skeleto '50 in A3', labelled 23 Nov-1 Dec, is 49: one call is earlier (skills/commands/startup ignore SINCE; lines 26, 145; total 91 is 90). (c) lines 123, 372: areas(3), index, queue come from Skeleto-repo sessions, not app sessions, unsaid.
  2: numbers the script does not print: 'modeler 312 baris' (line 159; script prints 370), '3 tiket' slow or out of memory (lines 22, 125), versions 0.3.0/0.4.0 (line 145), reporter never in npm test 'throughout history' (line 137; script checks one commit; git log -S does confirm it).
  4: met; seven parts outside the 13 are named (by reading).
  5: met (by reading): nine decisions with all parts. While fixing, the Request wants every rule code followed by what it says: lines 154, 155, 323 give bare codes or ranges.
  6: met; branch diff lists only AUDIT_PEMAKAIAN.md and audit/; script only reads other repos and transcripts (by reading).
  7: met; the board's run of typecheck, test and build passed on 5a851f78c1.
- 2026-12-08 standard, round 2, at 035879d: passed.
  1: all 13 covered. Round 1 findings fixed: the A3 review report is now judged by hand (15 rules broken; 31 rules caught in total), KOM-19 cause corrected. Spot-checked the 'langgar' ticket rows of review_findings.tsv against their source lines; they hold.
  2: script re-run on a copy gives output identical to hasil.txt; all 134 table rows match it with 0 differences; round 1 label errors fixed (225, 49/90, session of origin) and the quoted facts are now printed.
  3: app files now get the same bulk and heading filters (26 untraced, 11 code only, as recomputed in round 1); method and limits stated.
  4: met, seven parts named (carried, by reading).
  5: met, nine decisions with all parts; the bare rule codes now say what they mean (by reading).
  6: branch diff lists only AUDIT_PEMAKAIAN.md and audit/; script only reads other repos and transcripts (by reading).
  7: board's run of typecheck, test and build passed on ae100d5aed.
