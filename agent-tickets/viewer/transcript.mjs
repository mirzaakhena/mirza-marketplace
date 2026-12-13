// The one place the viewer knows about Claude Code transcripts (F90): an
// agent's transcript is a file of JSON lines, and the last tool call in it
// is what the agent is doing now. With no file, or a file of another shape,
// this answers null and the page shows only that the agent is at work.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { findTranscript } from '../core/context.mjs';

const TAIL = 256 * 1024;
const short = (s, n) => {
  const one = String(s || '').replace(/\s+/g, ' ').trim();
  return one.length > n ? `${one.slice(0, n - 1)}…` : one;
};

// Assumption DMN5GN: the transcript of an agent is looked for first where its
// dispatch's session puts it (<claude dir>/projects/*/<session>/subagents/
// agent-<id>.jsonl), then the way agt context finds it (core/context.mjs);
// a path found is kept for the life of the server, a miss is tried again
// after 30 seconds.
const found = new Map(); // agent -> { file, at }
export function transcriptOf(agent, session, claudeDir = process.env.AGT_CLAUDE_DIR || path.join(os.homedir(), '.claude')) {
  if (!agent || !/^[A-Za-z0-9_-]+$/.test(agent)) return null;
  const hit = found.get(agent);
  if (hit && (hit.file ? fs.existsSync(hit.file) : Date.now() - hit.at < 30000)) return hit.file;
  let file = null;
  const projects = path.join(claudeDir, 'projects');
  if (session && /^[A-Za-z0-9_-]+$/.test(session)) {
    try {
      for (const p of fs.readdirSync(projects)) {
        const f = path.join(projects, p, session, 'subagents', `agent-${agent}.jsonl`);
        if (fs.existsSync(f)) {
          file = f;
          break;
        }
      }
    } catch {}
  }
  if (!file) file = findTranscript(agent, claudeDir);
  found.set(agent, { file, at: Date.now() });
  return file;
}

function describe(name, input) {
  name = typeof name === 'string' && name ? name : 'a tool';
  if (!input || typeof input !== 'object') return name;
  if (typeof input.description === 'string' && input.description.trim()) return short(input.description, 160);
  if (name === 'Bash') return short(input.command, 120) || name;
  if (input.file_path) return `${name} ${path.basename(String(input.file_path))}`;
  if (input.pattern) return `${name} "${short(input.pattern, 60)}"`;
  return name;
}

// { step, tool, at } of the last tool call made after `since` (ms), or null.
export function lastStep(file, since = 0) {
  if (!file) return null;
  let text;
  try {
    const size = fs.statSync(file).size;
    const fd = fs.openSync(file, 'r');
    const buf = Buffer.alloc(Math.min(size, TAIL));
    fs.readSync(fd, buf, 0, buf.length, size - buf.length);
    fs.closeSync(fd);
    text = buf.toString('utf8');
  } catch {
    return null;
  }
  const lines = text.split('\n');
  for (let i = lines.length - 1; i >= 0; i--) {
    if (!lines[i].includes('"tool_use"')) continue;
    let rec;
    try {
      rec = JSON.parse(lines[i]);
    } catch {
      continue; // the first line of a tail is usually cut in half
    }
    const content = rec?.message?.content;
    if (rec?.type !== 'assistant' || !Array.isArray(content)) continue;
    const use = [...content].reverse().find((c) => c?.type === 'tool_use');
    if (!use) continue;
    const at = rec.timestamp ? new Date(rec.timestamp).getTime() : null;
    if (since && at && at < since - 1000) return null; // a step of an earlier dispatch is not this one's
    return { step: describe(use.name, use.input), tool: use.name, at };
  }
  return null;
}

// ----- what an agent did (the Agents detail) -----

// Assumption 40ZFKZ: of a transcript the viewer reads at most its last 8 MB
// (the page says so when the file is larger), keeps per file the tool calls
// read so far, and on a later ask reads only what was appended since (a file
// that shrank is read again from the start). The tool calls are the
// tool_use parts of `assistant` records; the activity times are the
// `timestamp` of every record.
const CAP = 8 * 1024 * 1024;
const parsed = new Map(); // file -> { offset, rest, calls, first, last, truncated, size }

const str = (v) => (typeof v === 'string' ? v : '');
function summary(name, input) {
  if (!input || typeof input !== 'object') return '';
  switch (name) {
    case 'Bash': return short(input.command, 200);
    case 'Read': case 'Edit': case 'Write': case 'MultiEdit': return str(input.file_path);
    case 'NotebookEdit': return str(input.notebook_path);
    case 'Grep': case 'Glob': return `"${short(input.pattern, 80)}"${input.path ? ` in ${input.path}` : ''}`;
    case 'Agent': case 'Task': return short([input.subagent_type, input.description].filter(Boolean).join(': '), 120);
    case 'SendMessage': return short([input.to || input.recipient || input.agent || input.name, input.message ? `: ${input.message}` : ''].join(''), 120);
    case 'SubagentHandback': return short(str(input.message).split('\n')[0], 160);
    case 'WebFetch': return str(input.url);
    case 'WebSearch': return short(input.query, 120);
    case 'Skill': return str(input.skill);
    default: {
      const first = Object.values(input).find((v) => typeof v === 'string');
      return short(first, 120);
    }
  }
}
// The line of a Bash command that runs agt, from `agt` on.
function agtLine(command) {
  for (const line of str(command).split('\n')) {
    const m = line.match(/(?:^|[\s;&|(])(agt\s.*)$/);
    if (m) return short(m[1], 160);
  }
  return null;
}
function callsOf(rec) {
  const content = rec?.message?.content;
  if (rec?.type !== 'assistant' || !Array.isArray(content)) return [];
  const at = rec.timestamp ? new Date(rec.timestamp).getTime() : null;
  return content.filter((c) => c?.type === 'tool_use' && typeof c.name === 'string').map((c) => {
    const input = c.input && typeof c.input === 'object' ? c.input : {};
    const call = { at, tool: c.name, text: summary(c.name, input) };
    if (['Edit', 'Write', 'MultiEdit', 'NotebookEdit'].includes(c.name)) {
      call.file = str(input.file_path || input.notebook_path) || null;
      call.edits = c.name === 'MultiEdit' && Array.isArray(input.edits) ? input.edits.length || 1 : 1;
    }
    if (c.name === 'Bash') call.agt = agtLine(input.command);
    // what the call names, for telling its ticket
    call.mentions = JSON.stringify(input).slice(0, 2000);
    return call;
  });
}

// { calls: [{ at, tool, text, file?, edits?, agt?, mentions }], first, last,
// truncated, size } of a transcript, or null without one.
export function activity(file) {
  if (!file) return null;
  let st;
  try {
    st = fs.statSync(file);
  } catch {
    return null;
  }
  let s = parsed.get(file);
  if (!s || st.size < s.offset) s = { offset: 0, rest: '', calls: [], first: null, last: null, truncated: false, size: 0 };
  if (st.size > s.offset) {
    let from = s.offset;
    if (from === 0 && st.size > CAP) {
      from = st.size - CAP;
      s.truncated = true;
    }
    let text;
    try {
      const fd = fs.openSync(file, 'r');
      const buf = Buffer.alloc(st.size - from);
      fs.readSync(fd, buf, 0, buf.length, from);
      fs.closeSync(fd);
      text = s.rest + buf.toString('utf8');
    } catch {
      return null;
    }
    const lines = text.split('\n');
    s.rest = lines.pop(); // a line still being written
    if (from > 0 && s.offset === 0) lines.shift(); // the first line of a tail is cut in half
    for (const line of lines) {
      if (!line.trim()) continue;
      let rec;
      try {
        rec = JSON.parse(line);
      } catch {
        continue;
      }
      const at = rec?.timestamp ? new Date(rec.timestamp).getTime() : null;
      if (at) {
        if (!s.first || at < s.first) s.first = at;
        if (!s.last || at > s.last) s.last = at;
      }
      s.calls.push(...callsOf(rec));
    }
    s.offset = st.size;
    s.size = st.size;
    parsed.set(file, s);
  }
  return { calls: s.calls, first: s.first, last: s.last, truncated: s.truncated, size: s.size, cap: CAP };
}
