// The data of the board tabs past Board: Question, one tab per label kind,
// Agents and Tests (the Tickets tab is snapshot.mjs ticketRows). Computed with the code agt uses (labels.mjs,
// cmd-dod.mjs ownerItems, context.mjs); nothing here writes.
import fs from 'node:fs';
import path from 'node:path';
import * as B from '../core/board.mjs';
import * as T from '../core/ticket.mjs';
import * as L from '../core/labels.mjs';
import { ownerItems, questionNumbers, gapOf } from '../core/cmd-dod.mjs';
import { labelAnswers } from '../core/cmd-board.mjs';
import { gitTry } from '../core/util.mjs';
import { openProject, boardSignature } from './snapshot.mjs';
import { lastStep, lastTokens, lastTurn, modelName, transcriptOf, activity } from './transcript.mjs';
import { runningTests } from '../core/testrun.mjs';

const ms = (t) => (t ? new Date(String(t).replace(' ', 'T')).getTime() : null);
const TICKET_ID = /\b\d{12}(?:-\d+)?\b/g;
export const KINDS = ['TechDebt', 'Gap', 'Decision', 'Assumption', 'Recommendation'];

// ----- code labels -----

// Assumption VB1Q3Y: the viewer scans the board's main tree (the folder
// that holds .agent-tickets/, its git-tracked and untracked files, as agt
// labels does with `git ls-files`, which only reads) only when something
// asks for labels (a page's label tabs, Question, a ticket drawer, Home's
// "need you"), and keeps the scan for 30 to 45 seconds (a random share on
// top, so boards are not scanned at the same moment); a label written in
// the code shows within that time.
const SCAN_TTL = 30000;
const scans = new Map(); // dir -> { at, until, scanned }
export const scanCount = { n: 0 }; // scans made (for the tests)
export function scanOf(p) {
  const hit = scans.get(p.dir);
  if (hit && Date.now() < hit.until) return hit.scanned;
  scanCount.n++;
  const scanned = L.scan(p.dir);
  scans.set(p.dir, { at: Date.now(), until: Date.now() + SCAN_TTL * (1 + Math.random() / 2), scanned });
  return scanned;
}
export const hasScan = (p) => scans.has(p.dir);
const scanStamp = (p) => scans.get(p.dir)?.at || 0;

// Home's "need you" of a board: the open items of the list agt questions
// shows (ownerItems), from the kept label scan; computed again only when a
// board file changed or the scan was made again.
const owed = new Map(); // dir -> { key, n }
export function ownerCount(p) {
  const board = openProject(p);
  const scanned = scanOf(p);
  const key = `${boardSignature(p)}\n${scanStamp(p)}`;
  const hit = owed.get(p.dir);
  if (hit && hit.key === key) return hit.n;
  const n = ownerItems(board, L.check(p.dir, { answered: labelAnswers(board), scanned })).length;
  owed.set(p.dir, { key, n });
  return n;
}

const bodyOf = (l) => {
  const i = l.text.indexOf(': ');
  return i < 0 ? l.text : l.text.slice(i + 2);
};

// Assumption F7ENKG: a TechDebt Shortcut is "due" when its milestone is the
// one in progress, "accepted" when the owner accepted it for good at that
// milestone's gate (named in its gate-passed event), "overdue" otherwise
// when that milestone was reached or its gate passed, and "later" otherwise. A Gap, Assumption or Recommendation is "in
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
  const gates = blog.filter((e) => e.event === 'gate-passed');
  const asked = gapAsks(board);
  // DPT39Y: a Gap asked in a ticket has the number of that one item.
  const numOf = (id) => {
    const q = asked.get(id);
    const ref = q && (nums.has(q) || !nums.has(`L:${id}`)) ? q : `L:${id}`;
    return nums.get(ref);
  };
  const acceptedAtGate = (l) => gates.some((g) => g.id === l.milestone && (g.accepted || []).some((x) => x === `${l.at} ${l.text}` || x.endsWith(` ${l.text}`)));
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
        row.status = m && (m.passed || m.reached) ? (acceptedAtGate(l) ? 'accepted' : 'overdue') : l.milestone === cur?.id ? 'due' : 'later';
      } else row.status = 'planned';
    } else if (l.kind === 'Decision') {
      const i = body.indexOf(' => ');
      Object.assign(row, { origin: l.origin, question: i < 0 ? body : body.slice(0, i), decision: i < 0 ? null : body.slice(i + 4), status: 'decided' });
    } else {
      row.status = queued.has(l.id) ? 'queue' : answered.has(l.id) ? 'answered' : decided.has(l.id) ? 'decided' : 'queue';
      if (answered.has(l.id)) row.words = answered.get(l.id);
      if (numOf(l.id) !== undefined) row.n = numOf(l.id);
    }
    return row;
  });
}

// The open ticket questions asked about a Gap (agt ask --gap): Gap id -> ref.
function gapAsks(board) {
  const out = new Map();
  for (const t of B.loadAll(board, ['backlog', 'todo', 'in_progress', 'review'])) {
    for (const q of T.questions(t)) if (q.status === 'open' && gapOf(q) && !out.has(gapOf(q))) out.set(gapOf(q), `Q:${t.id}:${q.n}`);
  }
  return out;
}

// ----- Question -----

// Assumption YNADMR: the viewer shows the numbers agt questions gave
// (kept on the board log) and gives none itself, since it never writes:
// an item no agt questions has listed yet shows no number. Answered items
// are the ticket questions marked otherwise than open, the owner's choices
// in the ticket logs, and the label answers on the board log.
// Each row carries its columns: name (the Label column: "<Kind> <id>",
// "<ticket> Q<n>", or the ticket of an owner's choice), where (file:line or
// null), item (the text without what name and where already say).
export function questionRows(p) {
  const board = openProject(p);
  const blog = B.readBoardLog(board);
  const nums = questionNumbers(board, blog);
  const c = L.check(p.dir, { answered: labelAnswers(board), scanned: scanOf(p) });
  const labels = new Map(c.labels.map((l) => [l.id, l]));
  const rows = ownerItems(board, c, nums).map((it) => {
    const row = { n: nums.get(it.ref) ?? null, ref: it.ref, kind: it.label ? 'label' : it.choice ? 'choice' : 'question', ticket: it.ticket || (it.choice ? it.ref.split(':')[1] : null), label: it.label ? it.label.id : null, text: it.text, status: 'open' };
    if (it.label) return { ...row, name: `${it.label.kind} ${it.label.id}`, where: it.label.at, item: bodyOf(it.label) };
    if (it.choice) return { ...row, name: row.ticket, where: null, item: it.text.slice(row.ticket.length + 1) };
    return { ...row, q: it.q, gap: it.gap || null, name: `${it.ticket} Q${it.q}`, where: it.at || null, item: it.ask };
  });
  const qnumAt = blog.filter((e) => e.event === 'qnum');
  for (const t of B.loadAll(board)) {
    for (const q of T.questions(t).filter((x) => x.status !== 'open')) {
      const ref = `Q:${t.id}:${q.n}`;
      const g = gapOf(q);
      rows.push({
        n: nums.get(ref) ?? (g ? nums.get(`L:${g}`) : undefined) ?? null, ref, kind: 'question', ticket: t.id, label: null, text: `${t.id} Q${q.n} ${q.text}`, status: q.status, answer: q.sub.join(' '),
        q: q.n, gap: g, name: `${t.id} Q${q.n}`, where: g && labels.get(g) && labels.get(g).kind !== 'Decision' ? labels.get(g).at : null, item: q.text,
      });
    }
    // An owner's choice made: the number its item had is the oldest one
    // given for this ticket's choices before it was made and not yet used.
    const used = new Set();
    for (const e of B.readLog(board, t.id).filter((x) => x.event === 'owner')) {
      const hit = qnumAt.find((q) => q.ref.startsWith(`O:${t.id}:`) && !used.has(q.n) && String(q.t) <= String(e.t));
      if (hit) used.add(hit.n);
      const item = `owner chose ${e.choice}${e.on === 'stopped' ? ' after the ticket stopped' : ''}${(e.unmet || []).length ? ` (unmet Done when ${e.unmet.join(',')})` : ''}`;
      rows.push({
        n: hit ? hit.n : null, ref: hit?.ref || null, kind: 'choice', ticket: t.id, label: null, at: ms(e.t),
        text: `${t.id} ${item}`, status: 'answered', answer: e.words ? `"${e.words}"` : '', name: t.id, where: null, item,
      });
    }
  }
  const open = new Set(c.queue.map((l) => l.id));
  for (const e of blog.filter((x) => x.event === 'label-answer')) {
    // DPT39Y: a label answered with its ticket question shows as that question.
    if (open.has(e.id) || e.via) continue;
    const l = labels.get(e.id);
    rows.push({
      n: nums.get(`L:${e.id}`) ?? null, ref: `L:${e.id}`, kind: 'label', ticket: null, label: e.id, at: ms(e.t),
      text: l ? `${l.kind} ${l.id} ${l.at} ${l.text}` : `label ${e.id} (no longer in the code)`,
      status: !l ? 'gone' : l.kind === 'Decision' ? 'decided' : 'answered', answer: `"${e.words}"`,
      name: l ? `${l.kind} ${l.id}` : `label ${e.id}`, where: l ? l.at : null, item: l ? bodyOf(l) : '(no longer in the code)',
    });
  }
  // Open first, in number order; then the answered ones, newest number first.
  return rows.sort((a, b) => (a.status === 'open') !== (b.status === 'open') ? (a.status === 'open' ? -1 : 1)
    : a.status === 'open' ? (a.n ?? Infinity) - (b.n ?? Infinity) : (b.n ?? -1) - (a.n ?? -1));
}

// ----- Agents -----

// Assumption SBYAWF: an agent is measured again only when its transcript's
// size or modification time changed (a stat first); its context is read
// from the transcript's last 256 KB, as agt context reads the whole file.
export const measureCount = { n: 0 }; // measures made (for the tests)
const measured = new Map(); // agent -> { key, ctx, step }
const statKey = (file) => {
  try {
    const st = fs.statSync(file);
    return `${st.size}:${st.mtimeMs}`;
  } catch {
    return '-';
  }
};
function contextOf(board, tokens) {
  if (tokens === null) return null;
  const { context_window: window, context_limit: limit } = board.settings;
  const pct = Math.round((tokens * 1000) / window) / 10;
  return { pct, tokens, window, limit, retire: pct > limit };
}
// A retired agent is looked at only for its model (its transcript no longer
// grows, so that is one read of its tail for the life of the server).
function lookAt(board, agent, session, since, retired = false) {
  const file = transcriptOf(agent, session);
  const key = `${file}|${file ? statKey(file) : ''}|${since}|${retired}|${board.settings.context_window}|${board.settings.context_limit}`;
  const hit = measured.get(agent);
  if (hit && hit.key === key) return hit;
  measureCount.n++;
  const turn = file ? lastTurn(file) : { tokens: null, model: null };
  const v = retired
    ? { key, ctx: null, step: null, model: turn.model }
    : { key, ctx: contextOf(board, turn.tokens), step: lastStep(file, since), model: turn.model };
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
export const rowsCount = { n: 0 }; // agentRows computed (for the tests)
export function agentRows(p, state, role = null) {
  rowsCount.n++;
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
    const look = lookAt(board, a.agent, a.session, w ? w.working.since || 0 : 0, st === 'retired');
    const ticket = w ? w.id : a.ticket;
    return {
      agent: a.agent, role: a.role, ticket, ticketTitle: titleOf(ticket),
      tickets: a.tickets, served: a.tickets.map((id) => ({ id, title: titleOf(id), status: status.get(id) || null, first: a.firstAt[id] })),
      status: st, since, first: a.first, dispatches: a.dispatches, step: look.step, context: look.ctx, session: a.session,
      model: modelName(look.model), modelId: look.model,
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

// The commit a branch points at, read from the repo's files (no git run);
// null when it cannot be read that way.
function refHead(root, ref) {
  const gitDir = path.join(root, '.git');
  try {
    return fs.readFileSync(path.join(gitDir, ref), 'utf8').trim() || null;
  } catch {}
  try {
    const line = fs.readFileSync(path.join(gitDir, 'packed-refs'), 'utf8').split('\n').find((l) => l.endsWith(` ${ref}`));
    return line ? line.split(' ')[0] : null;
  } catch {
    return null;
  }
}

// Assumption 5KTTPQ: the files changed of an agent are those of the tickets
// it served, whatever its role, since agents change files through Bash too:
// a landed ticket's are the `files` of its `land` events (no git run); a
// ticket in work or review with a branch, `git diff --name-only` of
// <main>...agt/<id> (read-only), run when the agent's detail is asked and
// kept until the branch or main moves. A cancelled ticket, or one with no
// branch yet, has none.
const diffs = new Map(); // branch -> { key, files }
function branchFiles(board, id) {
  const branch = B.branchOf(id);
  const main = board.settings.main_branch;
  const key = `${refHead(board.root, `refs/heads/${branch}`)}|${refHead(board.root, `refs/heads/${main}`)}`;
  const hit = diffs.get(`${board.root}|${branch}`);
  if (hit && hit.key === key && !key.includes('null')) return hit.files;
  const r = gitTry(board.root, '--no-optional-locks', 'diff', '--name-only', `${main}...${branch}`, '--');
  const files = r.code === 0 ? r.out.split('\n').filter((f) => f && !f.startsWith(`${B.BOARD_DIR}/`)) : [];
  diffs.set(`${board.root}|${branch}`, { key, files });
  return files;
}
function filesOf(board, tickets, status) {
  const byPath = new Map();
  for (const id of tickets) {
    const st = status.get(id);
    let files = [];
    if (st === 'done') files = [...new Set(B.readLog(board, id).filter((e) => e.event === 'land').flatMap((e) => e.files || []))];
    else if (st === 'in_progress' || st === 'review') files = branchFiles(board, id);
    for (const f of files) {
      const row = byPath.get(f) || { path: f, tickets: [], landed: [] };
      row.tickets.push(id);
      if (st === 'done') row.landed.push(id);
      byPath.set(f, row);
    }
  }
  return [...byPath.values()].sort((x, y) => x.path.localeCompare(y.path));
}

// What one agent did: the files changed on the tickets it served (from
// git and the board log), and from its transcript the agt commands it ran
// and its latest tool calls, each tagged with its ticket when that can be
// told. null for an agent the board never recorded.
export function agentDetail(p, state, agentId) {
  const board = openProject(p);
  const row = agentRows(p, state).find((a) => a.agent === agentId);
  if (!row) return null;
  const status = new Map(B.listTickets(board).map((t) => [t.id, t.status]));
  const a = collect(board, status).byId.get(agentId);
  const file = transcriptOf(agentId, a.session);
  const act = activity(file);
  const ctx = row.context || (file ? contextOf(board, lastTokens(file)) : null);
  const out = { ...row, context: ctx, transcript: file ? { file, size: act?.size ?? null, truncated: !!act?.truncated, cap: act?.cap ?? null } : null, calls: 0, firstAt: null, lastAt: null, files: filesOf(board, a.tickets, status), agt: [], latest: [], perTicket: {} };
  if (!act) return out;
  if (act.model) Object.assign(out, { model: modelName(act.model), modelId: act.model });
  const tag = (c) => ticketOf(c, a.events, a.tickets);
  const per = {};
  const agt = [];
  for (const c of act.calls) {
    const ticket = tag(c);
    if (ticket) per[ticket] = (per[ticket] || 0) + 1;
    if (c.agt) agt.push({ at: c.at, command: c.agt, full: c.full || null, ticket });
  }
  const place = (c) => (c.file || ['Read'].includes(c.tool) ? placeOf(board, c.text).path : c.text);
  Object.assign(out, {
    calls: act.calls.length, firstAt: act.first, lastAt: act.last, perTicket: per,
    agt: agt.slice(-AGT_MAX).reverse(), agtTotal: agt.length,
    latest: act.calls.slice(-LATEST).reverse().map((c) => ({ at: c.at, tool: c.tool, text: place(c), full: c.full || null, ticket: tag(c) })),
  });
  return out;
}

// ----- Tests (F28, owner's idea #3) -----

// The runs going now (the markers of runs/, testrun.mjs) and the latest
// finished ones: the `test` lines of the ticket logs and the `fulltest`
// lines of the board log, newest first.
// Assumption KGAJ7E: the Tests tab lists the 50 latest finished runs; one
// row per run (a run of specific then fast tests is one row, its parts
// named in it); a ticket run's result is timeout when a part timed out.
export const FINISHED_MAX = 50;
export const runningOf = (p) => runningTests(path.join(p.dir, B.BOARD_DIR, 'runs'));
export function finishedRuns(p) {
  const board = openProject(p);
  const rows = [];
  let names = [];
  try {
    names = fs.readdirSync(board.logDir).filter((n) => n.endsWith('.jsonl'));
  } catch {}
  for (const n of names) {
    const id = n.slice(0, -'.jsonl'.length);
    const lines = B.readLog(board, id);
    if (id === 'board') {
      for (const e of lines) {
        if (e?.event !== 'fulltest') continue;
        rows.push({ at: ms(e.t), ticket: null, milestone: e.milestone || null, kind: 'fulltest', by: e.by || null, result: e.exit === 0 ? 'pass' : e.exit === 124 ? 'timeout' : 'fail', seconds: e.seconds ?? null, failed: [], log: e.log || null, commands: [], commit: e.commit || null });
      }
      continue;
    }
    for (const e of lines) {
      if (e?.event !== 'test') continue;
      const parts = Array.isArray(e.parts) ? e.parts : [];
      const bad = parts.find((x) => x.exit !== 0);
      rows.push({
        at: ms(e.t), ticket: id, milestone: null, kind: e.kind || 'test', by: e.by || null, counts: !!e.counts,
        result: parts.some((x) => x.timedOut) ? 'timeout' : e.exit === 0 ? 'pass' : 'fail',
        seconds: parts.length ? Math.round(parts.reduce((s, x) => s + (x.seconds || 0), 0) * 10) / 10 : null,
        failed: parts.flatMap((x) => x.failed || []), log: (bad || parts.at(-1))?.log || null,
        commands: parts.map((x) => ({ part: x.kind, command: x.command, exit: x.exit, seconds: x.seconds })),
      });
    }
  }
  return rows.filter((r) => Number.isFinite(r.at)).sort((a, b) => b.at - a.at).slice(0, FINISHED_MAX);
}
