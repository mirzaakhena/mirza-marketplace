---
type: task
priority: medium
lane: standard
labels: []
blocked_by: []
related: []
touches: []
created: 2026-12-06 20:10
---

## Background
`Skeleto.start(directory)` keeps one instance per directory (CLAUDE.md 4.8, and the README). In an application's tests this means every call that starts the application for the same folder gets the same container: the same store, the same scheduler and the same development clock. Tests that start the application therefore influence each other even when each test prepares its own data. The Nukitu application met this: it works around it with a helper that starts a fresh container for each test (starting from a new symlink of the source folder each time, about 200 ms per application) and put one rule in its own CLAUDE.md. Nukitu also suspects, without proof, that this caused three random failures it could not repeat (a 404 twice, one test hanging for 300 seconds).

## Request
Document the behaviour where an application author will read it: the rule about tests that share no state (KOM-15) must say that starting the application twice for one folder gives the same container, so a test that starts the application has to start a fresh one, and show how (the pattern Nukitu uses, written generally). The README says it too, in English, next to the line about one instance per directory. Do not add any API (a reset or a start without the cache is deferred to a separate ticket). Do not turn "run tests one at a time" into a rule: Nukitu measured that forcing one test file at a time made a full run take about 6m50 instead of about 1m50, and the owner cancelled it.

## Done when
- [x] KOM-15 states that starting the application twice for the same folder in one process gives the same container, which is shared state, and says what a test does about it, with a short example that does not name Nukitu, money or HTTP.
- [x] The README says the same in English, next to the statement that there is one instance per directory, and says the startup failure notes still apply.
- [x] No rule asks for tests to run one at a time or for a test concurrency of one.
- [x] No source code or public API changes; the repository's tests, typecheck and build pass, and the checklist and the skill's copy agree with the documents.

<!-- k2:record — written by k2 only; do not edit by hand -->

## Assumptions
- A1 [unseen] The documented helper uses a symlink in a temporary folder (not a copy of src)
  Why: Skeleto keys instances by path.resolve, which does not follow links, so a new link path is a new instance; tried in a scratch app
  If wrong: Replace the helper in KOM-15 and the README bullet

## Decisions
- The example is prose with inline code, not a fenced block: docs/ fenced blocks must be excerpts or whole files run by test/readme.test.ts, and a new test file would change its fixed list of example tests

## Handoff
KOM-15 (docs/teknis/komponen.md) gained a paragraph and example: Skeleto.start caches one instance per resolved folder per process, so tests in one file that start the app share a container; each such test starts a fresh one via a helper (mkdtemp + symlink to src + Skeleto.start on the link). Module-level state stays shared since Node caches modules by real path. README has the same as a bullet after the one-instance line, pointing to the failed-start notes. Checklist KOM-15 row and SKILL.md summary mention it. No source/API change; no rule for serial tests (owner cancelled that). A later reset API ticket should update these texts.

## Review
- 2026-12-06 standard, round 1, at 60c5691: passed.
  1: KOM-15 states same container per folder, shared state, fresh start via temp symlink, loan example; no Nukitu/money/HTTP in added lines. Ran helper in a scratch app: same folder gave same instance and config; each symlink start gave new ones
  2: README bullet follows the one-instance line, English, says failed-start notes still apply
  3: grep for one at a time, satu per satu, concurrency, serial: only sentences saying it is not needed
  4: diff touches only README, checklist, komponen.md, SKILL.md; no src or API change; checklist and skill agree; test/typecheck/build taken from the board run, not rerun
  note: module-level variables staying shared was read, not run
