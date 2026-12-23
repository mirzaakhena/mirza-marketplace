// What the viewer shows, computed from the board with the same code agt uses
// (board.mjs, state.mjs, ticket.mjs). Nothing here writes: no lock is taken,
// no log line is appended, no file is changed, git is never run (the label
// scan of tabs.mjs runs only `git ls-files`, which reads).
import fs from 'node:fs';
import path from 'node:path';
import * as B from '../core/board.mjs';
import * as T from '../core/ticket.mjs';
import * as QF from '../core/questions.mjs';
import { stateOf, phase, blockers, nextOrder, pausedBoard } from '../core/state.mjs';
import { lastStep, transcriptOf } from './transcript.mjs';

export const MAX_DEPTH = 3;
export const isBoard = (dir) => fs.existsSync(path.join(dir, B.BOARD_DIR, 'settings.json'));
const ms = (t) => (t ? new Date(String(t).replace(' ', 'T')).getTime() : null);

// ----- projects -----

// `root` itself and every folder up to `depth` levels under it that holds a
// board, the nearest first. Hidden folders and node_modules are not entered;
// a symlink is not followed. Two boards of one folder name: the nearest
// keeps the name (its address is /b/<name>).
export function scanProjects(root, depth = 1) {
  const found = [];
  let level = [root];
  for (let d = 0; level.length; d++) {
    const next = [];
    for (const dir of level) {
      if (isBoard(dir)) found.push(dir);
      if (d >= Math.min(depth, MAX_DEPTH)) continue;
      let names = [];
      try {
        names = fs.readdirSync(dir, { withFileTypes: true }).filter((e) => e.isDirectory() && !e.name.startsWith('.') && e.name !== 'node_modules').map((e) => e.name).sort();
      } catch {}
      for (const n of names) next.push(path.join(dir, n));
    }
    level = next;
  }
  const out = found.map((dir) => ({ name: path.basename(dir), dir, path: path.relative(root, dir) || '.' }));
  return out.filter((p, i) => out.findIndex((q) => q.name === p.name) === i);
}

// The board object agt's modules expect, built without git (the folder that
// holds .agent-tickets/ is the repo root). Throws when settings.json cannot
// be read: the page shows that error.
export function openProject(p) {
  const dir = path.join(p.dir, B.BOARD_DIR);
  const board = { root: p.dir, dir, wtRoot: path.join(dir, 'worktrees'), runs: path.join(dir, 'runs'), logDir: path.join(dir, 'log') };
  board.settings = B.readSettings(board);
  return board;
}

// ----- change detection -----

const statSig = (file) => {
  try {
    const s = fs.statSync(file);
    return `${s.mtimeMs}:${s.size}`;
  } catch {
    return '-';
  }
};
const dirSig = (dir) => {
  try {
    return fs.readdirSync(dir).sort().map((n) => `${n}=${statSig(path.join(dir, n))}`).join('|');
  } catch {
    return '-';
  }
};

// §123: a landing's full run starting or ending changes its card.
const landingSig = (dir) => {
  try {
    return fs.readdirSync(dir).filter((n) => /^land-.*-fulltest\.running$/.test(n)).sort().join('|');
  } catch {
    return '-';
  }
};

// Changes when anything the pages show changed on the board.
export function boardSignature(p) {
  const dir = path.join(p.dir, B.BOARD_DIR);
  return [...B.STATUSES.map((s) => dirSig(path.join(dir, s))), dirSig(path.join(dir, 'log')), dirSig(path.join(dir, 'questions')), statSig(path.join(dir, 'settings.json')), landingSig(path.join(dir, 'runs'))].join('\n');
}

// ----- tickets -----

const PHASE_WORDS = {
  ready: 'ready', 'dod-stage': 'DoD stage', 'dod-proposed': 'DoD proposed', blocked: 'blocked',
  'owner:question': 'waits for owner: question', 'owner:dod': 'waits for owner: DoD', 'owner:rejections': 'waits for owner: rejected twice',
  'owner:raised-dod': 'waits for owner: raised DoD', 'owner:stopped': 'waits for owner: stopped', 'owner:reexamine': 'waits for owner: re-examined',
  'stopped:prerequisite': 'stopped: prerequisite', 'stopped:split': 'stopped: too big',
  amended: 'amended', 'amended:dod-proposed': 'amended, DoD proposed', 'land-back': 'land-back', working: 'working',
  passed: 'passed, waiting to land', 'passed:accepted': 'accepted as is, waiting to land', 'landing:fulltests': 'landing · full tests running',
  raised: 'raised: reviewer judges DoD and result', 'land-back-review': 'land-back review', reviewing: 'in review',
  backlog: 'backlog', done: 'done', cancel: 'cancelled',
};
// A ticket back in work after a rejection is being reworked, not failed.
export const phaseWords = (ph) => PHASE_WORDS[ph] || (ph.startsWith('rejected:') ? `reworking · rejected ${ph.split(':')[1]}×` : ph.replace(/[:-]/g, ' '));
// The tooltip of a reworked ticket: the last rejection's grounds and its
// first note, shortened ("Done when 4, 5, 6; regression: <note>").
export function rejectTip(log) {
  const e = log.filter((x) => x.event === 'verdict' && x.result === 'reject').at(-1);
  if (!e) return null;
  const g = e.grounds || [];
  const dw = g.filter((x) => x.startsWith('done-when:')).map((x) => x.split(':')[1]);
  const grounds = [dw.length ? `Done when ${dw.join(', ')}` : null, ...g.filter((x) => !x.startsWith('done-when:'))].filter(Boolean).join('; ');
  const note = String((e.notes || [])[0] || '').split('\n')[0];
  const short = note.length > 160 ? `${note.slice(0, 159)}…` : note;
  return `Rejected in round ${e.round}${grounds ? ` on ${grounds}` : ''}${short ? `: ${short}` : ''}`;
}

// Done when lines "- [ ]" / "- [x]" of the ticket file.
export function doneWhen(t) {
  const lines = [];
  for (const l of T.section(t, 'Done when').split('\n')) {
    const m = l.match(/^\s*- \[([ xX])\]\s?(.*)$/);
    if (m) lines.push({ checked: m[1] !== ' ', text: m[2] });
    else if (lines.length && l.trim()) lines.at(-1).text += `\n${l.trim()}`;
  }
  return lines;
}

// The lamp of a card in review (F29): which of the three is true.
const lampOf = (t, s) => (t.status !== 'review' ? null : t.fm.passed ? 'land' : s.ownerWait ? 'owner' : 'review');

// The agent at work on a ticket: the recorded agent after the last event
// that gave it the job, the same notion as agt next's WAIT line.
function working(board, t, s, log) {
  if (!s.working) return null;
  const role = s.actor;
  const e = log[s.agentAt[role]] || {};
  return { role, agent: s[role], since: ms(e.t), session: e.session || null };
}

// Assumption YDP4RV: in agent-tickets a Done when box is never ticked (a
// tick is no evidence, and verdicts do not tick), so the squares of a card
// say whether the ticket met its DoD: all filled once it passed review or
// landed, none before; a ticket the owner accepted as is leaves its unmet
// lines empty. met is true when it passed or landed.
function checksOf(t, s, lines) {
  const met = t.status === 'done' || (t.status === 'review' && !!t.fm.passed);
  const unmet = s.accepted?.unmet || [];
  return { met, checks: lines.map((_, i) => met && !unmet.includes(i + 1)) };
}

export function ticketCard(board, t, log = B.readLog(board, t.id)) {
  const s = stateOf(board, t, log);
  const ph = phase(t, s);
  const { met, checks } = checksOf(t, s, doneWhen(t));
  const land = log.filter((e) => e.event === 'land').at(-1);
  const closed = B.CLOSED.includes(t.status);
  // A blocked ticket names what it waits for.
  // AGT-55: a paused ticket says so before its phase.
  const paused = !closed && t.status !== 'backlog' && s.paused;
  const phaseText = `${paused ? 'paused · ' : ''}${ph === 'blocked' ? waitsFor(blockers(board, t)) : phaseWords(ph)}`;
  return {
    id: t.id, status: t.status, type: t.fm.type || 'task', title: t.title, milestone: t.fm.milestone || null, light: !!t.fm.light,
    blockedBy: t.fm.blocked_by || [], created: t.fm.created || null, phase: ph, phaseText, phaseTip: ph.startsWith('rejected:') ? rejectTip(log) : null,
    checks, met, questions: closed ? 0 : s.openQuestions.length, ownerWait: closed ? null : s.ownerWait,
    paused, working: working(board, t, s, log), lamp: lampOf(t, s), landed: land ? ms(land.t) : null,
    last: log.length ? ms(log.at(-1).t) : null,
  };
}

// Per-status counts and at work, for a card on Home and the picker (the
// server adds "need you": tabs.mjs ownerCount).
// Assumption 9KBGRP: "N at work" counts the tickets an agent is recorded at
// work on (agt next's WAIT lines); "N need you" (needYou) counts the open
// items of the list agt questions shows that hold work (open questions and
// owner choices), and toReview the open owner queue in the code (a Gap,
// an Assumption, a Recommendation), as agt questions groups them (PG5BBP).
// Milestone gates are left out.
export function projectCard(p) {
  const card = { name: p.name, path: p.path };
  try {
    const board = openProject(p);
    const all = B.loadAll(board);
    card.counts = Object.fromEntries(B.STATUSES.map((st) => [st, all.filter((t) => t.status === st).length]));
    let atWork = 0;
    for (const t of all.filter((x) => !B.CLOSED.includes(x.status) && x.status !== 'backlog')) {
      if (stateOf(board, t).working) atWork++;
    }
    card.atWork = atWork;
  } catch (e) {
    card.error = String(e.message || e);
  }
  return card;
}

export function boardState(p) {
  const board = openProject(p);
  const all = B.loadAll(board);
  const ms_ = B.milestones(board, all);
  const cur = B.currentMilestone(board, ms_);
  // rank: the place of an open ticket in agt next's order (the todo column
  // keeps it inside each milestone group).
  const open = all.filter((t) => ['todo', 'in_progress', 'review'].includes(t.status));
  const rank = new Map([...open].sort(nextOrder(open)).map((t, i) => [t.id, i]));
  return {
    name: p.name, path: p.path, now: Date.now(),
    paused: (({ t, words } = {}) => (t ? { t, words } : null))(pausedBoard(board) || undefined),
    milestones: ms_.map((m) => ({ id: m.id, title: m.title, passed: m.passed, reached: m.reached, current: m.id === cur?.id })),
    tickets: all.map((t) => ({ ...ticketCard(board, t), rank: rank.has(t.id) ? rank.get(t.id) : null })),
  };
}

// ----- the Tickets tab: the board as a table (F58) -----

// What a ticket's log adds to its card for the Tickets tab: when it was
// created, first started and cancelled, and how often it was rejected,
// sent back by land, or had its DoD returned.
export function ticketStats(log) {
  const first = (ev) => ms(log.find((e) => e.event === ev)?.t);
  const count = (f) => log.filter(f).length;
  return {
    createdAt: first('created'), started: first('start'), cancelled: ms(log.filter((e) => e.event === 'cancelled').at(-1)?.t),
    rejected: count((e) => e.event === 'verdict' && e.result !== 'pass'),
    landBacks: count((e) => e.event === 'land-back'),
    dodReturned: count((e) => e.event === 'dod-verdict' && e.result === 'return'),
  };
}
// One row: the card (with its rank) and its stats; took is from the first
// start to landing (done) or cancelling (cancel), null otherwise.
export function ticketRow(card, stats) {
  const end = card.status === 'done' ? card.landed : card.status === 'cancel' ? stats.cancelled || card.last : null;
  const createdAt = stats.createdAt ?? ms(card.created);
  return { ...card, ...stats, createdAt, took: end && stats.started ? end - stats.started : null };
}
// The rows in the Board's order: status by status as its columns stand;
// todo by milestone (the one in progress first, none last) and agt next's
// rank inside; done newest landed first; cancel newest first; the others
// by id.
export function ticketOrder(rows, current) {
  const group = (m) => (m && m === current ? '0' : !m ? '2' : `1${m}`);
  const cmp = {
    todo: (a, b) => group(a.milestone).localeCompare(group(b.milestone)) || (a.rank ?? Infinity) - (b.rank ?? Infinity) || a.id.localeCompare(b.id),
    done: (a, b) => (b.landed || 0) - (a.landed || 0) || b.id.localeCompare(a.id),
    cancel: (a, b) => (b.last || 0) - (a.last || 0) || b.id.localeCompare(a.id),
  };
  return B.STATUSES.flatMap((st) => rows.filter((r) => r.status === st).sort(cmp[st] || ((a, b) => a.id.localeCompare(b.id))));
}
// Every ticket of a board state, as rows of the Tickets tab.
export function ticketRows(p, state) {
  const board = openProject(p);
  const cur = state.milestones.find((m) => m.current)?.id;
  return ticketOrder(state.tickets.map((c) => ticketRow(c, ticketStats(B.readLog(board, c.id)))), cur);
}

// What an agent at work is doing now (F90): its last tool call, read fresh.
export function liveSteps(state) {
  const steps = {};
  for (const t of state.tickets) {
    if (!t.working) continue;
    const step = lastStep(transcriptOf(t.working.agent, t.working.session), t.working.since || 0);
    if (step) steps[t.id] = step;
  }
  return steps;
}

// Assumption 19FJQG: Review entries are written with their time
// ("- 2026-12-13 20:01 Round 1 ..."); an older entry with its date only gets
// the time of its event in the ticket log when that is plain to match: the
// n-th entry of a kind on a day is the n-th log event of that kind on that
// day (DoD verdicts, verdicts, a pass on tests without reviewer, a reviewer
// removed, a cancel, a raise at land). The owner's choices are left as
// written: one choice can write two entries.
const REVIEW_KINDS = [
  [/^(Amended )?DoD (agreed|returned)/, (e) => e.event === 'dod-verdict'],
  [/^Round \d+ at /, (e) => e.event === 'verdict'],
  [/^Passed on its tests, no reviewer/, (e) => e.event === 'submit' && e.passed && !e.note],
  [/^Owner removed the reviewer/, (e) => e.event === 'remove-reviewer'],
  [/^Owner cancelled the ticket/, (e) => e.event === 'cancelled'],
  [/^Raised at land/, (e) => e.event === 'raise'],
];
export function reviewTimes(text, log) {
  if (!text) return text;
  const seen = new Map(); // kind|day -> entries so far
  return String(text).split('\n').map((line) => {
    const m = line.match(/^- (\d{4}-\d{2}-\d{2})( \d{2}:\d{2})? (.*)$/);
    if (!m) return line;
    const k = REVIEW_KINDS.findIndex(([re]) => re.test(m[3]));
    if (k < 0) return line;
    const key = `${k}|${m[1]}`;
    const n = seen.get(key) || 0;
    seen.set(key, n + 1);
    if (m[2]) return line;
    const e = log.filter((x) => String(x.t || '').startsWith(m[1]) && REVIEW_KINDS[k][1](x))[n];
    return e ? `- ${m[1]} ${String(e.t).slice(11, 16)} ${m[3]}` : line;
  }).join('\n');
}


export function ticketDetail(p, id) {
  const board = openProject(p);
  const raw = B.listTickets(board).find((x) => x.id === id);
  if (!raw) return null;
  const t = B.load(raw);
  const log = B.readLog(board, t.id);
  const s = stateOf(board, t, log);
  const card = ticketCard(board, t, log);
  const step = card.working ? lastStep(transcriptOf(card.working.agent, card.working.session), card.working.since || 0) : null;
  return {
    ...card, step,
    fm: t.fm, sections: { ...t.sections, Review: reviewTimes(t.sections.Review, log) }, extra: t.extra,
    doneWhen: doneWhen(t), questionList: questionList(board, t),
    sealed: !!s.seal, sealOk: s.sealOk, amendOpen: s.amendOpen,
    worker: s.worker, reviewer: s.reviewer,
    log: log.map((e) => ({ ...e, at: ms(e.t) })),
  };
}

// §126: an entry that points at a question file is shown with that file's
// text and answer.
function questionList(board, t) {
  return T.questions(t).map((q) => {
    const f = QF.refOf(q) ? QF.find(board, QF.refOf(q)) : null;
    return f ? { ...q, text: `${f.id}: ${f.text}`, sub: [...q.sub, ...(f.detail ? f.detail.split('\n').filter((l) => l.trim()) : []), ...(f.answer ? [`→ ${f.answer}`] : [])] } : q;
  });
}

// ----- the whole history, for the replay of the board (F34–F39) -----

// Assumption J3AY78: the column a ticket is in after a line of its log, as
// agt moves it: created (its status), moved (to), start (in_progress),
// submit (review), land (done), land-back (in_progress), cancelled
// (cancel), amend (review goes to in_progress, done to todo), an owner's
// retry-same or retry-new after two rejections (in_progress). A rejected
// verdict sends it to in_progress unless what comes next in its log shows
// it stayed in review waiting for the owner (an owner's choice, a land, a
// verdict, or an amend or cancel from review). null: the line moves
// nothing. A ticket whose log does not end in the column it is in now is
// put there at the last moment of the history, marked `untracked`, so the
// replay always ends where the board is.
const MOVES = ['submit', 'start', 'owner', 'land', 'land-back', 'amend', 'cancelled', 'verdict', 'moved'];
export function statusAfter(e, rest = [], now = null) {
  switch (e.event) {
    case 'created': return B.STATUSES.includes(e.status) ? e.status : 'backlog';
    case 'moved': return B.STATUSES.includes(e.to) ? e.to : null;
    case 'start': return 'in_progress';
    case 'submit': return 'review';
    case 'land': return 'done';
    case 'land-back': return 'in_progress';
    case 'cancelled': return 'cancel';
    case 'amend': return e.from === 'review' ? 'in_progress' : e.from === 'done' ? 'todo' : null;
    case 'owner': return ['retry-same', 'retry-new'].includes(e.choice) && e.on !== 'stopped' ? 'in_progress' : null;
    case 'verdict': {
      if (e.result === 'pass') return null;
      const n = rest.find((x) => MOVES.includes(x.event));
      if (!n) return now === 'review' ? null : 'in_progress';
      if (n.event === 'submit' || n.event === 'start') return 'in_progress';
      if (n.event === 'owner') return n.on === 'stopped' && n.role === 'worker' ? 'in_progress' : null;
      if (['amend', 'cancelled', 'moved'].includes(n.event)) return n.from === 'review' ? null : 'in_progress';
      return null; // a land, a verdict, a land-back: it stayed in review
    }
    default: return null;
  }
}

// The board-log lines the replay shows beside the tickets' own.
const BOARD_EVENTS = ['milestone', 'gate-passed', 'fulltest'];
// What a log line carries into the replay: no session, no long lists.
const slim = (e, ticket) => {
  const { session, parts, files, notes, log, ...rest } = e;
  return { ...rest, ticket, ...(files ? { nfiles: files.length } : {}) };
};

// Every ticket with the columns it went through, and every line of the
// ticket logs (and the milestone, gate and full-test lines of the board
// log), oldest first. Read-only, like everything here.
export function boardHistory(p) {
  const board = openProject(p);
  const all = B.loadAll(board);
  const events = [];
  let last = -Infinity;
  const tickets = all.map((t) => {
    const log = B.readLog(board, t.id).filter((e) => typeof e.event === 'string').map((e) => ({ ...e, at: ms(e.t) })).filter((e) => Number.isFinite(e.at));
    log.sort((a, b) => a.at - b.at); // stable: a ticket's own order kept within one second
    const steps = [];
    let col = null;
    log.forEach((e, i) => {
      events.push(slim(e, t.id));
      last = Math.max(last, e.at);
      const next = statusAfter(e, log.slice(i + 1), t.status) || (col === null ? 'backlog' : null);
      if (next && next !== col) steps.push({ at: e.at, status: next, event: e.event });
      if (next) col = next;
    });
    return { id: t.id, title: t.title, type: t.fm.type || 'task', light: !!t.fm.light, milestone: t.fm.milestone || null, status: t.status, steps };
  });
  for (const e of B.readBoardLog(board)) {
    const at = ms(e.t);
    if (!BOARD_EVENTS.includes(e.event) || !Number.isFinite(at)) continue;
    events.push(slim({ ...e, at }, null));
    last = Math.max(last, at);
  }
  if (!Number.isFinite(last)) last = Date.now();
  for (const t of tickets) {
    if (!t.steps.length || t.steps.at(-1).status !== t.status) t.steps.push({ at: last, status: t.status, event: 'untracked' });
  }
  events.sort((a, b) => a.at - b.at);
  return { name: p.name, now: Date.now(), end: last, tickets, events };
}

// A blocked card names at most three tickets it waits for; the drawer's
// Details list them all.
export const WAITS_SHOWN = 3;
export const waitsFor = (ids) => `waits for ${ids.slice(0, WAITS_SHOWN).join(', ')}${ids.length > WAITS_SHOWN ? ` and ${ids.length - WAITS_SHOWN} more` : ''}`;
