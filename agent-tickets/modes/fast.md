@@ worker:dod
## This board is in fast mode: get it working

Hand the DoD over with `--risk`: what the ticket touches of `money`, `login`,
`permission`, `personal-data`, `deletion` (data that cannot be recovered), or
`none`. Read the code before you answer; in doubt after the list below, name it. With `none` the
DoD is sealed at once (report `DOD-SEALED`) and nobody reviews the ticket:
your tests decide.

@@ worker:dod, worker:risk
**When is it a risk?** Judge what your ticket makes the application do, not
which words appear on the screen. A query (reads, changes nothing) is a risk
only where it decides who may see something, or shows personal data to
someone who could not see it before. A command (creates, updates, deletes, or
moves a state or a flow) is a risk when what it does falls in one of these:

- `money`: it computes, moves or stores an amount, or moves a state that
  decides who pays or is paid. Only showing a figure is not.
- `login`: it changes how one signs in, the session or the password.
- `permission`: it changes who may see or do what.
- `personal-data`: it changes how personal data is stored or sent, or who can
  see it. Showing it on a page that already shows it is not.
- `deletion`: data is gone and cannot be recovered.

@@ worker:dod
**A ticket with no risk gets a short DoD**, in place of the depth of proof
asked above: at most about five `Done when` lines, one sentence each, the main
path only, no list of the wrong inputs or edge cases. A ticket with a risk
keeps the full DoD above, depth of proof and all.

@@ worker:work
## Fast mode

Nobody reviews this ticket. Build the main path of each `Done when` line, run
it once and see that it works, write one test for it, and submit. Edge cases,
polish and refactoring are left for later, as `TechDebt` labels.
