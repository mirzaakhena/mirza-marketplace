// Context limits (AGT-45..48, §125): measured from the token use in an
// agent's transcript (AGT-46), in tokens, per role; with how long the agent
// has been idle (the prompt cache lives one hour from the last request) and
// the model it ran on.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const claudeDirOf = () => process.env.AGT_CLAUDE_DIR || path.join(os.homedir(), '.claude');

// Assumption F7CPVE: a subagent's transcript is the file
// <claude dir>/projects/<project>/<session>/subagents/agent-<id>.jsonl
// (AGT_CLAUDE_DIR, else ~/.claude); failing that, any .jsonl under
// projects/ whose name holds the id. The projects folder is walked once per
// process (a board of a thousand agents is measured line by line in one
// `agt next`, inside a hook's time limit).
const walked = new Map(); // claude dir -> [file paths]
function jsonlFiles(claudeDir) {
  if (walked.has(claudeDir)) return walked.get(claudeDir);
  const files = [];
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
      else if (e.isFile() && e.name.endsWith('.jsonl')) files.push(p);
    }
  };
  walk(path.join(claudeDir, 'projects'), 0);
  walked.set(claudeDir, files);
  return files;
}

export function findTranscript(agentId, claudeDir = claudeDirOf()) {
  if (!/^[A-Za-z0-9_-]+$/.test(agentId) || !fs.existsSync(path.join(claudeDir, 'projects'))) return null;
  const hits = jsonlFiles(claudeDir).filter((f) => path.basename(f).includes(agentId));
  hits.sort((a, b) => fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs);
  return hits.find((h) => path.basename(h) === `agent-${agentId}.jsonl`) || hits[0] || null;
}

// Assumption 0F3A1D (§125): the foreman's transcript is
// <claude dir>/projects/<project>/<session id>.jsonl; the session id is the
// one the hook gave (session_id) or Claude Code's CLAUDE_CODE_SESSION_ID in
// the foreman's own shell. A transcript path the hook gave is used as is.
export function foremanTranscript({ session, transcript } = {}, claudeDir = claudeDirOf()) {
  if (transcript && fs.existsSync(transcript)) return transcript;
  const sid = session || process.env.CLAUDE_CODE_SESSION_ID;
  if (!sid || !/^[A-Za-z0-9_-]+$/.test(sid)) return null;
  const projects = path.join(claudeDir, 'projects');
  let dirs = [];
  try {
    dirs = fs.readdirSync(projects, { withFileTypes: true }).filter((d) => d.isDirectory());
  } catch {
    return null;
  }
  for (const d of dirs) {
    const f = path.join(projects, d.name, `${sid}.jsonl`);
    if (fs.existsSync(f)) return f;
  }
  return null;
}

const TAIL = 512 * 1024;
// Assumption H2D7MQ (§125): after /compact the transcript file goes on, so
// the last assistant usage record in it predates the compaction and shows the
// old, huge context. A compaction marker is a record with subtype
// "compact_boundary" or isCompactSummary true; both are accepted because the
// exact record format is UNVERIFIED (no sample was available when this was
// written). A marker after the last usage record means "unmeasured" until a
// new assistant turn exists.
const MARK_WORDS = ['compact_boundary', 'isCompactSummary'];
export const isMarker = (line) => {
  if (!MARK_WORDS.some((w) => line.includes(w))) return false;
  try {
    const r = JSON.parse(line);
    return r?.subtype === 'compact_boundary' || r?.isCompactSummary === true;
  } catch {
    return false;
  }
};
const modelOk = (id) => typeof id === 'string' && id.trim() !== '' && !id.startsWith('<');

// The context tokens and the model of the last assistant turn, read from
// the transcript's tail: { tokens, model } (null when that tail holds none).
// Assumption 5B8E2C (§125): only `type: "assistant"` records count (a
// transcript also holds an api-request-shape record naming another model),
// and Claude Code's "<synthetic>" records name no model that counts and
// carry no real usage.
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
  for (let i = lines.length - 1; i >= 0 && (out.tokens === null || out.model === null); i--) {
    if (out.tokens === null && isMarker(lines[i])) break; // compacted since the last usage record
    if (!lines[i].includes('"usage"') && !lines[i].includes('"model"')) continue;
    let rec;
    try {
      rec = JSON.parse(lines[i]);
    } catch {
      continue;
    }
    const m = rec?.message;
    if (rec?.type !== 'assistant' || !m || (typeof m.model === 'string' && m.model.startsWith('<'))) continue;
    const u = m.usage;
    if (out.tokens === null && u) out.tokens = (u.input_tokens || 0) + (u.cache_creation_input_tokens || 0) + (u.cache_read_input_tokens || 0);
    if (out.model === null && modelOk(m.model)) out.model = m.model;
  }
  return out;
}

// Assumption 4K9QWT (§125): the foreman's context growth, from the tail of
// its transcript (2 MB, enough for 20 turns even with big tool results): the
// context size of each assistant turn (the lastTurn formula; records deduped
// by message id, the last one of an id wins; synthetic and usage-less records
// skipped). rate = (newest - oldest) / (turns - 1) over the last 20 turns (all
// of them when fewer). null with fewer than 5 turns or a rate <= 0.
const GROWTH_TAIL = 2 * 1024 * 1024;
export function growth(file) {
  let text;
  try {
    const size = fs.statSync(file).size;
    const fd = fs.openSync(file, 'r');
    const buf = Buffer.alloc(Math.min(size, GROWTH_TAIL));
    fs.readSync(fd, buf, 0, buf.length, size - buf.length);
    fs.closeSync(fd);
    text = buf.toString('utf8');
  } catch {
    return null;
  }
  const sizes = new Map(); // message id (or a counter) -> tokens, in order of first sight
  let anon = 0;
  for (const line of text.split('\n')) {
    if (isMarker(line)) {
      sizes.clear(); // only the turns after the last compaction count (H2D7MQ)
      continue;
    }
    if (!line.includes('"usage"')) continue;
    let rec;
    try {
      rec = JSON.parse(line);
    } catch {
      continue; // also the cut first line of the tail
    }
    const m = rec?.message;
    if (rec?.type !== 'assistant' || !m?.usage || (typeof m.model === 'string' && m.model.startsWith('<'))) continue;
    const u = m.usage;
    sizes.set(m.id || `#${anon++}`, (u.input_tokens || 0) + (u.cache_creation_input_tokens || 0) + (u.cache_read_input_tokens || 0));
  }
  const last = [...sizes.values()].slice(-20);
  if (last.length < 5) return null;
  const rate = (last.at(-1) - last[0]) / (last.length - 1);
  return rate > 0 ? { rate, turns: last.length } : null;
}

export const lastContextTokens = (file) => lastTurn(file).tokens;

// "claude-sonnet-5-5" -> "sonnet"; an id of no known family as it is.
export const familyOf = (id) => String(id || '').match(/opus|sonnet|haiku|fable|mythos/i)?.[0].toLowerCase() || String(id || '');
export const sameModel = (ran, wanted) => !ran || !wanted || familyOf(ran) === familyOf(wanted) || String(ran).includes(wanted);

// The agent's own record next to its transcript: the model the foreman asked
// for (null: none given) and its type (agent-tickets:worker).
// Assumption R8M4TY (§125): a meta with modelNotNamed true means no model was
// named at launch (the agent inherited the foreman's): its model is then not
// "the model asked for", and measure() falls back to settings.models.<role>.
export function metaOf(file) {
  try {
    const m = JSON.parse(fs.readFileSync(file.replace(/\.jsonl$/, '.meta.json'), 'utf8'));
    const named = typeof m.model === 'string' && m.model && m.modelNotNamed !== true;
    return { model: named ? m.model : null, type: typeof m.agentType === 'string' ? m.agentType : null };
  } catch {
    return { model: null, type: null };
  }
}

export const tok = (n) => (n < 1000 ? String(n) : n < 10000 ? `${Math.round(n / 100) / 10}k` : `${Math.round(n / 1000)}k`);

const MAX_OF = { worker: 'worker_context_max', reviewer: 'reviewer_context_max', analyst: 'analyst_context_max' };

// Measures an agent. role: worker, reviewer or analyst (the agent's own
// record names it when the caller does not). Retire (AGT-45): over the role's
// token maximum; or cold (idle past cache_safe_idle_minutes, the prompt cache
// gone: a resume writes the whole context again) with more than
// cold_retire_min_tokens, a small cold agent is cheaper resumed than replaced.
// Assumption T4L9WE: sameTicket (the agent comes back to the ticket it holds
// the knowledge of: a worker's own ticket, a reviewer's) is never cold-retired:
// its context is what a replacement would have to rebuild (42-73k tokens, and
// the state of the work), and one rewrite of at most the role's maximum costs
// less. Only the maximum applies; the cold marker still shows. Cold retire
// stays for an agent about to serve another ticket (a related worker, an analyst).
// A model that differs from the one asked for (the agent's record) or, when
// none was asked, from settings models.<role>, is `mismatch`.
// working: the agent is at work now (agt next WAITs on it): a long tool run
// writes nothing to its transcript, so its idle time says nothing about its
// cache and it is never cold (Assumption W6K3RB); it can still be over the
// token maximum (retired after the job).
export function measure(board, agentId, file = findTranscript(agentId), role = null, now = Date.now(), working = false, sameTicket = false) {
  if (!file) return null;
  const { tokens, model } = lastTurn(file);
  if (tokens === null) return null;
  const meta = metaOf(file);
  const r = role || meta.type?.match(/(worker|reviewer|analyst)$/)?.[1] || 'worker';
  const st = board.settings;
  const window = st.context_window;
  const max = st[MAX_OF[r]];
  let idle = 0;
  try {
    idle = Math.max(0, Math.round((now - fs.statSync(file).mtimeMs) / 60000));
  } catch {}
  const cold = !working && idle > st.cache_safe_idle_minutes;
  const over = tokens > max;
  const coldRetire = cold && !sameTicket && tokens > st.cold_retire_min_tokens;
  const wanted = meta.model || st.models[r];
  return {
    agentId, file, role: r, tokens, window, pct: Math.round((tokens * 1000) / window) / 10, max, idle, cold, model, wanted,
    mismatch: !sameModel(model, wanted),
    retire: over || coldRetire,
    why: over ? `context ${tok(tokens)} tokens is over ${MAX_OF[r]} ${tok(max)} (AGT-45)` : coldRetire ? `idle ${idle} minutes is over cache_safe_idle_minutes ${st.cache_safe_idle_minutes} (its prompt cache is gone) at ${tok(tokens)} tokens, over cold_retire_min_tokens ${tok(st.cold_retire_min_tokens)} (AGT-45b)` : '',
  };
}

// "ctx 87k, idle 12m" (+ cold marker): what a line says of an agent it names.
export const ctxText = (m) => `ctx ${tok(m.tokens)}, idle ${m.idle}m${m.cold && !m.retire ? ', cache cold: the resume writes its context again' : ''}`;

// The foreman's own context (AGT-45a, §125): { tokens, model, soft, hard,
// level: 'ok'|'soft'|'hard' } from the session's transcript, or null when it
// cannot be found (then nothing is said).
// "~3.0k per turn over the last 20 turns, about 30 turns to foreman_context_hard"
// ('' when there is no estimate; at the hard level only the rate).
export function growthText(f) {
  const g = f.growth;
  if (!g) return '';
  const r = Math.round(g.rate);
  const base = `~${r < 1000 ? r : `${(r / 1000).toFixed(1)}k`} per turn over the last ${g.turns} turns`;
  return f.level === 'hard' ? base : `${base}, about ${Math.round((f.hard - f.tokens) / g.rate)} turns to foreman_context_hard`;
}

export function measureForeman(board, who) {
  const file = foremanTranscript(who);
  if (!file) return null;
  const { tokens, model } = lastTurn(file);
  if (tokens === null) return null;
  const st = board.settings;
  const level = tokens > st.foreman_context_hard ? 'hard' : tokens > st.foreman_context_soft ? 'soft' : 'ok';
  return { file, tokens, model, growth: level === 'ok' ? null : growth(file), soft: st.foreman_context_soft, hard: st.foreman_context_hard, level, wanted: st.models.foreman, mismatch: !sameModel(model, st.models.foreman) };
}

// Assumption D4W8KN: how long an agent has worked (ms), from its transcript:
// the time between its consecutive `user` and `assistant` records, except the
// time before a user record that is no tool result: that is a message that
// sends or resumes it, and what lies before it is the agent being idle. A file
// is read on from where the last call stopped; one that shrank, from the start.
// null when there is no such record.
const workSeen = new Map(); // file -> { offset, rest, prev, total }
export const workedMs = (file) => workOf(file)?.worked ?? null;
// { worked, first, calls }: the time at work, when the first of those records
// was written, and how many tool calls it made; null without a record.
export function workOf(file) {
  if (!file) return null;
  let s = workSeen.get(file);
  try {
    const size = fs.statSync(file).size;
    if (!s || size < s.offset) s = { offset: 0, rest: Buffer.alloc(0), prev: null, total: 0, first: null, calls: 0 };
    if (size > s.offset) {
      const fd = fs.openSync(file, 'r');
      const buf = Buffer.alloc(size - s.offset);
      fs.readSync(fd, buf, 0, buf.length, s.offset);
      fs.closeSync(fd);
      const all = Buffer.concat([s.rest, buf]);
      const end = all.lastIndexOf(10) + 1; // a line still being written waits for the next call
      for (const line of all.subarray(0, end).toString('utf8').split('\n')) {
        if (!line.includes('"timestamp"')) continue;
        let r;
        try {
          r = JSON.parse(line);
        } catch {
          continue;
        }
        if (r?.type !== 'assistant' && r?.type !== 'user') continue;
        const at = Date.parse(r.timestamp);
        if (!Number.isFinite(at)) continue;
        const c = r.message?.content;
        if (s.first === null) s.first = at;
        if (r.type === 'assistant' && Array.isArray(c)) s.calls += c.filter((x) => x?.type === 'tool_use').length;
        const sent = r.type === 'user' && !(Array.isArray(c) && c.some((x) => x?.type === 'tool_result'));
        if (s.prev !== null && !sent) s.total += Math.max(0, at - s.prev);
        s.prev = at;
      }
      s.rest = Buffer.from(all.subarray(end));
      s.offset = size;
    }
  } catch {
    return null;
  }
  workSeen.set(file, s);
  return s.prev === null ? null : { worked: s.total, first: s.first, calls: s.calls };
}

// Assumption 7QX4MB: Claude Code deletes old transcripts (cleanupPeriodDays,
// 30 days unless set), so what the viewer says of an agent from its transcript
// is kept on the board in .agent-tickets/context.jsonl, one whole record a
// line: agent, role, model, tokens with the window and the role's maximum of
// that moment, time at work and tool calls (D4W8KN), first and last write. No
// text of the transcript: the file is committed. Written when the agent ends
// (agt subagent-stop) and for past agents by `agt context --backfill`; a line
// is added when something changed, and the last line of an agent counts. The
// viewer reads it only for what the transcript no longer gives; nothing
// decides a retire from it.
export const usageFile = (board) => path.join(board.dir, 'context.jsonl');
export function readUsage(board) {
  const out = new Map();
  let text;
  try {
    text = fs.readFileSync(usageFile(board), 'utf8');
  } catch {
    return out;
  }
  for (const line of text.split('\n')) {
    try {
      const r = JSON.parse(line);
      if (r && typeof r.agent === 'string') out.set(r.agent, r);
    } catch {}
  }
  return out;
}
// true when a line was written. A transcript compacted since its last turn has
// no size to give: the size kept before stays.
export function recordUsage(board, agentId, file = findTranscript(agentId), known = readUsage(board), role = null) {
  if (!file) return false;
  const work = workOf(file);
  if (!work) return false;
  const turn = lastTurn(file);
  const was = known.get(agentId);
  const r = role || metaOf(file).type?.match(/(worker|reviewer|analyst)$/)?.[1] || was?.role || null;
  const same = turn.tokens === null && was;
  const rec = {
    agent: agentId, role: r, model: turn.model ?? was?.model ?? null,
    tokens: same ? was.tokens ?? null : turn.tokens,
    window: same ? was.window ?? null : board.settings.context_window,
    max: same ? was.max ?? null : board.settings[MAX_OF[r] || MAX_OF.worker],
    ...work, at: Math.round(fs.statSync(file).mtimeMs),
  };
  if (was && JSON.stringify(rec) === JSON.stringify(was)) return false;
  fs.appendFileSync(usageFile(board), `${JSON.stringify(rec)}\n`);
  known.set(agentId, rec);
  return true;
}
