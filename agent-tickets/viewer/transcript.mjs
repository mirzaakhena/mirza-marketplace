// The one place the viewer knows about Claude Code transcripts (F90): an
// agent's transcript is a file of JSON lines, and the last tool call in it
// is what the agent is doing now. With no file, or a file of another shape,
// this answers null and the page shows only that the agent is at work.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { isMarker } from '../core/context.mjs';

const TAIL = 256 * 1024;
const short = (s, n) => {
  const one = String(s || '').replace(/\s+/g, ' ').trim();
  return one.length > n ? `${one.slice(0, n - 1)}…` : one;
};

// Assumption DMN5GN: the transcript of an agent is looked for first where its
// dispatch's session puts it (<claude dir>/projects/*/<session>/subagents/
// agent-<id>.jsonl), then in an index of every .jsonl under projects/ (the
// way agt context finds it, core/context.mjs). A path found is kept for the
// life of the server; after a miss the session's place is looked at again
// after a minute, and the index is built by walking projects/ at most once
// every 10 minutes (one walk for all boards and agents), so a miss costs
// nothing in between.
const MISS_RETRY = 60 * 1000;
const WALK_EVERY = 10 * 60 * 1000;
const found = new Map(); // agent -> { file, at }
const indexes = new Map(); // claudeDir -> { at, exact: Map(id -> file), all: [file] }
export const walks = { count: 0 }; // how often projects/ was walked (for the tests)
function indexOf(claudeDir) {
  let ix = indexes.get(claudeDir);
  if (ix && Date.now() - ix.at < WALK_EVERY) return ix;
  walks.count++;
  ix = { at: Date.now(), exact: new Map(), all: [] };
  const walk = (dir, depth) => {
    let entries = [];
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const e of entries) {
      const p = path.join(dir, e.name);
      if (e.isDirectory() && depth < 4) walk(p, depth + 1);
      else if (e.isFile() && e.name.endsWith('.jsonl')) {
        ix.all.push(p);
        const m = e.name.match(/^agent-([A-Za-z0-9_-]+)\.jsonl$/);
        if (m) ix.exact.set(m[1], p);
      }
    }
  };
  walk(path.join(claudeDir, 'projects'), 0);
  indexes.set(claudeDir, ix);
  return ix;
}
export function transcriptOf(agent, session, claudeDir = process.env.AGT_CLAUDE_DIR || path.join(os.homedir(), '.claude')) {
  if (!agent || !/^[A-Za-z0-9_-]+$/.test(agent)) return null;
  const hit = found.get(agent);
  if (hit && (hit.file ? fs.existsSync(hit.file) : Date.now() - hit.at < MISS_RETRY)) return hit.file;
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
  if (!file) {
    const ix = indexOf(claudeDir);
    file = ix.exact.get(agent) || ix.all.find((f) => path.basename(f).includes(agent)) || null;
    if (file && !fs.existsSync(file)) file = null;
  }
  found.set(agent, { file, at: Date.now() });
  return file;
}

// The context tokens and the model of the last assistant turn, read from
// the transcript's last 256 KB (core/context.mjs reads the whole file):
// { tokens, model }, each null when that tail holds none.
// Assumption QMT9TZ: the model of an agent is the `message.model` of the
// latest assistant record that names one (Claude Code's "<synthetic>"
// records name none that counts); the page shows it short ("Opus 5.5")
// with the raw id kept for a hover, and the raw id when it is of no known
// family.
export function lastTurn(file) {
  const out = { tokens: null, model: null };
  let text;
  try {
    const size = fs.statSync(file).size;
    const fd = fs.openSync(file, 'r');
    const buf = Buffer.alloc(Math.min(size, TAIL));
    fs.readSync(fd, buf, 0, buf.length, size - buf.length);
    fs.closeSync(fd);
    text = buf.toString('utf8');
  } catch {
    return out;
  }
  const lines = text.split('\n');
  let compacted = false; // since the last usage record: that one no longer says the size (H2D7MQ)
  for (let i = lines.length - 1; i >= 0 && ((out.tokens === null && !compacted) || out.model === null); i--) {
    if (out.tokens === null && isMarker(lines[i])) compacted = true;
    if (!lines[i].includes('"usage"') && !lines[i].includes('"model"')) continue;
    let m;
    try {
      m = JSON.parse(lines[i]).message;
    } catch {
      continue;
    }
    const u = m?.usage;
    if (out.tokens === null && !compacted && u) out.tokens = (u.input_tokens || 0) + (u.cache_creation_input_tokens || 0) + (u.cache_read_input_tokens || 0);
    if (out.model === null && modelOk(m?.model)) out.model = m.model;
  }
  return out;
}
export const lastTokens = (file) => lastTurn(file).tokens;
const modelOk = (id) => typeof id === 'string' && id.trim() !== '' && !id.startsWith('<');

// "claude-opus-5-5" -> "Opus 5.5", "claude-3-5-sonnet-20241022" -> "Sonnet 3.5",
// "claude-haiku-4-5-20251001" -> "Haiku 4.5"; an id of no known family as it is.
export function modelName(id) {
  if (!modelOk(id)) return null;
  const parts = id.toLowerCase().replace(/\[.*\]$/, '').split(/[-_.@]/);
  const family = parts.find((x) => ['opus', 'sonnet', 'haiku', 'fable'].includes(x));
  if (!family) return id;
  const version = parts.filter((x) => /^\d{1,2}$/.test(x)).join('.');
  return `${family[0].toUpperCase()}${family.slice(1)}${version ? ` ${version}` : ''}`;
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
const parsed = new Map(); // file -> { offset, rest, calls, first, last, truncated, size, model }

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
    if (c.name === 'Bash') {
      call.agt = agtLine(input.command);
      // the whole command, shown when the owner clicks a shortened one
      call.full = str(input.command).slice(0, 8000);
    }
    // what the call names, for telling its ticket
    call.mentions = JSON.stringify(input).slice(0, 2000);
    return call;
  });
}

// { calls: [{ at, tool, text, file?, edits?, agt?, mentions }], first, last,
// truncated, size, model } of a transcript, or null without one.
export function activity(file) {
  if (!file) return null;
  let st;
  try {
    st = fs.statSync(file);
  } catch {
    return null;
  }
  let s = parsed.get(file);
  if (!s || st.size < s.offset) s = { offset: 0, rest: '', calls: [], first: null, last: null, truncated: false, size: 0, model: null };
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
      if (rec?.type === 'assistant' && modelOk(rec.message?.model)) s.model = rec.message.model;
      s.calls.push(...callsOf(rec));
    }
    s.offset = st.size;
    s.size = st.size;
    parsed.set(file, s);
  }
  return { calls: s.calls, first: s.first, last: s.last, truncated: s.truncated, size: s.size, cap: CAP, model: s.model };
}
