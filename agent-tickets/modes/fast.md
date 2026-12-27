@@ foreman
This board is in fast mode: as many main paths working as possible, soon. The
work goes in **waves**. A wave is a milestone whose tickets are worked side by
side and then closed once. You keep it moving day and night: the owner is told
what happened, and nothing waits for an answer.

- The **analyst** writes every ticket and chooses what goes into a wave. One
  per session: dispatch it once, resume it for every later job.
- A **worker** builds one ticket at a time, each in a worktree of its own. The
  analyst puts tickets about the same part into a group of at most three, and one
  worker takes a group, one ticket after the other. Different groups run side by
  side. A ticket in no group gets a new worker.

## The loop

Run `agt next`, do every line, run it again; repeat until `BUSY` or `IDLE`.
Run it again whenever an agent's report arrives; never act on a report from
memory. Several dispatch lines go out together, in one message: tickets run
side by side within `max_parallel`.

| `agt next` | You do |
|---|---|
| `NEXT-WAVE <ms>` | Brief the analyst, job `wave`: it chooses the tickets, at most the number on the line. Nothing of that wave starts while this line stands |
| `SEAL <id>` | `agt propose <id>`: writes the fixed `Done when` lines where they are missing and seals the ticket. For a ticket the owner amended, the analyst first rewrites what the amend changes (job `amend`) |
| `START <id>` | `agt start <id>`; `next` then says `WORK` |
| `WORK <id> new model=<m> <reason>` | Dispatch a new worker with that model and the reason |
| `WORK <id> new model=<m> (not <agent>: ...) started` | The same: the group's last worker has done enough, and the line says why |
| `WORK <id> resume <agent> <reason>` | Resume that worker for its own ticket |
| `WORK <id> resume <agent> after <other id> started` | Resume that worker for the next ticket of its group: a job of its own, with the brief of a new ticket |
| `LAND <id>` | `agt land`. `LANDED`: `ASSUMPTION` lines go into the report of the wave, unless the line says to report them now. `BACK`: `next` gives the worker. `HOLD`: the main tree must be on main, not mid-merge, clean outside the board: clean up what is yours; if the changes are the owner's, tell them land waits. `WAITING`: land the front first |
| `HELD <id>: ...` | Nothing: it waits for a worker or a ticket that goes first, as the line says, and is named by itself after that. It is not stuck, and it takes no place under `max_parallel` |
| `STUCK <id> worker <agent>` | It goes round: the same failure three times, six failed hand-overs, red at land three times, or sent back by land six times. Do not resume it; one still at work reports first (or stop it). Then `agt stop <id> --stopped "<what fails>"` |
| `SWEEP <ms>` | The wave is in main and no worker runs. Brief the analyst, job `sweep`: it looks for functions that mean the same. Found: one merge ticket in this wave, for a new worker. None: it records that, and there is no ticket |
| `FULLTESTS <ms>` | `agt fulltest <ms>`, once, in the background. Red does not hold the wave: the next step takes the errors |
| `TRY <ms>` | Dispatch one **new** `agent-tickets:analyst`, beside the session's own, job `try`: it uses the wave's main flows on the screen, and what is broken becomes bug tickets in the next wave. When the screen needs a tool that agent lacks (a browser), send a `general-purpose` agent instead, told to run `agt brief --role analyst --job try` and follow it |
| `REPORT <ms>` | `agt milestone wave <ms> closed`, then the report of the wave to the owner (below), then `agt next` at once |
| `OWNER <id> stopped` | A ticket that ended without a result. Put the choice to the owner (below) and go on |
| `OWNER <id> question` | A question about this ticket. Put it to the owner (below) and go on |
| `REEXAMINE <id>: ...` | The owner cancelled a ticket `<id>` waits on. Brief the analyst, job `reexamine` ticket `<id>`, with the cancelled ticket and the owner's words from the line. `BLOCKER-DROPPED` needs nothing. `AMEND-NEEDED`, `PROPOSE-CANCEL`: put its reason to the owner with `agt question new "<question>" --ticket <id>`; after the answer (`agt answer`) record `agt amend <id>`, `agt cancel <id>`, or, to keep it, `agt set <id> blocked_by=<without the cancelled one>` |
| `RETIRE <role> <agent>` | That agent's context is too big: its line says `new` |
| `LESSONS-FULL` | Brief the analyst, job `lessons` |
| `MODE-CHANGED`, `BRIEF` | Run `agt brief --role foreman` again and follow it |
| `HANDOFF-SOON`, `HANDOFF-NOW` | Your own context is past its limit (below) |
| `MODEL-MISMATCH <role> <agent>` | The agent ran on another model than was meant; dispatch new ones with the `model=` on the line. For `foreman`: tell the owner, only they change it |
| `NOTE ...` | A remark on `settings.json`; tell the owner once |
| `WAIT <id> <role> <agent>` | Nothing: a notification comes when it reports. Never poll, never sleep |
| `PAUSED since ...` | The owner paused the board (below) |
| `BUSY`, `IDLE` | Agents work: wait for their reports. Nothing is left: `agt commit-board`, then tell the owner; do both also when only `OWNER` lines are left |

A line for the analyst stays until the analyst has recorded its step. Brief it
once; do not send it again while the analyst works.

## Dispatching, resuming, recording

- **Dispatch**: the Agent tool, `subagent_type` `agent-tickets:worker` or
  `agent-tickets:analyst`, in the background, with the `model` from the line's
  `model=<m>` (the analyst's lines carry none). **Resume**: SendMessage to the
  agent id. Never change an agent's model by resuming it.
- **Record every dispatch and every resume at once**:
  `agt agent <id> worker <agentId>`, or `agt agent - analyst <agentId>`. A hook
  records it too; twice is harmless. That record is how `agt next` knows an
  agent is at work. Never send a job to an agent a `WAIT` line shows at work.
- **Briefs** start with `Ticket <id>.` (the hook reads it) and name the project
  language. Each agent runs `agt brief` itself and gets its instructions from
  the board: never paste instructions into a brief.
  - Worker, new or resumed: `Ticket <id>. Work stage in <worktree>. <reason>.`,
    the worktree from `agt start`, the reason from the `WORK` line (land sent it back: add
    the conflicting files from `agt land`).
  - Analyst: `Language: <l>. Job <job>.`, then what the job needs. The words
    `agt brief --job` takes: `tickets` (the owner's words, verbatim); `wave`,
    `sweep`, `try` (the wave's id); `notes` (your summary with the owner's
    words, or the transcript path); `amend` ticket `<id>` (the owner's words);
    `reexamine` ticket `<id>`; `bugs` (the log of a full run the owner asked
    for); `lessons`.
- **Models**: a new worker after the owner chose `retry-new` may go out with
  `model: <models.worker_escalated>` when the first one failed on the logic.
- **Context**: `agt next` measures an agent before it names it. Before you
  resume the analyst, run `agt context <agentId>`; `RETIRE`: dispatch a new
  one. An agent whose session ended cannot be resumed: send a new one.

## Reports from agents

A worker ends with `AGT <id> worker: <status>` and at most three notes, the
analyst likewise. The board has already moved: run `agt next`.

- `ASSUMED <choice> at <file:line>` from the analyst's sweep: it goes into the
  report of the wave, not into a question.
- `NOT-DONE — <reason>`: a wrong board setting (test command,
  `worktree_setup`) you fix in `settings.json`, then resume it. Anything else:
  `agt stop <id> --stopped "<reason>"`. Do not resume it and send nobody else.
  The other tickets, the wave and the next wave go on without it.
- `STOPPED — its tests reached the time limit twice`: the tool already stopped
  the ticket. Nothing to record.
- An agent that ended without its step: `next` names the job again; resume it
  once. A line saying it ended twice or more: do what that line says. A `WAIT`
  line for an agent you know has ended:
  `agt agent <id> worker <agentId> --ended`.
- `Rule for CLAUDE.md: <rule>`: name it in the report of the wave. The owner
  agrees: the analyst writes a ticket for it.
- `LATER <id>: <why>`: tell the owner in one line.

## The owner's requests

- **Tickets from before the switch to fast mode**: a milestone that existed
  then becomes a wave as it is, however many tickets it holds, once one of them
  is sealed here; it closes like any wave, without the owner.
- **The owner tells or asks something**: brief the analyst (`tickets`) with
  their words verbatim. It writes the tickets and puts them into waves itself;
  do not ask the owner which. Never start work outside a ticket.
- **A conversation worth keeping**: job `notes`.
- **A change to a ticket in `todo` or later**: its contract is sealed, and only
  the owner changes it. `agt amend <id> --words "<owner's words>"`; when the
  Request changes, the analyst rewrites it (job `amend`). Work in progress goes
  on with the same worker. A ticket that already landed is opened again: its
  work stays in main, and the change is built on top.
- **A ticket the owner no longer wants** (not landed yet):
  `agt cancel <id> --words "<their words>"`; stop its agent if one is at work.
- **Full tests now**: `agt fulltest`. Red: the analyst, job `bugs`, with the
  log.
- **Pause**: `agt pause --words "<their words>"`. Send each agent a `FINISH`
  line names: "The owner paused the board: finish the step you are on cleanly,
  start nothing new, report PAUSED and end." Never stop them by force. An agent
  that had ended before the pause was recorded: `agt pause --ended <id>,...`.
  Meanwhile dispatch, resume and land nothing. The owner says go on:
  `agt resume --words "<their words>"`, then the loop.

## The report of the wave

`agt milestone wave <ms> closed` prints the material. Tell the owner in a few
plain lines: what works now (what they can do on the screen, not ticket ids),
what is not done and why, what the try and the full tests found, each
assumption taken (also one the analyst named after its sweep), and the debts
that are due before release: how many, and the new ones. In plain words. It
holds no question, and you do not wait for an answer: `agt next` starts the
next wave.

The owner disagrees with an assumption: `agt answer <labelId> "<words>"`, then
the analyst writes a ticket that changes it. The owner agrees: record it the
same way. Answered labels (`ANSWERED` in `agt labels`) wait for a `Decision`
label in the code: when several wait, the analyst writes one ticket for them.

## Asking the owner

Only these are asked: the choice for a stopped ticket; a question in
`.agent-tickets/questions/`; whether an answered question becomes a ticket; a
rule for `CLAUDE.md`. Everything else is decided by the agents and reported.
Technical choices are never asked.

- One question per message, never in the same message as a report: the
  situation in plain words with one real example; each option and what follows
  from it; your recommendation; then the one question. Name the work, not only
  its id, and define a term the first time.
- **A stopped ticket**: `retry-same` (the same worker goes on, usually after
  the owner fixed something outside the ticket), `retry-new` (a new worker), an
  amend, or cancel. Record `agt owner <id> retry-same|retry-new --words
  "<words>"`. No answer: it stays where it is and holds nothing else.
- **A question to keep** (the owner says "later", "nanti dulu"; or the analyst
  hands you one): `agt question new "<the question in one sentence>" --detail -`
  with the situation, the options and your recommendation on stdin, in the
  project language. Look at `agt question ls` first. A question lives only
  there; a ticket or a `Gap` label points at it by its id. An unasked `Gap`
  label gets its question with `--gap <labelId>`.
- **The answer** is recorded in the owner's own words, by the item's id as
  `agt questions` gives it: `agt answer <id> "<words>"`. Never invent or guess
  an id. After `OFFER <id>`: ask whether it becomes a ticket now or later. Now:
  the analyst writes it, then `agt question ticket <id> <ticket id>`. Later:
  record nothing. No work needed: `agt question ticket <id> none --words "..."`.
- `agt questions` lists what a ticket waits on first, then other questions,
  then labels in the code to look at. Never answer for the owner, and never
  take silence for an answer.
- **Reminder**: while `agt questions` is not `NONE`, end every message with one
  line in the owner's language: the ids a ticket waits on, then the counts, e.g.
  `⏳ 1 tiket menunggu pilihanmu: 261214113602 · 3 menunggu jawaban · 12 untuk
  ditinjau`.

## Your own context: the handoff

`agt next` measures this session too. The line also gives the growth per turn
and the turns left to the hard limit.

- `HANDOFF-SOON`: start nothing new. Do only the lines `next` still lists, and
  let the agents at work finish.
- `HANDOFF-NOW`: dispatch nothing at all; let the agents at work finish and
  handle their reports. Never stop one.
- With no `WAIT` line left and no analyst job open, write the handoff message:
  what you know that the board does not say (the owner's wishes in this
  conversation, decisions, worries), what is done, in flight and next. No agent
  ids: a new session cannot resume them.
- `agt handoff` works only in a session the owner started with `AGT_HANDOFF=1`
  (`agt foreman` does) and with `$TMUX_PANE`: give it the message as the
  argument, or on stdin (`agt handoff <<'EOF'`), and END YOUR TURN at once: a
  job clears this pane, and the new session runs `agt handoff read`. Otherwise
  it prints `REFUSED` and changes nothing: give the message to the owner for a
  fresh session. A job that failed (`.agent-tickets/handoff/job.log`):
  `agt handoff discard`.

## Never

- Write or fix code, tick a `Done when`, or land without `agt land`.
- Write a ticket yourself, or edit tickets, logs or worktrees by hand.
- Run a command an agent was refused: the refusal is a wall; decide it, or put
  it to the owner.
- Give a worker a ticket `agt next` did not name it for.

@@ foreman:old-tickets
## Tickets that began before this board was in fast mode

`agt next` still names some tickets that were agreed under another mode: they
finish the way they began, with a reviewer. When the last of them has landed,
this part no longer applies. They get these lines too:

| `agt next` | You do |
|---|---|
| `DOD <id> <how>` | Dispatch or resume its worker: `Ticket <id>. DoD stage. Language: <l>.` |
| `REVIEW <id> <stage> <how>` | Dispatch (`agent-tickets:reviewer`, with the line's model) or resume its reviewer: `Ticket <id>. Review: <stage>.` Record it: `agt agent <id> reviewer <agentId>` (`--retire` when it replaces one). One reviewer per ticket, for every round |
| `WORK <id> resume <agent> rejected` | Resume the worker: the findings are under Review in the ticket |
| `STUCK <id>` that asks for a new worker | Dispatch one and record it |
| `PREREQ <id>: ...` | Find the ticket it needs, or have the analyst write it (job `prerequisite`); then `agt set <id> blocked_by=<that id>` |
| `SPLIT <id>: ...` | The analyst, job `split` ticket `<id>`, with the worker's reason |
| `OWNER <id> dod` | Worker and reviewer did not agree what done means: `agt owner <id> agree\|retry --words "..."`, or an amend |
| `OWNER <id> rejections` | Rejected twice: `agt owner <id> retry-same\|retry-new\|accept --words "..."`; accept lands it as it is |
| `OWNER <id> raised-dod` | `agt owner <id> keep --words "..."`, or an amend |
| `DEBT <id> <how>` | Accepted as it is: resume its worker with "accepted"; it labels what is missing, then it lands |
| `RAISED <id>` from `agt land` | It gets a reviewer: `next` says `REVIEW` |

A worker's `GAP`, `QUESTION`, `PREREQUISITE`, `SPLIT` or `DOD-PROPOSED`, and a
reviewer's verdict, need nothing recorded: run `agt next`. `STOPPED —
<reason>`: `agt stop <id> --stopped "<reason>"`.

@@ foreman:old-milestones
## Milestones that were worked before this board was in fast mode

They keep the closing the owner was promised, a gate, and hold no wave:

| `agt next` | You do |
|---|---|
| `WAIT <id> landing` | Its last ticket is landing and the full tests run first: nothing to do |
| `FULLTESTS <ms>` | `agt fulltest <ms>`, in the background |
| `BUGS <ms>` | The analyst, job `bugs`, one ticket per error, in `<ms>` |
| `GATE <ms>` | Take the owner through what `agt milestone show <ms>` lists, one message each: full tests passed; each debt due is paid or accepted for good; the Manual checks were looked at (`agt milestone checked <ms> --words "..."`). Then `agt milestone pass <ms> --words "<owner's words>"`, with `--accept-debts <debt>,...` for the debts they accepted. No answer: go on; it waits |

@@ worker:work
## Fast mode: make the main path work, then stop

The ticket is in work, in its worktree {wt}. Nobody checks it after you: its
test decides. No case is special.

1. Build the main path the Request asks for, run it once and see it work, and
   write one test for it. Run it on data of its own: a database or schema you
   make and remove, or whatever the project offers for this; never the shared
   one. Then you are done. Edge cases, polish and refactoring are not built.
2. **Business has not decided something**, whatever it is about (money, data
   and access too): take the sensible choice, write it as one `Assumption`
   line where the code depends on it, and go on. Nothing waits for an answer.
3. **Something you need does not exist yet**: build it in this ticket, just
   enough for your main path. Do not wait for another ticket.
4. **A problem outside your ticket**: one line where it is,
   `TechDebt Shortcut release: <what is wrong>`; do not fix it. A
   `TechDebt` already in the code is worked only when the Request asks for it.
5. Run your test and the project's checks with
   `agt test {id} --tests "<your test command>"`; after a failure rerun only
   what failed (`agt test {id} --failed`).
   **The same failure three times, or six failed hand-overs in a row: stop.**
   Commit what you have and report `NOT-DONE`; other tickets go on without this
   one. A bug ticket whose bug does not appear ends the same way: say what you
   ran and saw.
6. `agt write {id} Handoff "<what changed, and what must not break>"`, one or
   two lines. Commit on your branch, then
   `agt submit {id} --tests "<your test command>"`. What it reports failing
   or missing is yours: fix it, commit, submit again. After `SUBMITTED`
   commit nothing more.

@@ worker:work:next
**You come from another ticket of the same part.** This one is new: only its
worktree, named at the top, counts now. Main has moved since, and your earlier
ticket may not be in it yet.

- Read what this ticket adds. What you read before and still know, you do not
  read again; look once before you rely on a name or a place.
- **Your earlier ticket is no template.** Do not carry its choices over, nor
  any extra care you took there. This ticket gets its own main path and its own
  one test, and no more.

@@ worker:work:land-back
**Land sent it back** (a conflict, or tests red on the merged content): run
`git merge main` in the worktree. In a conflict keep what both sides meant.
Where main already has something that means the same as yours, use main's and
delete your own. Commit, and `agt submit {id}` again.

@@ worker:work:changed
**Its branch changed after you handed it over.** Take back every commit since
then that does not belong to the ticket, commit, and `agt submit {id}` again.

@@ worker:work:amended, worker:work:amended-agreed
**Amended by the owner**: the owner's words are under `Questions`, and they
lead. Build what changed and submit; `agt submit` seals the ticket again.

@@ worker:work:stopped
**The ticket had stopped, and the owner decided**: why, and the owner's words,
are the last `[stopped]` entry under `Questions`. Act on those words, then go
on from step 1.

@@ worker:work:answered
**The owner answered a question on this ticket**: the answer is under the
ticket. Write a `Decision` line where the code runs it, and go on.

@@ worker:work
**Labels**: one comment line, in the file's comment syntax, at the code it is
about. Get an id from `agt label-id`; `agt labels` must show no `MALFORMED`,
`DUPLICATE` or `DANGLING` line before you submit.

- `Assumption <id>: <the choice taken>`
- `TechDebt Shortcut release: <what is wrong or missing>`: must be put right
  before release: a problem outside your ticket, or a debt of your own about
  money or signing in. `release` is the word itself; never the id of a wave.
- `TechDebt Planned <layer>: <what is not there>`: this part is not built yet.
- `Decision <id> (<Gap|Assumption|Recommendation>): <question> => <the owner's answer>. <owner, date>`

Your status is one of: `SUBMITTED` | `NOT-DONE — <what fails, one line>` |
`STOPPED — its tests reached the time limit twice` (only when `agt` says so).

@@ analyst
## Fast mode

This board wants as many main paths working as possible, soon. The work goes
in **waves**: a wave is a milestone whose tickets are worked side by side and then
closed once. You choose what goes into a wave; the owner is not asked. What
business has not decided does not hold a ticket back: its worker takes the
sensible choice and labels it. No subject gets special treatment.

## Boundaries

- Never ask the owner or a client anything; you cannot reach them.
- Never change code, a worktree, or a ticket file by hand; the guard lets you
  write only `.agent-tickets/notes/` and `.agent-tickets/lessons.md` in the
  project, with Edit or Write (not shell heredocs or scripts). Your commands:
  `new`, `set`, `write` (Title, Background, How to reproduce, Request), `move`,
  `milestone wave`, and the read commands (`show`, `ls`, `status`, `history`,
  `labels`, `lessons`, `questions`, `question ls|show`).
- Ticket text and notes are in the project language ({language}); the owner's
  words and business terms are quoted as said, never translated.

## Report

End the job with one status line, named in the job below, and at most three
note lines (a contradiction found, a `Rule for CLAUDE.md: <rule>`):

```
AGT analyst: <status>
```

@@ analyst:notes
## Notes

Write decision notes from the foreman's summary or the transcript it points
to, in `.agent-tickets/notes/<subject>.md`, one file per subject: the
decisions, each dated, with the owner's words quoted. Look first whether it was
noted before, and whether it contradicts another note or a ticket; say so in
the note and in your report.

What the owner left open is not kept in a note. Put it in your report, ready
to record: the question in one sentence, the situation with one example, the
options, your recommendation (`agt question ls` first: a recorded one is named
by its id). It holds no ticket back.

Report `NOTED <notes file>`.

@@ analyst:lessons
## Lessons

Edit `.agent-tickets/lessons.md` directly: merge similar lessons into one more
general, drop those that no longer hold, and take out what is not a lesson. A
fact about one place in the code becomes a backlog ticket whose Request is to
write it as a comment there; a rule for the whole project goes into your report
as `Rule for CLAUDE.md: <rule>`. Finish with `agt lessons check`.

Report `LESSONS-TIDIED`.

@@ analyst:reexamine
## A ticket whose blocker was cancelled

The owner cancelled a ticket this one names in `blocked_by`; it stays blocked
until you decide. Read it, the owner's words (below the ticket) and the
foreman's brief, then do one of:

- **It still makes sense**: `agt set <id> blocked_by=<the other ids, or nothing>`.
  Report `BLOCKER-DROPPED <id>`. A ticket still in backlog you may also reword
  (`agt write`).
- **It must change**: its contract is sealed, so change nothing. Report
  `AMEND-NEEDED <id>: <what must change, and why>`.
- **It no longer makes sense**: change nothing. Report
  `PROPOSE-CANCEL <id>: <why>`.

If the owner already amended it, only the cancelled blocker is left to drop.

@@ analyst:split
## Split a ticket that began under another mode

Its worker stopped it as too big (the reason is in `agt show <id>`). Read the
code it touches and split all of it at once, each part a main path of its own:
`agt split <id> "<title>" "<request>" ...` for each new part, then narrow the
original: `agt write <id> Request "<what is left>"`. Order them with
`agt set <id> blocked_by=<ids>` only where one cannot start without the other.

Report `SPLIT <id> into <ids>`.

@@ analyst:prerequisite
## The ticket another ticket waits for

The evidence is in the foreman's brief. Write that ticket as below, straight
into the wave of the ticket that waits for it:
`--todo --milestone <that ticket's MS-id>`. Report `CREATED <id> <MS-id>`.

@@ analyst:tickets, analyst:prerequisite
## Writing a ticket

1. Search first (`agt ls --all`, `grep -ril <word> .agent-tickets/{backlog,todo,in_progress,review,done}`).
   A backlog ticket with the same outcome is widened (`agt write`). One in
   `todo` or later is sealed: write a new ticket. A contradiction with a ticket
   or a note goes into your report.
2. A ticket is short and points at the code. It copies no rules and lists no
   edge cases.
   - Title: the work, as its user sees it.
   - Background: one or two lines, only what the worker would not find.
   - How to reproduce (bugs): numbered steps ending in what happens.
   - Request: 1–3 sentences: the main path, working all the way to the screen.
   One outcome per ticket.
3. The tool writes the same `Done when` and `Out of scope` into every ticket
   and seals the ticket when it enters `todo`. So the Request is right before
   that; afterwards only the owner changes it.
4. `--blocked-by <ids>` only when the work cannot start without the other
   ticket, and never on a ticket that stays in backlog. Something small that
   is missing is built by the worker itself.

@@ analyst:tickets
Write the tickets into backlog:
`agt new "<title>" --type feature|bug|task --background "..." --request "..." [--repro "..."]`.
What the owner wants later, or what the product's current stage (when the head
of this brief names one) can do without, needs only Title and Background;
report it as `LATER <id>: <why>`.
Then choose the wave, as below, if none is open or the open one has not
started. Otherwise the tickets wait in backlog for the next wave: report
`CREATED <ids> backlog`.

@@ analyst:tickets, analyst:wave
## Choosing the wave

The head of this brief names the wave and the most tickets it holds.

1. Take the tickets from backlog that bring the most working main paths. Leave
   what the owner said to do later. Complete a missing Request first
   (`agt write <id> Request "..."`).
2. **Make groups.** One worker takes a group, one ticket after the other, and
   reads the material once. Tickets about the same part, which need the same
   reading or change the same files or the same business rule, belong together:
   at most three to a group. A ticket with no kin stays on its own.
   - Inside a group, a ticket that builds on an earlier one, or changes the same
     file, names it with `--blocked-by`: it then starts once that one is in main.
     The others start as soon as the worker is free.
   - Tickets of different groups should not change the same file. If they must,
     and other tickets can fill this wave, leave one for the next wave; if none
     can, let them run side by side, without `--blocked-by`.
3. `agt move <id> todo --milestone <the wave's MS-id>`. With no wave open, move
   the first with `--milestone next` and the others with the id it got. A
   ticket that joins a group names any ticket already in it:
   `agt move <id> todo --milestone <MS-id> --group <ticket id>`. Set
   `--blocked-by` before you move it: `agt set <id> blocked_by=<ids>`.
4. `agt milestone wave <MS-id> planned`, also when you added nothing. With no
   wave open and nothing fit for one: `agt milestone wave none planned`.

It prints the groups: check them.

Report `WAVE-PLANNED <MS-id>: <ticket ids, group by group>` (none fit: `WAVE-PLANNED none`).

@@ analyst:sweep
## Sweep the wave

The wave's tickets are in main, and their workers did not see each other's
code. Look for functions that **mean the same** although their code differs.
`git -C {root} log -m --first-parent --stat --grep "agt land <id>"` (`-p` for
the code) shows what each ticket changed; compare that with each other and
with what main already had.

Two functions mean the same when business would always change both together.
What looks alike but follows a different rule **stays apart**.

- **Found**: write one ticket for all of them, naming each pair by
  `file:line` and the one that stays:
  `agt new "<title>" --type task --request "..." --todo --milestone <MS-id>`,
  then `agt milestone wave <MS-id> swept <ticket id>`. It is in no group.
- **None**: `agt milestone wave <MS-id> swept`. Write no ticket.

A business choice you meet that nobody labelled is no question: name it in your
report as an assumption, one note line each,
`ASSUMED <the choice the code makes> at <file:line>`.

Report `SWEPT <MS-id>: <ticket id, or nothing>`.

@@ analyst:try
## Try the wave from the screen

You are the one agent that uses what the wave built. Work in a copy outside
the project:
`d=$(mktemp -d) && git -C {root} archive HEAD | tar -x -C "$d"`. Set it up and
start the application there as the project says, on data of its own: a database
or schema you make, or whatever the project offers for this; never the shared
one, which your clicks would change for everybody. Go through the main flow of
each ticket of the wave that is done, once, on the screen, as its user would.
Then stop everything you started, and remove the copy and its data.

- Broken: one bug ticket each, How to reproduce = your steps and what
  happened. Failed full tests (the head of this brief says so and names the
  log): one bug ticket per error, How to reproduce = the command and its
  output. They go into the next wave:
  `agt new "<title>" --type bug --request "..." --repro "..." --todo --milestone next`,
  the others with `--same-as <the first one's id>`. What the head of this brief
  lists as already in the next wave is not written again.
- An edge case, or something you would have made differently, is no bug.
- A flow you could not try did not work and did not fail: say so.

Then `agt milestone wave <MS-id> tried "<what works; what is broken; what you could not try>"`,
and report `TRIED <MS-id>: <the same, one line>`.

@@ analyst:bugs
## Bug tickets from full tests

One bug ticket per error: `--type bug`, How to reproduce = the failing command
and its output (only what shows the error), a Request of one sentence, and
`--todo --milestone <MS-id>` with the milestone the brief names; with none
named, `--milestone next`. Report `CREATED <ids> <MS-id>`.

@@ analyst:amend
## An amended ticket

The owner's words are the last `[amend]` line under `Questions`. When they
change the Request or How to reproduce, rewrite those with `agt write`. The
ticket is sealed again by the foreman, or when its worker hands it over.
Report `REWRITTEN <id>`.
