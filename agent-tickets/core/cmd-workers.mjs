// Workers (AGT-40..43, §119): every worker recorded on the board, what it
// served, whether it is at work now, and its context use. Shared by
// `agt workers` and the DOD/WORK lines of `agt next`.
import * as B from './board.mjs';
import { stateOf } from './state.mjs';
import { measure, tok, ctxText } from './context.mjs';

// A ticket in a few words: its id and the prefix of the first rule code in
// its title (FRM-03 gives FRM), else its title cut to 40 characters.
export function ticketTag(t) {
  const code = String(t.title || '').match(/\b([A-Z]{2,4})-\d+/);
  if (code) return `${t.id} ${code[1]}`;
  const title = String(t.title || '').replace(/\s+/g, ' ').trim();
  return `${t.id} ${title.length > 40 ? `${title.slice(0, 39)}…` : title}`;
}

// Assumption XQ3NTG: §119. A worker is busy while it is recorded at work on a
// ticket (the same test as WAIT); otherwise it is idle, even when its own
// ticket may come back to it later (AGT-43). It is retired once a later
// worker was recorded over it with --retire, or when measure() says retire
// (over worker_context_max, or cold and large). A worker with no transcript
// found is not measured: it counts as under the limit and shows `?` tokens.
// Every worker recorded on any ticket, newest activity first:
// { agent, tickets: [ticket, newest first], last, busyOn, retired, m }.
// measure(agent) is the caller's (memoised) measure.
// Assumption 2PQ7ZB: Claude Code can resume a subagent only inside the foreman session
// that started it; after /clear (a handoff) the new session finds "No transcript found
// for agent ID". An agent whose record carries another session id than the current one
// is therefore not resumable. A record without a session id (older boards) or an
// unknown current session keeps the old behaviour.
export const foreignSession = (recorded, current) => !!(recorded && current && recorded !== current);
export const currentSession = (who = {}) => who.session || process.env.CLAUDE_CODE_SESSION_ID || process.env.CLAUDE_SESSION_ID || null;

export function workerIndex(board, measureOf = (a, role, working) => measure(board, a, undefined, role, Date.now(), working), session = null) {
  const all = B.loadAll(board);
  const byId = new Map(all.map((t) => [t.id, t]));
  const ws = new Map();
  const retired = new Set();
  for (const t of all) {
    B.readLog(board, t.id).forEach((e, i) => {
      if (e.event !== 'agent' || e.role !== 'worker') return;
      if (e.retired) retired.add(e.retired);
      const w = ws.get(e.agent) || { agent: e.agent, at: new Map(), last: '', session: null };
      const at = `${e.t || ''}#${String(i).padStart(6, '0')}`;
      w.at.set(t.id, at);
      if (at > w.last) { w.last = at; w.session = e.session || null; }
      ws.set(e.agent, w);
    });
  }
  const busy = new Map();
  for (const t of all.filter((x) => ['todo', 'in_progress', 'review'].includes(x.status))) {
    const s = stateOf(board, t);
    if (s.working && s.actor === 'worker' && s.worker) busy.set(s.worker, t.id);
  }
  return [...ws.values()].map((w) => {
    const m = measureOf(w.agent, 'worker', busy.has(w.agent)); // a worker at work is never cold (§125)
    return {
      agent: w.agent,
      tickets: [...w.at.entries()].sort((a, b) => b[1].localeCompare(a[1])).map(([id]) => byId.get(id)),
      last: w.last,
      busyOn: busy.get(w.agent) || null,
      retired: retired.has(w.agent) || !!m?.retire,
      // Assumption 2PQ7ZB: an agent recorded under another foreman session cannot be resumed.
      foreign: foreignSession(w.session, session),
      m,
    };
  }).sort((a, b) => b.last.localeCompare(a.last) || a.agent.localeCompare(b.agent));
}

export const ctxOf = (w) => (w.m ? tok(w.m.tokens) : '?');
export const isFree = (w) => !w.busyOn && !w.retired && !w.foreign;

// `agt workers`: one line per worker, nothing else.
export function workers() {
  const board = B.openBoard();
  const list = workerIndex(board, undefined, currentSession());
  if (!list.length) return console.log('NO-WORKERS no worker is recorded on this board');
  for (const w of list) {
    const how = w.busyOn ? `busy on ${w.busyOn}` : w.retired ? 'retired' : w.foreign ? 'from an earlier foreman session (cannot be resumed)' : 'idle';
    console.log(`WORKER ${w.agent} ${how} ctx ${ctxOf(w)}${w.m && !w.busyOn ? `, idle ${w.m.idle}m${w.m.cold ? ' (cold)' : ''}` : ''} tickets: ${w.tickets.map(ticketTag).join(', ')}`);
  }
}
