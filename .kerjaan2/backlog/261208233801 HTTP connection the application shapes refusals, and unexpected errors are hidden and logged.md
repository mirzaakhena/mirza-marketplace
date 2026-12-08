---
type: bug
priority: high
lane: strict
labels: []
blocked_by: []
related: []
touches: []
created: 2026-12-08 23:38
---

## Background
The owner, 2026-12-08, on the HTTP connection (skeleto-express): "A" = fix the package. Today it answers a refusal with a sentence only, so Nukitu, which needs a code, wrote its own version. For an unexpected error it sends the original error message to the caller, which can leak internals; Nukitu's own version hides it and logs it.

## How to reproduce

## Request

## Done when
