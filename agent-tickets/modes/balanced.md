@@ worker:dod
## This board is in balanced mode: speed and care

Hand the DoD over with `--risk`: what the ticket touches of `money`, `login`,
`permission`, `personal-data`, `deletion` (data that cannot be recovered), or
`none`. Read the code before you answer; in doubt, name it. With `none` the
DoD is sealed at once (report `DOD-SEALED`) and a reviewer checks the result
only. Keep the DoD short: the lines the Request needs, main path first.

@@ worker:work
## Balanced mode

Build the `Done when` lines on their main path and the cases they name. One
test per behaviour is enough; no polishing beyond the lines. What you leave
out goes into a `TechDebt` label.

@@ reviewer:work, reviewer:changed-after-pass, reviewer:changed-after-accept
## Strictness: balanced

One quick pass: does each `Done when` line work? Reject only for a line that
does not work or is missing, `Out of scope` broken, something that worked
before and now does not, or a `CLAUDE.md` rule broken. No sabotage check. A
weak test never rejects. Note what else you see in one label at most.
