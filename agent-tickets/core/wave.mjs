// Fast mode's waves (MODE-10..14): a wave is a milestone. Its tickets are
// worked side by side, then it is closed once: a sweep for functions that
// mean the same, the full tests, one try from the screen, and a report that
// holds nothing. Everything here is computed from the board and its log.
import fs from 'node:fs';
import path from 'node:path';
import * as B from './board.mjs';
import * as T from './ticket.mjs';
import { stateOf, blockers, groupKey, sameGroup } from './state.mjs';
import { role } from './roles.mjs';
import { die, gitTry } from './util.mjs';
import { parseLine, scan, isReleaseDebt } from './labels.mjs';

const OPEN = ['todo', 'in_progress', 'review'];
const steps = (board) => B.readBoardLog(board).filter((e) => e.event === 'wave');

// MODE-13: tickets that hold no wave: what waits for the owner (a ticket
// that ended NOT-DONE is one), and what waits for such a ticket or for one
// nobody works (backlog), directly or through others: Map id -> why.
function heldTickets(board, open, st) {
  const byId = new Map(open.map((t) => [t.id, t]));
  const why = (t, seen = []) => {
    if (seen.includes(t.id)) return 'its blocked_by goes round in a circle';
    const s = st.get(t.id);
    if (s.ownerWait) return s.stopped?.why || `waits for the owner (${s.ownerWait})`;
    for (const id of blockers(board, t)) {
      const b = byId.get(id);
      if (b ? why(b, [...seen, t.id]) : B.findTicket(board, id).status === 'backlog') return `waits for ${id}`;
    }
    return null;
  };
  return new Map(open.map((t) => [t.id, why(t)]).filter(([, w]) => w));
}

// A milestone made of fast tickets: its closing is the wave's, not a gate.
// One worked wholly under another mode keeps its gate (MODE-3).
export const isWave = (board, m) => board.settings.mode === 'fast' && m.tickets.some((t) => B.readLog(board, t.id).some((e) => e.event === 'propose' && e.quick === 'fast'));

// MODE-3: what a fast board still finishes the way it began: open tickets
// that are not fast, and milestones that keep their gate.
export function oldWork(board) {
  if (board.settings.mode !== 'fast') return { tickets: [], milestones: [] };
  const all = B.loadAll(board);
  const old = (t) => t.status === 'done' || (OPEN.includes(t.status) && !stateOf(board, t).fast);
  return {
    tickets: all.filter((t) => t.status !== 'done' && old(t)),
    milestones: B.milestones(board, all).filter((m) => !m.passed && m.tickets.some(old) && !isWave(board, m)),
  };
}

// The oldest wave not closed yet and the step it is at, or wave null.
// step: work, busy (its tickets are in, an agent still works elsewhere),
// sweep, fulltests, try, close.
export function waveState(board) {
  const all = B.loadAll(board);
  const open = all.filter((t) => OPEN.includes(t.status));
  const st = new Map(open.map((t) => [t.id, stateOf(board, t)]));
  const held = heldTickets(board, open, st);
  const live = (t) => t.status !== 'done' && !held.has(t.id);
  const wave = B.milestones(board, all).find((m) => !m.passed && m.tickets.length && (m.tickets.some(live) || isWave(board, m))) || null;
  const blog = B.readBoardLog(board);
  // MODE-11: the first wave is small.
  const size = blog.some((e) => e.event === 'gate-passed' && e.wave) ? 10 : 5;
  const backlog = all.filter((t) => t.status === 'backlog').map((t) => t.id);
  // A plan holds while one of the tickets it chose is still in the wave.
  const planned = steps(board).filter((e) => e.step === 'planned');
  const plannedFor = (m) => planned.some((e) => e.milestone === m.id && m.tickets.some((t) => e.tickets.includes(t.id)));
  const started = !!wave && B.begun(board, wave);
  const last = planned.at(-1);
  const w = { wave, held, size, backlog, started, step: null, full: null };
  // The analyst fills a wave nobody has started, once.
  w.plan = backlog.length > 0 && (wave
    ? !started && wave.tickets.length < size && !plannedFor(wave)
    : !(last && !last.milestone && backlog.every((id) => last.left.includes(id))));
  if (!wave) return w;
  // What a ticket of the wave waits for may sit in a later one: it goes too.
  const needed = new Set(wave.tickets.filter(live).map((t) => t.id));
  for (const id of needed) for (const b of open.find((t) => t.id === id)?.fm.blocked_by || []) needed.add(b);
  w.mayStart = (t) => (needed.has(t.id) || B.msCompare(t.fm.milestone, wave.id) <= 0) && !(w.plan && t.fm.milestone === wave.id);
  if (w.plan || wave.tickets.some(live)) return { ...w, step: 'work' };
  // A ticket left in a closed wave that may go on again is about to start, too.
  const closed = new Set(B.milestones(board, all).filter((m) => m.closed).map((m) => m.id));
  if (open.some((t) => !held.has(t.id) && (t.status !== 'todo' || st.get(t.id).working || closed.has(t.fm.milestone)))) return { ...w, step: 'busy' };
  if (!wave.tickets.some((t) => t.status === 'done')) return { ...w, step: 'close' }; // nothing landed, nothing to look at
  const done = (step) => blog.some((e) => e.event === 'wave' && e.milestone === wave.id && e.step === step);
  const lastLand = blog.findLastIndex((e) => e.event === 'land' && e.milestone === wave.id);
  w.full = blog.findLast((e, i) => i > lastLand && e.event === 'fulltest' && e.milestone === wave.id) || null;
  w.step = !done('swept') ? 'sweep' : board.settings.full_test_command && !w.full ? 'fulltests' : !done('tried') ? 'try' : 'close';
  return w;
}

const fullText = (w) => (!w.full ? 'no full_test_command is set, so no full tests ran' : w.full.exit === 0 ? 'full tests green' : `full tests failed (${w.full.log})`);

// The lines of agt next for the wave.
export function waveLines(board, w) {
  const id = w.wave?.id;
  const n = w.wave?.tickets.filter((t) => t.status === 'done').length;
  const lines = [];
  if (w.step === 'sweep') lines.push(`SWEEP ${id}: ${n} ticket(s) of the wave are in main and no worker runs; brief the analyst to look for functions that mean the same (agt brief --role analyst --job sweep) (MODE-12)`);
  if (w.step === 'fulltests') lines.push(`FULLTESTS ${id}: the wave is swept; run agt fulltest ${id} once (MODE-12)`);
  if (w.step === 'try') lines.push(`TRY ${id}: ${fullText(w)}; dispatch one new agent to try the main flows of the wave from the screen (agt brief --role analyst --job try); what is broken becomes bug tickets in the next wave (MODE-12)`);
  if (w.step === 'close') lines.push(`REPORT ${id}: run agt milestone wave ${id} closed and give the owner the short report it prints; the next wave does not wait for the owner (MODE-14)`);
  if (w.plan) lines.push(`NEXT-WAVE ${id || 'none yet'}: ${w.backlog.length} ticket(s) in backlog; brief the analyst to choose the wave, at most ${w.size} tickets (agt brief --role analyst --job wave) (MODE-11)`);
  return lines;
}

// MODE-6: which mode's text the foreman read last, and in which session. Kept
// beside the test runs: it is about this machine's sessions, not the board's history.
const briefFile = (board) => path.join(board.runs, 'foreman-brief.json');
export function noteForemanBrief(board, session) {
  fs.mkdirSync(board.runs, { recursive: true });
  fs.writeFileSync(briefFile(board), JSON.stringify({ mode: board.settings.mode, session }));
}
// The line of agt next that sends the foreman back to its brief, or null.
// Outside fast mode only a change of mode is said.
export function briefDue(board, session) {
  let last = null;
  try {
    last = JSON.parse(fs.readFileSync(briefFile(board), 'utf8'));
  } catch {}
  const mode = board.settings.mode;
  if (last && last.mode !== mode) return `MODE-CHANGED from ${last.mode} to ${mode}: run agt brief --role foreman now and follow it; what you read before no longer holds (MODE-6)`;
  if (mode === 'fast' && (!last || (session && last.session !== session))) return 'BRIEF: this session has not read its instructions yet; run agt brief --role foreman now and follow it (MODE-6)';
  return null;
}

// What is in the next waves already: an agent that takes the try over must
// not write the same bug tickets again.
const nextWaveText = (board, wave) => {
  const ts = B.milestones(board).filter((m) => !m.passed && B.msCompare(m.id, wave.id) > 0).flatMap((m) => m.tickets);
  return `Already in the next wave: ${ts.length ? ts.map((t) => `${t.id} ${t.title}`).join('; ') : 'nothing'}`;
};

// The head of the analyst's brief in fast mode.
export function waveHead(board) {
  const w = waveState(board);
  if (!w.wave) return `Wave: none is open; the next one holds at most ${w.size} tickets (agt move <id> todo --milestone next makes it)`;
  return [`Wave: ${w.wave.id}, step ${w.step}, ${w.wave.tickets.length} ticket(s), at most ${w.size}${w.started ? '; it has started: it is not filled up any more' : ''}`,
    w.step === 'try' ? `Full tests: ${fullText(w)}` : null,
    w.started ? `Its tickets: ${w.wave.tickets.map((t) => `${t.id} [${w.held.has(t.id) ? 'NOT DONE' : t.status}] ${t.title}`).join('; ')}` : null,
    w.step === 'try' ? nextWaveText(board, w.wave) : null].filter(Boolean).join('\n');
}

// MODE-15: the groups the analyst made, to check them by.
function groupsText(tickets) {
  const keys = [...new Set(tickets.filter((t) => tickets.some((o) => sameGroup(t, o))).map(groupKey))];
  return `GROUPS ${keys.length ? keys.map((k) => tickets.filter((t) => groupKey(t) === k).map((t) => t.id).join(' ')).join(' | ') : 'none'}; every other ticket is on its own`;
}

const USAGE = 'usage (fast mode): agt milestone wave <MS-id>|none planned  |  <MS-id> swept [<merge ticket>]  |  <MS-id> tried "<what works, what is broken>"  |  <MS-id> closed';

// `agt milestone wave`: records the step just done.
export function waveCommand(board, [ref, step, ...rest]) {
  if (board.settings.mode !== 'fast') die('waves exist only in fast mode (MODE-10)');
  if (!['planned', 'swept', 'tried', 'closed'].includes(step)) die(USAGE);
  return B.withLock(board, 'board', () => {
    const w = waveState(board);
    const put = (data) => B.boardLog(board, 'wave', { milestone: w.wave?.id || null, step, ...data });
    if (ref === 'none' ? w.wave || step !== 'planned' : ref !== w.wave?.id) die(`the open wave is ${w.wave?.id || 'none'}, not ${ref}`);
    const need = (s) => { if (w.step !== s) die(`${ref} is at step ${w.step}, not ${s}: agt next says what comes first`); };
    if (step === 'planned') {
      put({ left: w.backlog, tickets: w.wave ? w.wave.tickets.map((t) => t.id) : [] });
      return [`PLANNED ${ref}: ${w.wave ? `${w.wave.tickets.length} ticket(s)` : 'no ticket is fit for a wave now'}, ${w.backlog.length} left in backlog`, w.wave ? groupsText(w.wave.tickets) : null];
    }
    if (step === 'swept') {
      const merge = rest[0] ? B.get(board, rest[0]) : null;
      if (merge && (merge.fm.milestone !== ref || !OPEN.includes(merge.status))) die(`${merge.id} is no open ticket of ${ref}: the merge ticket goes into the same wave (--todo --milestone ${ref})`);
      if (!merge || w.wave.tickets.some((t) => t.id !== merge.id && t.status !== 'done' && !w.held.has(t.id))) need('sweep');
      put({ merge: merge?.id });
      return [merge ? `SWEPT ${ref}: ${merge.id} merges what means the same, then the wave goes on` : `SWEPT ${ref}: nothing means the same; the wave goes on with no ticket`];
    }
    if (step === 'tried') {
      need('try');
      put({ result: T.oneLine(rest.join(' ')) || die(USAGE) });
      return [`TRIED ${ref}`];
    }
    if (role()) die(`the foreman closes a wave, not the ${role()}`, 6);
    need('close');
    const own = steps(board).filter((e) => e.milestone === ref);
    const lands = B.readBoardLog(board).filter((e) => e.event === 'land' && e.milestone === ref);
    const debts = lands.flatMap((e) => e.debts || []);
    B.boardLog(board, 'gate-passed', { id: ref, wave: true });
    return [`WAVE-CLOSED ${ref}`,
      ...w.wave.tickets.filter((t) => t.status === 'done').map((t) => `IN-MAIN ${t.id} ${t.title}`),
      ...w.wave.tickets.filter((t) => t.status !== 'done').map((t) => `NOT-DONE ${t.id} ${t.title}: ${w.held.get(t.id)}`),
      `FULLTESTS ${w.full ? fullText(w) : 'not run'}`,
      `TRIED ${own.findLast((e) => e.step === 'tried')?.result || 'not tried: nothing landed'}`,
      ...lands.flatMap((e) => (e.assumptions || []).map((a) => `ASSUMPTION ${a.file}: ${a.text}`)),
      `RELEASE-DEBT ${scan(board.root).labels.filter(isReleaseDebt).length} in the code, ${debts.length} new in this wave`,
      ...debts.map((d) => `NEW-DEBT ${d.file}: ${d.text}`),
      'REPORT these to the owner, short, without a question; then agt next: nothing waits for the answer'];
  });
}

// LBL-23, LBL-26: the Assumption labels and release debts a range of commits adds.
export function labelsIn(board, ...range) {
  const out = { assumptions: [], debts: [] };
  let file = '';
  for (const line of gitTry(board.root, 'diff', '--unified=0', ...range, '--', '.', `:(exclude)${B.BOARD_DIR}`).out.split('\n')) {
    if (line.startsWith('+++ ')) file = line.slice(6);
    else if (line.startsWith('+') && !line.startsWith('+++')) {
      const l = parseLine(line.slice(1), file);
      if (l?.kind === 'Assumption') out.assumptions.push({ id: l.id, file, text: l.text });
      if (l && isReleaseDebt(l)) out.debts.push({ file, text: l.text });
    }
  }
  return out;
}
