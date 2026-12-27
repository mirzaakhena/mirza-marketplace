// Where a ticket stands, read from its file and its ticket log (REC-4: the log
// is the source of truth for agents, seal and trusted test results).
// Assumption KAA75K: OPEN-2. There is no stored state machine: the folder
// gives the status (TKT-15), two frontmatter marks give ready and passed,
// and everything else (who must act next, round trips, rejections, waiting
// for the owner) is computed here from the log, the same way every time.
import fs from 'node:fs';
import * as B from './board.mjs';
import * as T from './ticket.mjs';
import { parseLine, namesDebt } from './labels.mjs';
import { gitTry } from './util.mjs';
import { isRunning, landFullRun } from './testrun.mjs';

export function stateOf(board, t, log = B.readLog(board, t.id)) {
  const s = {
    need: -1, pausedAt: -1, agentAt: { worker: -1, reviewer: -1 }, agentSession: { worker: null, reviewer: null }, worker: null, reviewer: null,
    dodReturns: 0, proposed: false, rejections: 0, owner: null, stop: null,
    seal: null, sealAt: -1, amendAt: -1, raised: false, everRaised: false, removed: false, quick: null, full: false,
    passedAt: null, judged: null, submitted: null, redproofAt: -1, startAt: -1,
    specific: null, accepted: null, landBack: null, afterLandBack: false, backKind: null, backSince: null, backFiles: [], backAt: '', landBacks: 0, landReds: 0, fails: [], rounds: 0, lastReject: null,
    timeouts: 0, stopped: null,
  };
  log.forEach((e, i) => {
    switch (e.event) {
      case 'moved':
        if (e.to === 'todo') Object.assign(s, { need: i, dodReturns: 0, proposed: false });
        break;
      // Assumption B7H276: a prerequisite stop (DOD-19) ends when the foreman
      // or the analyst names the prerequisite in blocked_by; the DoD stage
      // resumes once those tickets are done (DOD-20).
      case 'set':
        if (e.keys && 'blocked_by' in e.keys && s.stop?.kind === 'prerequisite') Object.assign(s, { stop: null, need: i });
        break;
      case 'question':
      case 'answer':
        s.need = i;
        break;
      case 'stop':
        Object.assign(s, { stop: e, need: i });
        break;
      case 'split':
        Object.assign(s, { stop: null, need: i, dodReturns: 0, proposed: false });
        break;
      case 'propose':
        // MODE-3: the mode and the risk of this DoD stay with the ticket.
        Object.assign(s, { proposed: true, need: i, quick: e.quick || null });
        // MODE-7: once proposed for full review, it stays under it.
        if (!e.quick && !e.light) s.full = true;
        break;
      case 'dod-verdict':
        Object.assign(s, { proposed: false, need: i });
        if (e.result === 'return' && ++s.dodReturns >= 2) s.owner = 'dod'; // DOD-32
        if (e.result === 'agree') s.raised = false;
        break;
      case 'seal':
        Object.assign(s, { seal: e.print, sealAt: i });
        break;
      case 'amend':
        // MODE-7: the amended contract is weighed again at the next propose.
        Object.assign(s, { quick: null, amendAt: i, need: i, owner: null, passedAt: null, dodReturns: 0, proposed: false, rejections: 0, afterLandBack: false, accepted: null, timeouts: 0, stopped: null, landBacks: 0, landReds: 0 });
        // A landed ticket reopened starts its review rounds again.
        if (e.from === 'done') Object.assign(s, { rounds: 0, judged: null, lastReject: null });
        break;
      case 'owner':
        // TEST-15: the timeout count restarts after any decision of the owner.
        Object.assign(s, { owner: null, need: i, timeouts: 0, stopped: null, landBacks: 0, landReds: 0 });
        if (e.choice === 'retry') s.dodReturns = 0;
        if (e.on === 'stopped') {
          // LIFE-T26, TEST-15: a stopped ticket goes on where it stood;
          // retry-new asks for a new agent of the role that stopped.
          s.fails = [];
          if (e.choice === 'retry-new') s[e.role === 'reviewer' ? 'reviewer' : 'worker'] = null;
          break;
        }
        if (e.choice === 'retry-same' || e.choice === 'retry-new') s.rejections = 0;
        if (e.choice === 'retry-new') Object.assign(s, { worker: null, fails: [] });
        // The owner kept the DoD of a raised light ticket: from here its
        // reviewer judges the result only, against that DoD.
        if (e.choice === 'keep') s.raised = false;
        if (e.choice === 'accept') Object.assign(s, { accepted: e, passedAt: e.t, judged: e.commit });
        break;
      // Written by a command that is gone; older logs hold it.
      case 'remove-reviewer':
        Object.assign(s, { removed: true, raised: false });
        break;
      case 'paused':
        s.pausedAt = i;
        s.pausedT = e.t;
        break;
      case 'agent':
        if (e.role === 'worker' || e.role === 'reviewer') {
          if (e.role === 'worker' && s.worker !== e.agent) s.fails = [];
          s.agentAt[e.role] = i;
          s[e.role] = e.agent;
          s.agentSession[e.role] = e.session || null;
        }
        break;
      case 'ended':
        // AGT-58: it is still the ticket's agent, but no longer at work.
        if (s[e.role] === e.agent) s.agentAt[e.role] = -1;
        break;
      case 'start':
        Object.assign(s, { need: i, startAt: i, landBack: null });
        break;
      case 'tests':
        s.specific = e.command;
        break;
      case 'timeout':
        // TEST-15: the second timeout since the owner last decided stops the ticket.
        if (++s.timeouts >= 2 && !s.stopped) Object.assign(s, { owner: 'stopped', stopped: { at: i, kind: 'timeout', why: 'its tests reached the time limit twice' } });
        break;
      case 'released':
        // LIFE-T26: the worker cannot go on; the foreman recorded why.
        Object.assign(s, { owner: 'stopped', stopped: { at: i, kind: 'worker', why: e.stopped } });
        break;
      case 'test':
        // AGT-44: failed hand-overs of the ticket's worker, in a row. A run
        // stopped at the time limit is counted by TEST-15 instead.
        if (e.kind === 'submit' && !(e.parts || []).some((p) => p.timedOut)) s.fails = e.exit === 0 ? [] : [...s.fails, failSign(e)];
        break;
      case 'redproof':
        s.redproofAt = i;
        break;
      case 'submit':
        Object.assign(s, { need: i, submitted: e.commit, landBack: null, fails: [] });
        if (e.passed) Object.assign(s, { passedAt: e.t, judged: e.commit });
        break;
      case 'resubmit':
        // REV-22: a pass found commits that were never handed over. A land
        // sent back stays one: its review goes on from the same commit.
        s.need = i;
        break;
      case 'verdict':
        Object.assign(s, { need: i, afterLandBack: false });
        s.rounds++;
        if (e.result === 'pass') Object.assign(s, { passedAt: e.t, judged: e.commit });
        else if ((e.grounds || []).includes('dod') && s.raised) s.owner = 'raised-dod';
        else {
          s.lastReject = e;
          if (++s.rejections >= 2) s.owner = 'rejections'; // REV-4
        }
        break;
      case 'raise':
        Object.assign(s, { raised: true, everRaised: true, passedAt: null, need: i, quick: null });
        break;
      case 'land-back':
        // Why land sent it back (conflict, red, changed, changed-after-accept;
        // older logs: from the conflict mark) and the commit it had passed at.
        // MODE-8: red or in conflict at land, since the owner last decided.
        if (e.kind === 'red' || e.kind === 'conflict') s.landBacks++;
        if (e.kind === 'red') s.landReds++;
        Object.assign(s, { backFiles: e.kind === 'conflict' ? e.files || [] : [], backAt: e.t });
        Object.assign(s, { need: i, passedAt: null, landBack: e, afterLandBack: true, backKind: e.kind || (e.conflict ? 'conflict' : /changed/.test(e.why || '') ? 'changed' : 'red'), backSince: e.since || s.judged });
        break;
    }
  });
  // Assumption 932FJ2: AGT-44. A worker goes round the same failure when
  // its hand-over (agt submit) failed on the same named failing tests twice
  // in a row, or failed three times in a row whatever the failure (a failure
  // that names no test counts only this way); a new worker recorded on the
  // ticket starts the count again. Rejections never count: after two of
  // them the owner chooses (REV-4, REV-21).
  s.failedSubmits = s.fails.length;
  s.sameFailure = s.fails.length >= 2 && !!s.fails.at(-1) && s.fails.at(-1) === s.fails.at(-2);
  s.stuck = s.fails.length >= 3 || s.sameFailure;
  // MODE-3: a ticket is fast from its fast seal on, or, while it has none, on
  // a fast board, unless it was proposed for full review under another mode.
  s.fast = s.quick === 'fast' || (board.settings?.mode === 'fast' && !s.full && !s.everRaised && (!s.seal || s.amendAt > s.sealAt));
  // MODE-8: a stop from another mode's DoD stage means nothing to a fast ticket.
  if (s.fast) s.stop = null;
  // MODE-8: where a fast ticket stops: the same failure three times in a row,
  // six failed hand-overs in a row whatever failed, red at land three
  // times, or sent back by land six times (a conflict alone is no fault: others landed first).
  if (s.fast) {
    s.stuckWhy = s.fails.length >= 3 && new Set(s.fails.slice(-3)).size === 1 ? 'the same failure three times'
      : s.fails.length >= 6 ? 'six failed hand-overs in a row' : s.landReds >= 3 ? 'red at land three times' : s.landBacks >= 6 ? 'sent back by land six times' : null;
    s.stuck = !!s.stuckWhy;
  }
  s.openQuestions = T.questions(t).filter((q) => q.status === 'open');
  s.ownerWait = s.owner || (s.openQuestions.length ? 'question' : null);
  s.reviewed = reviewed(t, s);
  // MODE-4: a balanced ticket with no risk has its result reviewed, not its DoD.
  s.dodReviewed = s.reviewed && !s.quick;
  s.amendOpen = s.amendAt > s.sealAt;
  s.sealOk = !s.seal || s.seal === T.sealPrint(t);
  s.actor = actor(board, t, s);
  // AGT-55: a ticket is paused from its paused event until the board's
  // resume; nothing logged in between ends it. An agent sent before a pause
  // of its ticket ended at that pause: it is at work again only once sent
  // after it (AGT-57: agt next resumes it).
  const p = pausedBoard(board);
  s.paused = !!p && s.pausedAt >= 0 && s.pausedT >= p.t;
  s.sent = (role) => s.agentAt[role] > Math.max(s.need, s.pausedAt);
  s.working = (s.actor === 'worker' || s.actor === 'reviewer') && s.sent(s.actor) && !s.paused;
  // §123: a landing that completes a milestone runs its full tests first.
  s.landing = t.status === 'review' && !!t.fm.passed && !!board.runs && isRunning(board.runs, landFullRun(t.id));
  return s;
}

// DOD-26..30: a light ticket has no reviewer unless the tool raised it at
// land; only the owner removes a reviewer.
export const reviewed = (t, s) => (s.removed ? false : t.fm.light || s.fast ? s.everRaised : true);

// What failed in a submit run, to tell the same failure from another; null
// when no failing test is named (two such failures are not known the same).
const failSign = (e) => {
  const bad = (e.parts || []).filter((p) => p.exit !== 0);
  if (!bad.some((p) => (p.failed || []).length)) return null;
  return bad.map((p) => `${p.kind}:${p.exit}:${[...(p.failed || [])].sort().join('|')}`).join(';');
};

// MODE-15: up to three tickets of one wave that one worker takes one after the
// other. A ticket's group is the ticket it names, or itself.
export const GROUP_MAX = 3;
export const groupKey = (t) => t.fm.group || t.id;
export const sameGroup = (a, b) => a.id !== b.id && a.fm.milestone === b.fm.milestone && a.status !== 'cancel' && b.status !== 'cancel' && groupKey(a) === groupKey(b);
// The other ticket of the group its worker is on, or comes back to, now.
export const groupBusy = (board, t, tickets = B.loadAll(board, ['in_progress'])) => tickets.find((o) => o.status === 'in_progress' && sameGroup(t, o) && !stateOf(board, o).ownerWait) || null;

// The tickets in blocked_by that are not done. A cancelled one keeps
// blocking (§112): the waiting ticket is held until the analyst drops it
// from blocked_by, or the owner cancels the waiting ticket too.
// Within a group (MODE-15) a stopped ticket blocks nothing: the next one goes
// on with a new worker, which builds what it misses itself (MODE-8).
export const blockers = (board, t) => t.fm.blocked_by.filter((id) => {
  try {
    const o = B.findTicket(board, id);
    if (['in_progress', 'review'].includes(o.status) && board.settings?.mode === 'fast') {
      const x = B.load(o);
      if (sameGroup(t, x) && stateOf(board, x).owner === 'stopped') return false;
    }
    return o.status !== 'done';
  } catch {
    return false; // a ticket that is gone blocks nothing
  }
});

// The cancelled tickets in blocked_by, each with the owner's words from the
// cancel (§112): the analyst re-examines the waiting ticket (AGT-F21).
// Assumption CSSG8T: AGT-51, AGT-F21. When the owner must decide, the foreman
// asks it on the waiting ticket (agt question new --ticket). asked is the
// question the foreman recorded there since the cancel, answer the owner's
// words once given; an amend ends both, since the analyst then looks again.
// The `reexamined` event of older logs changes nothing here: its ticket is
// simply re-examined again.
export const cancelledBlockers = (board, t) => t.fm.blocked_by.flatMap((id) => {
  try {
    if (B.findTicket(board, id).status !== 'cancel') return [];
  } catch {
    return [];
  }
  const e = B.readLog(board, id).filter((x) => x.event === 'cancelled').at(-1);
  const log = B.readLog(board, t.id);
  const q = log.slice(log.findLastIndex((x) => x.event === 'amend') + 1).filter((x) => x.event === 'question' && x.by === 'foreman' && e && x.t >= e.t).at(-1);
  const a = q && log.find((x) => x.event === 'answer' && x.n === q.n);
  return [{ id, words: e?.words || '', asked: q?.id || null, answer: a ? a.words : null }];
});

// How the owner's decision on a ticket with a cancelled blocker is recorded.
export const cancelledHow = (id) => `agt amend ${id} --words "..." | agt cancel ${id} --words "..." | keep it: agt set ${id} blocked_by=<without the cancelled one>`;

// The order of agt next (and of the viewer's todo): the earliest milestone
// first (the one in progress, then the later ones in creation order, MIL-6;
// a ticket without one last), then tickets that block more of the open
// tickets, then by id (§120). open: the tickets in todo, in_progress and
// review.
// Assumption F2XC0F: §120. A ticket counts in the earliest milestone among
// its own and those of the open tickets it blocks, directly or through
// others: a blocker sitting in a later milestone is not left behind the
// work of the earlier milestone that waits for it.
export function nextOrder(open) {
  const blocking = new Map(open.map((t) => [t.id, open.filter((o) => o.fm.blocked_by.includes(t.id)).length]));
  const earlier = (a, b) => (!a || (b && B.msCompare(b, a) < 0) ? b : a);
  const ms = new Map(open.map((t) => [t.id, t.fm.milestone || null]));
  for (let changed = true, n = 0; changed && n < open.length; n++) {
    changed = false;
    for (const t of open) {
      for (const id of t.fm.blocked_by) {
        if (!ms.has(id)) continue;
        const m = earlier(ms.get(id), ms.get(t.id));
        if (m !== ms.get(id)) { ms.set(id, m); changed = true; }
      }
    }
  }
  const byMs = (a, b) => {
    const [x, y] = [ms.get(a.id), ms.get(b.id)];
    return !x || !y ? !x - !y : B.msCompare(x, y);
  };
  return (a, b) => byMs(a, b) || blocking.get(b.id) - blocking.get(a.id) || a.id.localeCompare(b.id);
}

function actor(board, t, s) {
  switch (t.status) {
    case 'todo':
      if (s.ownerWait) return 'owner';
      if (t.fm.ready) return 'start';
      if (s.stop) return 'foreman';
      if (blockers(board, t).length) return 'blocked';
      return s.proposed ? 'reviewer' : 'worker';
    case 'in_progress':
      // DOD-21, DOD-23: an amended DoD is agreed by the reviewer again
      // before the work goes on.
      if (s.ownerWait) return 'owner';
      return s.amendOpen && s.proposed && s.dodReviewed ? 'reviewer' : 'worker';
    case 'review':
      if (t.fm.passed) return 'land';
      return s.ownerWait ? 'owner' : 'reviewer';
    default:
      return null;
  }
}

// What the ticket waits for, in a few words, for ls, show and next.
export function phase(t, s) {
  if (t.status === 'todo') {
    if (s.ownerWait) return `owner:${s.ownerWait}`;
    if (t.fm.ready) return 'ready';
    if (s.stop) return `stopped:${s.stop.kind}`;
    if (s.actor === 'blocked') return 'blocked';
    return s.proposed ? 'dod-proposed' : 'dod-stage';
  }
  if (t.status === 'in_progress') return s.ownerWait ? `owner:${s.ownerWait}` : s.amendOpen ? (s.proposed ? 'amended:dod-proposed' : 'amended') : s.landBack ? 'land-back' : s.rejections ? `rejected:${s.rejections}` : 'working';
  if (t.status === 'review') return t.fm.passed ? (s.landing ? 'landing:fulltests' : s.accepted ? 'passed:accepted' : 'passed') : s.ownerWait ? `owner:${s.ownerWait}` : s.raised ? 'raised' : s.afterLandBack ? 'land-back-review' : 'reviewing';
  return t.status;
}

// The same for agt's own output: a fast ticket not sealed yet is in no DoD
// stage (MODE-2); the viewer keeps phase()'s words.
export const phaseWord = (t, s) => (s.fast && phase(t, s) === 'dod-stage' ? 'unsealed' : phase(t, s));

// The review stage of a ticket whose next actor is its reviewer, the same
// for agt next (REVIEW lines) and agt brief (the reviewer's blocks).
// since: the commit the stage judges from (land-back, changed-after-*), or
// the commit of the last verdict for a later work round.
export function reviewStage(board, t, s) {
  const round = s.rounds + 1;
  if (t.status === 'todo') return { stage: 'dod', round };
  if (t.status === 'in_progress') return { stage: 'dod-amended', round };
  if (s.raised) return { stage: 'raised', round };
  if (s.afterLandBack) {
    const since = s.backSince || s.judged || null;
    const stage = s.backKind === 'changed-after-accept' ? 'changed-after-accept' : s.backKind === 'changed' ? 'changed-after-pass' : 'land-back';
    return { stage, round, since, red: s.backKind === 'red' };
  }
  const last = B.readLog(board, t.id).filter((e) => e.event === 'verdict').at(-1);
  return { stage: 'work', round, since: s.rounds ? last?.commit || null : null };
}

const WORK_REASONS = { start: 'started', verdict: 'rejected', 'land-back': 'land sent it back', amend: 'amended by the owner', answer: 'owner answered', owner: 'owner chose', 'dod-verdict': 'amended DoD agreed', propose: 'amended DoD sealed', resubmit: 'its branch changed after it was handed over' };

// Why a ticket in in_progress is its worker's again, the same for agt next
// (WORK lines) and agt brief (the worker's blocks): mode is the brief's tag,
// why the words agt next prints.
export function workMode(board, t, s) {
  const e = B.readLog(board, t.id)[s.need];
  let why = WORK_REASONS[e?.event] || '';
  const mode = {
    start: 'started', verdict: 'rejected', 'land-back': 'land-back', amend: 'amended', answer: 'answered', propose: 'amended-agreed', resubmit: 'resubmit',
    'dod-verdict': e?.result === 'return' ? 'returned' : 'amended-agreed',
    owner: e?.on === 'stopped' ? 'stopped' : { 'retry-new': 'new-worker', 'retry-same': 'rejected', agree: 'amended-agreed', retry: 'returned' }[e?.choice],
  }[e?.event] || 'started';
  if (e?.event === 'owner' && e.on === 'stopped') why = `the owner chose ${e.choice} after the ticket stopped`;
  const changed = e?.event === 'land-back' && /^changed/.test(s.backKind);
  if (changed) why = s.backKind === 'changed-after-accept' ? 'land sent it back: after the owner\'s accept its branch changed more than label lines' : 'land sent it back: its branch changed after it passed';
  if (e?.event === 'dod-verdict' && e.result === 'return') why = 'amended DoD returned';
  if (s.fast && e?.event === 'propose') why = 'amended by the owner, sealed again';
  if (s.amendOpen && s.dodReviewed) why += ': revise the DoD and propose it (agt propose); its reviewer agrees it before the work goes on';
  return { mode: changed ? 'changed' : mode, why: why.trim() };
}

// The DoD-stage mode of a ticket in todo that is its worker's (agt brief).
// Assumption 9GYD8V: §108. The brief's mode is read from the event that
// last gave the ticket to its worker: the owner's DoD retry counts as a
// returned DoD (and in work an amended DoD returned, or retried, too); a
// cleared prerequisite or a split starts the DoD stage again from its first
// check; the owner's retry-new gives a new worker the rejected block (the
// findings under Review); an owner's agree or a light amended DoD sealed at
// propose counts as "amended DoD agreed". The analyst's prerequisite job
// is its tickets job with the worker's evidence.
export function dodMode(board, t, s) {
  const e = B.readLog(board, t.id)[s.need];
  if (e?.event === 'dod-verdict' && e.result === 'return') return 'returned';
  if (e?.event === 'owner' && e.choice === 'retry') return 'returned';
  if (e?.event === 'answer') return 'answered';
  if (s.amendOpen && e?.event === 'amend') return 'amended';
  return 'first';
}

// AGT-11, LIFE-2: work that holds an agent or a worktree counts against
// max_parallel.
// Assumption 8DGS2G: what counts is every ticket in in_progress, every ticket
// in review not yet passed, and every ticket in its DoD stage whose agent is
// recorded at work. A passed ticket waiting to land holds no agent.
// Assumption SHA1TN: TEST-15, LIFE-T26. A stopped ticket (owner wait
// "stopped") uses no room until the owner decides; once the owner decides it
// counts again at once, even when that puts the work over max_parallel
// (nothing is started meanwhile; as kerjaan2).
export function active(board, tickets = B.loadAll(board, ['todo', 'in_progress', 'review'])) {
  // MODE-15: a ticket that waits for a worker at work on another holds no agent.
  const busy = board.settings?.mode === 'fast' ? tickets.filter((t) => t.status === 'in_progress' && stateOf(board, t).working) : [];
  const waits = (t, s) => s.fast && !s.working && busy.some((o) => (s.worker ? stateOf(board, o).worker === s.worker : sameGroup(t, o)));
  return tickets.filter((t) => {
    if (busy.length && t.status === 'in_progress' && waits(t, stateOf(board, t))) return false;
    if (t.status === 'in_progress' || (t.status === 'review' && !t.fm.passed)) return stateOf(board, t).owner !== 'stopped';
    if (t.status === 'review') return false;
    if (t.status === 'todo' && !t.fm.ready) return stateOf(board, t).working;
    return false;
  });
}

// Assumption TNRCT4: REV-21 (c), OPEN-25. A ticket the owner accepted as
// is lands once its worker has added, after the accept (in commits on its
// branch after the commit accepted), at least one
// `TechDebt Shortcut <milestone>: ... (<ticket>)` label whose milestone is
// the ticket's and which names the ticket in parentheses, for the unmet
// Done when lines; until then it waits out of the land queue and agt next
// says DEBT. With no unmet line named, nothing is owed.
export function debtOwed(board, t, s) {
  if (!s.accepted || !(s.accepted.unmet || []).length) return false;
  const tip = gitTry(board.root, 'rev-parse', '--verify', '--quiet', B.branchOf(t.id)).out;
  if (!tip) return false;
  const from = s.accepted.commit ? `${s.accepted.commit}..${tip}` : `${board.settings.main_branch}...${tip}`;
  const diff = gitTry(board.root, 'diff', '--unified=0', '--no-color', from, '--', '.', `:(exclude)${B.BOARD_DIR}`).out;
  let file = '';
  for (const line of diff.split('\n')) {
    if (line.startsWith('+++ ')) file = line.slice(6);
    else if (line.startsWith('+')) {
      const l = parseLine(line.slice(1), file);
      if (l && namesDebt(l, t.id, t.fm.milestone)) return false;
    }
  }
  return true;
}

// LIFE-8: the land queue, passed tickets in the order they passed.
export function landQueue(board) {
  return B.loadAll(board, ['review']).filter((t) => t.fm.passed)
    .map((t) => ({ t, s: stateOf(board, t) }))
    .filter(({ t, s }) => !debtOwed(board, t, s))
    .sort((a, b) => String(a.s.passedAt).localeCompare(String(b.s.passedAt)) || a.t.id.localeCompare(b.t.id));
}

// AGT-53: the board is paused when its last pause or resume is a pause:
// that board log line ({ t, words }), else null. Read again only when the
// board log changed.
const pauseCache = new Map();
export function pausedBoard(board) {
  const f = `${board.logDir}/board.jsonl`;
  let key = '';
  try {
    const st = fs.statSync(f);
    key = `${st.mtimeMs}:${st.size}`;
  } catch {
    return null;
  }
  const hit = pauseCache.get(f);
  if (hit && hit.key === key) return hit.value;
  const last = B.readLog(board, 'board').filter((e) => e.event === 'pause' || e.event === 'resume').at(-1);
  const value = last?.event === 'pause' ? last : null;
  pauseCache.set(f, { key, value });
  return value;
}

// The agent at work on a ticket ({ role, agent }) or null: its next actor
// sent and not ended, or the worker labelling the debt of an owner's accept
// (TNRCT4), whose ticket's next actor is land.
export function atWork(board, t, s) {
  if (s.working) return { role: s.actor, agent: s[s.actor] };
  if (!s.paused && t.status === 'review' && t.fm.passed && s.accepted && s.sent('worker') && debtOwed(board, t, s)) return { role: 'worker', agent: s.worker };
  return null;
}

// The board's pause windows, for time counts: [{ from, to }] as log times,
// to null while the pause goes on.
export function pauseWindows(boardLog) {
  const out = [];
  for (const e of boardLog) {
    if (e.event === 'pause') out.push({ from: e.t, to: null });
    else if (e.event === 'resume' && out.length && out.at(-1).to === null) out.at(-1).to = e.t;
  }
  return out;
}

// AGT-55: records the pause of one ticket, once per board pause: false when
// it is already paused. s: its stateOf.
export function pauseTicket(board, t, s, by = {}) {
  if (!pausedBoard(board) || s.paused) return false;
  B.log(board, t.id, 'paused', by);
  return true;
}
