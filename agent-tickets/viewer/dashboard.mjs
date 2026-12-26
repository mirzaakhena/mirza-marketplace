// The Dashboard tab: how the tickets of a board are running, computed from
// the ticket logs (the same lines the Tickets and Tests tabs read), the
// board's cards and milestones, and the Agents tab's rows. Pure: the real
// board (dashboard) and the demo (demo.mjs) give it their own inputs, so
// both answer the same shape. Nothing here writes.
import * as B from '../core/board.mjs';
import { statusAfter, ticketStats, openProject } from './snapshot.mjs';
import { pauseWindows } from '../core/state.mjs';

const ms = (t) => (t ? new Date(String(t).replace(' ', 'T')).getTime() : null);
const H = 3600000;
export const STAGES = ['dod', 'ready', 'work', 'review', 'land'];
// The latest fast runs the trend shows.
export const FAST_MAX = 60;
// The landed tickets the page is given whole (its chart shows as many), and
// the days whose landings it is given by time only (landed per day).
export const LANDED_MAX = 40;
const LANDED_DAYS = 15;

export function median(xs) {
  const v = xs.filter((x) => Number.isFinite(x)).sort((a, b) => a - b);
  if (!v.length) return null;
  const m = Math.floor(v.length / 2);
  return v.length % 2 ? v[m] : Math.round((v[m - 1] + v[m]) / 2);
}

// The DoD stage starts when a worker takes the ticket up: the foreman
// records its worker (agent event, role worker), or a worker acts on it.
const pickedUp = (e) => (e.event === 'agent' && e.role === 'worker') || String(e.by || '').startsWith('worker:');
const reopens = (e) => (e.event === 'moved' && e.to === 'todo') || (e.event === 'amend' && e.from === 'done');

// Assumption BM8ZNA: the time of a landed ticket is split by where it
// stood, walking its log up to its last land: in todo from a worker
// taking it up until its DoD was sealed "dod" (the DoD stage, its
// questions to the owner included),
// in todo after the seal "ready" (waiting to start), in_progress "work",
// in review until a pass "review", in review after a pass (a verdict
// pass, or a submit that passed without reviewer) "land" (waiting to
// land). A move to todo, or an amend of a landed ticket, starts a new
// wait for a worker; a reject, a land-back, an amend or a new submit ends
// the "passed" time. Columns follow the replay's rule (snapshot.mjs
// statusAfter). Not counted: backlog time, the wait in todo before a
// worker takes the ticket up (blockers, the limit of concurrent work, the
// foreman's order), which says nothing of how the ticket was worked, and
// a pause of the ticket (AGT-55, AGT-57): from its paused event to the
// board's resume. boardWins: the board's pause windows (pauseWins).
export function stagesOf(log, boardWins = []) {
  const ev = log.filter((e) => typeof e.event === 'string').map((e) => ({ ...e, at: ms(e.t) })).filter((e) => Number.isFinite(e.at));
  const end = ev.map((e) => e.event).lastIndexOf('land');
  if (end < 0) return null;
  const P = ticketPauses(ev, boardWins);
  const out = Object.fromEntries(STAGES.map((k) => [k, 0]));
  let col = null;
  let sealed = false;
  let picked = false;
  let passed = false;
  let bucket = null;
  for (let i = 0; i <= end; i++) {
    const e = ev[i];
    if (bucket && i > 0) out[bucket] += worked(ev[i - 1].at, e.at, P);
    if (e.event === 'seal') sealed = true;
    if (reopens(e)) sealed = picked = false;
    if (pickedUp(e)) picked = true;
    if ((e.event === 'verdict' && e.result === 'pass') || (e.event === 'submit' && e.passed)) passed = true;
    else if (['verdict', 'land-back', 'resubmit', 'amend', 'submit'].includes(e.event)) passed = false;
    col = statusAfter(e, ev.slice(i + 1), 'done') || col;
    bucket = col === 'todo' ? (sealed ? 'ready' : picked ? 'dod' : null) : col === 'in_progress' ? 'work' : col === 'review' ? (passed ? 'land' : 'review') : null;
  }
  return out;
}

// The first DoD stage of a ticket: from the first time a worker took it
// up (after its last move to todo before its first seal) to that seal;
// the wait for a worker is not in it. null when never sealed, or when no
// worker is seen before the seal.
export function dodTime(log, boardWins = []) {
  const i = log.findIndex((e) => e.event === 'seal');
  if (i < 0) return null;
  const before = log.slice(0, i);
  const open = before.findLastIndex((e) => reopens(e) || (e.event === 'created' && e.status === 'todo'));
  const from = before.slice(Math.max(0, open)).find(pickedUp);
  const a = ms(from?.t);
  const b = ms(log[i].t);
  return a !== null && b !== null ? worked(a, b, ticketPauses(log.map((e) => ({ ...e, at: ms(e.t) })), boardWins)) : null;
}

// The board's pause windows in ms ({ from, to }, to Infinity while it goes on).
export const pauseWins = (boardLog) => pauseWindows(boardLog).map((w) => ({ from: ms(w.from), to: w.to ? ms(w.to) : Infinity }));
// A ticket's pauses ([from, to] in ms): each paused event to the end of the
// board pause it falls in. ev: its events with at.
function ticketPauses(ev, boardWins) {
  return ev.filter((e) => e.event === 'paused' && Number.isFinite(e.at)).map((e) => {
    const w = boardWins.find((x) => x.from <= e.at && e.at <= x.to);
    return [e.at, w ? w.to : e.at];
  });
}
// The time from a to b outside the pauses P.
function worked(a, b, P) {
  let t = Math.max(0, b - a);
  for (const [f, to] of P) t -= Math.max(0, Math.min(b, to) - Math.max(a, f));
  return Math.max(0, t);
}

// Assumption CW3CBH: tickets per hour is landed tickets divided by the hours
// agents were working, not by the clock: nights and pauses would otherwise
// decide the figure. Working time is read from what workers and reviewers do
// and from dispatch, start and land, over the whole board: the time between
// two such events counts when it is at most IDLE_MS, and a longer silence
// counts as nobody working. Tickets worked side by side share their time, so
// the figure is the board's, not one worker's. Under RATE_MIN_MS of work there
// is no figure (null): one landing would give an absurd one.
export const IDLE_MS = 30 * 60000;
export const RATE_MIN_MS = 30 * 60000;
const atWork = (e) => ['agent', 'start', 'land'].includes(e.event) || /^(worker|reviewer):/.test(String(e.by || ''));
export function rateOf(logs, landings, from, to) {
  const at = logs.flatMap((log) => log.filter(atWork).map((e) => ms(e.t))).filter((t) => t !== null && t <= to).sort((a, b) => a - b);
  let work = 0;
  for (let i = 1; i < at.length; i++) if (at[i] - at[i - 1] <= IDLE_MS) work += Math.max(0, at[i] - Math.max(at[i - 1], from));
  const n = landings.filter((t) => t > from && t <= to).length;
  return { landed: n, work, perHour: work >= RATE_MIN_MS ? Math.round((10 * n * H) / work) / 10 : null };
}

// What a bar list of counts shows: how many tickets had 0, 1, ... top+ of something.
const spread = (xs, top) => Array.from({ length: top + 1 }, (_, k) => ({ label: k === top ? `${top}+` : String(k), n: xs.filter((x) => (k === top ? x >= top : x === k)).length }));

// Assumption DYY5VE: first-pass counts the landed tickets that had at
// least one verdict (a light ticket landed without reviewer has none) and
// passed every one of them; land-backs count every land-back event of every
// ticket; "waiting for you" (ownerPart) counts the open items of agt
// questions that hold work, names up to WAITING_MAX of them by ticket title,
// and counts the labels to review apart (PG5BBP); the context meters show the
// workers that are not retired; the fast-test trend shows the fast parts
// of the latest FAST_MAX test runs that did not time out.
// in: { now, cards (board state tickets), milestones (board state),
// logs (Map id -> ticket log), agents (Agents tab rows), settings,
// owner (the Question tab's rows) }.
export function dashboardOf({ now, cards, milestones, logs, agents = [], measure, settings = {}, owner = [], boardLog = [] }) {
  const logOf = (id) => logs.get(id) || [];
  const wins = pauseWins(boardLog);
  const stats = agentStatsOf(cards.map((c) => logOf(c.id)));
  const landed = [];
  const dods = [];
  let landBacks = 0;
  let landBackTickets = 0;
  const dodReturns = [];
  for (const c of cards) {
    const log = logOf(c.id);
    const st = ticketStats(log);
    landBacks += st.landBacks;
    if (st.landBacks) landBackTickets++;
    const d = dodTime(log, wins);
    if (d !== null) dods.push(d);
    if (log.some((e) => e.event === 'seal')) dodReturns.push(st.dodReturned);
    if (c.status !== 'done') continue;
    const land = log.filter((e) => e.event === 'land').at(-1);
    const at = ms(land?.t);
    if (!at) continue;
    landed.push({
      id: c.id, title: c.title, at, cycle: st.started ? worked(st.started, at, ticketPauses(log.map((e) => ({ ...e, at: ms(e.t) })), wins)) : null,
      stages: stagesOf(log, wins), rejected: st.rejected, landBacks: st.landBacks, dodReturned: st.dodReturned,
      reviewed: log.some((e) => e.event === 'verdict'),
    });
  }
  landed.sort((a, b) => a.at - b.at);
  const reviewed = landed.filter((x) => x.reviewed);
  const withStages = landed.filter((x) => x.stages);
  const stages = {
    keys: STAGES,
    total: Object.fromEntries(STAGES.map((k) => [k, withStages.reduce((s, x) => s + x.stages[k], 0)])),
    median: Object.fromEntries(STAGES.map((k) => [k, median(withStages.map((x) => x.stages[k]))])),
    n: withStages.length,
  };
  const ms_ = milestones.map((m) => {
    const own = cards.filter((c) => c.milestone === m.id);
    const done = own.filter((c) => c.status === 'done').length;
    const cancel = own.filter((c) => c.status === 'cancel').length;
    return { id: m.id, title: m.title || '', current: !!m.current, passed: !!m.passed, reached: !!m.reached, done, cancel, open: own.length - done - cancel, gate: m.passed ? 'passed' : m.reached ? 'waiting' : m.current ? 'in progress' : 'later' };
  });
  const allLogs = cards.map((c) => logOf(c.id));
  const rate = (from, to = now) => rateOf(allLogs, landed.map((x) => x.at), from, to);
  const fast = [];
  for (const c of cards) {
    for (const e of logOf(c.id)) {
      if (e?.event !== 'test') continue;
      for (const p of e.parts || []) if (p.kind === 'fast' && typeof p.seconds === 'number' && !p.timedOut) fast.push({ at: ms(e.t), seconds: p.seconds, ticket: c.id, ok: p.exit === 0 });
    }
  }
  fast.sort((a, b) => a.at - b.at);
  return {
    now,
    settings: { fastThreshold: settings.fast_test_threshold_seconds ?? null },
    summary: {
      landed: landed.length, landed24h: landed.filter((x) => x.at > now - 24 * H).length,
      cycleMedian: median(landed.map((x) => x.cycle)), dodMedian: median(dods), dodCount: dods.length,
      firstPass: reviewed.filter((x) => !x.rejected).length, reviewed: reviewed.length,
      landBacks, landBackTickets,
      open: cards.filter((c) => ['todo', 'in_progress', 'review'].includes(c.status)).length,
      ...ownerPart(owner).summary,
    },
    waiting: ownerPart(owner).waiting,
    landed: landed.slice(-LANDED_MAX).map(({ reviewed: _, ...x }) => x),
    rate: { day: rate(now - 24 * H), before: rate(now - 48 * H, now - 24 * H), all: rate(-Infinity) },
    landedAt: landed.filter((x) => x.at > now - LANDED_DAYS * 24 * H).map((x) => x.at),
    stages,
    rejections: spread(reviewed.map((x) => x.rejected), 3),
    dodReturns: spread(dodReturns, 2),
    milestones: ms_,
    agents: agentsPart(agents, stats, measure),
    fast: fast.slice(-FAST_MAX),
  };
}

// What waits for the owner, from the Question tab's rows: the open items
// that hold work (counted, the first WAITING_MAX named by their id and
// ticket title, in the order agt questions lists them, §121) and the labels to review (counted).
export const WAITING_MAX = 3;
export function ownerPart(rows) {
  const open = rows.filter((r) => r.status === 'open');
  // §126: a question waiting for an answer is waiting for the owner, those a ticket waits on first.
  const holds = [...open.filter((r) => r.group === 'holds'), ...open.filter((r) => r.group === 'waiting')];
  return {
    summary: { waiting: holds.length, toReview: open.length - holds.length },
    waiting: holds.slice(0, WAITING_MAX).map((r) => ({ id: r.copyId || null, kind: r.kind, on: r.on || null, ticket: r.ticket, title: r.title || r.ticket || r.item, q: r.q || null })),
  };
}

// Workers used against tickets worked, and the context of the workers not
// retired against the limit.
// Assumption 2WJ8TX: the Workers card's lists, at most WORKERS_MAX each.
// "Most reused": the workers that served more than one ticket, most tickets
// first (ties: the latest active first). "Latest active": the workers by
// the time they were last sent or are at work since, newest first, retired
// ones included (they did the work). "Longest at work": the workers and
// reviewers at work now, the longest first. "Retired": the workers replaced
// for their context (AGT-45), the latest first. "Rejections": the workers
// whose work was rejected or sent back by land, counted against the worker
// recorded on the ticket at that moment, most first. "Reviewers": the
// reviewers by the time they were last sent, newest first, with the rounds
// they judged (DoD verdicts and verdicts).
export const WORKERS_MAX = 10;
// The workers of the Context list the page shows; the rest are counted.
export const CONTEXT_MAX = 8;

// Per agent, from the ticket logs: rejections and land-backs of the work of
// a worker, rounds judged by a reviewer.
export function agentStatsOf(logs) {
  const out = {};
  const of = (a) => (out[a] ||= { rejected: 0, landBacks: 0, rounds: 0 });
  for (const log of logs) {
    let worker = null;
    for (const e of log) {
      if (e.event === 'agent' && e.role === 'worker') worker = e.agent;
      if (e.event === 'verdict' && e.result !== 'pass' && worker) of(worker).rejected++;
      if (e.event === 'land-back' && worker) of(worker).landBacks++;
      const by = String(e.by || '').match(/^reviewer:(.+)$/)?.[1];
      if (by && (e.event === 'verdict' || e.event === 'dod-verdict')) of(by).rounds++;
    }
  }
  return out;
}

// agents: as the board records them; measure adds an agent's context (tabs.mjs
// agentsOf), asked only for the agents a list names.
export function agentsPart(agents, stats = {}, measure = (a) => a) {
  const workers = agents.filter((a) => a.role === 'worker');
  const workedOn = new Set(workers.flatMap((a) => a.tickets || []));
  const row = (a) => ({
    agent: a.agent, role: a.role, ticket: a.ticket || null, status: a.status, since: a.since || null, n: (a.tickets || []).length, tickets: a.tickets || [],
    rejected: stats[a.agent]?.rejected || 0, landBacks: stats[a.agent]?.landBacks || 0, rounds: stats[a.agent]?.rounds || 0,
  });
  const bySince = (a, b) => (b.since || 0) - (a.since || 0);
  const byId = new Map(agents.map((a) => [a.agent, a]));
  const top = (xs) => xs.slice(0, WORKERS_MAX).map((x) => {
    const c = measure(byId.get(x.agent), false).context;
    return { ...x, pct: c ? c.pct : null, ctx: c ? { pct: c.pct, limit: c.limit, max: c.max, tokens: c.tokens, window: c.window, idle: c.idle, cold: !!c.cold, over: !!c.over, retire: !!c.retire, past: !!c.past } : null };
  });
  const context = workers.filter((a) => a.status !== 'retired').map((a) => measure(a, false)).filter((a) => a.context && !a.context.past).sort((a, b) => b.context.pct - a.context.pct);
  return {
    workers: workers.length, tickets: workedOn.size, perWorker: workers.length ? Math.round((workedOn.size / workers.length) * 10) / 10 : null,
    contextCount: context.length,
    context: context.slice(0, CONTEXT_MAX).map((a) => ({ agent: a.agent, ticket: a.ticket || null, status: a.status, since: a.since || null, pct: a.context.pct, limit: a.context.limit, max: a.context.max, tokens: a.context.tokens, idle: a.context.idle, cold: !!a.context.cold, over: !!a.context.over, retire: !!a.context.retire })),
    reused: top(workers.map(row).filter((x) => x.n > 1).sort((a, b) => b.n - a.n || bySince(a, b))),
    latest: top(workers.map(row).sort(bySince)),
    busy: top(agents.filter((a) => (a.role === 'worker' || a.role === 'reviewer') && a.status === 'working').map(row).sort((a, b) => (a.since || 0) - (b.since || 0))),
    retired: top(workers.filter((a) => a.status === 'retired').map(row).sort(bySince)),
    retiredCount: workers.filter((a) => a.status === 'retired').length,
    rejects: top(workers.map(row).filter((x) => x.rejected + x.landBacks > 0).sort((a, b) => b.rejected + b.landBacks - (a.rejected + a.landBacks) || b.n - a.n)),
    reviewers: top(agents.filter((a) => a.role === 'reviewer').map(row).sort(bySince)),
  };
}

// The real board's dashboard, without its agents: this board-derived part is
// the caller's to cache by board signature, with agentStats for agentsPart,
// which is computed fresh (a context grows without the board changing).
export function dashboard(p, state) {
  const board = openProject(p);
  const logs = new Map(state.tickets.map((c) => [c.id, B.readLog(board, c.id)]));
  const data = dashboardOf({ now: Date.now(), cards: state.tickets, milestones: state.milestones, logs, settings: board.settings, boardLog: B.readLog(board, 'board') });
  return { data, agentStats: agentStatsOf([...logs.values()]) };
}
