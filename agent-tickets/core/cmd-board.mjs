// Board commands: init, new, set, write, show, ls, status, move, milestone,
// history, lessons, split, labels, label-id, doctor.
import fs from 'node:fs';
import path from 'node:path';
import * as B from './board.mjs';
import * as T from './ticket.mjs';
import * as L from './labels.mjs';
import { ofTicket as questionsOf } from './questions.mjs';
import { stateOf, phaseWord, sameGroup, groupKey, GROUP_MAX, active, landQueue, blockers } from './state.mjs';
import { role, WRITES } from './roles.mjs';
import { seal, sealFast, ownerItems, ownerGroups } from './cmd-dod.mjs';
import { waveCommand, isWave } from './wave.mjs';
import { createHash } from 'node:crypto';
import { die, gitTry, now, minute, parseArgs, listArg } from './util.mjs';

const say = (...lines) => console.log(lines.filter((l) => l !== null && l !== undefined && l !== '').join('\n'));

// Text given as "-" is read from stdin.
export const textArg = (v) => (v === '-' ? fs.readFileSync(0, 'utf8') : String(v ?? '')).trim();

// ----- init -----

export function init(argv) {
  const { opt } = parseArgs(argv, { values: ['language', 'fast', 'full', 'main'] });
  const board = B.openBoard({ mustExist: false });
  const fresh = !fs.existsSync(path.join(board.dir, 'settings.json'));
  for (const s of [...B.STATUSES, 'log']) {
    fs.mkdirSync(path.join(board.dir, s), { recursive: true });
    if (s !== 'log') fs.writeFileSync(path.join(board.dir, s, '.gitkeep'), '');
  }
  fs.writeFileSync(path.join(board.dir, '.gitignore'), 'worktrees/\nruns/\nhandoff/\n.*.lock/\n');
  if (!fs.existsSync(path.join(board.dir, 'lessons.md'))) fs.writeFileSync(path.join(board.dir, 'lessons.md'), '# Lessons\n\n');
  if (fresh) {
    const cur = gitTry(board.root, 'symbolic-ref', '--short', 'HEAD').out;
    const s = { ...B.DEFAULTS, main_branch: opt.main || cur || 'main' };
    for (const key of ['fast_done_when', 'fast_out_of_scope', 'fast_worker_context_max']) delete s[key]; // written only by who wants others
    if (opt.language) s.language = opt.language;
    if (opt.fast) s.fast_test_command = opt.fast;
    if (opt.full) s.full_test_command = opt.full;
    fs.writeFileSync(path.join(board.dir, 'settings.json'), JSON.stringify(s, null, 2) + '\n');
  }
  const settings = B.readSettings(board);
  const { why } = B.commitBoard({ ...board, settings }, 'agt init: the agent-tickets board');
  say(`${fresh ? 'INIT' : 'EXISTS'} ${board.dir}`, `SETTINGS ${path.join(board.dir, 'settings.json')}`, why ? `NOT-COMMITTED ${why}` : `COMMITTED the board on ${settings.main_branch}`);
}

// ----- commit-board (AQ1K08) -----

export function commitBoardCmd(argv) {
  const { opt } = parseArgs(argv, { values: ['message'] });
  const board = B.openBoard();
  const r = B.commitBoard(board, opt.message || 'agt: the board');
  if (r.why) die(`NOT-COMMITTED ${r.why}`);
  say(r.commit ? `COMMITTED ${r.commit} the board on ${board.settings.main_branch}` : 'NOTHING the board has nothing to commit');
}

// ----- new (LIFE-T1; LIFE-T28 when its milestone is already chosen) -----

const NEW_OPTS = { values: ['type', 'background', 'request', 'repro', 'milestone', 'same-as', 'blocked-by', 'related', 'group'], bools: ['todo', 'light'] };

// TKT-8, MIL-5: a ticket in todo has a Request, How to reproduce for a bug,
// and a milestone.
function todoGaps(t) {
  const gaps = [];
  if (!T.section(t, 'Request')) gaps.push('Request is empty');
  if (t.fm.type === 'bug' && !T.section(t, 'How to reproduce')) gaps.push('a bug needs How to reproduce');
  return gaps;
}

export function create(argv) {
  const { pos, opt } = parseArgs(argv, NEW_OPTS);
  const board = B.openBoard();
  const type = opt.type || 'feature';
  if (!T.TYPES.includes(type)) die(`--type is one of ${T.TYPES.join(', ')}`);
  return B.withLock(board, 'board', () => {
    const t = {
      id: B.newId(board), title: B.cleanTitle(pos.join(' ')), extra: [],
      fm: { type, milestone: '', light: !!opt.light, blocked_by: listArg(opt['blocked-by']), related: listArg(opt.related), created: now().slice(0, 16) },
      sections: { ...T.template(type), Background: textArg(opt.background), Request: textArg(opt.request), ...(opt.repro ? { 'How to reproduce': textArg(opt.repro) } : {}) },
    };
    for (const id of [...t.fm.blocked_by, ...t.fm.related]) B.findTicket(board, id);
    if (opt.group) t.fm.group = groupOf(board, t, opt.group);
    const status = opt.todo ? 'todo' : 'backlog';
    // §124, MIL-5, MIL-8: a ticket goes to todo when its milestone is
    // chosen (by the owner, or its origin's for a split, a prerequisite, a
    // bug from full tests: MIL-18); without one it is born in backlog, and a
    // backlog ticket has no milestone.
    if (status === 'todo' && !opt.milestone && !opt['same-as']) die(board.settings.mode === 'fast' ? 'not created: a ticket goes to todo only into a wave: give --milestone <MS-id|next> or --same-as <ticket>; without --todo it is born in backlog (MODE-11)' : 'not created: a ticket goes to todo only into a milestone already chosen (MIL-8, §124): give --milestone <MS-id|current|next> (the owner\'s choice, or the origin ticket\'s for a split, prerequisite or full-tests bug) or --same-as <ticket>; without a chosen milestone leave out --todo, so it is born in backlog');
    if (status === 'backlog' && (opt.milestone || opt['same-as'])) die('not created: a backlog ticket has no milestone (MIL-5, §124): add --todo to put it in that milestone, or leave the milestone out');
    if (status === 'todo') {
      const gaps = todoGaps(t);
      if (gaps.length) die(`not created: a ticket in todo needs its Request (TKT-8): ${gaps.join('; ')}`);
    }
    // MIL-7, MIL-8 (2MEK4B): the later tickets of one request name the
    // milestone the first got, by its id or by that ticket.
    if (opt['same-as'] && opt.milestone) die('--milestone or --same-as, not both');
    if (opt['same-as']) {
      const first = B.get(board, opt['same-as']);
      if (first.status === 'backlog') die(`${first.id} is in backlog, which has no milestone (MIL-5, §124): give --milestone <MS-id>`);
      t.fm.milestone = first.fm.milestone || die(`${first.id} has no milestone to share`);
    } else if (opt.milestone) t.fm.milestone = B.resolveMilestone(board, opt.milestone);
    checkGroup(board, t, status);
    B.save(board, t, status);
    B.log(board, t.id, 'created', { status, milestone: t.fm.milestone || undefined });
    if (status === 'todo') B.log(board, t.id, 'moved', { from: null, to: 'todo' });
    say(`CREATED ${t.id} ${status}${t.fm.milestone ? ` ${t.fm.milestone}` : ''}`, `FILE ${t.file}`, ...(status === 'todo' ? sealIfFast(board, t) : []));
    return t;
  });
}

// MODE-2: a ticket that enters todo on a fast board is sealed there.
const sealIfFast = (board, t) => (stateOf(board, t).fast ? sealFast(board, t) : []);


// MODE-15: the group a ticket joins, named by any ticket in it; '' for none.
function groupOf(board, t, ref) {
  if (board.settings.mode !== 'fast') die('groups exist only in fast mode (MODE-15)');
  if (ref === 'none') return '';
  const o = B.get(board, ref);
  return groupKey(o) === t.id ? '' : groupKey(o);
}
function checkGroup(board, t, status = t.status) {
  if (status !== 'todo') return;
  const mates = B.loadAll(board).filter((o) => sameGroup(t, o));
  if (mates.length >= GROUP_MAX) die(`a group holds at most ${GROUP_MAX} tickets of a wave, and this one has ${mates.map((o) => o.id).join(' ')}: leave ${t.id} alone or start another group (MODE-15)`);
}

// AGT-10: tickets that wait for each other in a circle never start.
function noCircle(board, t) {
  const open = new Map(B.loadAll(board).filter((o) => o.status !== 'done').map((o) => [o.id, o.fm.blocked_by]));
  const walk = (id, way) => {
    if (id === t.id) die(`not set: ${[t.id, ...way].join(' waits for ')} waits for ${t.id}: tickets that wait for each other never start (AGT-10)`);
    if (!way.includes(id)) for (const next of open.get(id) || []) walk(next, [...way, id]);
  };
  for (const ref of t.fm.blocked_by) walk(B.findTicket(board, ref).id, []);
}

// ----- set -----

export function set(argv) {
  const { pos, opt } = parseArgs(argv, { values: ['words'] });
  const board = B.openBoard();
  B.withLock(board, 'board', () => {
    const t = B.get(board, pos[0]);
    const s = stateOf(board, t);
    const keys = {};
    for (const kv of pos.slice(1)) {
      const m = kv.match(/^([a-z_]+)=(.*)$/s);
      if (!m) die(`"${kv}" is not key=value`);
      const [, k, v] = m;
      if (k === 'title') t.title = B.cleanTitle(v);
      else if (k === 'type') {
        if (!T.TYPES.includes(v)) die(`type is one of ${T.TYPES.join(', ')}`);
        t.fm.type = v;
      } else if (k === 'light') {
        // DOD-26 is the analyst's mark at writing time; once sealed, only
        // the owner takes a reviewer away (DOD-30).
        if (!['true', 'false'].includes(v)) die('light is true or false');
        if (s.fast) die('light means nothing on a fast ticket: every ticket goes the same way (MODE-4)');
        if (s.seal || !['backlog', 'todo'].includes(t.status)) die('light is set before the DoD is sealed; a sealed ticket keeps its reviewer (DOD-30)');
        // DOD-30: once a reviewer is recorded or a DoD proposed, making the
        // ticket light takes its reviewer away: the owner's alone.
        if (v === 'true' && !t.fm.light && (s.reviewer || B.readLog(board, t.id).some((e) => e.event === 'propose'))) {
          if (role()) die(`${t.id} already has ${s.reviewer ? `reviewer ${s.reviewer}` : 'a proposed DoD'}; making it light now takes the reviewer away, which only the owner does (DOD-30): the foreman records agt set ${t.id} light=true --words "<owner's words>"`, 6);
          if (!T.oneLine(opt.words)) die(`making ${t.id} light now takes its reviewer away (DOD-30): the owner's words are needed, as said: --words "<owner's words>"`);
          keys.words = T.oneLine(opt.words);
        }
        t.fm.light = v === 'true';
      } else if (k === 'blocked_by' || k === 'related') {
        t.fm[k] = listArg(v);
        for (const id of t.fm[k]) if (B.findTicket(board, id).id === t.id) die('a ticket cannot name itself');
        if (k === 'blocked_by') noCircle(board, t);
      } else if (k === 'milestone') {
        // MIL-5 (§124): a backlog ticket has no milestone; it gets one by
        // going to todo in the milestone the owner chose.
        if (t.status === 'backlog') die(`${t.id} is in backlog, which has no milestone (MIL-5, §124): ${board.settings.mode === 'fast' ? 'to put it in a wave' : 'once the owner chose one'}, agt move ${t.id} todo --milestone <MS-id>`);
        t.fm.milestone = B.resolveMilestone(board, v);
      } else if (k === 'group' && board.settings.mode === 'fast') {
        if (!['backlog', 'todo'].includes(t.status)) die(`${t.id} is in ${t.status}: a group is chosen before its ticket starts (MODE-15)`);
        t.fm.group = groupOf(board, t, v || 'none');
      } else die(`unknown key "${k}"; keys: title, type, ${board.settings.mode === 'fast' ? 'group' : 'light'}, blocked_by, related, milestone`);
      keys[k] = k === 'milestone' ? t.fm.milestone : v;
    }
    const said = keys.words;
    delete keys.words;
    if (!Object.keys(keys).length) die('usage: agt set <id> key=value...');
    if (said) T.appendTo(t, 'Review', `- ${minute()} Owner made it a light ticket, without its reviewer: "${said}"`);
    if ('group' in keys || 'milestone' in keys) checkGroup(board, t);
    B.save(board, t);
    B.log(board, t.id, 'set', { keys, words: said });
    const out = [`SET ${t.id} ${Object.entries(keys).map(([k, v]) => `${k}=${v}`).join(' ')}`];
    // A DoD waiting for a reviewer that is no longer there holds as written (DOD-27).
    if (said && t.status === 'todo' && s.proposed) {
      out.push(`SEALED ${t.id} ${seal(board, t, 'owner')}`, `READY ${t.id}`);
      B.save(board, t);
    }
    say(...out);
  });
}

// ----- write: one section of the contract or the record -----

const sectionName = (name) => ['Title', ...T.SECTIONS].find((s) => s.toLowerCase() === String(name || '').toLowerCase().replace(/[-_]/g, ' '));

export function write(argv) {
  const { pos } = parseArgs(argv);
  const board = B.openBoard();
  const name = sectionName(pos[1]) || die(`which section? one of: Title, ${T.SECTIONS.join(', ')}`);
  if (pos[2] === undefined) die('usage: agt write <id> "<section>" "<text>"   (or - to read the text from stdin)');
  const text = textArg(pos.slice(2).join(' '));
  B.withLock(board, 'board', () => {
    const t = B.get(board, pos[0]);
    if (['Questions', 'Review'].includes(name)) die(`${name} is written by the tool (agt question/answer, agt verdict), never by hand (OPEN-19)`);
    const r = role();
    if (r && !WRITES[r].includes(name)) die(`the ${r} does not write ${name}`, 6);
    if (t.status === 'done') die(`${t.id} has landed; it is not written any more`);
    if (t.status === 'cancel') die(`${t.id} is cancelled; it is not written any more`);
    const s = stateOf(board, t);
    // DOD-23: once sealed, the sealed sections change only after the
    // owner's amend.
    if (T.SEALED.includes(name) && s.seal && !s.amendOpen) die(`${name} is sealed (${s.seal}). Only the owner changes it: the foreman brings it to the owner and records \`agt amend ${t.id} --words "<owner's words>"\` first (DOD-23).`);
    // TKT-5, AGT-19: the analyst writes Request and How to reproduce; after
    // the owner's amend also in work, until the ticket lands.
    if (r === 'analyst' && !['backlog', 'todo'].includes(t.status) && !s.amendOpen) die(`the analyst writes tickets in backlog and todo, or a ticket the owner amended; ${t.id} is in ${t.status}`);
    if (r === 'worker' && ['Done when', 'Out of scope'].includes(name) && t.status === 'todo' && t.fm.ready) die(`${t.id} is ready: its ${s.fast ? 'contract' : 'DoD'} is sealed`);
    if (name === 'Title') t.title = B.cleanTitle(text);
    else t.sections[name] = text;
    B.save(board, t);
    B.log(board, t.id, 'write', { section: name });
    say(`WROTE ${t.id} ${name}`);
  });
}

// ----- show, ls, history, status -----

export function stateLines(board, t, s = stateOf(board, t)) {
  const lastRun = B.readLog(board, t.id).filter((e) => e.event === 'test' && e.counts).at(-1);
  return [
    `STATUS ${t.status} ${phaseWord(t, s)}${s.actor ? ` next:${s.actor}${s.working ? '(working)' : ''}` : ''}`,
    s.fast ? `MILESTONE ${t.fm.milestone || '-'}  MODE fast` : `MILESTONE ${t.fm.milestone || '-'}  LIGHT ${t.fm.light}  REVIEWER ${s.reviewed ? 'yes' : 'no'}${s.quick ? `  MODE ${s.quick}` : ''}`,
    s.fast && s.worker ? `AGENTS worker ${s.worker}` : s.worker || s.reviewer ? `AGENTS worker ${s.worker || '-'} reviewer ${s.reviewer || '-'}` : null,
    s.seal ? `SEAL ${s.seal} ${s.sealOk ? 'intact' : s.amendOpen ? 'amend open' : 'CHANGED without amend'}` : null,
    t.fm.blocked_by.length ? `BLOCKED_BY ${t.fm.blocked_by.join(' ')}${blockers(board, t).length ? ` (waiting: ${blockers(board, t).join(' ')})` : ' (all done)'}` : null,
    s.stop ? `STOPPED ${s.stop.kind}: ${s.stop.why}${s.stop.at ? ` at ${s.stop.at}` : ''}` : null,
    s.dodReturns ? `DOD-RETURNS ${s.dodReturns}/2` : null,
    s.rejections ? `REJECTIONS ${s.rejections}/2` : null,
    s.specific ? `SPECIFIC-TESTS ${s.specific}` : null,
    // REV-14: a counted run on this content is not run again by the reviewer.
    lastRun ? `COUNTED-RUN ${lastRun.kind} ${lastRun.exit === 0 ? 'PASS' : 'FAIL'} ${lastRun.t} content ${lastRun.fingerprint || '-'}` : null,
    B.worktreeOf(board, t.id) ? `WORKTREE ${B.worktreeOf(board, t.id)}` : null,
  ];
}

export function show(argv) {
  const { pos, opt } = parseArgs(argv, { bools: ['path', 'state'] });
  const board = B.openBoard();
  const t = B.get(board, pos[0]);
  if (opt.path) return say(t.file);
  if (!opt.state) {
    process.stdout.write(fs.readFileSync(t.file, 'utf8') + '\n');
    const q = questionsOf(board, t);
    if (q) process.stdout.write(`## The questions this ticket points at\n\n${q}\n\n`);
  }
  say(`FILE ${t.file}`, ...stateLines(board, t));
}

export const lsLine = (board, t, s = stateOf(board, t)) => `${t.id} ${t.status} ${phaseWord(t, s)} ${t.fm.milestone || '-'}${t.fm.light && !s.fast ? ' light' : ''} ${t.title}`;

export function ls(argv) {
  const { pos, opt } = parseArgs(argv, { values: ['milestone'], bools: ['all'] });
  const board = B.openBoard();
  for (const st of pos) if (!B.STATUSES.includes(st)) die(`unknown status "${st}"; statuses: ${B.STATUSES.join(', ')}`);
  const statuses = pos.length ? pos : opt.all ? B.STATUSES : B.STATUSES.filter((x) => !B.CLOSED.includes(x));
  const ts = B.loadAll(board, statuses).filter((t) => !opt.milestone || t.fm.milestone === opt.milestone);
  say(...ts.map((t) => lsLine(board, t)), ts.length ? null : 'NONE');
}

export function history(argv) {
  const { pos } = parseArgs(argv);
  const board = B.openBoard();
  const id = pos[0] === 'board' ? 'board' : B.findTicket(board, pos[0]).id;
  const fmt = (v) => (typeof v === 'object' ? JSON.stringify(v) : String(v).replace(/\s+/g, ' '));
  for (const e of B.readLog(board, id)) {
    const { t, event, ...rest } = e;
    console.log(`${t} ${event} ${Object.entries(rest).map(([k, v]) => `${k}=${fmt(v)}`).join(' ')}`.trim());
  }
}

// TEST-9, TEST-13: tickets landed since the last green full run.
export function sinceGreen(board) {
  const blog = B.readBoardLog(board);
  const last = blog.map((e, i) => (e.event === 'fulltest' && e.exit === 0 ? i : -1)).reduce((a, b) => Math.max(a, b), -1);
  return blog.slice(last + 1).filter((e) => e.event === 'land');
}

export function status() {
  const board = B.openBoard();
  const all = B.loadAll(board);
  const ms = B.milestones(board, all);
  const cur = B.currentMilestone(board, ms);
  const lines = [];
  for (const m of ms) {
    const n = (st) => (st === 'cancel' ? m.cancelled : m.tickets).filter((t) => t.status === st).length;
    lines.push(`MILESTONE ${m.id}${m.id === cur?.id ? ' current' : ''}${m.reached ? ' reached' : ''}${m.closed ? ' wave-closed' : m.passed ? ' gate-passed' : ''} ${B.STATUSES.map((st) => `${st}:${n(st)}`).join(' ')}${m.title ? ` "${m.title}"` : ''}`);
  }
  const noMs = all.filter((t) => !t.fm.milestone).length;
  if (noMs) lines.push(`NO-MILESTONE ${noMs} (backlog)`);
  const owner = all.filter((t) => !B.CLOSED.includes(t.status) && stateOf(board, t).ownerWait).length;
  const g = ownerGroups(ownerItems(board));
  lines.push(`MODE ${board.settings.mode}`, `ACTIVE ${active(board).length}/${board.settings.max_parallel}`, `OWNER ${g.holds.length} item(s) hold work (${owner} ticket(s) wait for the owner)${g.waiting.length ? `, ${g.waiting.length} more waiting for an answer` : ''}${g.toTicket.length ? `, ${g.toTicket.length} answered and not yet a ticket` : ''}, ${g.review.length} to review (agt questions)`);
  const q = landQueue(board);
  if (q.length) lines.push(`LAND-QUEUE ${q.map((x) => x.t.id).join(' ')}`);
  lines.push(`SINCE-GREEN-FULLTESTS ${sinceGreen(board).length} ticket(s) landed since the last green full run`);
  const fr = fastRuns(board);
  if (fr.length) lines.push(`FAST-TESTS last ${fr.length} run(s): ${fr.map((x) => `${x.seconds}s`).join(', ')} of fast_test_threshold_seconds ${board.settings.fast_test_threshold_seconds}`);
  say(...lines);
}

// ----- move: backlog <-> todo (LIFE-T2, AGT-49) -----

export function move(argv) {
  const { pos, opt } = parseArgs(argv, { values: ['milestone', 'group'] });
  const board = B.openBoard();
  const to = pos[1];
  if (!['todo', 'backlog'].includes(to)) die('agt move moves a ticket between backlog and todo; every other step has its own command (agt help)');
  B.withLock(board, 'board', () => {
    const t = B.get(board, pos[0]);
    if (t.status === to) return say(`${t.id} is already in ${to}`);
    const from = t.status;
    if (to === 'todo') {
      if (t.status !== 'backlog') die(`${t.id} is in ${t.status}`);
      const gaps = todoGaps(t);
      if (gaps.length) die(`not moved: ${gaps.join('; ')} (TKT-8). Write it with agt write ${t.id} Request "<1-3 sentences>"`);
      // §124, MIL-8: the owner chose its milestone; the tool picks none.
      if (!opt.milestone && board.settings.mode === 'fast') die(`not moved: name the wave: agt move ${t.id} todo --milestone <MS-id|next> (MODE-11)`);
      if (!opt.milestone) die(`not moved: name the milestone the owner chose: agt move ${t.id} todo --milestone <MS-id|current|next> (MIL-8, §124). Until the owner chooses, it stays in backlog`);
      t.fm.milestone = B.resolveMilestone(board, opt.milestone);
      if (opt.group) t.fm.group = groupOf(board, t, opt.group);
      checkGroup(board, t, 'todo');
    } else {
      if (t.status !== 'todo' || t.fm.ready || stateOf(board, t).seal) die(`${t.id} cannot go back to backlog: only a todo ticket whose ${stateOf(board, t).fast ? 'contract' : 'DoD'} is not sealed can`);
      t.fm.milestone = ''; // MIL-5: a backlog ticket has no milestone
    }
    B.save(board, t, to);
    B.log(board, t.id, 'moved', { from, to, milestone: t.fm.milestone || undefined });
    say(`MOVED ${t.id} ${to}${to === 'todo' ? ` ${t.fm.milestone}` : ''}`, ...(to === 'todo' ? sealIfFast(board, t) : []));
  });
}

// ----- milestone -----

export function milestone(argv) {
  const { pos, opt } = parseArgs(argv, { values: ['title', 'words', 'accept-debts'] });
  const board = B.openBoard();
  const sub = pos[0] || 'ls';
  if (sub === 'new') {
    const id = B.newMilestoneId(board);
    B.boardLog(board, 'milestone', { id, title: opt.title || undefined, made: true });
    return say(`MILESTONE-CREATED ${id}`);
  }
  if (sub === 'wave') return say(...waveCommand(board, pos.slice(1)));
  if (sub === 'ls') return status();
  if (sub === 'set') {
    // MIL-11: a milestone is a recommendation; it can move any time.
    return set([pos[1], `milestone=${pos[2] || die('usage: agt milestone set <ticket> <MS-id|current|next>')}`]);
  }
  const m = B.milestones(board).find((x) => x.id === pos[1]) || die(`no milestone ${pos[1] || ''}; agt milestone ls`);
  const full = B.readBoardLog(board).filter((e) => e.event === 'fulltest' && e.milestone === m.id).at(-1);
  // MODE-14: a wave has no gate.
  if (isWave(board, m)) {
    if (sub !== 'show') die(`${m.id} is a wave: nothing in it waits for the owner; agt milestone wave ${m.id} closed ends it (MODE-14)`);
    return say(`WAVE ${m.id}${m.passed ? ' closed' : ''} (${m.tickets.length} tickets)`, ...m.tickets.map((t) => lsLine(board, t)), `FULLTESTS ${full ? `${full.exit === 0 ? 'PASS' : 'FAIL'} ${full.t} at ${full.commit}` : 'not run'}`);
  }
  const gate = gateState(board, m);
  if (sub === 'show') {
    // MIL-14: the gate's three conditions, for the owner.
    return say(
      `MILESTONE ${m.id} ${m.reached ? 'reached' : 'not reached'}${m.passed ? ' gate-passed' : ''} (${m.tickets.length} tickets)`,
      ...m.tickets.filter((t) => t.status !== 'done').map((t) => `OPEN ${lsLine(board, t)}`),
      `FULLTESTS ${full ? `${full.exit === 0 ? 'PASS' : 'FAIL'} ${full.t} at ${full.commit}` : 'not run'}`,
      ...gate.due.map((d) => `DEBT-DUE ${d.at} ${d.text}`),
      ...gate.accepted.map((d) => `DEBT-ACCEPTED ${d.ticket} Done when ${d.unmet.join(',')}: ${d.words}${gate.unlabelled.includes(d) ? ' (no TechDebt label names it yet)' : ''}`),
      ...gate.manual.map(({ t, reviewed }) => `MANUAL-CHECKS ${t.id} ${reviewed ? 'reviewed' : 'NOT REVIEWED'} ${T.oneLine(T.section(t, 'Manual checks'))}`),
    );
  }
  if (sub === 'checked') {
    // MIL-14 (c): the owner says the Manual checks were reviewed.
    if (role()) die('Manual checks are reviewed by the owner, recorded through the foreman', 6);
    const said = T.oneLine(opt.words) || die('the owner\'s words: --words "<what the owner said about the Manual checks>"');
    const named = pos.slice(2).map((ref) => B.findTicket(board, ref).id);
    const which = gate.manual.filter(({ t }) => !named.length || named.includes(t.id));
    for (const id of named) if (!which.some(({ t }) => t.id === id)) die(`${id} has no Manual checks in ${m.id}`);
    if (!which.length) return say(`NONE ${m.id} has no Manual checks`);
    B.boardLog(board, 'manual-reviewed', { milestone: m.id, tickets: which.map(({ t }) => ({ id: t.id, print: manualPrint(t) })), words: said });
    return say(...which.map(({ t }) => `REVIEWED ${t.id} Manual checks`));
  }
  if (sub === 'pass') {
    if (role()) die('a milestone gate is passed by the owner, through the foreman', 6);
    if (!opt.words) die('the owner\'s words: --words "<what the owner said>"');
    if (!m.reached) die(`${m.id} is not reached: not all its tickets are done (MIL-12)`);
    if (gateConditions(board, m).tests !== 'green') die(`${m.id}: full tests have not passed since its last landing (MIL-14 a). Run agt fulltest ${m.id}`);
    // MIL-14 (b): debts due here are paid, or the owner accepts them for good
    // in the words of this pass, each named (KM5Q6A).
    // Assumption NVT8J4: a TechDebt label carries no id of its own (LBL-4),
    // so --accept-debts names a debt due by the label's file:line as the
    // refusal prints it, or by a ticket id or label id the label names in
    // parentheses, and a debt accepted as is but not labelled yet by its
    // ticket id. Every debt due must be named, and every name must hit one.
    const owedDebts = [
      ...gate.due.map((d) => ({ name: d.at, line: `${d.at} ${d.text}`, names: (x) => x === d.at || d.text.includes(`(${x})`) || d.text.includes(`(:${x})`) })),
      ...gate.unlabelled.map((d) => ({ name: d.ticket, line: `${d.ticket} Done when ${d.unmet.join(',')} (accepted as is, not labelled yet)`, names: (x) => x === d.ticket })),
    ];
    const owed = owedDebts.map((d) => d.line);
    const named = listArg(opt['accept-debts']);
    const howTo = `agt milestone pass ${m.id} --words "<owner's words>" --accept-debts ${owedDebts.map((d) => d.name).join(',') || '<debt>,...'}`;
    for (const x of named) if (!owedDebts.some((d) => d.names(x))) die(`${m.id}: --accept-debts names "${x}", which is no debt due at this milestone. The debts due:\n${owed.map((o) => `  ${o}`).join('\n') || '  (none)'}`);
    const unnamed = owedDebts.filter((d) => !named.some((x) => d.names(x)));
    if (unnamed.length && opt['accept-debts'] !== undefined) die(`${m.id}: --accept-debts does not name every debt due at this milestone (MIL-14 b); not named:\n${unnamed.map((d) => `  ${d.line}`).join('\n')}\nPay them through tickets (MIL-16), or name each one the owner accepts for good: ${howTo}`);
    if (unnamed.length) die(`${m.id}: ${owed.length} debt(s) due at this milestone are not paid (MIL-14 b):\n${owed.map((o) => `  ${o}`).join('\n')}\nPay them through tickets (with the owner's agreement, MIL-16), or record the owner accepting them for good, naming each in their words and here: ${howTo}`);
    const open = gate.manual.filter((x) => !x.reviewed);
    if (open.length) die(`${m.id}: Manual checks not reviewed by the owner yet (MIL-14 c): ${open.map(({ t }) => t.id).join(', ')}. When the owner has reviewed them: agt milestone checked ${m.id} --words "<owner's words>"`);
    B.boardLog(board, 'gate-passed', { id: m.id, words: opt.words, accepted: owed.length ? owed : undefined, named: named.length ? named : undefined });
    return say(`GATE-PASSED ${m.id}`, ...owed.map((o) => `ACCEPTED-FOR-GOOD ${o}: the analyst writes one light ticket turning its label into "TechDebt Planned accepted: <why>"`));
  }
  die('usage: agt milestone new [--title "..."] | ls | set <ticket> <MS-id|current|next> | show <MS-id> | checked <MS-id> [<ticket>...] --words "..." | pass <MS-id> --words "..." [--accept-debts <debt>,...]');
}

// Debts the owner accepted as is (OPEN-24/25); a ticket cancelled afterwards
// never lands, so its debt is gone with it (§112).
export const acceptedDebts = (board, blog = B.readBoardLog(board)) => {
  const gone = new Set(B.listTickets(board, ['cancel']).map((t) => t.id));
  return blog.filter((e) => e.event === 'debt' && !gone.has(e.ticket));
};

// MIL-14: what the gate of a milestone still waits for, besides full tests.
const manualPrint = (t) => createHash('sha256').update(T.oneLine(T.section(t, 'Manual checks'))).digest('hex').slice(0, 16);

export function gateState(board, m, code = L.check(board.root), blog = B.readBoardLog(board)) {
  const due = code.debts.filter((d) => d.milestone === m.id);
  const accepted = acceptedDebts(board, blog).filter((e) => e.milestone === m.id);
  const unlabelled = accepted.filter((d) => !code.labels.some((l) => L.namesDebt(l, d.ticket, d.milestone)));
  const seen = new Set(blog.filter((e) => e.event === 'manual-reviewed').flatMap((e) => e.tickets.map((x) => `${x.id}:${x.print}`)));
  const manual = m.tickets.filter((t) => T.section(t, 'Manual checks')).map((t) => ({ t, reviewed: seen.has(`${t.id}:${manualPrint(t)}`) }));
  return { due, accepted, unlabelled, manual };
}

// MIL-14, for the owner's list: the gate's three conditions as agt
// milestone pass checks them. tests: green, red, or "not run since the
// last landing"; debts: the debts due not paid (labelled ones and those
// accepted as is without a label yet); manual: Manual checks not reviewed.
export function gateConditions(board, m, code = L.check(board.root), blog = B.readBoardLog(board)) {
  const g = gateState(board, m, code, blog);
  const full = blog.filter((e) => e.event === 'fulltest' && e.milestone === m.id).at(-1);
  const lastLand = blog.filter((e) => e.event === 'land' && e.milestone === m.id).at(-1);
  const tests = !full || (lastLand && lastLand.t > full.t) ? 'not run since the last landing' : full.exit === 0 ? 'green' : 'red';
  return { tests, debts: g.due.length + g.unlabelled.length, manual: g.manual.filter((x) => !x.reviewed).length };
}

// ----- lessons (REC-5..8) -----

const lessonsFile = (board) => path.join(board.dir, 'lessons.md');
export const lessonLines = (board) => (fs.existsSync(lessonsFile(board)) ? fs.readFileSync(lessonsFile(board), 'utf8').split('\n').filter((l) => /^- \S/.test(l)) : []);

export function lessons(argv) {
  const { pos } = parseArgs(argv);
  const board = B.openBoard();
  const sub = pos[0] || 'ls';
  const limit = board.settings.lessons_limit;
  if (sub === 'add') {
    const text = T.oneLine(pos.slice(1).join(' '));
    if (!text) die('usage: agt lessons add "<a general lesson: the pattern and how to avoid it>"');
    B.withLock(board, 'board', () => fs.appendFileSync(lessonsFile(board), `- ${text}\n`));
    const n = lessonLines(board).length;
    return say(`ADDED lesson ${n}`, n > limit ? `LESSONS-FULL ${n}/${limit}: the analyst tidies lessons.md (REC-8)` : null);
  }
  if (sub === 'ls') return say(...lessonLines(board).map((l, i) => `${i + 1}. ${l.slice(2)}`), `LESSONS ${lessonLines(board).length}/${limit}`);
  if (sub === 'check') {
    const n = lessonLines(board).length;
    say(n > limit ? `LESSONS-FULL ${n}/${limit}: the analyst tidies lessons.md (REC-8)` : `LESSONS-OK ${n}/${limit}`);
    if (n > limit) process.exitCode = 1;
    return;
  }
  die('usage: agt lessons [ls] | add "<lesson>" | check');
}

// ----- split (LIFE-T6, AGT-22) -----

// MIL-18 (§124, was Assumption ZF8AGM for OPEN-27): the parts go to todo in
// the original's milestone, related to it. The original is not cancelled: it stays
// as the first part: the analyst narrows its Request with agt write, and
// its DoD stage starts again.
export function split(argv) {
  const { pos } = parseArgs(argv);
  const board = B.openBoard();
  const parts = pos.slice(1);
  if (!parts.length || parts.length % 2) die('usage: agt split <id> "<title>" "<request>" ["<title>" "<request>" ...]');
  const orig = B.get(board, pos[0]);
  if (stateOf(board, orig).fast) die(`${orig.id} is a fast ticket and is not split: write the other part as a ticket of its own (agt new) (MODE-8)`);
  if (orig.status !== 'todo' || orig.fm.ready) die(`${orig.id} is in ${orig.status}${orig.fm.ready ? ' and ready' : ''}: only a ticket in its DoD stage is split`);
  // A blocked ticket split up front: its parts wait for the same tickets until the analyst says otherwise.
  const waits = orig.fm.blocked_by.filter((id) => B.get(board, id).status !== 'done');
  const made = [];
  for (let i = 0; i < parts.length; i += 2) {
    const t = create([parts[i], '--type', orig.fm.type, '--todo', '--milestone', orig.fm.milestone, '--request', parts[i + 1], '--related', orig.id, ...(waits.length ? ['--blocked-by', waits.join(',')] : []),
      '--background', `Dipecah dari ${orig.id} (${orig.title}).`, ...(orig.fm.light ? ['--light'] : []),
      ...(orig.fm.type === 'bug' ? ['--repro', T.section(orig, 'How to reproduce') || `Lihat ${orig.id}.`] : [])]);
    made.push(t.id);
  }
  B.withLock(board, 'board', () => {
    const t = B.get(board, orig.id);
    t.fm.related = [...new Set([...t.fm.related, ...made])];
    B.save(board, t);
    B.log(board, t.id, 'split', { into: made });
  });
  say(`SPLIT ${orig.id} into ${made.join(' ')}`, `NEXT narrow the Request of ${orig.id}: agt write ${orig.id} Request "<what is left>"`);
}

// ----- labels (LBL-14, LBL-17, LBL-5) -----

export const labelAnswers = (board) => new Map(B.readBoardLog(board).filter((e) => e.event === 'label-answer').map((e) => [e.id, e.words]));

// The code a label command reads: the working tree it runs in (a ticket's
// worktree sees its own new labels), else the main tree.
const codeRoot = (board) => gitTry(process.cwd(), 'rev-parse', '--show-toplevel').out || board.root;

export function labels(argv) {
  const { opt } = parseArgs(argv, { values: ['due'] });
  const board = B.openBoard({ mustExist: false });
  const c = L.check(codeRoot(board), { answered: labelAnswers(board) });
  const count = (k) => c.labels.filter((l) => l.kind === k).length;
  const lines = [`LABELS ${c.labels.length} (TechDebt ${count('TechDebt')}, Gap ${count('Gap')}, Assumption ${count('Assumption')}, Recommendation ${count('Recommendation')}, Decision ${count('Decision')})`];
  for (const l of c.malformed) lines.push(`MALFORMED ${l.at} ${l.text}`);
  for (const [id, ls] of c.duplicates) lines.push(`DUPLICATE ${id} at ${ls.map((l) => l.at).join(', ')}`);
  for (const r of c.dangling) lines.push(`DANGLING (:${r.id}) at ${r.at}`);
  for (const l of c.queue) lines.push(`QUEUE ${l.kind} ${l.id} ${l.at} ${l.text}`);
  for (const l of c.answered) lines.push(`ANSWERED ${l.kind} ${l.id} ${l.at}: owner said "${l.words}"; a Decision label replaces it in code (LBL-8)`);
  for (const d of c.debts.filter((x) => !opt.due || x.milestone === opt.due)) lines.push(`DUE ${d.milestone} ${d.at} ${d.text}`);
  // LBL-26: apart from what is due at a milestone.
  if (!opt.due || opt.due === 'release') for (const d of c.release) lines.push(`RELEASE-DEBT ${d.at} ${d.text}`);
  // OPEN-24/25: debts the owner accepted, until a TechDebt label names the ticket (LBL-13 allows ticket numbers).
  for (const d of acceptedDebts(board)) {
    if (!c.labels.some((l) => L.namesDebt(l, d.ticket, d.milestone))) lines.push(`DEBT-UNLABELLED ${d.ticket} Done when ${d.unmet.join(',')} accepted as is (${d.milestone}); a TechDebt Shortcut label naming ${d.ticket} goes where the gap is`);
  }
  say(...lines);
  if (c.malformed.length || c.duplicates.length || c.dangling.length) process.exitCode = 1;
}

export function labelId() {
  const board = B.openBoard({ mustExist: false });
  say(L.freshId(codeRoot(board)));
}

// ----- doctor -----

// Leftovers that belong to no work in flight, as kerjaan2's doctor found
// them: a worktree under worktrees/ of no ticket in in_progress or review, a
// branch agt/<id> whose ticket is done and merged or gone, a lock folder
// whose holder is dead. --fix removes what holds nothing of anyone's: clean
// worktrees, fully merged branches, stale locks.
// Assumption TZFNM7: a branch of a done ticket that main does not hold, or of
// a ticket in todo or backlog, is not reported (it may be work to keep); an
// orphan branch is removed only when main holds all of it.
export function doctor(argv) {
  const { opt } = parseArgs(argv, { bools: ['fix'] });
  const board = B.openBoard();
  const main = board.settings.main_branch;
  const byId = new Map(B.loadAll(board).map((t) => [t.id, t]));
  const inFlight = (id) => ['in_progress', 'review'].includes(byId.get(id)?.status);
  let found = 0;
  const report = (text, fix) => {
    found++;
    if (opt.fix && fix) {
      try {
        fix();
        return say(`FIXED ${text}`);
      } catch (e) {
        return say(`FOUND ${text}; could not remove it: ${String(e.message).split('\n')[0]}`);
      }
    }
    say(`FOUND ${text}${fix ? ' (--fix removes it)' : ''}`);
  };
  const rm = (...args) => {
    const r = gitTry(board.root, ...args);
    if (r.code !== 0) throw new Error(r.err || r.out);
  };
  gitTry(board.root, 'worktree', 'prune');
  if (fs.existsSync(board.wtRoot)) {
    for (const name of fs.readdirSync(board.wtRoot)) {
      if (inFlight(name)) continue;
      const wt = path.join(board.wtRoot, name);
      if (!fs.statSync(wt).isDirectory()) continue;
      const what = byId.has(name) ? ` (${name} is in ${byId.get(name).status})` : '';
      const top = gitTry(wt, 'rev-parse', '--show-toplevel').out;
      if (!top || fs.realpathSync(top) !== fs.realpathSync(wt)) {
        report(`worktree ${wt} belongs to no ticket in flight${what} and is not a git worktree; look at it and remove it by hand`);
        continue;
      }
      const dirty = !!gitTry(wt, '--no-optional-locks', 'status', '--porcelain').out;
      report(`worktree ${wt} belongs to no ticket in flight${what}${dirty ? '; it holds uncommitted changes, kept' : ''}`, dirty ? null : () => rm('worktree', 'remove', '--force', wt));
    }
  }
  const worktreeBranches = new Set(gitTry(board.root, 'worktree', 'list', '--porcelain').out.split('\n').filter((l) => l.startsWith('branch refs/heads/')).map((l) => l.slice(18)));
  for (const branch of gitTry(board.root, 'for-each-ref', '--format=%(refname:short)', `refs/heads/${B.BRANCH_PREFIX}`).out.split('\n').filter(Boolean)) {
    const id = branch.slice(B.BRANCH_PREFIX.length);
    const t = byId.get(id);
    const merged = gitTry(board.root, 'merge-base', '--is-ancestor', branch, main).code === 0;
    if (t && !(B.CLOSED.includes(t.status) && merged)) continue;
    const why = t ? `${id} is ${t.status === 'cancel' ? 'cancelled' : 'done'} and ${main} holds it` : `no ticket ${id} exists${merged ? `; ${main} holds it` : `; it holds commits ${main} does not have, kept`}`;
    report(`branch ${branch}: ${why}`, merged && !worktreeBranches.has(branch) ? () => rm('branch', '-D', branch) : null);
  }
  // TKT-19 (§122): a markdown file in a status folder whose name is not
  // "<12-digit id> <title>.md" is no ticket to the tool (an id with a "-2"
  // suffix from before §122, for one); it is reported, never touched.
  for (const status of B.STATUSES) {
    const d = path.join(board.dir, status);
    if (!fs.existsSync(d)) continue;
    for (const name of fs.readdirSync(d).filter((n) => n.endsWith('.md') && !B.FILE.test(n))) report(`${path.join(d, name)}: not named "<id> <title>.md" with a 12-digit id (TKT-19), so it is not read as a ticket; rename it by hand`);
  }
  for (const name of fs.readdirSync(board.dir).filter((n) => /^\..+\.lock$/.test(n))) {
    const dir = path.join(board.dir, name);
    let pid = 0;
    try {
      pid = Number(fs.readFileSync(path.join(dir, 'pid'), 'utf8'));
    } catch {}
    let alive = false;
    try {
      // A lock just made has its pid a moment later (B.withLock).
      alive = pid ? !!process.kill(pid, 0) : Date.now() - fs.statSync(dir).mtimeMs < 3000;
    } catch {}
    if (!alive) report(`stale lock ${dir} (${pid ? `process ${pid} is gone` : 'no holder recorded'})`, () => fs.rmSync(dir, { recursive: true, force: true }));
  }
  if (!found) return say('OK nothing to clean');
  if (!opt.fix) process.exitCode = 1;
}

// Assumption VA5PS8: SET-5 (§118). The last three fast runs on the board (any
// ticket, any kind) all above 80% of fast_test_threshold_seconds: the
// threshold is coming, and the foreman offers the owner to revisit the split
// between fast and full tests before runs turn SLOW.
export function fastRuns(board, n = 3) {
  const runs = [];
  let names = [];
  try {
    names = fs.readdirSync(board.logDir).filter((x) => x.endsWith('.jsonl') && x !== 'board.jsonl');
  } catch {}
  for (const name of names) {
    for (const e of B.readLog(board, name.slice(0, -6))) {
      if (e?.event !== 'test') continue;
      for (const p of e.parts || []) if (p.kind === 'fast' && typeof p.seconds === 'number' && !p.timedOut) runs.push({ t: e.t, seconds: p.seconds });
    }
  }
  return runs.sort((a, b) => String(a.t).localeCompare(String(b.t))).slice(-n);
}
export function fastNearing(board) {
  const limit = board.settings.fast_test_threshold_seconds;
  const last = fastRuns(board);
  if (last.length < 3 || !last.every((x) => x.seconds > 0.8 * limit)) return null;
  return `NEARING fast tests: the last ${last.length} runs took ${last.map((x) => `${x.seconds}s`).join(', ')} of fast_test_threshold_seconds ${limit} (SET-5): tell the foreman; the owner may revisit what runs as fast and what waits for the milestone's full tests`;
}
