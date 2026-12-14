---
type: task
priority: medium
lane: light
labels: []
blocked_by: [261204091901, 261204091902, 261204091903, 261204091904, 261204091905, 261204091906, 261204091907, 261204091908, 261204092301, 261204092302, 261204092303, 261204125801, 261204104801, 261204142401]
related: []
touches: [.claude-plugin/plugin.json, .claude-plugin/marketplace.json, package.json, package-lock.json, TEMUAN.md]
created: 2026-12-04 09:23
---

## Background

Every ticket of the 2026-12-04 decisions (261204091901 to 261204091908 and their splits) asked for the plugin version to be raised. `test/plugin.test.ts` keeps `.claude-plugin/plugin.json`, `.claude-plugin/marketplace.json` and `package.json` equal, so tickets running side by side would each raise it and collide in the merge queue. This ticket raises it once, after the batch has landed.

## Request

The plugin version is raised once, after the batch of 2026-12-04 decisions has landed, in every file that carries it.

## Done when

- [x] The version in `.claude-plugin/plugin.json`, `.claude-plugin/marketplace.json`, `package.json` and `package-lock.json` is raised from 0.2.0 to 0.3.0, the same in all four.
- [x] TEMUAN.md notes the new version under the sections the batch added.
- [x] Typecheck, tests, and build pass.

## Out of scope

Any change of rules or code.

<!-- k2:record — written by k2 only; do not edit by hand -->

## Questions
- Q1 [answered] Every one of the eight tickets says 'versi plugin dinaikkan'. Run side by side, each would raise the version in plugin.json, marketplace.json, package.json and package-lock.json (test/plugin.test.ts keeps them equal) and collide in the merge queue. Options: (a) drop that phrase from every ticket's Done when and raise the version once in this release ticket after the batch lands (0.2.0 -> 0.3.0); (b) keep a bump in every ticket, each worker taking the next patch number at merge time. Recommended: (a), one bump, no collisions, and the version means 'this batch of decisions'. Answering (a) removes the phrase from the Done when lines of 261204091901 to 261204091908.
  → Saya ingin menaikkan versi plugin itu dilakukan diakhir setelah semuanya dikerjakan. (owner, 2026-12-04)

## Decisions
- Lane light: version numbers in four files, nothing else
- Waits for every ticket of the batch: raises the plugin version once so side-by-side tickets do not collide on it

## Handoff
Plugin version raised 0.2.0 to 0.3.0 in plugin.json, marketplace.json, package.json, package-lock.json (root entries). TEMUAN.md sections 24-34 each got one line noting 0.3.0. No code or rules changed. The four versions must stay equal (test/plugin.test.ts).
