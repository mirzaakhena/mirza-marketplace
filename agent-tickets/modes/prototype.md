@@ worker:dod, worker:risk
## The backend of this project is still a mock

Nobody pays, signs in or stores real data here yet. This narrows the list
above: money, a password or a person's data that exists only as sample data
in the mock is **not** a risk, and neither is a command that changes it.

Name a risk only when the ticket:

- changes who may see or receive what (`permission`, `personal-data`),
  whatever file that is in: a contract, a rule, a guard, the mock's own
  filter, or a screen that is handed the contract of another role;
- adds or changes a business rule that decides about `money`, `login`,
  `permission`, `personal-data` or `deletion`. A rule about anything else (a
  place limit, a title length, an order) is not a risk.

Adding a screen, sample data or mock behaviour that shows each role only what
it could see before: `--risk none`.

A ticket that builds the real backend is no prototype: for its backend code
the list above holds as it stands.

@@ worker:dod

**Business rules get their own `Done when` line**, also in a short DoD: "every
refusal of <command>, at its boundary". It is one line, not a list of cases.
A risk deepens only the lines about rules and about who may see what; the
lines about the mock and the screens stay on the main path.

@@ worker:work
## A prototype: prove what stays

Test the business rules well: every refusal and boundary, as plain function
calls. For a mock command, one test of the main path, and per role one test
that another person's record is refused; for a screen, the main path and one
refusal. Do not test or build for what only a real backend has:
two tabs or two people at once, storage versions, retries. Those are not
debts; write no label. Real backend code is no prototype: build and test it in
full.

@@ reviewer:dod, reviewer:dod-amended
## A prototype: how deep the DoD goes

The backend is a mock that is thrown away. Ask for depth only in the lines
about the contract, the business rules and who may see what. A line about the
mock or a screen that names its main path is deep enough; do not return a DoD
for edge cases there.

@@ reviewer:work, reviewer:raised, reviewer:changed-after-pass, reviewer:changed-after-accept
## A prototype: judge what stays

The mock is thrown away. A weakness that lives only in the mock, or a test
missing for the mock or a screen, is neither a rejection nor a `TechDebt`; a
sabotage check never aims at the mock. This holds under any strictness above.
Real backend code is no prototype: judge it by the strictness above alone.

Read closely what stays: the contract, the business rules, and who may see
what. Two more grounds for rejection hold here, beside those of your role:

- `visibility`: this change lets someone see or do what they may not, also when
  only the mock lets them, or no test shows that another person's record is
  refused where the change touches that;
- `rule-in-mock`: this change adds a business rule to a mock, or changes one
  there, where the project keeps rules in files of their own. An area the
  project's own guard still lists as not split is left out.
