@@ worker:dod
## This board is in fast mode: get it working

Hand the DoD over with `--risk`: what the ticket touches of `money`, `login`,
`permission`, `personal-data`, `deletion` (data that cannot be recovered), or
`none`. Read the code before you answer; in doubt, name it. With `none` the
DoD is sealed at once (report `DOD-SEALED`) and nobody reviews the ticket:
your tests decide. Keep the DoD to a few lines on the main path.

@@ worker:work
## Fast mode

Nobody reviews this ticket. Build the main path of each `Done when` line, run
it once and see that it works, write one test for it, and submit. Edge cases,
polish and refactoring are left for later, as `TechDebt` labels.
