# agent-tickets

A Claude Code plugin where software is built by agents working tickets, each
ticket in its own git worktree, bounded by a Definition of Done agreed before
any code is written. The spec is [`docs/komponen.md`](docs/komponen.md).
Ticket lifecycle diagram: [`docs/alur-tiket.html`](docs/alur-tiket.html).

## Install

```
/plugin marketplace add <path or GitHub owner/repo of mirza-marketplace>
/plugin install agent-tickets@mirza-marketplace
```

Needs Node.js 20 or later and git. While the plugin is enabled, `agt` is on
PATH (`agt help` lists every command).

## Start a board

In a git repo with at least one commit, ask Claude to set up agent-tickets,
or run:

```
agt init --language "<project language>" --fast "<fast test command>" --full "<full test command>"
```

This creates `.agent-tickets/`: one folder per status (backlog, todo,
in_progress, review, done), the ticket logs, `lessons.md` and
`settings.json` (context limits in tokens, models per role, sensitive paths, test commands,
parallel work), and commits it on the main branch. After that each land
commits the board with its merge, and Claude runs `agt commit-board` once per
batch for the rest. Then talk to Claude about what you want built.

## Watch the board

```
agt view [--root <folder>] [--port 4380] [--depth 1-3] [--lan]
```

starts a read-only web viewer on http://127.0.0.1:4380/: every board under
the folder (by default the folder your repo sits in), each as a kanban that
updates live, with a drawer per ticket (contract, record, timeline), what
an agent at work is doing now, which tickets have tests running, and tabs
Tickets, Control, Agents and Tests. It only reads; Ctrl-C stops it.
`agt view --demo` shows two made-up boards with every ticket state, and a
Demo settings panel to set each ticket's state yourself.

You rarely need to start it yourself: when a Claude session starts on a repo
whose board has work in flight, the plugin starts one in the background on
port 4380 (or reuses the one already there) and Claude gives you its address.

`--lan` makes it reachable from other devices on your network (it prints the
addresses). There is no password: anyone on that network can read every
ticket, agent command and test output.

## The four agents

- **Foreman** (your Claude session, skill `agent-tickets`): the only one who
  talks to you. It passes your words to the analyst, drives the board with
  `agt next`, dispatches and resumes the other agents, triggers land, and
  brings you questions one at a time.
- **Analyst** (`agent-tickets:analyst`): takes notes of decisions and writes
  every ticket (Title, Background, How to reproduce for bugs, Request),
  checking duplicates and contradictions, setting order, milestone and the
  light mark.
- **Worker** (`agent-tickets:worker`): in the DoD stage writes Done when and
  Out of scope; in the work stage builds the ticket in its own worktree,
  leaves code labels (`Assumption`, `Gap`, `TechDebt`, `Decision`) and
  hands it over with `agt submit`, which runs the tests.
- **Reviewer** (`agent-tickets:reviewer`): one per ticket. Agrees the DoD
  against the Request, then proves each Done when line by running things,
  and passes or rejects citing the DoD only.

Four hooks hold it together: a PreToolUse guard (`agt guard`) that tells
`agt` which agent is calling and refuses what is not that agent's to do
(only for agent-tickets' own agents in a repo with a board; it approves
nothing: a subagent's `agt` call is rewritten to carry its role, and every
call goes through your usual permission prompts and rules), and refuses
those agents shell commands that never end (`tail -f`, sleep loops) in any
repo; a PostToolUse hook (`agt agent --hook`) that records every agent
dispatched or resumed; a SessionStart hook (`agt session-start`) that tells
a new or summarized session what the board has in flight; and a
SubagentStop hook (`agt subagent-stop`) that keeps a worker from ending
before it hands over.
