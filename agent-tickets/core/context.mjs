// Context limits (AGT-45..48, T-ECON): measured from the token use in an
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

// Assumption 0F3A1D (T-ECON): the foreman's transcript is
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
const modelOk = (id) => typeof id === 'string' && id.trim() !== '' && !id.startsWith('<');

// The context tokens and the model of the last assistant turn, read from
// the transcript's tail: { tokens, model } (null when that tail holds none).
// Assumption 5B8E2C (T-ECON): only `type: "assistant"` records count (a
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

export const lastContextTokens = (file) => lastTurn(file).tokens;

// "claude-sonnet-5-5" -> "sonnet"; an id of no known family as it is.
export const familyOf = (id) => String(id || '').match(/opus|sonnet|haiku|fable|mythos/i)?.[0].toLowerCase() || String(id || '');
export const sameModel = (ran, wanted) => !ran || !wanted || familyOf(ran) === familyOf(wanted) || String(ran).includes(wanted);

// The agent's own record next to its transcript: the model the foreman asked
// for (null: none given) and its type (agent-tickets:worker).
export function metaOf(file) {
  try {
    const m = JSON.parse(fs.readFileSync(file.replace(/\.jsonl$/, '.meta.json'), 'utf8'));
    return { model: typeof m.model === 'string' && m.model ? m.model : null, type: typeof m.agentType === 'string' ? m.agentType : null };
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
// A model that differs from the one asked for (the agent's record) or, when
// none was asked, from settings models.<role>, is `mismatch`.
export function measure(board, agentId, file = findTranscript(agentId), role = null, now = Date.now()) {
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
  const cold = idle > st.cache_safe_idle_minutes;
  const over = tokens > max;
  const coldRetire = cold && tokens > st.cold_retire_min_tokens;
  const wanted = meta.model || st.models[r];
  return {
    agentId, file, role: r, tokens, window, pct: Math.round((tokens * 1000) / window) / 10, max, idle, cold, model, wanted,
    mismatch: !sameModel(model, wanted),
    retire: over || coldRetire,
    why: over ? `context ${tok(tokens)} tokens is over ${MAX_OF[r]} ${tok(max)} (AGT-45)` : coldRetire ? `idle ${idle} minutes is over cache_safe_idle_minutes ${st.cache_safe_idle_minutes} (its prompt cache is gone) at ${tok(tokens)} tokens, over cold_retire_min_tokens ${tok(st.cold_retire_min_tokens)} (AGT-45)` : '',
  };
}

// "ctx 87k, idle 12m" (+ cold marker): what a line says of an agent it names.
export const ctxText = (m) => `ctx ${tok(m.tokens)}, idle ${m.idle}m${m.cold && !m.retire ? ', cache cold: the resume writes its context again' : ''}`;

// The foreman's own context (AGT-45a, T-ECON): { tokens, model, soft, hard,
// level: 'ok'|'soft'|'hard' } from the session's transcript, or null when it
// cannot be found (then nothing is said).
export function measureForeman(board, who) {
  const file = foremanTranscript(who);
  if (!file) return null;
  const { tokens, model } = lastTurn(file);
  if (tokens === null) return null;
  const st = board.settings;
  const level = tokens > st.foreman_context_hard ? 'hard' : tokens > st.foreman_context_soft ? 'soft' : 'ok';
  return { file, tokens, model, soft: st.foreman_context_soft, hard: st.foreman_context_hard, level, wanted: st.models.foreman, mismatch: !sameModel(model, st.models.foreman) };
}
