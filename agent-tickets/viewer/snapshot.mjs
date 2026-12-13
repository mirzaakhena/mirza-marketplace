// What the viewer shows, computed from the board with the same code agt uses
// (board.mjs, state.mjs, ticket.mjs). Nothing here writes: no lock is taken,
// no log line is appended, no file is changed, git is never run (the label
// scan of tabs.mjs runs only `git ls-files`, which reads).
import fs from 'node:fs';
import path from 'node:path';
import * as B from '../core/board.mjs';
import * as T from '../core/ticket.mjs';
import { stateOf, phase, blockers, nextOrder } from '../core/state.mjs';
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

// Changes when anything the pages show changed on the board.
export function boardSignature(p) {
  const dir = path.join(p.dir, B.BOARD_DIR);
  return [...B.STATUSES.map((s) => dirSig(path.join(dir, s))), dirSig(path.join(dir, 'log')), statSig(path.join(dir, 'settings.json'))].join('\n');
}

// ----- tickets -----

const PHASE_WORDS = {
  ready: 'ready', 'dod-stage': 'DoD stage', 'dod-proposed': 'DoD proposed', blocked: 'blocked',
  'owner:question': 'waits for owner: question', 'owner:dod': 'waits for owner: DoD', 'owner:rejections': 'waits for owner: rejected twice',
  'owner:raised-dod': 'waits for owner: raised DoD', 'owner:stopped': 'waits for owner: stopped', 'owner:reexamine': 'waits for owner: re-examined',
  'stopped:prerequisite': 'stopped: prerequisite', 'stopped:split': 'stopped: too big',
  amended: 'amended', 'amended:dod-proposed': 'amended, DoD proposed', 'land-back': 'land-back', working: 'working',
  passed: 'passed, waiting to land', 'passed:accepted': 'accepted as is, waiting to land',
  raised: 'raised: reviewer judges DoD and result', 'land-back-review': 'land-back review', reviewing: 'in review',
  backlog: 'backlog', done: 'done', cancel: 'cancelled',
};
export const phaseWords = (ph) => PHASE_WORDS[ph] || (ph.startsWith('rejected:') ? `rejected ${ph.split(':')[1]}` : ph.replace(/[:-]/g, ' '));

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
  const phaseText = ph === 'blocked' ? `waits for ${blockers(board, t).join(', ')}` : phaseWords(ph);
  return {
    id: t.id, status: t.status, type: t.fm.type || 'task', title: t.title, milestone: t.fm.milestone || null, light: !!t.fm.light,
    created: t.fm.created || null, phase: ph, phaseText,
    checks, met, questions: closed ? 0 : s.openQuestions.length, ownerWait: closed ? null : s.ownerWait,
    working: working(board, t, s, log), lamp: lampOf(t, s), landed: land ? ms(land.t) : null,
    last: log.length ? ms(log.at(-1).t) : null,
  };
}

// Per-status counts and at work, for a card on Home and the picker (the
// server adds "need you": tabs.mjs ownerCount).
// Assumption 9KBGRP: "N at work" counts the tickets an agent is recorded at
// work on (agt next's WAIT lines); "N need you" counts the open items of the
// list agt questions shows: open questions, owner choices and the open
// owner queue in the code (Gap, Assumption, Recommendation). Milestone gates
// are left out.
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
    milestones: ms_.map((m) => ({ id: m.id, title: m.title, passed: m.passed, reached: m.reached, current: m.id === cur?.id })),
    tickets: all.map((t) => ({ ...ticketCard(board, t), rank: rank.has(t.id) ? rank.get(t.id) : null })),
  };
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
    doneWhen: doneWhen(t), questionList: T.questions(t),
    sealed: !!s.seal, sealOk: s.sealOk, amendOpen: s.amendOpen,
    worker: s.worker, reviewer: s.reviewer,
    log: log.map((e) => ({ ...e, at: ms(e.t) })),
  };
}
