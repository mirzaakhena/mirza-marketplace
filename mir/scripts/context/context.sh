#!/bin/bash
# Context and quota report of a Claude Code session, read from what the status
# line recorded (see ../statusline/record.sh). Nothing is guessed: without a
# record there is no report.
#
#   context.sh [session_id]     (default: $CLAUDE_CODE_SESSION_ID)
#   context.sh --json [id]      the raw record

set -u
raw=0
if [ "${1:-}" = "--json" ]; then raw=1; shift; fi

session="${1:-${CLAUDE_CODE_SESSION_ID:-}}"
dir="${CLAUDE_CONTEXT_DIR:-$HOME/.claude/claude-context}"

if [ -z "$session" ]; then
    echo "Unknown session: CLAUDE_CODE_SESSION_ID is empty and no id was given." >&2
    exit 2
fi
record="$dir/$session.json"

if [ ! -f "$record" ]; then
    echo "No record for session $session ($record)." >&2
    echo "The status line has not recorded this session. Run /mir:statusline-install, restart Claude Code, then ask again." >&2
    exit 1
fi

if [ "$raw" = 1 ]; then jq . "$record"; exit 0; fi

thousands() { # 130076 -> 130.076
    awk -v n="$1" 'BEGIN{ s=""; while (length(n) > 3) { s="." substr(n, length(n)-2) s; n=substr(n, 1, length(n)-3) } print n s }'
}

time_left() { # epoch -> "2 hours 14 minutes" / "3 days 4 hours"
    local s=$(( $1 - $(date +%s) ))
    [ "$s" -le 0 ] && { echo "already passed"; return; }
    local d=$(( s / 86400 )) h=$(( (s % 86400) / 3600 )) m=$(( (s % 3600) / 60 ))
    if [ "$d" -gt 0 ]; then echo "${d} days ${h} hours"; else echo "${h} hours ${m} minutes"; fi
}

age=$(( $(date +%s) - $(jq -r '._recorded_at // ._direkam_pada // 0' "$record") ))
echo "Session: $session"
echo "Source: status line record, updated ${age} seconds ago"
echo

pct=$(jq -r '.context_window.used_percentage // empty' "$record")
size=$(jq -r '.context_window.context_window_size // .context_window.size // .context_window.max_tokens // empty' "$record")
if [ -n "$pct" ]; then
    pct_r=$(printf '%.0f' "$pct")
    echo "Context used    : ${pct_r}%"
    echo "Context left    : $(( 100 - pct_r ))%"
    if [ -n "$size" ]; then
        used=$(jq -r '.context_window.total_input_tokens // empty' "$record")
        if [ -n "$used" ]; then
            echo "Window size     : $(thousands "$size") tokens ($(thousands "$used") used, $(thousands $(( size - used ))) left)"
        else
            used=$(awk -v p="$pct" -v u="$size" 'BEGIN{printf "%d", p*u/100}')
            echo "Window size     : $(thousands "$size") tokens (about $(thousands "$used") used, about $(thousands $(( size - used ))) left)"
        fi
    fi
else
    echo "Context         : the record has no context_window.used_percentage"
fi

for w in "five_hour:5-hour quota   " "seven_day:7-day quota    "; do
    key=${w%%:*}; label=${w#*:}
    p=$(jq -r ".rate_limits.$key.used_percentage // empty" "$record")
    r=$(jq -r ".rate_limits.$key.resets_at // empty" "$record")
    if [ -n "$p" ]; then
        p_r=$(printf '%.0f' "$p")
        line="$label : ${p_r}% used, $(( 100 - p_r ))% left"
        [ -n "$r" ] && line="$line, resets in $(time_left "$r")"
        echo "$line"
    fi
done

model=$(jq -r '.model.display_name // .model.id // empty' "$record")
[ -n "$model" ] && echo "Model           : $model"
cost=$(jq -r '.cost.total_cost_usd // empty' "$record")
[ -n "$cost" ] && printf 'Session cost    : US$%.2f (Claude Code estimate)\n' "$cost"
exit 0
