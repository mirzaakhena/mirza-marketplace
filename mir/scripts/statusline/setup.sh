#!/bin/bash
# Installs the progress-bar status line and wraps it with the recorder, so that
# /mir:context has something to read. Safe to run again.
#
#   1. install.sh (claude-code-statusline) copies statusline-progress.sh to
#      ~/.claude/ and sets statusLine in settings.json (it backs settings.json up first).
#   2. record.sh is copied to ~/.claude/ too, NOT used from the plugin folder:
#      the plugin folder carries a version number and moves on every update.
#   3. statusLine.command becomes "<recorder> <status line>".

set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
claude_dir="$HOME/.claude"
settings="$claude_dir/settings.json"

bash "$here/install.sh"

install -m 755 "$here/record.sh" "$claude_dir/mir-record-statusline.sh"
cmd="$claude_dir/mir-record-statusline.sh $claude_dir/statusline-progress.sh"
tmp="$(mktemp -t settings.json.XXXXXX)"
jq --arg c "$cmd" '.statusLine.command = $c' "$settings" > "$tmp"
mv "$tmp" "$settings"

echo "Recorder : $claude_dir/mir-record-statusline.sh"
echo "Command  : $cmd"
echo "Records appear in ~/.claude/claude-context/ as soon as the status line redraws."
