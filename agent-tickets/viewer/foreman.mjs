// The foremen of a board alive now, and the size of their context, for the
// top bar. Only reads: the ticket logs, Claude Code's list of running
// sessions, and the tail of a foreman's transcript.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import * as B from '../core/board.mjs';
import { foremanTranscript } from '../core/context.mjs';
import { openProject, boardSignature } from './snapshot.mjs';
import { lastTurn, modelName } from './transcript.mjs';

const ms = (t) => (t ? new Date(String(t).replace(' ', 'T')).getTime() : null);
const claudeDirOf = () => process.env.AGT_CLAUDE_DIR || path.join(os.homedir(), '.claude');

// Assumption 7HV2QD: a foreman of a board is a session that dispatched an
// agent there (the session of an `agent` event, AGT-41, REC-3): only the
// foreman does. So another session in the same folder is not one, and a
// foreman just started, or just handed over to, shows from its first
// dispatch on.
const senders = new Map(); // dir -> { sig, all: Map session -> { dispatches, last } }
function sendersOf(p, board) {
  const sig = boardSignature(p);
  const hit = senders.get(p.dir);
  if (hit && hit.sig === sig) return hit.all;
  const all = new Map();
  let names = [];
  try {
    names = fs.readdirSync(board.logDir).filter((n) => n.endsWith('.jsonl'));
  } catch {}
  for (const n of names) {
    for (const e of B.readLog(board, n.slice(0, -'.jsonl'.length))) {
      if (e?.event !== 'agent' || !e.session) continue;
      const x = all.get(e.session) || { dispatches: 0, last: 0 };
      all.set(e.session, { dispatches: x.dispatches + 1, last: Math.max(x.last, ms(e.t) || 0) });
    }
  }
  senders.set(p.dir, { sig, all });
  return all;
}

// The ids of the sessions running now; null when they cannot be told.
// Assumption 4XN8TC: <claude dir>/sessions/<pid>.json ({ pid, sessionId }) is
// Claude Code's own file, not documented, and may change. When it names no
// session at all, a foreman counts as alive while its transcript was written
// within the last hour (its prompt cache's life).
const QUIET = 60 * 60000;
function running(claudeDir) {
  const dir = path.join(claudeDir, 'sessions');
  let names = [];
  try {
    names = fs.readdirSync(dir).filter((n) => n.endsWith('.json'));
  } catch {
    return null;
  }
  const ids = new Set();
  let known = false;
  for (const n of names) {
    try {
      const { pid, sessionId } = JSON.parse(fs.readFileSync(path.join(dir, n), 'utf8'));
      if (!Number.isInteger(pid) || pid <= 0 || typeof sessionId !== 'string') continue;
      known = true;
      try {
        process.kill(pid, 0); // signal 0: only asks whether it is there
      } catch (e) {
        if (e.code !== 'EPERM') continue;
      }
      ids.add(sessionId);
    } catch {}
  }
  return known ? ids : null;
}

const files = new Map(); // session -> its transcript
const turns = new Map(); // transcript -> { key, turn }
function transcript(session, claudeDir) {
  const hit = files.get(session);
  if (hit && fs.existsSync(hit)) return hit;
  const file = foremanTranscript({ session }, claudeDir);
  if (file) files.set(session, file);
  return file;
}
function turnOf(file, st) {
  const key = `${st.size}:${st.mtimeMs}`;
  const hit = turns.get(file);
  if (hit && hit.key === key) return hit.turn;
  const turn = lastTurn(file);
  turns.set(file, { key, turn });
  return turn;
}

// What the bar shows of one foreman, the same for the demo. level is agt
// next's own (AGT-45a): over foreman_context_soft or _hard. tokens is null
// while nothing was measured (just after /compact).
export function foremanRow({ session, tokens, model, at, dispatches }, settings) {
  const { foreman_context_soft: soft, foreman_context_hard: hard, context_window: window } = settings;
  return { session, tokens, soft, hard, window, level: tokens === null ? null : tokens > hard ? 'hard' : tokens > soft ? 'soft' : 'ok', model: modelName(model), at, dispatches };
}

// The latest active first. More than one: two sessions run this board.
export function foremenOf(p, claudeDir = claudeDirOf()) {
  const board = openProject(p);
  const alive = running(claudeDir);
  const out = [];
  for (const [session, x] of sendersOf(p, board)) {
    if (alive && !alive.has(session)) continue;
    // Without the list only the recent ones are looked for on disk.
    if (!alive && !files.has(session) && Date.now() - x.last > 24 * QUIET) continue;
    const file = transcript(session, claudeDir);
    let st = null;
    try {
      st = file && fs.statSync(file);
    } catch {}
    if (!alive && (!st || Date.now() - st.mtimeMs > QUIET)) continue;
    const turn = st ? turnOf(file, st) : { tokens: null, model: null };
    out.push(foremanRow({ session, ...turn, at: st ? Math.round(st.mtimeMs) : x.last, dispatches: x.dispatches }, board.settings));
  }
  return out.sort((a, b) => b.at - a.at);
}
