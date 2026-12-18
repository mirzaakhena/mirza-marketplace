#!/bin/bash
# Status line wrapper for Claude Code.
#
# Claude Code sends the state of the session (context percentage, window size,
# 5-hour and 7-day limits, ...) as JSON on the stdin of the status line command,
# and nowhere else. This wrapper:
#   1. keeps a copy in $CLAUDE_CONTEXT_DIR/<session_id>.json
#      (default ~/.claude/claude-context/), which /mir:context reads;
#   2. passes the same JSON on to the real status line (the arguments), so the
#      display does not change.
#
# Used in settings.json as:  "command": "<this script> <real status line command>"

input=$(cat)

dir="${CLAUDE_CONTEXT_DIR:-$HOME/.claude/claude-context}"
session=$(printf '%s' "$input" | jq -r '.session_id // empty' 2>/dev/null)

if [ -n "$session" ]; then
    mkdir -p "$dir"
    # Atomic write: a reader must never see a half-written file.
    tmp="$dir/.$session.$$"
    if printf '%s' "$input" | jq --arg t "$(date +%s)" '. + {_recorded_at: ($t|tonumber)}' > "$tmp" 2>/dev/null; then
        mv -f "$tmp" "$dir/$session.json"
    else
        rm -f "$tmp"
    fi
fi

if [ -n "$1" ]; then
    printf '%s' "$input" | "$@"
fi
