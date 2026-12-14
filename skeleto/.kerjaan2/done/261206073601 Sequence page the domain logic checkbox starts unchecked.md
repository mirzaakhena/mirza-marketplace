---
type: task
priority: medium
lane: light
labels: []
blocked_by: []
related: []
touches: []
created: 2026-12-06 07:36
---

## Background
The Sequence page of the explorer has two checkboxes above the diagram: "one column per gateway function", unchecked by default, and "domain logic" (followed by the count "a of b use cases"), checked by default.

## Request
The "domain logic" checkbox starts unchecked.

## Done when
- [x] Opening the Sequence page shows the "domain logic" checkbox unchecked, and the diagram without the domain logic calls.
- [x] Checking it shows the domain logic calls; unchecking hides them again.
- [x] The "one column per gateway function" checkbox still starts unchecked and works as before.

<!-- k2:record — written by k2 only; do not edit by hand -->

## Handoff
The Sequence page's domain logic checkbox now starts unchecked (packages/explorer/src/view/sequence.ts). The page script applies the box to the drawing on opening as well as on click, so the diagram always matches it, including a state restored by the browser. The About text now says domain calls are hidden until the box is checked. Must keep: a use case without domain calls has only one drawing and stays visible either way; the column-per-gateway-function box is unchanged; applying the box must happen before the pan-zoom script measures the diagram.
