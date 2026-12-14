---
type: feature
priority: low
lane: standard
labels: []
blocked_by: []
related: []
touches: []
created: 2026-12-06 20:10
---

## Background
`Skeleto.start(directory)` keeps one instance per directory, so every test that starts an application for the same folder shares one container (store, scheduler, clock). The Nukitu application works around it with a helper that starts from a fresh symlink of the source each time (about 200 ms per application). Nukitu also suspects this behind three random failures, not proven. The owner decided (2026-12-06) to document the behaviour first (another ticket) and to wait on an official reset or fresh start until the cause is proven and, ideally, another project meets the same trouble.

## Request
Decide later whether Skeleto should offer an official way to start a fresh container or to reset one (for example a reset for a directory, or a start option that skips the cache). It adds to the public API, which the owner must decide, and the core is already above its line target. A reset could not close the connections of configs already made.

## Done when
- [ ] To be written once the owner decides to go ahead.
