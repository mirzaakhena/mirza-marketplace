---
type: bug
priority: high
lane: standard
labels: []
blocked_by: []
related: []
touches: []
created: 2026-12-08 05:03
---

## Background
On the application at /Users/mirza/Workspace/nukitu (built on Skeleto), building the explorer pages fails after about 1.5 minutes with "FATAL ERROR: Ineffective mark-compacts near heap limit Allocation failed - JavaScript heap out of memory" (exit 134), also with an 8 GB heap (NODE_OPTIONS=--max-old-space-size=8192). Node 22.20.0, the packaged explorer installed from vendor/skeleto-explorer-0.0.0.tgz. `skeleto-explorer check src` on the same code passes with 0 errors and 0 warnings. The last build that succeeded was at Nukitu commit a294beb (2026-12-07 21:18); twelve tickets have landed there since (bank account with OTP, a four-step partner profile with admin review, registration OTP, change and forgotten password, fewer customer reads). The cause is not known.

Agents are working in that repository and its worktrees: read it only, change nothing there, and write every build output to a folder outside it.

## How to reproduce
1. In /Users/mirza/Workspace/nukitu (current master), run `skeleto-explorer build src <a folder outside the repository>`.
2. After about 1.5 minutes the process dies with the heap out of memory error and no pages are written.

## Request
Find what uses the memory and fix it, so the explorer builds for an application of this size and keeps building as it grows. Pages may show less of something only where showing all of it is what blows up, and then the page must say that it is cut.

## Done when
- [x] `build` of the Nukitu source (read only, output outside its repository) finishes with the default Node heap and writes every page; the time and peak memory before and after are recorded.
- [x] The cause is written down in the handoff, in plain words.
- [x] A test in the explorer fails without the fix and passes with it, using a small made-up application that has the shape that blew up.
- [x] For the library example the built pages are the same as before, or each difference is explained; where something is now cut, the page says so.
- [x] The repository's tests, typecheck and build pass.

<!-- k2:record — written by k2 only; do not edit by hand -->

## Handoff
Cause: the entity page orders the boxes of each diagram layer to reduce wire crossings. To decide whether it could try every order (up to 400), it first built every order of each layer just to count them. A layer of n entities has n! orders; Nukitu now has a layer of 13 entities that refer to the same layer below (6.2 billion lists), so memory ran out. Fix in packages/explorer/src/view/entity.ts: the count is a factorial product, so layers that are too big go straight to the existing neighbour-swap heuristic. Output for small layers is unchanged (library example byte-identical). Keep orderOf from ever listing permutations before checking the count.

## Review
- 2026-12-08 standard, round 1, at c7843a6: passed.
  1: Nukitu master 6fe60cb, default heap, output outside it: old entity.ts exit 134 in the entities step (81 s, 3.9 GB); fixed built CLI exit 0 in 2.7 s, 329 MB, 12 pages, 43 entity cards.
  2: The handoff names the cause in plain words and it matches the code and the reproduction.
  3: The 13-entity test passes with the fix (1/1) and fails with main's entity.ts with heap out of memory in the entities step.
  4: Library example built with old and new entity.ts: 12 pages each, diff -r identical; nothing is cut. The count equals the old one for every layer, so small layouts cannot change.
  5: Taken from the board's recorded pass on this content; not rerun.
  note: factorial in entity.ts is a named arrow const (CLAUDE.md section 7 asks for function) and copies component-order.ts:23; the explorer already writes such one-line helpers this way, so not blocking.
  note: other growth: type reading is exponential (follow-up F1). Box ordering and wiring are polynomial: 40, 80, 160 entities referring to two hubs build in 0.6, 2.6, 12 s.

## Follow-ups
- F1 [ticketed] Explorer still grows exponentially with Request/Response types: shapeOf in packages/explorer/src/contract.ts expands every type alias in full wherever it is named, with no memo (only a cycle on the current path stops it). With a 1024 MB heap, a chain T0 = { a: T1; b: T1 }, T1 = { a: T2; b: T2 }, ... as one Request builds in 6.5s at 18 levels and runs out of memory at 21; 11 object types each referring to all the others also run out. It happens while the application is read, so it hits build, check and the transition test helpers. No real application has hit it yet. Fix: expand each alias once, with a made-up application of this shape as the test.
  → 261208053701
