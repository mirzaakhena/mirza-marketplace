---
name: context
description: Report how much of this Claude Code session's context is used and left, the window size, the 5-hour and 7-day quota and when they reset, the same numbers as the status line. Use whenever the user asks "how much context", "context left", "how much have you used", "how much quota is left", "when does it reset", or before deciding to write a handoff because context is running low. Never estimate a percentage from inside the conversation; run the script.
---

# context

Run the script and report the result as it is:

```bash
bash "${CLAUDE_PLUGIN_ROOT}/scripts/context/context.sh"
```

The numbers come from the status line: Claude Code gives them only to the status line command, and `scripts/statusline/record.sh` keeps a copy per session in `~/.claude/claude-context/`. This skill reads that copy and nothing else.

## Reading the result

- Say how old the record is ("updated N seconds ago"). It is rewritten each time the status line redraws, so it can be a reply or two behind.
- The 5-hour and 7-day quota only appear when Claude Code sends them to the status line (it depends on the account plan). The quota belongs to the account, so every session shows the same quota.
- To look at another session, pass its id: `context.sh <session_id>`. `context.sh --json` prints the raw record with every field Claude Code sent.

## When there is no record

The script exits with "No record for session ...". That means the status line recorder is not installed, or Claude Code has not been restarted since. Do not estimate. Tell the user to run `/mir:statusline-install`, restart Claude Code, and ask again.
