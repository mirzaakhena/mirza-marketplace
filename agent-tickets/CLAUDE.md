# agent-tickets

A Claude Code plugin where software is built by agents working tickets, each
ticket in its own git worktree.

- **Spec:** `docs/komponen.md`. It is the measure of every change: rules have
  stable ids (AGT-, TKT-, MIL-, LIFE-, DOD-, REV-, TEST-, LBL-, REC-, OWN-,
  SET-, OPEN-). Its prose is Indonesian, its terms English.
- **Decisions:** `/Users/mirza/Workspace/development-process/proses-development.md`
  (the owner's decision log; §107 starts this repo).
- **Predecessor:** `/Users/mirza/Workspace/kerjaan2` is material only (read,
  never change). Adopt what is good, leave what is bad (`docs/adoption.md`,
  "Yang buruk dari kerjaan2"); where a good kerjaan2 feature conflicts with the
  spec, adjust the spec with the owner.
- **Study case:** `/Users/mirza/Workspace/nukitu` (read only).
- **Trial project:** `/Users/mirza/Workspace/agent-tickets-experimental-project`.

## Standing rules

- For every problem met in agent-tickets, first find out whether kerjaan2 had
  the same problem and how it handled it (code, git log, the nukitu audit)
  before changing anything (§108). `docs/adoption.md` tracks which kerjaan2 and
  skeleto features are adopted, changed, replaced, dropped or not built yet;
  update it when a row changes.
- Open items of the spec are decided while building, as `Assumption` code
  labels at the place they take effect (spec chapter Code labels), and
  reported to the owner.
- Documentation sits next to the code: labels, help texts, agent texts. Add as
  few documentation files as possible.
- Agent texts and briefs are written in English; ticket content uses the
  project language setting.
- While working, run only the tests that concern the change
  (`node --test --test-name-pattern='<pattern>' tests/agt.suite.mjs`); run the
  full suite (`npm test`, parallel, about 1.5 minutes) once before committing.
- Nothing is claimed as working that was not run. After a larger change an
  independent reviewer checks it against the spec, and its report goes to the
  owner as it is before anything is fixed.
- Talk to the owner in Indonesian, warm and expressive; address them as
  "kamu". One question per message, from a real example, options and their
  consequences before the recommendation, a reminder line while questions wait.
