#!/usr/bin/env python3
"""Write a Claude Code session transcript to transcripts/<session-name>.md (no technical parts)."""
import json, os, re, sys
from datetime import datetime
from pathlib import Path

SELF = "transcript"
CMD = rf"/(?:mir:)?{SELF}"  # with or without the plugin prefix

if sys.argv[1] == "--hook":  # called by the UserPromptSubmit hook: runs without an LLM
    import subprocess
    data = json.load(sys.stdin)
    p = (data.get("prompt") or "").strip()
    if re.match(rf"({CMD}(\s|$)|<command-(message|name)>/?(?:mir:)?{SELF}<)", p):
        r = subprocess.run([sys.executable, __file__, data["session_id"], data.get("cwd") or os.getcwd()], capture_output=True, text=True)
        msg = (r.stdout + r.stderr).strip() or "Failed to write the transcript"
        print(json.dumps({"decision": "block", "reason": msg}))
    sys.exit()

sid = sys.argv[1]
src = next((Path.home() / ".claude/projects").glob(f"*/{sid}.jsonl"), None)
if not src:
    sys.exit(f"Session file {sid} not found")
root = Path(sys.argv[2] if len(sys.argv) > 2 else os.getcwd()).resolve()  # the project the session runs in, not the plugin folder


def ts(s):
    return datetime.fromisoformat(s.replace("Z", "+00:00")).astimezone()


def fmt(n):
    return f"{n:,}".replace(",", ".")


def model_name(m):
    r = re.match(r"claude-([a-z]+)-(\d+)(?:-(\d{1,2}))?(?:-|$)", m or "")
    if not r:
        return m or "Assistant"
    return f"{r[1].capitalize()} {r[2]}" + (f".{r[3]}" if r[3] else "")


def clean_user(content):
    images = 0
    if isinstance(content, list):
        if any(b.get("type") == "tool_result" for b in content):
            return None
        images = sum(b.get("type") == "image" for b in content)
        content = "\n\n".join(b.get("text", "") for b in content if b.get("type") == "text")
    for tag in ("system-reminder", "ide_opened_file", "ide_selection", "local-command-stdout"):
        content = re.sub(rf"<{tag}>.*?</{tag}>", "", content, flags=re.S)
    cmd = re.search(r"<command-name>(.*?)</command-name>", content, re.S)
    if cmd:
        args = re.search(r"<command-args>(.*?)</command-args>", content, re.S)
        content = f"{cmd[1]} {args[1] if args else ''}"
    content = content.strip()
    if images and "[Image" not in content:
        content += f"\n\n_[{images} image(s) attached]_"
    if content.startswith(("<task-notification>", "<agent-message", "[Request interrupted")):
        return None
    return content or None


entries, seen, usage = [], set(), {}
custom = ai_title = None
skipping = False  # True during the /transcript turn, so it is not recorded

for line in src.open(encoding="utf-8"):
    try:
        o = json.loads(line)
    except ValueError:
        continue
    t = o.get("type")
    if t == "custom-title":
        custom = o.get("customTitle") or custom
    elif t == "ai-title":
        ai_title = o.get("aiTitle") or ai_title
    if o.get("isSidechain") or o.get("uuid") in seen:
        continue
    if o.get("uuid"):
        seen.add(o["uuid"])

    text = None
    if t == "user" and not o.get("isMeta") and not o.get("isCompactSummary"):
        kind = (o.get("origin") or {}).get("kind")
        if not o.get("origin") and o.get("turnOrigin") == "sdk":  # claude -p
            kind = "human"
        if kind == "human":
            text = clean_user(o["message"]["content"])
    elif t == "attachment":
        a = o.get("attachment") or {}
        if a.get("type") == "queued_command" and a.get("commandMode", "prompt") == "prompt" \
           and (a.get("origin") or {"kind": "human"}).get("kind") == "human":
            text = clean_user(a.get("prompt") or "")

    if text:
        skipping = bool(re.match(rf"{CMD}(\s|$)", text))
        if not skipping:
            entries.append(dict(role="user", time=ts(o["timestamp"]), text=[text]))
    elif t == "assistant" and not skipping:
        m = o["message"]
        if m.get("model") == "<synthetic>":
            continue
        if not entries or entries[-1]["role"] == "user":
            entries.append(dict(role="ai", time=ts(o["timestamp"]), text=[], ids=set(), models=[]))
        e = entries[-1]
        e["end"] = ts(o["timestamp"])
        e["ids"].add(m["id"])
        name = model_name(m.get("model"))
        if name not in e["models"]:
            e["models"].append(name)
        usage[m["id"]] = m.get("usage") or {}
        for b in m.get("content") or []:
            if b.get("type") == "text" and b["text"].strip():
                e["text"].append(b["text"].strip())

entries = [e for e in entries if e["text"]]
if not entries:
    sys.exit("No conversation to write yet")


def tokens(ids):
    g = lambda k: sum(usage[i].get(k) or 0 for i in ids)
    return dict(inp=g("input_tokens"), out=g("output_tokens"),
                cw=g("cache_creation_input_tokens"), cr=g("cache_read_input_tokens"))


ais = [e for e in entries if e["role"] == "ai"]
tot = tokens(set().union(*(e["ids"] for e in ais)) if ais else set())
models = list(dict.fromkeys(m for e in ais for m in e["models"]))
title = custom or ai_title or sid
slug = re.sub(r"[^\w.-]+", "-", title.lower()).strip("-.") or sid
start, end = entries[0]["time"], entries[-1].get("end", entries[-1]["time"])
F = "%Y-%m-%d %H:%M:%S"

out = f"""---
session: {json.dumps(title, ensure_ascii=False)}
session_id: {sid}
project: {root.name}
model: {", ".join(models) or "-"}
started: {start.strftime(F)}
ended: {end.strftime(F)}
user_messages: {len(entries) - len(ais)}
model_responses: {len(ais)}
input_tokens: {fmt(tot["inp"])}
output_tokens: {fmt(tot["out"])}
cache_write_tokens: {fmt(tot["cw"])}
cache_read_tokens: {fmt(tot["cr"])}
total_tokens: {fmt(sum(tot.values()))}
written_at: {datetime.now().strftime(F)}
---
"""
for e in entries:
    body = "\n\n".join(e["text"])
    if e["role"] == "user":
        head = f"User - ~{fmt(max(1, len(body) // 4))} tokens (estimated)"
    else:
        k = tokens(e["ids"])
        head = (f'{" + ".join(e["models"])} - output {fmt(k["out"])} tokens, '
                f'input {fmt(k["inp"] + k["cw"] + k["cr"])} tokens (including cache), '
                f'duration {int((e["end"] - e["time"]).total_seconds())}s')
    out += f'\n# {e["time"].strftime(F)} {head}\n\n{body}\n\n--------------------------------------------------\n'

d = root / "transcripts"
d.mkdir(exist_ok=True)
dest = d / f"{slug}.md"
mine = f"\nsession_id: {sid}\n"
owns = lambda p: mine in p.read_text(encoding="utf-8")[:600]
if dest.exists() and not owns(dest):  # same name, but it belongs to another session
    dest = d / f"{slug}-{sid[:8]}.md"
for old in d.glob("*.md"):  # session was renamed: remove the file with the old name
    if old != dest and owns(old):
        old.unlink()
dest.write_text(out, encoding="utf-8")
print(f"Saved: {dest.relative_to(root)} ({len(entries)} messages)")
