// The data of the board tabs past Board: Question, one tab per label kind,
// Agents and Tests (the Tickets tab is snapshot.mjs ticketRows). Computed with the code agt uses (labels.mjs,
// cmd-dod.mjs ownerItems, context.mjs); nothing here writes.
import { readUsage, workedMs } from '../core/context.mjs';
import fs from 'node:fs';
import path from 'node:path';
import * as B from '../core/board.mjs';
import * as T from '../core/ticket.mjs';
import * as L from '../core/labels.mjs';
import * as QF from '../core/questions.mjs';
import { ownerItems, ownerGroups, groupOf, gapOf } from '../core/cmd-dod.mjs';
import { labelAnswers } from '../core/cmd-board.mjs';
import { gitTry } from '../core/util.mjs';
import { openProject, boardSignature } from './snapshot.mjs';
import { lastStep, lastTokens, lastTurn, modelName, transcriptOf, activity } from './transcript.mjs';
import { runningTests, newCount, countLines, countsOf } from '../core/testrun.mjs';

const ms = (t) => (t ? new Date(String(t).replace(' ', 'T')).getTime() : null);
const TICKET_ID = /(?<!MS-)\b\d{12}\b/g; // TKT-19; not the digits of a milestone id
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

// What is computed from the board files and the kept label scan is kept
// too, and computed again only when a board file changed or the scan was
// made again: every page asks for it, a page of rows at a time.
export const keptCount = { n: 0 }; // computed (for the tests)
function kept(make) {
  const all = new Map(); // dir -> { key, value }
  return (p) => {
    scanOf(p);
    const key = `${scanStamp(p)}\n${boardSignature(p)}`;
    const hit = all.get(p.dir);
    if (hit && hit.key === key) return hit.value;
    keptCount.n++;
    const value = make(p);
    all.set(p.dir, { key, value });
    return value;
  };
}

// Home's "need you" of a board: the open items of the list agt questions
// shows (ownerItems), in its two groups (ownerGroups): { holds, review },
// from the kept label scan.
export const ownerCount = kept((p) => {
  const board = openProject(p);
  const scanned = scanOf(p);
  const g = ownerGroups(ownerItems(board, L.check(p.dir, { answered: labelAnswers(board), scanned })));
  // §126: a question waiting for an answer needs the owner, whether a ticket waits on it or not.
  return { holds: g.holds.length + g.waiting.length, review: g.review.length };
});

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
export const labelRows = kept((p) => {
  const board = openProject(p);
  const blog = B.readBoardLog(board);
  const c = L.check(p.dir, { answered: labelAnswers(board), scanned: scanOf(p) });
  const all = B.loadAll(board);
  const mss = B.milestones(board, all);
  const cur = B.currentMilestone(board, mss);
  const queued = new Set(c.queue.map((l) => l.id));
  const answered = new Map(c.answered.map((l) => [l.id, l.words]));
  const decided = new Set(c.labels.filter((l) => l.kind === 'Decision').map((l) => l.id));
  const gates = blog.filter((e) => e.event === 'gate-passed');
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
    }
    return row;
  });
});

// ----- Question -----

// §121: no numbers; a row is named by its copyId, the id agt questions
// and agt answer use. Answered items
// are the ticket questions marked otherwise than open, the owner's choices
// in the ticket logs, and the label answers on the board log.
// Each row carries its columns: name (the Label column: "<Kind> <id>",
// "<ticket> Q<n>", or the ticket of an owner's choice), where (file:line or
// null), item (the text without what name and where already say), and
// copyId (qCopyId): the one identifier the owner copies to name the row.
// Assumption 9JBJQT: the copied identifier of a Question row is the label
// id for a code label and for a Gap asked in a ticket (one item, OWN-19),
// "<ticket> Q<n>" for a ticket question without a label, the ticket id for
// an owner's choice, and the milestone id for a gate.
export const qCopyId = (r) => r.file || r.gap || r.label || (r.kind === 'gate' ? r.milestone : r.kind === 'choice' ? r.ticket : r.kind === 'question' ? `${r.ticket} Q${r.q}` : null);
export const questionRows = kept((p) => {
  const board = openProject(p);
  const blog = B.readBoardLog(board);
  const c = L.check(p.dir, { answered: labelAnswers(board), scanned: scanOf(p) });
  const labels = new Map(c.labels.map((l) => [l.id, l]));
  // PG5BBP: an open row says its group (holds: a ticket waits on it;
  // review: a label to review); an owner's choice reads in the owner's
  // words (item), with the agt command for the foreman (cmd).
  const rows = ownerItems(board, c).map((it) => {
    const row = { ref: it.ref, kind: it.label ? 'label' : it.choice ? 'choice' : it.gate ? 'gate' : 'question', group: groupOf(it), ticket: it.ticket || null, title: it.title || null, label: it.label ? it.label.id : null, text: it.text, status: 'open' };
    // §126: a question file, open or answered and not yet a ticket.
    if (it.file) return { ...row, file: it.id, gap: it.gap, q: it.q, name: it.id, where: it.at, item: it.ask, detail: it.file.detail, status: it.state === 'to-ticket' ? 'to-ticket' : 'open', answer: it.file.answer, at: null };
    // 23JXDZ: a milestone gate waiting for the owner.
    if (it.gate) return { ...row, milestone: it.gate, name: it.title ? `${it.title} (${it.gate})` : it.gate, where: null, item: it.words, cmd: it.cmd };
    if (it.label) return { ...row, name: `${it.label.kind} ${it.label.id}`, where: it.label.at, item: bodyOf(it.label) };
    if (it.choice) return { ...row, on: it.on, name: row.ticket, where: null, item: it.words, cmd: it.text.slice(row.ticket.length + 1) };
    return { ...row, q: it.q, gap: it.gap || null, name: `${it.ticket} Q${it.q}`, where: it.at || null, item: it.ask };
  });
  const all = B.loadAll(board);
  for (const t of all) {
    const tlog = B.readLog(board, t.id);
    const answeredAt = new Map(tlog.filter((e) => e.event === 'answer').map((e) => [e.n, ms(e.t)]));
    for (const q of T.questions(t).filter((x) => x.status !== 'open' && !QF.refOf(x))) {
      const ref = `Q:${t.id}:${q.n}`;
      const g = gapOf(q);
      rows.push({
        ref, kind: 'question', ticket: t.id, title: t.title, label: null, at: answeredAt.get(q.n) ?? null, text: `${t.id} Q${q.n} ${q.text}`, status: q.status, answer: q.sub.join(' '),
        q: q.n, gap: g, name: `${t.id} Q${q.n}`, where: g && labels.get(g) && labels.get(g).kind !== 'Decision' ? labels.get(g).at : null, item: q.text,
      });
    }
    // An owner's choice made.
    for (const e of tlog.filter((x) => x.event === 'owner')) {
      const item = `owner chose ${e.choice}${e.on === 'stopped' ? ' after the ticket stopped' : ''}${(e.unmet || []).length ? ` (unmet Done when ${e.unmet.join(',')})` : ''}`;
      rows.push({
        ref: `O:${t.id}:${e.on || 'choice'}:${e.t}`, kind: 'choice', ticket: t.id, title: t.title, label: null, at: ms(e.t),
        text: `${t.id} ${item}`, status: 'answered', answer: e.words ? `"${e.words}"` : '', name: t.id, where: null, item,
      });
    }
  }
  // §126: a question that is done (it has a ticket, or needs none) is history.
  const answeredOn = new Map(blog.filter((e) => e.event === 'question-answer').map((e) => [e.id, ms(e.t)]));
  for (const f of QF.loadAll(board)) {
    const state = QF.stateWord(f);
    if (state !== 'ticketed' && state !== 'no-ticket') continue;
    if (!f.answered || rows.some((r) => r.file === f.id && r.status !== 'answered')) continue;
    const t = f.tickets.length ? all.find((x) => x.id === f.tickets[0]) : null;
    rows.push({ ref: `N:${f.id}`, kind: 'question', file: f.id, ticket: t ? t.id : null, title: t ? t.title : null, label: null, at: answeredOn.get(f.id) ?? null, text: `${f.id} ${f.text}`, status: 'answered', answer: `${f.answer}${state === 'no-ticket' ? ' · no ticket needed' : ''}`, gap: f.gap ? f.id : null, name: f.id, where: f.gap && labels.get(f.id) && labels.get(f.id).kind !== 'Decision' ? labels.get(f.id).at : null, item: f.text, detail: f.detail });
  }
  const open = new Set(c.queue.map((l) => l.id));
  for (const e of blog.filter((x) => x.event === 'label-answer')) {
    // DPT39Y: a label answered with its ticket question shows as that question.
    if (open.has(e.id) || e.via) continue;
    const l = labels.get(e.id);
    rows.push({
      ref: `L:${e.id}`, kind: 'label', ticket: null, label: e.id, at: ms(e.t),
      text: l ? `${l.kind} ${l.id} ${l.at} ${l.text}` : `label ${e.id} (no longer in the code)`,
      status: !l ? 'gone' : l.kind === 'Decision' ? 'decided' : 'answered', answer: `"${e.words}"`,
      name: l ? `${l.kind} ${l.id}` : `label ${e.id}`, where: l ? l.at : null, item: l ? bodyOf(l) : '(no longer in the code)',
    });
  }
  // A gate the owner passed: answered, with the owner's words.
  const msTitle = new Map(B.milestones(board, all).map((m) => [m.id, m.title]));
  for (const e of blog.filter((x) => x.event === 'gate-passed')) {
    const name = msTitle.get(e.id) ? `${msTitle.get(e.id)} (${e.id})` : e.id;
    rows.push({
      ref: `G:${e.id}`, kind: 'gate', ticket: null, title: msTitle.get(e.id) || null, label: null, milestone: e.id, at: ms(e.t),
      text: `${name}: gate passed`, status: 'answered', answer: e.words ? `"${e.words}"` : '', name, where: null, item: 'gate passed',
    });
  }
  for (const r of rows) r.copyId = qCopyId(r);
  // Assumption KPNAES: §121. Without numbers, open rows come in the order
  // agt questions lists them; the answered ones newest first by the time
  // the answer was recorded (a ticket question by its answer event in the
  // ticket log), those without a time last.
  const when = (r) => (typeof r.at === 'number' && !Number.isNaN(r.at) ? r.at : -1);
  const isOpen = (r) => r.status === 'open' || r.status === 'to-ticket';
  const done = rows.filter((r) => !isOpen(r)).map((r, i) => [r, i]).sort((x, y) => when(y[0]) - when(x[0]) || x[1] - y[1]).map(([r]) => r);
  return [...rows.filter(isOpen), ...done];
});

// ----- Agents -----

// Assumption SBYAWF: an agent is measured again only when its transcript's
// size or modification time changed (a stat first); its context is read
// from the transcript's last 256 KB, as agt context reads the whole file.
export const measureCount = { n: 0 }; // measures made (for the tests)
const measured = new Map(); // agent -> { key, ctx, step }
const statMtime = (file) => {
  try {
    return fs.statSync(file).mtimeMs;
  } catch {
    return 0;
  }
};
const statKey = (file) => {
  try {
    const st = fs.statSync(file);
    return `${st.size}:${st.mtimeMs}`;
  } catch {
    return '-';
  }
};
// §125: the limit is the role's own token maximum (settings *_context_max),
// as agt context judges it: over it, or cold (idle past cache_safe_idle_minutes,
// the prompt cache gone) with more than cold_retire_min_tokens, the agent is
// to be retired. `limit` is the maximum as a percentage of the window (the
// meter's mark); idle is counted from the transcript's last write, at `now`.
const MAX_OF = { worker: 'worker_context_max', reviewer: 'reviewer_context_max', analyst: 'analyst_context_max' };
// Assumption W6K3RB (§125): an agent at work is never cold: a long tool run
// writes nothing to the transcript, so its mtime says nothing about its cache.
export function contextOf(board, role, tokens, wrote, now = Date.now(), working = false, past = false, sameTicket = false) {
  if (tokens === null) return null;
  const st = board.settings;
  const window = st.context_window;
  const max = st[MAX_OF[role] || MAX_OF.worker];
  const pct = Math.round((tokens * 1000) / window) / 10;
  const idle = wrote ? Math.max(0, Math.round((now - wrote) / 60000)) : 0;
  // a past reading (a retired agent's, or one kept on the board) is only what
  // the agent used: it never makes it cold or to be retired, as agt would not
  const cold = !working && !past && idle > st.cache_safe_idle_minutes;
  const over = tokens > max;
  return {
    pct, tokens, window, max, limit: Math.round((max * 1000) / window) / 10, idle, cold,
    over, retire: !past && (over || (cold && !sameTicket && tokens > st.cold_retire_min_tokens)), past,
  };
}
// A kept reading is shown against the window and the maximum of its own time (7QX4MB).
const asKept = (board, role, kept) => ({ settings: { ...board.settings, ...(kept.window ? { context_window: kept.window } : {}), ...(kept.max ? { [MAX_OF[role] || MAX_OF.worker]: kept.max } : {}) } });
// A retired agent is looked at for its model and its last context size (its
// transcript no longer grows, so that is one read of its tail for the life of
// the server); it has no step. worked: its time at work too, which reads the
// whole transcript.
function lookAt(board, agent, session, since, retired = false, worked = true) {
  const file = transcriptOf(agent, session);
  const key = `${file}|${file ? statKey(file) : ''}|${since}|${retired}|${board.settings.context_window}`;
  const hit = measured.get(agent);
  if (hit && hit.key === key) {
    if (worked && hit.worked === undefined) hit.worked = workedMs(file);
    return hit;
  }
  measureCount.n++;
  const turn = file ? lastTurn(file) : { tokens: null, model: null };
  let wrote = 0;
  try {
    wrote = file ? fs.statSync(file).mtimeMs : 0;
  } catch {}
  const v = { key, tokens: turn.tokens, wrote, step: retired ? null : lastStep(file, since), model: turn.model, worked: worked ? workedMs(file) : undefined };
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

// The agents of the board: rows as the board records them, and measure(row,
// worked), which adds what is read from an agent's transcript (step, context,
// model, and with worked its time at work). A board has hundreds of agents,
// so only those a page shows are measured (paging.mjs agentsPage).
export const rowsCount = { n: 0 }; // agentsOf computed (for the tests)
export function agentsOf(p, state) {
  rowsCount.n++;
  const board = openProject(p);
  const status = new Map(B.listTickets(board).map((t) => [t.id, t.status]));
  const { byId, retired } = collect(board, status);
  const titles = new Map(state.tickets.map((t) => [t.id, t.title]));
  const titleOf = (id) => titles.get(id) || null;
  const working = new Map(state.tickets.filter((t) => t.working).map((t) => [t.working.agent, t]));
  const usage = readUsage(board);
  const analysts = [...byId.values()].filter((a) => a.role === 'analyst').sort((a, b) => b.last - a.last);
  const rows = [...byId.values()].map((a) => {
    const w = working.get(a.agent);
    const closed = a.tickets.length && a.tickets.every((id) => B.CLOSED.includes(status.get(id)));
    const st = w ? 'working' : retired.has(a.agent) || (a.role === 'reviewer' && closed) || (a.role === 'analyst' && analysts[0] !== a) ? 'retired' : 'idle';
    const since = w ? w.working.since : a.last;
    const ticket = w ? w.id : a.ticket;
    return {
      agent: a.agent, role: a.role, ticket, ticketTitle: titleOf(ticket),
      tickets: a.tickets, served: a.tickets.map((id) => ({ id, title: titleOf(id), status: status.get(id) || null, first: a.firstAt[id] })),
      status: st, since, first: a.first, dispatches: a.dispatches, session: a.session,
    };
  }).sort((a, b) => ({ working: 0, idle: 1, retired: 2 }[a.status] - { working: 0, idle: 1, retired: 2 }[b.status]) || b.since - a.since);
  const measure = (a, worked = true) => {
    const look = lookAt(board, a.agent, a.session, a.status === 'working' ? a.since || 0 : 0, a.status === 'retired', worked);
    // 7QX4MB: with the transcript gone, what was kept on the board
    const kept = look.tokens === null && Number.isFinite(usage.get(a.agent)?.tokens) ? usage.get(a.agent) : null;
    return {
      ...a, step: look.step, context: contextOf(kept ? asKept(board, a.role, kept) : board, a.role, kept ? kept.tokens : look.tokens, kept ? kept.at : look.wrote, Date.now(), a.status === 'working', a.status === 'retired' || !!kept, a.role === 'reviewer' || (a.role === 'worker' && !B.CLOSED.includes(status.get(a.ticket)))),
      ...(worked ? { worked: look.worked ?? usage.get(a.agent)?.worked ?? null } : {}),
      model: modelName(look.model || kept?.model), modelId: look.model || kept?.model || null,
    };
  };
  return { rows, measure };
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
  const { rows, measure } = agentsOf(p, state);
  const base = rows.find((a) => a.agent === agentId);
  if (!base) return null;
  const row = measure(base);
  const status = new Map(B.listTickets(board).map((t) => [t.id, t.status]));
  const a = collect(board, status).byId.get(agentId);
  const file = transcriptOf(agentId, a.session);
  const act = activity(file);
  const ctx = row.context || (file ? contextOf(board, row.role, lastTokens(file), statMtime(file), Date.now(), row.status === 'working', row.status === 'retired') : null);
  const out = { ...row, context: ctx, transcript: file ? { file, size: act?.size ?? null, truncated: !!act?.truncated, cap: act?.cap ?? null } : null, calls: 0, firstAt: null, lastAt: null, files: filesOf(board, a.tickets, status), agt: [], latest: [], perTicket: {} };
  if (!act) {
    const kept = readUsage(board).get(agentId);
    return kept ? { ...out, calls: kept.calls ?? 0, firstAt: kept.first ?? null, lastAt: kept.at ?? null } : out;
  }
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
        rows.push({ at: ms(e.t), ticket: null, milestone: e.milestone || null, kind: 'fulltest', by: e.by || null, result: e.exit === 0 ? 'pass' : e.exit === 124 ? 'timeout' : 'fail', seconds: e.seconds ?? null, failed: [], log: e.log || null, run: runName(e.log), commands: [], commit: e.commit || null });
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
        failed: parts.flatMap((x) => x.failed || []), log: (bad || parts.at(-1))?.log || null, run: runName((bad || parts.at(-1))?.log),
        commands: parts.map((x) => ({ part: x.kind, command: x.command, exit: x.exit, seconds: x.seconds, run: runName(x.log) })),
      });
    }
  }
  return rows.filter((r) => Number.isFinite(r.at)).sort((a, b) => b.at - a.at).slice(0, FINISHED_MAX);
}

// ----- the test drawer: one run's output, live while it runs -----

// A run is named by the name of its log in runs/ (`<ticket>-<kind>-<part>`,
// `fulltest`): the marker's name while it runs, a finished row's `run` (and
// each part's) after. Only such a name is taken from a page, never a path.
export const RUN_NAME = /^[A-Za-z0-9][A-Za-z0-9._-]{0,200}$/;
export const runName = (log) => (log ? path.basename(String(log)).replace(/\.log$/, '') : null);
const namesOf = (row) => [row.run, ...(row.commands || []).map((c) => c.run)].filter(Boolean);

// Which run a page asks for: { name, started } (opened from Running now:
// the run going, or the finished row it became), { name, at } (a finished
// row). Pure, for the demo too. null: no run of the board has that name.
// Assumption 0H34MG: a run opened while it ran is found again after it
// ended as the first finished row at or after its start (a second earlier,
// as the log's times are whole seconds) that names its log; until its row
// is written (the next part of the same agt test still runs) it is
// "ended", its result not known yet.
export function resolveRun(running, finished, q) {
  if (!RUN_NAME.test(q.name || '')) return null;
  const live = running.find((x) => x.name === q.name && (!q.started || x.started === q.started));
  if (live) return { state: 'running', live };
  let row = null;
  if (q.at) row = finished.find((x) => x.at === q.at && namesOf(x).includes(q.name));
  else if (q.started) row = finished.filter((x) => x.at >= q.started - 1000 && namesOf(x).includes(q.name)).sort((a, b) => a.at - b.at)[0];
  if (row) return { state: 'finished', row };
  if (q.started) return { state: 'ended' };
  return null;
}

// The drawer's header, the same for the demo: what the run is and how it ended.
export function runHead(found, q, now) {
  const { state, live, row } = found;
  if (state === 'running') return { name: q.name, state, ticket: live.ticket || null, milestone: live.milestone ?? null, kind: live.kind || 'test', part: live.part || null, command: live.command || null, by: live.by || null, started: live.started || null, at: null, result: null, seconds: null, exit: null, now };
  if (state === 'ended') return { name: q.name, state, ticket: null, milestone: null, kind: null, part: null, command: null, by: null, started: q.started, at: null, result: null, seconds: null, exit: null, now };
  const part = (row.commands || []).find((c) => c.run === q.name) || null;
  const seconds = part ? part.seconds ?? null : row.seconds;
  return {
    name: q.name, state, ticket: row.ticket, milestone: row.milestone ?? null, kind: row.kind, part: part?.part || null, command: part?.command || row.commands?.[0]?.command || null, by: row.by || null,
    started: q.started || (Number.isFinite(row.seconds) ? Math.round(row.at - row.seconds * 1000) : null), at: row.at,
    result: row.result, seconds, exit: part ? part.exit : null, now,
  };
}

// The part of a log a page gets: from its offset to the end (whole lines
// while the run goes), at most LOG_CAP bytes; with no offset, or one past
// the end (the log was written anew), the last LOG_CAP bytes. read(start,
// end) gives the bytes. Pure.
export const LOG_CAP = 256 * 1024;
export function sliceLog(read, size, from, whole) {
  let start = Number.isInteger(from) && from >= 0 && from <= size ? from : null;
  const reset = from !== null && from !== undefined && start === null;
  let truncated = false;
  if (start === null || size - start > LOG_CAP) {
    truncated = size > LOG_CAP;
    start = Math.max(0, size - LOG_CAP);
  }
  let buf = size > start ? read(start, size) : Buffer.alloc(0);
  let skip = 0;
  if (truncated) {
    const nl = buf.indexOf(10);
    skip = nl >= 0 ? nl + 1 : buf.length;
  }
  let end = buf.length;
  if (!whole) {
    const nl = buf.lastIndexOf(10);
    end = nl >= skip ? nl + 1 : skip;
  }
  return { text: buf.subarray(skip, end).toString('utf8'), offset: start + end, size, truncated, reset: reset || truncated };
}

// Counts per open log, read on only from where they stopped; a log not asked
// for in five minutes is forgotten.
// Assumption SD4QQ2: the counts come from the whole log, read once and then
// only its new bytes; a log over 4 MB is counted from its last 4 MB (said).
const COUNT_CAP = 4 * 1024 * 1024;
const counted = new Map(); // file|ino|birthtime|run -> { pos, c, partial, align, touched }
export const countReads = { bytes: 0 }; // bytes read for counting (for the tests)
function countFile(fd, file, st, whole, run) {
  const now = Date.now();
  for (const [k, v] of counted) if (now - v.touched > 300000) counted.delete(k);
  const key = `${file}|${st.ino}|${st.birthtimeMs}|${run}`; // a log is written anew in the same file
  let e = counted.get(key);
  if (!e || st.size < e.pos) {
    const partial = st.size > COUNT_CAP;
    e = { pos: partial ? st.size - COUNT_CAP : 0, c: newCount(), partial, align: partial };
    counted.set(key, e);
  }
  e.touched = now;
  if (st.size > e.pos) {
    const buf = Buffer.alloc(st.size - e.pos);
    const n = fs.readSync(fd, buf, 0, buf.length, e.pos);
    countReads.bytes += n;
    let b = buf.subarray(0, n);
    if (e.align) {
      // counted from a line's start
      const nl = b.indexOf(10);
      if (nl < 0) return { ...countsOf(e.c), partial: e.partial };
      b = b.subarray(nl + 1);
      e.pos += nl + 1;
      e.align = false;
    }
    const end = whole ? b.length : b.lastIndexOf(10) + 1;
    if (end > 0) {
      const lines = b.subarray(0, end).toString('utf8').split('\n');
      if (b[end - 1] === 10) lines.pop();
      countLines(e.c, lines);
      e.pos += end;
    }
  }
  return { ...countsOf(e.c), partial: e.partial };
}

// What /api/b/<board>/run answers: the header, the counts so far, and the
// log from the page's offset. Only reads, only runs/<name>.log of this board.
// Assumption Q9JMT5: a finished run's log counts as overwritten by a later
// run of the same name when it was changed more than two seconds after the
// run's end was written; it is not shown then.
export function runAnswer(p, running, finished, q) {
  const found = resolveRun(running, finished, q);
  if (!found) return null;
  const head = runHead(found, q, Date.now());
  const runs = path.join(p.dir, B.BOARD_DIR, 'runs');
  const file = path.join(runs, `${q.name}.log`);
  const out = { ...head, log: path.join(B.BOARD_DIR, 'runs', `${q.name}.log`), missing: false, overwritten: false, size: 0, offset: 0, text: '', truncated: false, reset: false, counts: null };
  let st;
  try {
    st = fs.lstatSync(file);
  } catch {}
  if (!st || !st.isFile()) return { ...out, missing: true };
  if (head.state === 'finished' && st.mtimeMs > head.at + 2000) return { ...out, overwritten: true, size: st.size };
  const whole = head.state !== 'running';
  const fd = fs.openSync(file, 'r');
  try {
    const read = (a, b) => {
      const buf = Buffer.alloc(b - a);
      const n = fs.readSync(fd, buf, 0, buf.length, a);
      return buf.subarray(0, n);
    };
    return { ...out, ...sliceLog(read, st.size, q.from, whole), counts: countFile(fd, file, st, whole, head.started || head.at) };
  } finally {
    fs.closeSync(fd);
  }
}
// The page's question, from the address of /api/b/<board>/run.
export function runQuery(sp) {
  const num = (k) => (/^\d{1,16}$/.test(sp.get(k) || '') ? Number(sp.get(k)) : null);
  return { name: sp.get('name') || '', started: num('started'), at: num('at'), from: num('from') };
}
