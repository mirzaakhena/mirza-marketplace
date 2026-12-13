// The data of the board tabs past Board: History, Question, one tab per
// label kind, and Agents. Computed with the code agt uses (labels.mjs,
// cmd-dod.mjs ownerItems, context.mjs); nothing here writes.
import fs from 'node:fs';
import path from 'node:path';
import * as B from '../core/board.mjs';
import * as T from '../core/ticket.mjs';
import * as L from '../core/labels.mjs';
import { ownerItems, questionNumbers } from '../core/cmd-dod.mjs';
import { labelAnswers } from '../core/cmd-board.mjs';
import { measure } from '../core/context.mjs';
import { openProject } from './snapshot.mjs';
import { lastStep, transcriptOf, activity } from './transcript.mjs';

const ms = (t) => (t ? new Date(String(t).replace(' ', 'T')).getTime() : null);
const TICKET_ID = /\b\d{12}(?:-\d+)?\b/g;
export const KINDS = ['TechDebt', 'Gap', 'Decision', 'Assumption', 'Recommendation'];

// ----- History (F58) -----

// One row per landed ticket: when it landed, how long from its first
// `start` to its last `land`, how often it was rejected or sent back by
// land, and whether its DoD was ever returned.
export function history(p) {
  const board = openProject(p);
  const rows = [];
  for (const t of B.loadAll(board, ['done'])) {
    const log = B.readLog(board, t.id);
    const land = log.filter((e) => e.event === 'land').at(-1);
    const start = log.find((e) => e.event === 'start');
    const landed = ms(land?.t);
    const started = ms(start?.t);
    rows.push({
      id: t.id, title: t.title, type: t.fm.type || 'task', light: !!t.fm.light, milestone: t.fm.milestone || null,
      landed, started, took: landed && started ? landed - started : null,
      rejected: log.filter((e) => e.event === 'verdict' && e.result !== 'pass').length,
      landBacks: log.filter((e) => e.event === 'land-back').length,
      dodReturned: log.filter((e) => e.event === 'dod-verdict' && e.result === 'return').length,
    });
  }
  return rows.sort((a, b) => (b.landed || 0) - (a.landed || 0) || b.id.localeCompare(a.id));
}

// ----- code labels -----

// Assumption VB1Q3Y: the viewer scans the board's main tree (the folder
// that holds .agent-tickets/, its git-tracked and untracked files, as agt
// labels does with `git ls-files`, which only reads) once and keeps the
// scan for 5 seconds; a page asking within that time gets the kept scan.
const SCAN_TTL = 5000;
const scans = new Map(); // dir -> { at, scanned }
export function scanOf(p) {
  const hit = scans.get(p.dir);
  if (hit && Date.now() - hit.at < SCAN_TTL) return hit.scanned;
  const scanned = L.scan(p.dir);
  scans.set(p.dir, { at: Date.now(), scanned });
  return scanned;
}
export const hasScan = (p) => scans.has(p.dir);

const bodyOf = (l) => {
  const i = l.text.indexOf(': ');
  return i < 0 ? l.text : l.text.slice(i + 2);
};

// Assumption F7ENKG: a TechDebt Shortcut is "due" when its milestone is the
// one in progress, "overdue" when that milestone was reached or its gate
// passed, and "later" otherwise. A Gap, Assumption or Recommendation is "in
// owner queue" until the owner answers, "answered" once agt answer
// recorded the owner's words, "decided" once a Decision with its id is in
// the code.
export function labelRows(p) {
  const board = openProject(p);
  const blog = B.readBoardLog(board);
  const c = L.check(p.dir, { answered: labelAnswers(board), scanned: scanOf(p) });
  const nums = questionNumbers(board, blog);
  const all = B.loadAll(board);
  const mss = B.milestones(board, all);
  const cur = B.currentMilestone(board, mss);
  const queued = new Set(c.queue.map((l) => l.id));
  const answered = new Map(c.answered.map((l) => [l.id, l.words]));
  const decided = new Set(c.labels.filter((l) => l.kind === 'Decision').map((l) => l.id));
  return c.labels.map((l) => {
    const [file, line] = [l.at.slice(0, l.at.lastIndexOf(':')), Number(l.at.slice(l.at.lastIndexOf(':') + 1))];
    const body = bodyOf(l);
    const row = {
      kind: l.kind, id: l.id || null, at: l.at, file, line, text: body,
      refs: l.id ? c.refs.filter((r) => r.id === l.id && r.at !== l.at).map((r) => r.at) : [],
      tickets: [...new Set(body.match(TICKET_ID) || [])],
    };
    if (l.kind === 'TechDebt') {
      Object.assign(row, { debt: l.debt, layer: l.layer || null, milestone: l.milestone || null });
      if (l.debt === 'Shortcut') {
        const m = mss.find((x) => x.id === l.milestone);
        row.milestoneTitle = m?.title || '';
        row.status = m && (m.passed || m.reached) ? 'overdue' : l.milestone === cur?.id ? 'due' : 'later';
      } else row.status = 'planned';
    } else if (l.kind === 'Decision') {
      const i = body.indexOf(' => ');
      Object.assign(row, { origin: l.origin, question: i < 0 ? body : body.slice(0, i), decision: i < 0 ? null : body.slice(i + 4), status: 'decided' });
    } else {
      row.status = queued.has(l.id) ? 'queue' : answered.has(l.id) ? 'answered' : decided.has(l.id) ? 'decided' : 'queue';
      if (answered.has(l.id)) row.words = answered.get(l.id);
      if (nums.has(`L:${l.id}`)) row.n = nums.get(`L:${l.id}`);
    }
    return row;
  });
}

// ----- Question -----

// Assumption YNADMR: the viewer shows the numbers agt questions gave
// (kept on the board log) and gives none itself, since it never writes:
// an item no agt questions has listed yet shows no number. Answered items
// are the ticket questions marked otherwise than open, the owner's choices
// in the ticket logs, and the label answers on the board log.
export function questionRows(p) {
  const board = openProject(p);
  const blog = B.readBoardLog(board);
  const nums = questionNumbers(board, blog);
  const c = L.check(p.dir, { answered: labelAnswers(board), scanned: scanOf(p) });
  const kindOf = (ref) => ({ Q: 'question', O: 'choice', L: 'label' }[ref[0]]);
  const rows = ownerItems(board, c).map((it) => ({
    n: nums.get(it.ref) ?? null, ref: it.ref, kind: kindOf(it.ref), ticket: it.ref[0] === 'L' ? null : it.ref.split(':')[1],
    label: it.ref[0] === 'L' ? it.ref.slice(2) : null, text: it.text, status: 'open',
  }));
  const qnumAt = blog.filter((e) => e.event === 'qnum');
  for (const t of B.loadAll(board)) {
    for (const q of T.questions(t).filter((x) => x.status !== 'open')) {
      const ref = `Q:${t.id}:${q.n}`;
      rows.push({ n: nums.get(ref) ?? null, ref, kind: 'question', ticket: t.id, text: `${t.id} Q${q.n} ${q.text}`, status: q.status, answer: q.sub.join(' ') });
    }
    // An owner's choice made: the number its item had is the oldest one
    // given for this ticket's choices before it was made and not yet used.
    const used = new Set();
    for (const e of B.readLog(board, t.id).filter((x) => x.event === 'owner')) {
      const hit = qnumAt.find((q) => q.ref.startsWith(`O:${t.id}:`) && !used.has(q.n) && String(q.t) <= String(e.t));
      if (hit) used.add(hit.n);
      rows.push({
        n: hit ? hit.n : null, ref: hit?.ref || null, kind: 'choice', ticket: t.id, at: ms(e.t),
        text: `${t.id} owner chose ${e.choice}${e.on === 'stopped' ? ' after the ticket stopped' : ''}${(e.unmet || []).length ? ` (unmet Done when ${e.unmet.join(',')})` : ''}`,
        status: 'answered', answer: e.words ? `"${e.words}"` : '',
      });
    }
  }
  const labels = new Map(c.labels.map((l) => [l.id, l]));
  const open = new Set(c.queue.map((l) => l.id));
  for (const e of blog.filter((x) => x.event === 'label-answer')) {
    if (open.has(e.id)) continue;
    const l = labels.get(e.id);
    rows.push({
      n: nums.get(`L:${e.id}`) ?? null, ref: `L:${e.id}`, kind: 'label', ticket: null, label: e.id, at: ms(e.t),
      text: l ? `${l.kind} ${l.id} ${l.at} ${l.text}` : `label ${e.id} (no longer in the code)`,
      status: !l ? 'gone' : l.kind === 'Decision' ? 'decided' : 'answered', answer: `"${e.words}"`,
    });
  }
  // Open first, in number order; then the answered ones, newest number first.
  return rows.sort((a, b) => (a.status === 'open') !== (b.status === 'open') ? (a.status === 'open' ? -1 : 1)
    : a.status === 'open' ? (a.n ?? Infinity) - (b.n ?? Infinity) : (b.n ?? -1) - (a.n ?? -1));
}

// ----- Agents -----

// Measuring reads transcripts: kept per agent for 10 seconds.
const AGENT_TTL = 10000;
const measured = new Map(); // agent -> { at, ctx, step }
function lookAt(board, agent, session, since) {
  const hit = measured.get(agent);
  if (hit && Date.now() - hit.at < AGENT_TTL) return hit;
  const file = transcriptOf(agent, session);
  let ctx = null;
  try {
    ctx = file && fs.existsSync(file) ? measure(board, agent, file) : null;
  } catch {}
  const v = { at: Date.now(), ctx: ctx && { pct: ctx.pct, tokens: ctx.tokens, window: ctx.window, limit: ctx.limit, retire: ctx.retire }, step: lastStep(file, since) };
  measured.set(agent, v);
  return v;
}

// Assumption ZKW6TF: every agent named by an `agent` event of a ticket log
// or the board log. It is "at work" when it is the agent agt next would
// WAIT on (the board's working agent of a ticket); "retired" when a later
// `agent --retire` replaced it, when it is a reviewer whose tickets are all
// done or cancelled (a reviewer serves one ticket), or an analyst recorded
// before the newest analyst; "idle" otherwise. The ticket it serves is the
// last one it was recorded on. The board does not record when an analyst
// works, so an analyst is never "at work".
function collect(board, status) {
  const byId = new Map();
  const retired = new Set();
  const note = (e, ticket) => {
    if (!e.agent) return;
    if (e.retired) retired.add(e.retired);
    const a = byId.get(e.agent) || { agent: e.agent, role: e.role, tickets: [], first: ms(e.t), last: 0, session: null, dispatches: 0, events: [] };
    a.role = e.role;
    a.dispatches++;
    a.events.push({ at: ms(e.t), ticket });
    if (ms(e.t) >= a.last) Object.assign(a, { last: ms(e.t), session: e.session || a.session, ticket: ticket || a.ticket || null });
    if (ticket && !a.tickets.includes(ticket)) a.tickets.push(ticket);
    byId.set(e.agent, a);
  };
  for (const e of B.readBoardLog(board).filter((x) => x.event === 'agent')) note(e, null);
  for (const id of status.keys()) for (const e of B.readLog(board, id).filter((x) => x.event === 'agent')) note(e, id);
  for (const a of byId.values()) {
    a.events.sort((x, y) => (x.at || 0) - (y.at || 0));
    // every ticket it served, in the order of its first dispatch there
    const firstAt = (id) => Math.min(...a.events.filter((e) => e.ticket === id).map((e) => e.at || 0));
    a.tickets.sort((x, y) => firstAt(x) - firstAt(y) || x.localeCompare(y));
    a.firstAt = Object.fromEntries(a.tickets.map((id) => [id, firstAt(id)]));
  }
  return { byId, retired };
}

// The rows of the Agents tab; `role` keeps only the agents of that role.
export function agentRows(p, state, role = null) {
  const board = openProject(p);
  const status = new Map(B.listTickets(board).map((t) => [t.id, t.status]));
  const { byId, retired } = collect(board, status);
  const titleOf = (id) => (state.tickets.find((t) => t.id === id) || {}).title || null;
  const working = new Map(state.tickets.filter((t) => t.working).map((t) => [t.working.agent, t]));
  const analysts = [...byId.values()].filter((a) => a.role === 'analyst').sort((a, b) => b.last - a.last);
  return [...byId.values()].filter((a) => !role || a.role === role).map((a) => {
    const w = working.get(a.agent);
    const closed = a.tickets.length && a.tickets.every((id) => B.CLOSED.includes(status.get(id)));
    const st = w ? 'working' : retired.has(a.agent) || (a.role === 'reviewer' && closed) || (a.role === 'analyst' && analysts[0] !== a) ? 'retired' : 'idle';
    const since = w ? w.working.since : a.last;
    const look = st === 'retired' ? { ctx: null, step: null } : lookAt(board, a.agent, a.session, w ? w.working.since || 0 : 0);
    const ticket = w ? w.id : a.ticket;
    return {
      agent: a.agent, role: a.role, ticket, ticketTitle: titleOf(ticket),
      tickets: a.tickets, served: a.tickets.map((id) => ({ id, title: titleOf(id), status: status.get(id) || null, first: a.firstAt[id] })),
      status: st, since, first: a.first, dispatches: a.dispatches, step: look.step, context: look.ctx, session: a.session,
    };
  }).sort((a, b) => ({ working: 0, idle: 1, retired: 2 }[a.status] - { working: 0, idle: 1, retired: 2 }[b.status]) || b.since - a.since);
}

// ----- one agent's detail -----

const LATEST = 30;
const AGT_MAX = 100;
const SLACK = 2000;
// Assumption 7J1YD9: the ticket a tool call belongs to is the one whose
// `agent` event for this agent is the latest at or before the call (2 s of
// slack, the log keeps whole seconds); when events of two tickets share
// that moment, or the call precedes every event, it is left untagged. A
// call whose input names exactly one of the agent's tickets (a worktree
// path, `agt submit <id>`) belongs to that ticket whatever the time says.
function ticketOf(call, events, tickets) {
  const named = tickets.filter((id) => call.mentions.includes(id) && !tickets.some((o) => o !== id && o.startsWith(id) && call.mentions.includes(o)));
  if (named.length === 1) return named[0];
  if (!call.at) return null;
  const before = events.filter((e) => e.ticket && e.at && e.at <= call.at + SLACK);
  if (!before.length) return null;
  const last = before.at(-1);
  const near = new Set(before.filter((e) => last.at - e.at < SLACK).map((e) => e.ticket));
  return near.size === 1 ? last.ticket : null;
}

// A path in the board's repo or one of its ticket worktrees, shown relative.
function placeOf(board, file) {
  const wt = board.wtRoot + path.sep;
  if (file.startsWith(wt)) {
    const [id, ...rest] = file.slice(wt.length).split(path.sep);
    return { path: rest.join('/') || id, worktree: id };
  }
  if (file.startsWith(board.root + path.sep)) return { path: path.relative(board.root, file).split(path.sep).join('/'), worktree: null };
  return { path: file, worktree: null };
}

// What one agent did, from its transcript: the files it changed (Edit,
// Write, MultiEdit, NotebookEdit), the agt commands it ran, its latest tool
// calls, each tagged with its ticket when that can be told. null for an
// agent the board never recorded.
export function agentDetail(p, state, agentId) {
  const board = openProject(p);
  const row = agentRows(p, state).find((a) => a.agent === agentId);
  if (!row) return null;
  const status = new Map(B.listTickets(board).map((t) => [t.id, t.status]));
  const a = collect(board, status).byId.get(agentId);
  const file = transcriptOf(agentId, a.session);
  const act = activity(file);
  let ctx = row.context;
  if (!ctx && file) {
    try {
      const m = measure(board, agentId, file);
      ctx = m && { pct: m.pct, tokens: m.tokens, window: m.window, limit: m.limit, retire: m.retire };
    } catch {}
  }
  const out = { ...row, context: ctx, transcript: file ? { file, size: act?.size ?? null, truncated: !!act?.truncated, cap: act?.cap ?? null } : null, calls: 0, firstAt: null, lastAt: null, files: [], agt: [], latest: [], perTicket: {} };
  if (!act) return out;
  const tag = (c) => ticketOf(c, a.events, a.tickets);
  const files = new Map();
  const per = {};
  const agt = [];
  for (const c of act.calls) {
    const ticket = tag(c);
    if (ticket) per[ticket] = (per[ticket] || 0) + 1;
    if (c.file) {
      const pl = placeOf(board, c.file);
      const key = `${pl.worktree || ''}|${pl.path}`;
      const f = files.get(key) || { path: pl.path, worktree: pl.worktree, edits: 0, tickets: [], last: null };
      f.edits += c.edits;
      f.last = c.at;
      const t = pl.worktree && a.tickets.includes(pl.worktree) ? pl.worktree : ticket;
      if (t && !f.tickets.includes(t)) f.tickets.push(t);
      files.set(key, f);
    }
    if (c.agt) agt.push({ at: c.at, command: c.agt, ticket });
  }
  const place = (c) => (c.file || ['Read'].includes(c.tool) ? placeOf(board, c.text).path : c.text);
  Object.assign(out, {
    calls: act.calls.length, firstAt: act.first, lastAt: act.last, perTicket: per,
    files: [...files.values()].sort((x, y) => y.edits - x.edits || x.path.localeCompare(y.path)),
    agt: agt.slice(-AGT_MAX).reverse(), agtTotal: agt.length,
    latest: act.calls.slice(-LATEST).reverse().map((c) => ({ at: c.at, tool: c.tool, text: place(c), ticket: tag(c) })),
  });
  return out;
}
