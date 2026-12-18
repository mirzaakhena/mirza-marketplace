#!/bin/bash
#
# Claude Code status line:
#
#   C ◑○○○○○○○○○ 6% 12m │ 5h ●●●●●●◑○○○ 65% 2h10m │ 7d ●●●●○○○○○○ 40% 4d23h
#
#   C   context window usage, then how long ago the last response arrived
#   5h  5-hour rate-limit window, then time until it resets
#   7d  weekly rate-limit window, then time until it resets
#
# Cost per run: one jq for the whole input JSON, one `date`, one `stat`. The
# transcript is only parsed again when it has changed (see the cache below), so
# running this every minute through `refreshInterval` is cheap.

# Read JSON input from stdin
input=$(cat)

# ANSI Colors
RESET="\033[0m"
DIM="\033[2m"

FG_GREEN="\033[32m"
FG_YELLOW="\033[33m"
FG_RED="\033[31m"

# ---------------------------------------------------------------------------
# Gauge glyphs: each dot holds 4 quarter-steps, so a 10-dot bar resolves 2.5%
# ---------------------------------------------------------------------------
DOT_EMPTY="\xe2\x97\x8b"    # U+25CB WHITE CIRCLE                             (0)
DOT_Q1="\xe2\x97\x94"       # U+25D4 CIRCLE WITH UPPER RIGHT QUADRANT BLACK   (1/4)
DOT_Q2="\xe2\x97\x91"       # U+25D1 CIRCLE WITH RIGHT HALF BLACK             (1/2)
DOT_Q3="\xe2\x97\x95"       # U+25D5 CIRCLE WITH ALL BUT UPPER LEFT QUADRANT  (3/4)
DOT_FULL="\xe2\x97\x8f"     # U+25CF BLACK CIRCLE                             (1)

# ---------------------------------------------------------------------------
# Helpers. They return through globals (BAR, COLOR, DUR) instead of printing,
# so callers do not pay for a subshell per call.
# ---------------------------------------------------------------------------

# make_bar PCT [WIDTH] -> BAR (escape sequences, print with %b)
make_bar() {
    local pct=$1
    local width=${2:-10}
    local max=$(( width * 4 ))

    # Fill level in quarter-steps, rounded to nearest
    local quarters=$(( (pct * max + 50) / 100 ))
    [ "$quarters" -lt 0 ] && quarters=0
    [ "$quarters" -gt "$max" ] && quarters=$max

    # Keep the extremes honest: never draw an empty bar while something is in
    # use, never draw a full bar before it actually is full.
    [ "$quarters" -eq 0 ] && [ "$pct" -gt 0 ] && quarters=1
    [ "$quarters" -eq "$max" ] && [ "$pct" -lt 100 ] && quarters=$(( max - 1 ))

    local full=$(( quarters / 4 ))
    local rem=$(( quarters % 4 ))

    BAR=""
    local drawn=0
    while [ "$drawn" -lt "$full" ]; do
        BAR="${BAR}${DOT_FULL}"
        drawn=$(( drawn + 1 ))
    done

    case "$rem" in
        1) BAR="${BAR}${DOT_Q1}"; drawn=$(( drawn + 1 )) ;;
        2) BAR="${BAR}${DOT_Q2}"; drawn=$(( drawn + 1 )) ;;
        3) BAR="${BAR}${DOT_Q3}"; drawn=$(( drawn + 1 )) ;;
    esac

    while [ "$drawn" -lt "$width" ]; do
        BAR="${BAR}${DOT_EMPTY}"
        drawn=$(( drawn + 1 ))
    done
}

# pct_color PCT -> COLOR (low=green, mid=yellow, high=red)
pct_color() {
    if [ "$1" -lt 50 ]; then
        COLOR=$FG_GREEN
    elif [ "$1" -lt 75 ]; then
        COLOR=$FG_YELLOW
    else
        COLOR=$FG_RED
    fi
}

# fmt_dur SECONDS -> DUR   (12m, 2h10m, 4d23h)
fmt_dur() {
    local s=$1
    local d=$(( s / 86400 ))
    local h=$(( (s % 86400) / 3600 ))
    local m=$(( (s % 3600) / 60 ))
    if [ "$d" -gt 0 ]; then
        DUR="${d}d${h}h"
    elif [ "$h" -gt 0 ]; then
        printf -v DUR '%dh%02dm' "$h" "$m"
    else
        DUR="${m}m"
    fi
}

# ---------------------------------------------------------------------------
# play_beeps: three short beeps in the background, so the status line returns
# immediately. Silence with STATUSLINE_BEEP=0. STATUSLINE_BEEP_SOUND picks the
# macOS sound file; STATUSLINE_BEEP_CMD replaces the whole play command (used
# by the tests).
# ---------------------------------------------------------------------------
play_beeps() {
    local cmd=${STATUSLINE_BEEP_CMD:-}
    if [ -z "$cmd" ]; then
        if command -v afplay >/dev/null 2>&1; then
            cmd='afplay "${STATUSLINE_BEEP_SOUND:-/System/Library/Sounds/Ping.aiff}"'
        elif command -v paplay >/dev/null 2>&1; then
            cmd='paplay /usr/share/sounds/freedesktop/stereo/bell.oga'
        else
            cmd='printf "\a" > /dev/tty'
        fi
    fi
    ( for _ in 1 2 3; do eval "$cmd"; sleep 0.1; done ) </dev/null >/dev/null 2>&1 &
}

# ---------------------------------------------------------------------------
# Parse the input once. Missing values become "-" so the tab-separated fields
# never collapse; "-" is turned back into "" right after.
# ---------------------------------------------------------------------------
IFS=$'\t' read -r ctx_pct five_pct five_resets week_pct week_resets transcript session <<EOF
$(printf '%s' "$input" | jq -r '[
    .context_window.used_percentage,
    .rate_limits.five_hour.used_percentage,
    .rate_limits.five_hour.resets_at,
    .rate_limits.seven_day.used_percentage,
    .rate_limits.seven_day.resets_at,
    .transcript_path,
    .session_id
  ] | map(. // "-") | join("\t")' 2>/dev/null)
EOF
for v in ctx_pct five_pct five_resets week_pct week_resets transcript session; do
    [ "${!v}" = "-" ] && printf -v "$v" '%s' ''
done

now=$(date +%s)

# ---------------------------------------------------------------------------
# Time since the last assistant response. The prompt cache lives 1 hour from
# the last request, so the value is colored by its age:
#   < 30m   no color (nothing to act on)
#   30-49m  green
#   50-59m  yellow
#   >= 60m  red (cache has most likely expired)
# Only the 16 ANSI colors and the terminal's own foreground are used, so it
# reads on light and dark themes alike.
#
# The epoch comes from the last "assistant" entry of the transcript. Parsing it
# costs a tail + grep + jq, so the result is cached per session and reused
# until the transcript's mtime/size changes.
# ---------------------------------------------------------------------------
idle_info=""
last_epoch=""
if [ -n "$transcript" ] && [ -r "$transcript" ]; then
    case "$OSTYPE" in
        darwin*) file_sig=$(stat -f '%m-%z' "$transcript" 2>/dev/null) ;;
        *)       file_sig=$(stat -c '%Y-%s' "$transcript" 2>/dev/null) ;;
    esac
    sig="$transcript|$file_sig"

    cache_key=${session:-default}
    cache_key=${cache_key//[^A-Za-z0-9_-]/_}
    cache_dir="${TMPDIR:-/tmp}/claude-statusline-$(id -u)"
    cache_file="$cache_dir/$cache_key"

    if [ -f "$cache_file" ]; then
        { read -r cached_sig; read -r cached_epoch; } < "$cache_file"
        [ "$cached_sig" = "$sig" ] && last_epoch=$cached_epoch
    fi

    if [ -z "$last_epoch" ]; then
        last_epoch=$(tail -n 300 "$transcript" | grep '"type":"assistant"' | tail -n 1 \
            | jq -r '.timestamp // empty | sub("\\.[0-9]+Z$";"Z") | fromdateiso8601' 2>/dev/null)
        if [ -n "$last_epoch" ]; then
            ( umask 077; mkdir -p "$cache_dir" \
                && printf '%s\n%s\n' "$sig" "$last_epoch" > "$cache_file" ) 2>/dev/null
        fi
    fi
fi

if [ -n "$last_epoch" ]; then
    age=$(( now - last_epoch ))
    [ "$age" -lt 0 ] && age=0
    if [ "$age" -lt 1800 ]; then
        age_color=""
    elif [ "$age" -lt 3000 ]; then
        age_color=$FG_GREEN
    elif [ "$age" -lt 3600 ]; then
        age_color=$FG_YELLOW
    else
        age_color=$FG_RED
    fi
    fmt_dur "$age"
    idle_info=" ${age_color}${DUR}${RESET}"

    # Beep when the yellow zone (50-59m) starts and then every 2 minutes while
    # it lasts, so there is still time to send a message and keep the cache
    # warm. Only inside that window: opening a session that has been idle for
    # days must stay silent. The marker file holds the response timestamp the
    # beeps belong to and the time of the last beep. Re-beeping after 110s
    # rather than 120s absorbs the jitter of a 60s refresh interval.
    if [ "$age" -ge 3000 ] && [ "$age" -lt 3600 ] && [ "${STATUSLINE_BEEP:-1}" != 0 ]; then
        alerted_for=""; alerted_at=0
        [ -f "$cache_file.alert" ] && { read -r alerted_for; read -r alerted_at; } < "$cache_file.alert"
        if [ "$alerted_for" != "$last_epoch" ] || [ $(( now - ${alerted_at:-0} )) -ge 110 ]; then
            printf '%s\n%s\n' "$last_epoch" "$now" > "$cache_file.alert" 2>/dev/null
            play_beeps
        fi
    fi
fi

# ---------------------------------------------------------------------------
# segment LABEL PCT RESETS_AT [EXTRA] -> SEG
# One "label gauge pct% reset" block. RESETS_AT is a unix epoch, may be empty.
# ---------------------------------------------------------------------------
segment() {
    local label=$1 pct=$2 resets=$3 extra=$4
    local pct_int
    printf -v pct_int '%.0f' "$pct"
    make_bar "$pct_int" 10
    pct_color "$pct_int"

    local reset_info=""
    if [ -n "$resets" ] && [ "$resets" -gt "$now" ] 2>/dev/null; then
        fmt_dur $(( resets - now ))
        reset_info=" ${DIM}${DUR}${RESET}"
    fi

    SEG="${label} ${COLOR}${BAR}${RESET} ${COLOR}${pct_int}%${RESET}${extra}${reset_info}"
}

# ---------------------------------------------------------------------------
# Assemble
#
# Context first, then the 5-hour window, then the weekly window, so a narrow
# terminal (which truncates from the right) loses the least urgent part first.
# Either window is simply left out when Claude Code does not report it (for
# example verified Ultra accounts have no 5-hour window).
# ---------------------------------------------------------------------------
SEP="${DIM} \xe2\x94\x82 ${RESET}"   # U+2502 BOX DRAWINGS LIGHT VERTICAL

out=""
add() { if [ -z "$out" ]; then out=$1; else out="${out}${SEP}$1"; fi; }

if [ -n "$ctx_pct" ]; then
    segment "C" "$ctx_pct" "" "$idle_info"
    add "$SEG"
else
    add "${DIM}C --${RESET}"
fi

limits=0
if [ -n "$five_pct" ]; then
    segment "5h" "$five_pct" "$five_resets"
    add "$SEG"
    limits=1
fi
if [ -n "$week_pct" ]; then
    segment "7d" "$week_pct" "$week_resets"
    add "$SEG"
    limits=1
fi
[ "$limits" -eq 0 ] && add "${DIM}Usage --${RESET}"

printf "%b\n" "$out"
