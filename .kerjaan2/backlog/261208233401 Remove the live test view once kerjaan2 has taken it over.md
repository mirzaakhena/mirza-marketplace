---
type: task
priority: low
lane: standard
labels: []
blocked_by: []
related: [261208233601]
touches: [packages/explorer/src, packages/explorer/test, packages/explorer/package.json, skills/skeleto]
created: 2026-12-08 23:34
---

## Background
The owner, 2026-12-08, on the live test view: "A. Tapi tunggu kerjaan2 mengambilnya." (A = remove it from Skeleto). The audit found no trace of it in any application.

Broker note: waits for kerjaan2 ticket 261208151201 (another board, so it cannot be set in blocked_by); do not start before that one is done.

## Request
Once kerjaan2 ticket 261208151201 is done, remove the live test view from Skeleto: the reporter, its page, the business-event watcher, and the line the installer writes into an application's `npm test`.

## Done when
- [ ] `skeleto-explorer/reporter` no longer exists: `src/reporter.ts`, `src/view/live.ts`, `src/business.ts`, their tests and the package export are gone.
- [ ] `skills/skeleto/scripts/install.sh` sets an application's `npm test` without the reporter, and the skill and explorer README no longer mention it.
- [ ] `assertTransition`, its result files, `build` and `affected` work as before.
- [ ] `npm run typecheck && npm test && npm run build` passes.

## Out of scope
- Changing the Nukitu application.

<!-- k2:record — written by k2 only; do not edit by hand -->

## Assumptions
- A1 [unseen] The installer then sets npm test to the plain test command without any reporter flags; applications already installed are left as they are.
  Why: No application used the view.
  If wrong: Restore the line from git.

## Decisions
- Lane standard. Stays in backlog until kerjaan2 261208151201 is done (still in that board's backlog on 2026-12-08).
