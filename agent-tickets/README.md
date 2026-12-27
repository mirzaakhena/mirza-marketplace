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

## How much is checked (`mode` in `settings.json`)

- `safe` (default): a reviewer agrees every ticket's Definition of Done and
  judges its result.
- `balanced`: the worker says what the ticket risks (money, login, permission,
  personal data, deletion). With no risk, the reviewer only looks at the
  result; with one, the ticket goes as in `safe`.
- `fast`: as many main paths working as possible, soon. Every ticket gets the
  same two `Done when` lines and is ready at once; no reviewer, no question of
  risk, `sensitive_paths` has no effect. Workers do not ask: they choose and
  leave an `Assumption` label. Work goes in waves (a milestone each; 5 tickets
  first, then up to 10). Tickets about the same part form a group of at most
  three, which one worker takes one after the other; groups run side by side.
  When a wave is in main, the analyst looks for
  functions that mean the same (one ticket merges them), the full tests run
  once, and one agent tries the main flows from the screen. You get a short
  report; the next wave does not wait for you. `fast_done_when` (a list) and
  `fast_out_of_scope` replace the built-in lines, which are Indonesian or
  English after `language`; `fast_worker_context_max` (90,000 tokens) is the
  size over which a worker gets no further ticket of its group.

You may change it any time. A ticket keeps the mode its contract was sealed
under.

## Run the foreman in tmux (`agt foreman`)

The foreman's context grows as it works. Over `foreman_context_soft` (150,000
tokens by default) it hands its work to a fresh session by itself, with no
second session for you to prepare. That only happens in a session you start
on purpose with `agt foreman`; a Claude session you start any other way is
never reset behind your back, and its foreman just gives you the handoff
message.

Needs tmux (3.2 or later) and `claude` on PATH. Run it from a plain terminal
(not from inside Claude Code), in your project's git repo:

```
agt foreman [--session <name>] [-- <claude flags>]
```

`agt` is on PATH only inside a Claude session, so in a plain terminal give
the full path of the plugin's `bin/agt` (or make an alias for it), for
example `/path/to/mirza-marketplace/agent-tickets/bin/agt foreman`.

What it does:

- Opens a tmux session named after the repo folder in the repo root, so each
  project has its own foreman, runs
  `claude` in it with `AGT_HANDOFF=1`, and attaches you. Everything after
  `--` goes to `claude` as flags, for example `-- --model sonnet`. Do not
  put a prompt there.
- A character other than letters, digits, `-` and `_` becomes `-`; when
  another folder already uses the name, a number is added (`app-2`).
- If the session already exists it starts no second claude: it attaches
  you (inside tmux it prints the `tmux switch-client` command instead).
- A new project: `git init -b main`, then `agt foreman`. With no board yet
  it prints a `NOBOARD` line, and the foreman sets the board up with you
  (`agt init`). Outside a git repository it refuses and never runs `git
  init` for you.

When the foreman's context passes the soft limit, `agt next` tells it to
hand off. It waits for every agent at work to finish, then runs `agt
handoff` with a message (what is done, what is in flight, what is next; no
agent ids) and ends its turn. A job started in tmux then:

1. saves the old session's transcript to `transcripts/` (through the `mir`
   plugin's `transcript.py`, when it is installed; add `transcripts/` to
   `.gitignore` if you do not want it committed),
2. waits until the pane is idle and types `/clear` into it,
3. waits for the fresh session to start, then types one fixed line that
   makes it read the handoff (`agt handoff read`) and continue. It
   dispatches new agents from the board; agents of the old session are not
   reused.

The whole switch takes a few seconds. Limits and recovery:

- `agt handoff` refuses without `AGT_HANDOFF=1`, outside tmux, with an agent
  still at work, with a handoff already pending, and after 3 handoffs in an
  hour (`--force` overrides only that one).
- The job log is `.agent-tickets/handoff/job.log`. If a job fails it types
  nothing (or, after `/clear`, leaves a blank session) and sends a macOS
  notification; `agt handoff read` picks the handoff up in that session,
  and `agt handoff discard` throws it away so a new one can be made.
- Keep `foreman_context_soft` at 80,000 or more: a fresh session already
  measures about 40k to 56k tokens, and a lower limit makes it hand off
  again and again until the 3-per-hour limit stops it.
- It works only in tmux. A session in another terminal manager (for example
  herdr) is not reset; its foreman hands the message to you instead.

## Watch the board

```
agt view [--root <folder>] [--port 4380] [--depth 1-3] [--lan]
```

starts a read-only web viewer on http://127.0.0.1:4380/: every board under
the folder (by default the folder your repo sits in), each as a kanban that
updates live, with a drawer per ticket (contract, record, timeline), what
an agent at work is doing now, which tickets have tests running, and tabs
Tickets, Control, Agents and Tests. It only reads; Ctrl-C stops it.
The Dependencies tab draws which ticket in Todo,
In progress or Review waits for which (`blocked_by`); it zooms with its − and +
buttons, Fit width, or Ctrl/⌘ with the wheel.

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
  brings you questions one at a time. The skill holds only what is the same in
  every mode; the rest it reads with `agt brief --role foreman`, for the mode
  of the board.
- **Analyst** (`agent-tickets:analyst`): takes notes of decisions and writes
  every ticket (Title, Background, How to reproduce for bugs, Request),
  checking duplicates and contradictions, setting order, milestone and the
  light mark.
- **Worker** (`agent-tickets:worker`): in the DoD stage writes Done when and
  Out of scope; in the work stage builds the ticket in its own worktree,
  leaves code labels (`Assumption`, `Gap`, `TechDebt`, `Decision`) and
  hands it over with `agt submit`, which runs the tests.
- **Reviewer** (`agent-tickets:reviewer`): one per ticket (none in `fast`).
  Agrees the DoD against the Request, then proves each Done when line by
  running things, and passes or rejects citing the DoD only.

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
