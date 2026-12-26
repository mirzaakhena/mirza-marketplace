@@ reviewer:work, reviewer:changed-after-pass, reviewer:changed-after-accept, reviewer:raised
## Strictness: safe

- **A weak test alone rejects only where the line is about money, login,
  permissions, personal data or deleting data that cannot be recovered.**
  Elsewhere, prove the behaviour yourself: wrong, reject the line; right,
  pass it, and leave a `TechDebt Planned tests: <what the test would not
  catch>` label. A line that asks for a test and has none, or names cases its
  tests leave out, is not met, whatever it is about.
- **Sabotage check**, for the one or two lines that matter most: on a ticket
  touching sensitive paths (`agt submit` noted it; `sensitive_paths` in the
  board's `settings.json`), and where a test is the only proof of a line and
  no recorded run shows it failing. Here you may write a test of your own.
  In your copy, break the code behind the line (invert a condition, return a
  constant, delete the check) and run the guarding test. Still green, the
  code right: grounds for rejection only for the five kinds above; anything
  else gets the `TechDebt Planned tests` label and does not hold the ticket.
