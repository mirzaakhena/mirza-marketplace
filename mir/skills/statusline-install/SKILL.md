---
name: statusline-install
description: Install the claude-code-statusline progress-bar status line (context, 5h and 7d usage, idle time) into ~/.claude/settings.json, wrapped by the recorder that /mir:context reads
disable-model-invocation: true
allowed-tools: Bash, Read
---

Install the status line from https://github.com/mirzaakhena/claude-code-statusline. This plugin carries a copy of its installer and script, so nothing is downloaded. The status line is wrapped by a recorder: that is what `/mir:context` reads, so `/mir:context` needs this install.

Do these steps in order. Do not skip the confirmation.

1. Check that `jq` is installed (`command -v jq`). If not, tell the user how to install it (`brew install jq` on macOS) and stop.
2. Read `~/.claude/settings.json` and look at the `statusLine` key.
   - If there is none, go straight to step 4.
   - If there is one, show the user its current `command`. Installing will **replace** it: say so plainly, and mention that the installer backs up `settings.json` first (`settings.json.backup-<timestamp>`).
3. Ask the user to confirm the replacement and wait for the answer. If the answer is no, stop and change nothing.
4. Run the setup. It runs the upstream installer, then wraps the status line with the recorder:

   ```
   bash "${CLAUDE_PLUGIN_ROOT}/scripts/statusline/setup.sh"
   ```

5. Report what it printed: the installed script (`~/.claude/statusline-progress.sh`), the recorder (`~/.claude/mir-record-statusline.sh`), the backup path, and that Claude Code must be restarted to show the new status line. Say that `/mir:context` works once the status line has redrawn. Add how to undo it: restore the backup, or remove the `statusLine` key.

The installer sets `"refreshInterval": 60` so the idle-time clock keeps moving. Optional environment variables, to set in the user's shell: `STATUSLINE_BEEP=0` turns the cache-expiry beep off, `STATUSLINE_BEEP_SOUND=<path>` picks the macOS sound.
