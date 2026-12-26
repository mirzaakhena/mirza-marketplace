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

One quick pass. This narrows the grounds for rejection above. Reject only
when:

- the main thing a `Done when` line asks for does not work, or is not there;
- money, login, permissions, personal data or deleting data that cannot be
  recovered is wrong;
- something that worked before is broken.

Everything else passes with a note: an edge case, a rare error path, a
missing or weak test, a proof that is thin, something built beyond `Out of
scope`, a project rule of `CLAUDE.md` not followed. Write it as one
`TechDebt Planned <layer>: <what is wrong, and when it shows>` label, so the
owner sees it at the milestone gate. No sabotage check.
