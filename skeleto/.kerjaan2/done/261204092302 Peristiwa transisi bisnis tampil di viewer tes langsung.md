---
type: feature
priority: low
lane: standard
labels: []
blocked_by: [261204091907, 261204104801]
related: [261204091907, 261204091905, 261201204107]
touches: [packages/explorer/src/transition.ts, packages/explorer/src/result.ts, packages/explorer/src, packages/explorer/test]
created: 2026-12-04 09:23
---

## Background

Split from 261204091907 (owner decision 2026-12-04). 261204091907 delivers the node:test reporter and the live viewer (running, passed, failed, duration). This ticket adds business-meaning events from the Skeleto test helpers `assertTransition` and `assertCombination` (explorer/src/transition.ts), e.g. "Contract: Searching -> Accepted proven", without changing test code. The helpers already write `.skeleto/transitions/<useCase>.json` next to the application directory (explorer/src/result.ts); 261204091905 and 261201204107 read the same files.

## Request

While tests run, the live viewer shows each transition and combination the helpers prove or fail, in business words, as it happens.

## Done when

- [x] Each passing `assertTransition` case appears in the live viewer as "<entity or state>: <from> -> <to> proven" (and a failing one as not proven, with its message) while the run is still going.
- [x] Each `assertCombination` case appears the same way, with its outcome (allowed or refused).
- [x] No test file of the example application changes to get these events.
- [x] Tested on the example application.
- [ ] (owner) The owner runs the example tests and says the proven transitions read clearly live.

## Out of scope

Keeping a history of runs; the static viewer's coverage pages (261204091905, 261201204107).

<!-- k2:record — written by k2 only; do not edit by hand -->

## Questions
- Q1 [answered] How do business events reach the live viewer, given node:test runs each test file in a child process while the reporter runs in the parent? Options: (a) the live server watches .skeleto/transitions/*.json, which assertTransition and assertCombination already write after every case, and turns each new or changed case into an event; no change to the helpers' API or to test code; (b) the helpers emit node:test diagnostics, which needs the test context passed in and so changes test code. Recommended: (a).
  → setuju (opsi a: viewer tes langsung membaca berkas hasil di .skeleto/transitions/ yang sudah ditulis assertTransition dan assertCombination, menampilkan kalimat bisnis seperti 'PayFine: FineStatus Unpaid -> Paid terbukti'; kode tes tidak berubah) (owner, 2026-12-04)

## Decisions
- Lane standard: live viewer reads helper results as they are written
- Waits for 261204091907: adds business events to the live viewer that ticket builds
- 2026-12-04 moved to todo: Owner answered all questions; wave 2 (2026-12-04)
- Added optional 'at' to recorded cases because rewriting an identical case leaves the file unchanged, so diffing could not detect re-proven cases

## Manual checks
- M1 [waiting] (item 5) 1. In packages/explorer run npm run build.
  2. Run tsx --test --test-reporter=spec --test-reporter-destination=stdout --test-reporter=./dist/packages/explorer/src/reporter.js --test-reporter-destination=stdout test/example_transition.test.ts and open the Live tests address.
  3. See the Business events panel list sentences like 'PayFine: FineStatus Unpaid -> Paid proven' as tests finish (the run is short; add a slow test to keep the page open).

## Handoff
Live viewer now shows business events. New src/business.ts polls .skeleto/transitions (cwd, or SKELETO_LIVE_RESULTS) every 100 ms; reporter.ts publishes each case as an SSE event with a business flag, live.ts has a Business events panel. To tell this run's cases from old files, assertTransition/assertCombination now stamp each case with optional 'at' (ms); cases without 'at' are ignored. Must not break: result file format stays backward compatible; test files unchanged.

## Review
- 2026-12-04 standard, round 1, at 7e08d1d: passed.
  1: Copy, built reporter, ran example_transition tests + a held 6 s test + a review-only failing assertTransition; headless Chromium read #events while a test still ran: 'PayFine: FineStatus Unpaid -> Paid proven' and '... Unpaid -> Waived not proven' with the helper message.
  2: Same live page showed all four example combinations with outcome, e.g. 'PayFine: FineStatus Paid, the member pays the fine again: refused, now Paid proven' and an 'allowed' one.
  3: git diff --stat touches only explorer src, README and packages/explorer/test/reporter.test.ts; test/example_transition.test.ts and example/ unchanged.
  4: Live run above was on the example app; a rerun with old .skeleto results on disk showed the same 11 events once each (no stale or duplicate announcements).
  5: (owner) M1 is followable; step 2 uses bare 'tsx' (needs npx or installed tsx) and a fresh clone needs npm install at repo root first.
  note: fixture test writes the result file by hand, not via the helpers; the helper path was proven by the live run. Business events reuse publish() via an 'as unknown as LiveItem' cast and share item ids; harmless since the page checks 'business' first.
