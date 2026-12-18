---
name: silent
description: Silent mode. The user is away and not reading the transcript, so every final message is a single "." until the user writes again or the stop condition in the arguments is met.
argument-hint: "[what to do or when to stop, in plain words]"
disable-model-invocation: true
---

The user is not reading the transcript right now (asleep, away, in a meeting). From this message on, until silent mode ends:

## While silent

- Keep working as usual, with no loss of care: the queue, agents, merges, checks for leftover processes.
- Every final message to the user is exactly one dot: `.` No report, no summary, no emoji.
- Do not ask the user anything and do not wait for an answer. When something needs the user's decision, pick the safest reversible option or park the work, and record the question in the project's own place for it (board, notes, a file) so it can be reported later.
- Do not take irreversible or outward-facing actions (push, publish, delete, send) that the user has not already authorized. Park them and note them.
- Keep a short running list of what happened (done, rejected or stopped, findings, waiting on the user). It is the source of the report below.

## Arguments

The text after the command is: `$ARGUMENTS`

- If it is empty, silent mode just follows the default end below.
- If it describes work ("finish the queue", "keep fixing failing tests"), treat it as the task to continue during silent mode.
- If it describes a stop condition ("until X becomes Y", "until the build is green", "until 07:00"), check the condition at the end of every work cycle. When it is met, silent mode ends by itself: the next final message is the full report, not a dot.
- If it does both, do both. If you cannot tell which one it is, treat it as the task, and keep the default end.

## Ending

Silent mode ends when the user writes a new message, or when the stop condition from the arguments is met. Then:

1. Give a complete report of everything that happened while silent: what finished, what was rejected or stopped, findings, and what waits on the user's decision (with the question ready to answer).
2. Return to the normal way of talking.
