// Where a ticket stands, read from its file and its ticket log (REC-4: the log
// is the source of truth for agents, seal and trusted test results).
// Assumption KAA75K: OPEN-2. There is no stored state machine: the folder
// gives the status (TKT-15), two frontmatter marks give ready and passed,
// and everything else (who must act next, round trips, rejections, waiting
// for the owner) is computed here from the log, the same way every time.
import * as B from './board.mjs';
import * as T from './ticket.mjs';

export function stateOf(board, t, log = B.readLog(board, t.id)) {
  const s = {
    need: -1, agentAt: { worker: -1, reviewer: -1 }, worker: null, reviewer: null,
    dodReturns: 0, proposed: false, rejections: 0, owner: null, stop: null,
    seal: null, sealAt: -1, amendAt: -1, raised: false, removed: false,
    passedAt: null, judged: null, submitted: null, redproofAt: -1, startAt: -1,
    specific: null, accepted: null, landBack: null, failedSubmits: 0, rounds: 0, lastReject: null,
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
        Object.assign(s, { proposed: true, need: i });
        break;
      case 'dod-verdict':
        Object.assign(s, { proposed: false, need: i });
        if (e.result === 'return' && ++s.dodReturns >= 2) s.owner = 'dod'; // DOD-32
        break;
      case 'seal':
        Object.assign(s, { seal: e.print, sealAt: i });
        break;
      case 'amend':
        Object.assign(s, { amendAt: i, need: i, owner: null, passedAt: null, dodReturns: 0, proposed: false, rejections: 0 });
        break;
      case 'owner':
        Object.assign(s, { owner: null, need: i });
        if (e.choice === 'retry') s.dodReturns = 0;
        if (e.choice === 'retry-same' || e.choice === 'retry-new') s.rejections = 0;
        if (e.choice === 'retry-new') s.worker = null;
        if (e.choice === 'accept') Object.assign(s, { accepted: e, passedAt: e.t, judged: e.commit });
        break;
      case 'remove-reviewer':
        Object.assign(s, { removed: true, raised: false });
        break;
      case 'agent':
        if (e.role === 'worker' || e.role === 'reviewer') {
          s.agentAt[e.role] = i;
          s[e.role] = e.agent;
        }
        break;
      case 'start':
        Object.assign(s, { need: i, startAt: i, landBack: null });
        break;
      case 'tests':
        s.specific = e.command;
        break;
      case 'test':
        if (e.kind === 'submit') s.failedSubmits = e.exit === 0 ? 0 : s.failedSubmits + 1;
        break;
      case 'redproof':
        s.redproofAt = i;
        break;
      case 'submit':
        Object.assign(s, { need: i, submitted: e.commit, landBack: null });
        if (e.passed) Object.assign(s, { passedAt: e.t, judged: e.commit });
        break;
      case 'verdict':
        s.need = i;
        s.rounds++;
        if (e.result === 'pass') Object.assign(s, { passedAt: e.t, judged: e.commit });
        else if ((e.grounds || []).includes('dod') && s.raised) s.owner = 'raised-dod';
        else {
          s.lastReject = e;
          if (++s.rejections >= 2) s.owner = 'rejections'; // REV-4
        }
        break;
      case 'raise':
        Object.assign(s, { raised: true, passedAt: null, need: i });
        break;
      case 'land-back':
        Object.assign(s, { need: i, passedAt: null, landBack: e });
        break;
    }
  });
  s.openQuestions = T.questions(t).filter((q) => q.status === 'open');
  s.ownerWait = s.owner || (s.openQuestions.length ? 'question' : null);
  s.reviewed = reviewed(t, s);
  s.amendOpen = s.amendAt > s.sealAt;
  s.sealOk = !s.seal || s.seal === T.sealPrint(t);
  s.actor = actor(board, t, s);
  s.working = (s.actor === 'worker' || s.actor === 'reviewer') && s.agentAt[s.actor] > s.need;
  return s;
}

// DOD-26..30: a light ticket has no reviewer unless the tool raised it at
// land; only the owner removes a reviewer.
export const reviewed = (t, s) => (s.removed ? false : t.fm.light ? s.raised : true);

export const blockers = (board, t) => t.fm.blocked_by.filter((id) => {
  try {
    return B.findTicket(board, id).status !== 'done';
  } catch {
    return false; // a ticket that is gone blocks nothing
  }
});

function actor(board, t, s) {
  switch (t.status) {
    case 'todo':
      if (t.fm.ready) return 'start';
      if (s.ownerWait) return 'owner';
      if (s.stop) return 'foreman';
      if (blockers(board, t).length) return 'blocked';
      return s.proposed ? 'reviewer' : 'worker';
    case 'in_progress':
      return s.ownerWait ? 'owner' : 'worker';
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
    if (t.fm.ready) return 'ready';
    if (s.ownerWait) return `owner:${s.ownerWait}`;
    if (s.stop) return `stopped:${s.stop.kind}`;
    if (s.actor === 'blocked') return 'blocked';
    return s.proposed ? 'dod-proposed' : 'dod-stage';
  }
  if (t.status === 'in_progress') return s.ownerWait ? `owner:${s.ownerWait}` : s.landBack ? 'land-back' : s.rejections ? `rejected:${s.rejections}` : 'working';
  if (t.status === 'review') return t.fm.passed ? 'passed' : s.ownerWait ? `owner:${s.ownerWait}` : s.raised ? 'raised' : 'reviewing';
  return t.status;
}

// AGT-11, LIFE-2: work that holds an agent or a worktree counts against
// max_parallel.
// Assumption 8DGS2G: what counts is every ticket in in_progress, every ticket
// in review not yet passed, and every ticket in its DoD stage whose agent is
// recorded at work. A passed ticket waiting to land holds no agent.
export function active(board, tickets = B.loadAll(board, ['todo', 'in_progress', 'review'])) {
  return tickets.filter((t) => {
    if (t.status === 'in_progress') return true;
    if (t.status === 'review') return !t.fm.passed;
    if (t.status === 'todo' && !t.fm.ready) return stateOf(board, t).working;
    return false;
  });
}

// LIFE-8: the land queue, passed tickets in the order they passed.
export function landQueue(board) {
  return B.loadAll(board, ['review']).filter((t) => t.fm.passed)
    .map((t) => ({ t, s: stateOf(board, t) }))
    .sort((a, b) => String(a.s.passedAt).localeCompare(String(b.s.passedAt)) || a.t.id.localeCompare(b.t.id));
}
