// Board commands: init, new, set, write, show, ls, status, move, milestone,
// history, lessons, split, labels, label-id.
import fs from 'node:fs';
import path from 'node:path';
import * as B from './board.mjs';
import * as T from './ticket.mjs';
import * as L from './labels.mjs';
import { stateOf, phase, active, landQueue, blockers } from './state.mjs';
import { role, WRITES } from './roles.mjs';
import { die, gitTry, now, parseArgs, listArg } from './util.mjs';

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
  fs.writeFileSync(path.join(board.dir, '.gitignore'), 'worktrees/\nruns/\n.*.lock/\n');
  if (!fs.existsSync(path.join(board.dir, 'lessons.md'))) fs.writeFileSync(path.join(board.dir, 'lessons.md'), '# Lessons\n\n');
  if (fresh) {
    const cur = gitTry(board.root, 'symbolic-ref', '--short', 'HEAD').out;
    const s = { ...B.DEFAULTS, main_branch: opt.main || cur || 'main' };
    if (opt.language) s.language = opt.language;
    if (opt.fast) s.fast_test_command = opt.fast;
    if (opt.full) s.full_test_command = opt.full;
    fs.writeFileSync(path.join(board.dir, 'settings.json'), JSON.stringify(s, null, 2) + '\n');
  }
  say(`${fresh ? 'INIT' : 'EXISTS'} ${board.dir}`, `SETTINGS ${path.join(board.dir, 'settings.json')}`);
}

// ----- new (LIFE-T1, LIFE-T2 when it goes straight to todo) -----

const NEW_OPTS = { values: ['type', 'background', 'request', 'repro', 'milestone', 'blocked-by', 'related'], bools: ['todo', 'light'] };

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
    t.fm.id = t.id;
    for (const id of [...t.fm.blocked_by, ...t.fm.related]) B.findTicket(board, id);
    const status = opt.todo ? 'todo' : 'backlog';
    if (status === 'todo') {
      const gaps = todoGaps(t);
      if (gaps.length) die(`not created: a ticket in todo needs its Request (TKT-8): ${gaps.join('; ')}`);
    }
    if (status === 'todo' || opt.milestone) t.fm.milestone = B.resolveMilestone(board, opt.milestone || 'next'); // MIL-8
    B.save(board, t, status);
    B.log(board, t.id, 'created', { status, milestone: t.fm.milestone || undefined });
    if (status === 'todo') B.log(board, t.id, 'moved', { from: null, to: 'todo' });
    say(`CREATED ${t.id} ${status}${t.fm.milestone ? ` ${t.fm.milestone}` : ''}`, `FILE ${t.file}`);
    return t;
  });
}

// ----- set -----

export function set(argv) {
  const { pos } = parseArgs(argv);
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
        if (s.seal || !['backlog', 'todo'].includes(t.status)) die('light is set before the DoD is sealed; afterwards only the owner removes a reviewer (agt remove-reviewer)');
        t.fm.light = v === 'true';
      } else if (k === 'blocked_by' || k === 'related') {
        t.fm[k] = listArg(v);
        for (const id of t.fm[k]) if (B.findTicket(board, id).id === t.id) die('a ticket cannot name itself');
      } else if (k === 'milestone') {
        t.fm.milestone = B.resolveMilestone(board, v);
      } else die(`unknown key "${k}"; keys: title, type, light, blocked_by, related, milestone`);
      keys[k] = k === 'milestone' ? t.fm.milestone : v;
    }
    if (!Object.keys(keys).length) die('usage: agt set <id> key=value...');
    B.save(board, t);
    B.log(board, t.id, 'set', { keys });
    say(`SET ${t.id} ${Object.entries(keys).map(([k, v]) => `${k}=${v}`).join(' ')}`);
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
    if (['Questions', 'Review'].includes(name)) die(`${name} is written by the tool (agt ask/answer, agt verdict), never by hand (OPEN-19)`);
    const r = role();
    if (r && !WRITES[r].includes(name)) die(`the ${r} does not write ${name}`, 6);
    if (t.status === 'done') die(`${t.id} has landed; it is not written any more`);
    const s = stateOf(board, t);
    // DOD-23: once sealed, the sealed sections change only after the
    // owner's amend.
    if (T.SEALED.includes(name) && s.seal && !s.amendOpen) die(`${name} is sealed (${s.seal}). Only the owner changes it: the foreman brings it to the owner and records \`agt amend ${t.id} --words "<owner's words>"\` first (DOD-23).`);
    if (r === 'analyst' && !['backlog', 'todo'].includes(t.status)) die(`the analyst writes tickets in backlog and todo; ${t.id} is in ${t.status}`);
    if (r === 'worker' && ['Done when', 'Out of scope'].includes(name) && t.status === 'todo' && t.fm.ready) die(`${t.id} is ready: its DoD is sealed`);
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
    `STATUS ${t.status} ${phase(t, s)}${s.actor ? ` next:${s.actor}${s.working ? '(working)' : ''}` : ''}`,
    `MILESTONE ${t.fm.milestone || '-'}  LIGHT ${t.fm.light}  REVIEWER ${s.reviewed ? 'yes' : 'no'}`,
    s.worker || s.reviewer ? `AGENTS worker ${s.worker || '-'} reviewer ${s.reviewer || '-'}` : null,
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
  if (!opt.state) process.stdout.write(fs.readFileSync(t.file, 'utf8') + '\n');
  say(`FILE ${t.file}`, ...stateLines(board, t));
}

export const lsLine = (board, t, s = stateOf(board, t)) => `${t.id} ${t.status} ${phase(t, s)} ${t.fm.milestone || '-'}${t.fm.light ? ' light' : ''} ${t.title}`;

export function ls(argv) {
  const { pos, opt } = parseArgs(argv, { values: ['milestone'], bools: ['all'] });
  const board = B.openBoard();
  for (const st of pos) if (!B.STATUSES.includes(st)) die(`unknown status "${st}"; statuses: ${B.STATUSES.join(', ')}`);
  const statuses = pos.length ? pos : opt.all ? B.STATUSES : B.STATUSES.filter((x) => x !== 'done');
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
    const n = (st) => m.tickets.filter((t) => t.status === st).length;
    lines.push(`MILESTONE ${m.id}${m.id === cur?.id ? ' current' : ''}${m.reached ? ' reached' : ''}${m.passed ? ' gate-passed' : ''} ${B.STATUSES.map((st) => `${st}:${n(st)}`).join(' ')}${m.title ? ` "${m.title}"` : ''}`);
  }
  const noMs = all.filter((t) => !t.fm.milestone).length;
  if (noMs) lines.push(`NO-MILESTONE ${noMs} (backlog)`);
  const owner = all.filter((t) => t.status !== 'done' && stateOf(board, t).ownerWait).length;
  lines.push(`ACTIVE ${active(board).length}/${board.settings.max_parallel}`, `OWNER ${owner} ticket(s) wait for the owner (agt questions)`);
  const q = landQueue(board);
  if (q.length) lines.push(`LAND-QUEUE ${q.map((x) => x.t.id).join(' ')}`);
  lines.push(`SINCE-GREEN-FULLTESTS ${sinceGreen(board).length} ticket(s) landed since the last green full run`);
  say(...lines);
}

// ----- move: backlog <-> todo (LIFE-T2, AGT-49) -----

export function move(argv) {
  const { pos, opt } = parseArgs(argv, { values: ['milestone'] });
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
      if (opt.milestone || !t.fm.milestone) t.fm.milestone = B.resolveMilestone(board, opt.milestone || 'next'); // MIL-5, MIL-8
    } else {
      if (t.status !== 'todo' || t.fm.ready || stateOf(board, t).seal) die(`${t.id} cannot go back to backlog: only a todo ticket whose DoD is not sealed can`);
    }
    B.save(board, t, to);
    B.log(board, t.id, 'moved', { from, to, milestone: t.fm.milestone || undefined });
    say(`MOVED ${t.id} ${to}${to === 'todo' ? ` ${t.fm.milestone}` : ''}`);
  });
}

// ----- milestone -----

export function milestone(argv) {
  const { pos, opt } = parseArgs(argv, { values: ['title', 'words'] });
  const board = B.openBoard();
  const sub = pos[0] || 'ls';
  if (sub === 'new') {
    const id = B.newMilestoneId(board);
    B.boardLog(board, 'milestone', { id, title: opt.title || undefined });
    return say(`MILESTONE-CREATED ${id}`);
  }
  if (sub === 'ls') return status();
  if (sub === 'set') {
    // MIL-11: a milestone is a recommendation; it can move any time.
    return set([pos[1], `milestone=${pos[2] || die('usage: agt milestone set <ticket> <MS-id|current|next>')}`]);
  }
  const m = B.milestones(board).find((x) => x.id === pos[1]) || die(`no milestone ${pos[1] || ''}; agt milestone ls`);
  const full = B.readBoardLog(board).filter((e) => e.event === 'fulltest' && e.milestone === m.id).at(-1);
  if (sub === 'show') {
    // MIL-14: the gate's three conditions, for the owner.
    const due = L.check(board.root).debts.filter((d) => d.milestone === m.id);
    const debts = B.readBoardLog(board).filter((e) => e.event === 'debt' && e.milestone === m.id);
    const manual = m.tickets.filter((t) => T.section(t, 'Manual checks'));
    return say(
      `MILESTONE ${m.id} ${m.reached ? 'reached' : 'not reached'}${m.passed ? ' gate-passed' : ''} (${m.tickets.length} tickets)`,
      ...m.tickets.filter((t) => t.status !== 'done').map((t) => `OPEN ${lsLine(board, t)}`),
      `FULLTESTS ${full ? `${full.exit === 0 ? 'PASS' : 'FAIL'} ${full.t} at ${full.commit}` : 'not run'}`,
      ...due.map((d) => `DEBT-DUE ${d.at} ${d.text}`),
      ...debts.map((d) => `DEBT-ACCEPTED ${d.ticket} Done when ${d.unmet.join(',')}: ${d.words}`),
      ...manual.map((t) => `MANUAL-CHECKS ${t.id} ${T.oneLine(T.section(t, 'Manual checks'))}`),
    );
  }
  if (sub === 'pass') {
    if (role()) die('a milestone gate is passed by the owner, through the foreman', 6);
    if (!opt.words) die('the owner\'s words: --words "<what the owner said>"');
    if (!m.reached) die(`${m.id} is not reached: not all its tickets are done (MIL-12)`);
    const lastLand = B.readBoardLog(board).filter((e) => e.event === 'land' && e.milestone === m.id).at(-1);
    if (!full || full.exit !== 0 || (lastLand && lastLand.t > full.t)) die(`${m.id}: full tests have not passed since its last landing (MIL-14 a). Run agt fulltest ${m.id}`);
    B.boardLog(board, 'gate-passed', { id: m.id, words: opt.words });
    return say(`GATE-PASSED ${m.id}`);
  }
  die('usage: agt milestone new [--title "..."] | ls | set <ticket> <MS-id|current|next> | show <MS-id> | pass <MS-id> --words "..."');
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

// Assumption ZF8AGM: OPEN-27. The parts go to todo in the original's
// milestone, related to it. There is no cancel status, so the original stays
// as the first part: the analyst narrows its Request with agt write, and
// its DoD stage starts again.
export function split(argv) {
  const { pos } = parseArgs(argv);
  const board = B.openBoard();
  const parts = pos.slice(1);
  if (!parts.length || parts.length % 2) die('usage: agt split <id> "<title>" "<request>" ["<title>" "<request>" ...]');
  const orig = B.get(board, pos[0]);
  if (orig.status !== 'todo' || orig.fm.ready) die(`${orig.id} is in ${orig.status}${orig.fm.ready ? ' and ready' : ''}: only a ticket in its DoD stage is split`);
  const made = [];
  for (let i = 0; i < parts.length; i += 2) {
    const t = create([parts[i], '--type', orig.fm.type, '--todo', '--milestone', orig.fm.milestone, '--request', parts[i + 1], '--related', orig.id,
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
  // OPEN-24/25: debts the owner accepted, until a TechDebt label names the ticket (LBL-13 allows ticket numbers).
  for (const d of B.readBoardLog(board).filter((e) => e.event === 'debt')) {
    if (!c.labels.some((l) => l.kind === 'TechDebt' && l.text.includes(d.ticket))) lines.push(`DEBT-UNLABELLED ${d.ticket} Done when ${d.unmet.join(',')} accepted as is (${d.milestone}); a TechDebt Shortcut label naming ${d.ticket} goes where the gap is`);
  }
  say(...lines);
  if (c.malformed.length || c.duplicates.length || c.dangling.length) process.exitCode = 1;
}

export function labelId() {
  const board = B.openBoard({ mustExist: false });
  say(L.freshId(codeRoot(board)));
}
