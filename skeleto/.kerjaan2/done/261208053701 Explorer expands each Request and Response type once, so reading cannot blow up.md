---
type: bug
priority: medium
lane: standard
labels: []
blocked_by: []
related: []
touches: []
created: 2026-12-08 05:37
---

## Background
When the explorer reads an application it writes out the shape of every Request and Response type in full, each time a type is named, with no memory of types already written out (only a cycle on the current path stops it). The size therefore grows exponentially with nesting. With a 1 GB heap, a chain of types where each holds the next one twice, used as one Request, builds in 6.5 s at 18 levels and runs out of memory at 21; 11 object types that each refer to all the others run out too. It happens while the application is read, so it hits building the pages, the check command and the transition test helpers. No real application has hit it yet; the reviewer of the earlier memory fix found it.

## How to reproduce
1. Make a small application whose one Request type is T0, with T0 = { a: T1; b: T1 }, T1 = { a: T2; b: T2 }, and so on for 21 levels.
2. Run the explorer's build (or check) on it with a 1 GB heap.
3. The process dies out of memory.

## Request
Reading an application must not grow exponentially with how its types refer to each other: each type is written out once and referred to afterwards. What the explorer reports and shows for ordinary applications must not change; where a type is shown by name instead of in full, a reader can still find its fields.

## Done when
- [x] The two shapes above (a 25-level chain, and 15 types referring to each other) are read, checked and built with the default heap in a few seconds.
- [x] A test with such a made-up application fails without the fix and passes with it, in a process with a small heap.
- [x] For the library example and for the Nukitu source (/Users/mirza/Workspace/nukitu, read only, output outside it) the built pages and the check result are the same as before, or every difference is explained.
- [x] The checks that compare Request and Response shapes still catch what they caught before, proven by the existing tests.
- [x] The repository's tests, typecheck and build pass.

<!-- k2:record — written by k2 only; do not edit by hand -->

## Decisions
- A type is written out once per contract (Request or Response), not once per application, so each contract stays self-contained in read --json; a later use is {kind: name, declared: written}. The check judges a type only where it is written out, so a violation inside a type used twice is reported once, under the path of its first use.

## Handoff
The explorer contract reader (packages/explorer/src/contract.ts) now writes each plain type out in full only at its first use within one Request or Response; later uses are a name with declared 'written' (src/type.ts). Before, every use was expanded again, so nesting grew exponentially and ran out of memory. check/contract.ts skips 'written' like 'recursive', so a violation inside a reused type is reported once, at its first path. Must not break: pages and check output for ordinary apps are unchanged (verified on the example and Nukitu); a test in check_contract.test.ts runs read/check/build on a 25-level chain and a 15-type mesh in a 128 MB heap.

## Review
- 2026-12-08 standard, round 1, at 7ba2b86: passed.
  1: generated the 25-level chain and 15-type mesh (also a mesh used several times in Request and Response); read --json, check and build each took about 0.4 s at the default heap
  2: check_contract.test.ts 10/10 with the fix; with src/contract.ts reverted in a copy the heap test dies of heap out of memory at 128 MB (and the once-only test fails)
  3: before/after on the library example and Nukitu src: pages, check output and text read identical; example JSON identical; Nukitu JSON differs only where a second alias is now a 'written' name with the first alias earlier in the same contract (17 uses in 14 contracts, the claim's 18 in 15 is a miscount)
  4: existing contract tests unchanged and passing; also 600 random type graphs, old vs new check: identical set of (Request/Response, line, violation) per app, and every 'written' name has an earlier alias in its contract
  5: k2 recorded typecheck, tests and build passing on the reviewed content; not rerun
  note: a violation in a reused type is now one finding under its first path (before: one per path), per the recorded decision; apps with no such violation see no change
  note: app.contracts is consumed only by check/contract.ts (transition helpers call readApp but never read it; pages and text read do not use it); packages/explorer/README.md does not mention the new 'written' marker for read --json users, only the type.ts comment does
