// The board: where it lives, its settings, its tickets, its logs, its lock.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { die, run, gitTry, now, stamp, sleep } from './util.mjs';
import * as T from './ticket.mjs';

// Assumption PXST04: the board lives in the project repo at `.agent-tickets/`,
// one folder per status (TKT-15, `cancel` since §112), plus
// `log/<id>.jsonl` (the ticket log, REC-1), `log/board.jsonl` (milestones,
// full test runs, landings, question numbers), `lessons.md` (REC-7),
// `context.jsonl` (each agent's context size, model and time at work, 7QX4MB; committed with
// the board) and `settings.json` (chapter 10). Worktrees and test output sit in
// `worktrees/` and `runs/`, which the board's own .gitignore leaves out.
export const BOARD_DIR = '.agent-tickets';
export const STATUSES = ['backlog', 'todo', 'in_progress', 'review', 'done', 'cancel'];
// A ticket that will not change any more: landed, or cancelled by the owner.
export const CLOSED = ['done', 'cancel'];
export const BRANCH_PREFIX = 'agt/';
export const PLUGIN_ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));

// Assumption N3S1C4: project settings and their defaults. SET-1 context
// limits are token counts (§125; before that one percentage, context_limit,
// of context_window tokens): foreman_context_soft/hard, worker_/reviewer_/
// analyst_context_max; context_window (1,000,000: the window of the current
// Claude models) is only the base of the percentages shown. models names the
// model each role runs on (SET-6). Assumption R5M0K2: the subagent defaults are
// measured, not guessed (2026-12-21, 641 subagent transcripts of nukitu,
// chatbot-ai, agt-coba): a subagent's prompt cache lives 5 minutes (every
// cache write was the 5-minute kind; 94-100% of requests after a longer gap
// read nothing), so cache_safe_idle_minutes is 5; the foreman's lives 1 hour.
// A fresh worker starts at 17k tokens and needs 42-73k more to orient (R); a
// reviewer 7k + 30-51k; an analyst 8k + 24-42k. With growth per turn of
// 1.9k / 1.4k / 1.2k the cost-optimal maximum is 110-155k / 75-105k /
// 63-88k: worker 130k, reviewer 90k, analyst 100k (thin sample). A cold
// resume costs one rewrite of the context, so replacing is cheaper above
// about S0+R: 60k for cold_retire_min_tokens fits the worker and is a little
// high for reviewer and analyst (a few cents). SET-2 lessons_limit counts lines;
// SET-3 language; SET-4 sensitive_paths are .gitignore-style globs; SET-5
// fast_test_threshold_seconds. light_max_files answers OPEN-17 and
// max_parallel OPEN-16. main_branch, worktree_setup and test_timeout_minutes
// are the tool's own needs: where land merges, what a fresh worktree runs
// first (e.g. `npm ci`), and the limit after which a test run is stopped.
export const DEFAULTS = {
  language: 'Bahasa Indonesia',
  // MODE-1: how much is checked, fast to safe.
  mode: 'safe',
  // MODE-9: the backend is still a mock; what counts as a risk is narrower.
  prototype: false,
  // MIL-19: what the owner wants working first, in one sentence.
  current_stage: '',
  main_branch: 'main',
  context_window: 1000000,
  foreman_context_soft: 150000,
  foreman_context_hard: 250000,
  worker_context_max: 130000,
  reviewer_context_max: 90000,
  analyst_context_max: 100000,
  cache_safe_idle_minutes: 5,
  cold_retire_min_tokens: 60000,
  models: { foreman: 'sonnet', worker: 'sonnet', worker_escalated: 'opus', reviewer: 'opus', analyst: 'opus' },
  lessons_limit: 30,
  fast_test_command: '',
  full_test_command: '',
  rerun_failed_command: '',
  fast_test_threshold_seconds: 60,
  test_timeout_minutes: 15,
  sensitive_paths: [],
  light_max_files: 8,
  max_parallel: 3,
  worktree_setup: '',
  // MODE-2: the contract every fast ticket gets; empty: the built-in lines (cmd-dod.mjs).
  fast_done_when: [],
  // MODE-15: over this many tokens a worker gets no further ticket of its group.
  fast_worker_context_max: 90000,
  fast_out_of_scope: '',
};

export function findRoot(cwd = process.cwd()) {
  const r = run('git', ['rev-parse', '--path-format=absolute', '--git-common-dir'], { cwd });
  if (r.code !== 0) die('not inside a git repository: agent-tickets works on git branches. Run agt from the project repo or one of its worktrees.');
  return path.dirname(r.out);
}

export function openBoard({ mustExist = true, cwd } = {}) {
  const root = findRoot(cwd);
  const dir = path.join(root, BOARD_DIR);
  const board = { root, dir, wtRoot: path.join(dir, 'worktrees'), runs: path.join(dir, 'runs'), logDir: path.join(dir, 'log') };
  if (mustExist && !fs.existsSync(path.join(dir, 'settings.json'))) die(`no board here: ${dir}/settings.json is missing. Start one with \`agt init\`.`);
  board.settings = mustExist ? readSettings(board) : { ...DEFAULTS };
  return board;
}

export const MODES = ['fast', 'balanced', 'safe'];
const MODEL_ALIASES = ['sonnet', 'opus', 'haiku', 'fable'];
const MODEL_ROLES = Object.keys(DEFAULTS.models);
const TOKEN_KEYS = ['context_window', 'foreman_context_soft', 'foreman_context_hard', 'worker_context_max', 'reviewer_context_max', 'analyst_context_max', 'cold_retire_min_tokens', 'fast_worker_context_max'];

export const FOREMAN_SOFT_NOTE_BELOW = 80000;

export function readSettings(board) {
  let raw;
  try {
    raw = JSON.parse(fs.readFileSync(path.join(board.dir, 'settings.json'), 'utf8'));
  } catch (e) {
    die(`${board.dir}/settings.json cannot be read: ${e.message}`);
  }
  const s = { ...DEFAULTS, models: { ...DEFAULTS.models } };
  const bad = [];
  const notes = [];
  for (const [k, v] of Object.entries(raw)) {
    // §125: the one percentage is gone; boards made before it still carry it.
    if (k === 'context_limit') notes.push('settings.json: context_limit (a percentage) is no longer used and is ignored; the limits are token counts now (foreman_context_soft, foreman_context_hard, worker_context_max, reviewer_context_max, analyst_context_max). Delete the line.');
    // The handoff goes to the foreman's own pane now (agt handoff); boards made before it still carry handoff_to, which is ignored.
    else if (k === 'handoff_to') continue;
    else if (k === 'models') {
      if (!v || typeof v !== 'object' || Array.isArray(v)) bad.push('models must be an object');
      else {
        for (const [role, model] of Object.entries(v)) {
          if (!MODEL_ROLES.includes(role)) bad.push(`unknown model role "${role}" (${MODEL_ROLES.join(', ')})`);
          // Assumption J4P9XC (§125): the Agent tool's `model` parameter accepts only these aliases (case-sensitive); a full model id would give an unusable `model=claude-...` on a line.
          else if (!MODEL_ALIASES.includes(model)) bad.push(`models.${role} must be one of ${MODEL_ALIASES.join(', ')} (the Agent tool's model aliases), not ${JSON.stringify(model)}`);
          else s.models[role] = model;
        }
      }
    } else if (!(k in DEFAULTS)) bad.push(`unknown setting "${k}"`);
    else if (typeof v !== typeof DEFAULTS[k] || Array.isArray(v) !== Array.isArray(DEFAULTS[k])) bad.push(`${k} must be ${Array.isArray(DEFAULTS[k]) ? 'a list' : typeof DEFAULTS[k]}`);
    else s[k] = v;
  }
  if (!MODES.includes(s.mode)) bad.push(`mode must be one of ${MODES.join(', ')}, not ${JSON.stringify(s.mode)}`);
  if (s.max_parallel < 1) bad.push('max_parallel must be at least 1');
  for (const k of TOKEN_KEYS) if (!Number.isInteger(s[k]) || s[k] < 1) bad.push(`${k} must be a whole number of tokens, at least 1`);
  if (!Number.isFinite(s.cache_safe_idle_minutes) || s.cache_safe_idle_minutes <= 0) bad.push('cache_safe_idle_minutes must be above 0');
  if (s.foreman_context_soft > s.foreman_context_hard) bad.push('foreman_context_soft must not be above foreman_context_hard');
  if (bad.length) die(`${board.dir}/settings.json: ${bad.join('; ')}`);
  // Assumption SYD7AK: a fresh session after /clear already measures about 56k tokens
  // (system prompt, tools, skills), so a soft limit under 80000 keeps handing off.
  if (s.foreman_context_soft < FOREMAN_SOFT_NOTE_BELOW) notes.push(`settings.json: foreman_context_soft is ${s.foreman_context_soft}, below ${FOREMAN_SOFT_NOTE_BELOW}. A fresh session after /clear already measures about 56k tokens, so a lower soft limit makes the foreman hand off again and again until the circuit breaker stops it. The value is kept; ${FOREMAN_SOFT_NOTE_BELOW} or more is advised.`);
  if (s.prototype && s.mode === 'safe') notes.push('settings.json: prototype is true and mode is safe: safe reviews every ticket in full, so prototype changes nothing. Choose balanced or fast with the owner, or take prototype out.');
  // MODE-5: sensitive_paths is what catches a ticket wrongly called riskless.
  if (s.mode === 'balanced' && !s.sensitive_paths.length) notes.push(`settings.json: mode is ${s.mode} and sensitive_paths is empty: nothing checks a worker that says a ticket carries no risk. ${s.prototype ? 'Name the business rules, and the contracts of roles that must not see some data, there.' : 'Name the code for money, login, permissions, personal data and deletion there.'}`);
  Object.defineProperty(s, 'notes', { value: notes, enumerable: false });
  // The viewer still shows one percentage (until it learns the roles): the worker's.
  Object.defineProperty(s, 'context_limit', { value: Math.round((s.worker_context_max * 1000) / s.context_window) / 10, enumerable: false });
  return s;
}

// ----- lock: a folder, held while its holder lives -----

const alive = (pid) => {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
};

export function withLock(board, name, fn, waitMs = 10 * 60 * 1000) {
  fs.mkdirSync(board.dir, { recursive: true });
  const dir = path.join(board.dir, `.${name}.lock`);
  const start = Date.now();
  for (;;) {
    try {
      fs.mkdirSync(dir);
      fs.writeFileSync(path.join(dir, 'pid'), String(process.pid));
      break;
    } catch (e) {
      if (e.code !== 'EEXIST') throw e;
      let pid = 0;
      try {
        pid = Number(fs.readFileSync(path.join(dir, 'pid'), 'utf8'));
      } catch {}
      let age = 0;
      try {
        age = Date.now() - fs.statSync(dir).mtimeMs;
      } catch {}
      if ((pid && !alive(pid)) || (!pid && age > 3000)) {
        fs.rmSync(dir, { recursive: true, force: true });
        continue;
      }
      if (Date.now() - start > waitMs) die(`the ${name} lock is held by process ${pid}`);
      sleep(100);
    }
  }
  try {
    return fn();
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

// ----- tickets -----

// TKT-19: a ticket file is named "<id> <title>.md"; the id lives only there.
// Assumption 8BC9GT: §122. A board from before §122 is repaired once by a
// script, not read by the tool: every ticket and milestone gets a new id in
// creation order (the map is kept in the repair commit), ids are rewritten in
// board files and code labels, git history keeps the old ids. agt doctor
// names a file left in the old form.
export const FILE = /^(\d{12}) (.+)\.md$/;

export function listTickets(board, statuses = STATUSES) {
  const out = [];
  for (const status of statuses) {
    const d = path.join(board.dir, status);
    if (!fs.existsSync(d)) continue;
    for (const name of fs.readdirSync(d).sort()) {
      const m = name.match(FILE);
      if (m) out.push({ id: m[1], status, file: path.join(d, name) });
    }
  }
  return out;
}

export function findTicket(board, ref) {
  if (!ref) die('which ticket? give its id');
  const want = String(ref).trim();
  const all = listTickets(board);
  let hits = all.filter((t) => t.id === want);
  if (!hits.length) hits = all.filter((t) => t.id.endsWith(want));
  if (!hits.length) die(`no ticket ${want} on this board`);
  if (hits.length > 1) die(`${want} matches ${hits.length} tickets: ${hits.map((t) => t.id).join(', ')}`);
  return hits[0];
}

export function load(raw) {
  try {
    return { ...raw, ...T.parse(fs.readFileSync(raw.file, 'utf8')) };
  } catch (e) {
    die(`cannot read ${raw.file}: ${e.message}`);
  }
}

export const get = (board, ref) => load(findTicket(board, ref));

export function loadAll(board, statuses = STATUSES) {
  const out = [];
  for (const raw of listTickets(board, statuses)) {
    try {
      out.push({ ...raw, ...T.parse(fs.readFileSync(raw.file, 'utf8')) });
    } catch {}
  }
  return out;
}

const fileName = (t) => `${t.id} ${cleanTitle(t.title).slice(0, 80)}.md`;

// Writes the ticket into its status folder, renaming the file when the
// status or the title changed.
export function save(board, t, status = t.status) {
  const dest = path.join(board.dir, status, fileName(t));
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  if (status !== 'todo') t.fm.ready = false;
  if (status !== 'review') t.fm.passed = false;
  fs.writeFileSync(dest, T.serialize(t));
  if (t.file && t.file !== dest && fs.existsSync(t.file)) fs.rmSync(t.file);
  t.file = dest;
  t.status = status;
  return t;
}

// TKT-19 (§122), as kerjaan2's newId: a ticket id is yymmddHHMM of its
// creation and a two-digit count within that minute, 01 to 99.
export const counted = (taken, stampText, what) => {
  for (let n = 1; n < 100; n++) {
    const id = stampText + String(n).padStart(2, '0');
    if (!taken.has(id)) return id;
  }
  die(`a hundred ${what} in one minute; try again in a moment`);
};

export const newId = (board) => counted(new Set(listTickets(board).map((t) => t.id)), stamp(), 'tickets');

export function cleanTitle(title) {
  const t = String(title || '').replace(/[\/\\:*?"<>|\n\r]+/g, ' ').replace(/\s+/g, ' ').trim().replace(/\.+$/, '');
  if (!t) die('a ticket needs a title');
  return t;
}

// ----- logs (REC-1, REC-2): append-only JSON lines, written by the tool -----

// Who runs agt, as written in the logs: "worker:<agent>", ..., or "foreman".
export const caller = () => (process.env.AGT_ROLE ? `${process.env.AGT_ROLE}${process.env.AGT_AGENT ? ':' + process.env.AGT_AGENT : ''}` : 'foreman');

export function log(board, id, event, data = {}) {
  fs.mkdirSync(board.logDir, { recursive: true });
  const rec = { t: now(), event, ...data };
  const session = process.env.CLAUDE_SESSION_ID || process.env.CLAUDE_CODE_SESSION_ID;
  if (session && !rec.session) rec.session = session;
  rec.by = caller();
  fs.appendFileSync(path.join(board.logDir, `${id}.jsonl`), JSON.stringify(rec) + '\n');
  return rec;
}

export function readLog(board, id) {
  const f = path.join(board.logDir, `${id}.jsonl`);
  if (!fs.existsSync(f)) return [];
  return fs.readFileSync(f, 'utf8').split('\n').filter(Boolean).map((l) => {
    try {
      return JSON.parse(l);
    } catch {
      return null;
    }
  }).filter(Boolean);
}

export const boardLog = (board, event, data) => log(board, 'board', event, data);
export const readBoardLog = (board) => readLog(board, 'board');

// ----- milestones (MIL rules) -----

// Assumption NGV627: MIL-6 (§122). kerjaan2 had no milestones, so "as
// kerjaan2" is read as: MS-, the minute it was created (yymmddHHMM) and a
// two-digit count within that minute, the same 12 digits as a ticket id; the
// MS- prefix stays so a milestone id is never taken for a ticket id.
export const MS_ID = /^MS-\d{12}$/;
export const msCompare = (a, b) => String(a).localeCompare(String(b));

export const newMilestoneId = (board) => counted(new Set(milestones(board).map((m) => m.id)), `MS-${stamp()}`, 'milestones');

// Every milestone named anywhere: created on the board log or named by a
// ticket. Oldest first: the id is its creation time (MIL-6).
export function milestones(board, tickets = loadAll(board)) {
  const map = new Map();
  for (const e of readBoardLog(board)) {
    if (e.event === 'milestone') map.set(e.id, { id: e.id, title: e.title || '', passed: false, made: !!(e.made || e.title) });
    if (e.event === 'gate-passed' && map.has(e.id)) Object.assign(map.get(e.id), { passed: true, closed: !!e.wave });
  }
  for (const t of tickets) if (t.fm.milestone && !map.has(t.fm.milestone)) map.set(t.fm.milestone, { id: t.fm.milestone, title: '', passed: false, made: false });
  // Assumption EP8WTG: §112, MIL-12. A cancelled ticket leaves its
  // milestone: it is not among m.tickets (counts, the gate, Manual checks),
  // only in m.cancelled. A milestone is reached when it holds a ticket and
  // every ticket left in it is done; a milestone whose tickets were all
  // cancelled is not reached (nothing landed to test).
  for (const m of map.values()) {
    const own = tickets.filter((t) => t.fm.milestone === m.id && t.status !== 'cancel');
    m.tickets = own;
    m.cancelled = tickets.filter((t) => t.fm.milestone === m.id && t.status === 'cancel');
    m.reached = own.length > 0 && own.every((t) => t.status === 'done'); // MIL-12
    m.started = own.some((t) => ['in_progress', 'review', 'done'].includes(t.status));
  }
  return [...map.values()].sort((a, b) => msCompare(a.id, b.id));
}

// Assumption 2MEK4B: OPEN-22, MIL-7, MIL-8. The milestone in progress is
// the oldest one that holds a ticket not yet done. The next milestone,
// where a ticket goes when the owner names none, is never the one in
// progress: it is the newest open milestone (gate not passed, not reached)
// newer than the one in progress on which no work has started yet (no
// ticket of it in in_progress, review or done); when there is none, the
// tool creates one. The first ticket of a request may so open a milestone
// that at once becomes the one in progress; the later tickets of that
// request join it only by name: the analyst passes the id the first got
// (--milestone <MS-id>, or --same-as <first ticket>).
export function currentMilestone(board, all = milestones(board)) {
  // MODE-13: a closed wave may still hold a ticket that ended NOT-DONE.
  return all.find((m) => !m.closed && m.tickets.some((t) => t.status !== 'done')) || null;
}

// MODE-13: a wave has begun once a ticket of its own is worked; one that only
// came in from a closed wave (intoNextWave) does not begin it.
export const begun = (board, m) => m.tickets.some((t) => ['in_progress', 'review', 'done'].includes(t.status) && !readLog(board, t.id).some((e) => e.event === 'next-wave' && e.milestone === m.id));

// MODE-13: a ticket that goes on after its wave was closed goes into the
// next one, with the tickets of that wave that wait for it, so that they are
// swept, tested, tried and reported there. The line to say, or null. The
// caller holds the board lock and saves the ticket.
export function intoNextWave(board, t) {
  const from = t.fm.milestone;
  if (board.settings.mode !== 'fast' || !milestones(board).find((m) => m.id === from)?.closed) return null;
  t.fm.milestone = resolveMilestone(board, 'next');
  const to = t.fm.milestone;
  const moved = [t.id];
  log(board, t.id, 'next-wave', { from, milestone: to });
  const waiting = loadAll(board, ['todo']).filter((o) => o.id !== t.id && o.fm.milestone === from);
  for (const id of moved) {
    for (const o of waiting.filter((x) => x.fm.blocked_by.includes(id) && !moved.includes(x.id))) {
      moved.push(o.id);
      o.fm.milestone = to;
      save(board, o);
      log(board, o.id, 'next-wave', { from, milestone: to });
    }
  }
  return `NEXT-WAVE-TICKET ${moved.join(' ')} ${to}: ${moved.length > 1 ? 'their wave is closed, so they go' : 'its wave is closed, so it goes'} into the next one (MODE-13)`;
}

export function resolveMilestone(board, want) {
  const all = milestones(board);
  if (want && want !== 'next' && want !== 'current') {
    if (!MS_ID.test(want)) die(`"${want}" is not a milestone id (MS-yymmddHHMMnn), "current" or "next"`);
    if (!all.some((m) => m.id === want)) boardLog(board, 'milestone', { id: want });
    return want;
  }
  const cur = currentMilestone(board, all);
  if (want === 'current') {
    if (cur) return cur.id;
    if (all.length) return all.at(-1).id;
  } else if (board.settings.mode === 'fast') {
    // MODE-11: the next wave is the first one after the last that began.
    const from = all.findLast((m) => begun(board, m))?.id;
    const wave = all.find((m) => !m.passed && !begun(board, m) && (!from || msCompare(m.id, from) > 0));
    if (wave) return wave.id;
  } else {
    // Assumption 4FNASZ: MIL-8, MIL-17 (§120). A milestone made with `agt
    // milestone new` (the analyst's split of a big request, or one the owner
    // asked for) is the default only while it is empty: once it holds
    // tickets they belong to the request it was made for, and its last one
    // is that request's clean-up, so an unrelated ticket does not go there.
    // The default is then an older default-made milestone, or a new one
    // after all of them. The tickets of the split request name their
    // milestone (--milestone, --same-as).
    const open = all.filter((m) => !m.passed && !m.reached && !m.started && !(m.made && m.tickets.length) && (!cur || msCompare(m.id, cur.id) > 0));
    if (open.length) return open.at(-1).id;
  }
  const id = newMilestoneId(board);
  boardLog(board, 'milestone', { id });
  return id;
}

// Assumption AQ1K08: the board is kept in git on the main branch, as
// kerjaan2 kept it: agt init commits it, every land commit carries it, and
// the foreman runs agt commit-board once per batch (after setting up, and
// when agt next has nothing more to send), which commits .agent-tickets/
// alone. No commit after each command: the repo's commit hooks would run
// every time. A failing hook leaves the board uncommitted (and unstaged)
// with the reason. Nothing is committed while the main tree is off the main
// branch, in the middle of a merge, rebase, git am, cherry-pick or revert,
// or while a land runs (land commits the board itself): the land lock is
// looked at under the board lock, and land merges into main under the board
// lock, so the two never commit in the main tree at once. worktrees/ and
// runs/ stay ignored. Returns { why } when nothing could be committed for a
// reason, { commit } when committed, {} when there was nothing to commit.
export function commitBoard(board, message) {
  if (!fs.existsSync(path.join(board.dir, 'settings.json'))) return { why: 'no board here' };
  const main = (board.settings && board.settings.main_branch) || readSettings(board).main_branch;
  return withLock(board, 'board', () => {
    if (fs.existsSync(path.join(board.dir, '.land.lock'))) return { why: 'a land is running; it commits the board itself' };
    if (gitTry(board.root, 'symbolic-ref', '--short', 'HEAD').out !== main) return { why: `the main tree is not on ${main}` };
    const busy = gitBusy(board.root);
    if (busy) return { why: busy };
    if (!gitTry(board.root, 'status', '--porcelain', '--', BOARD_DIR).out) return {};
    const a = gitTry(board.root, 'add', '-A', '--', BOARD_DIR);
    if (a.code !== 0) return { why: a.err || a.out };
    const c = gitTry(board.root, 'commit', '-q', '-m', message, '--', BOARD_DIR);
    if (c.code === 0) return { commit: gitTry(board.root, 'rev-parse', '--short', 'HEAD').out };
    gitTry(board.root, 'reset', '-q', '--', BOARD_DIR);
    return { why: `the commit failed (a commit hook?): ${String(c.err || c.out).split('\n').find((l) => l.trim()) || `exit ${c.code}`}` };
  }, 30 * 1000);
}

// What git operation the main tree is in the middle of, or null.
export function gitBusy(root) {
  const g = gitTry(root, 'rev-parse', '--absolute-git-dir').out;
  if (!g) return null;
  for (const [f, what] of [['MERGE_HEAD', 'a merge'], ['rebase-merge', 'a rebase'], ['rebase-apply', 'a rebase or git am'], ['CHERRY_PICK_HEAD', 'a cherry-pick'], ['REVERT_HEAD', 'a revert']]) {
    if (fs.existsSync(path.join(g, f))) return `the main tree is in the middle of ${what}`;
  }
  return null;
}

// ----- git facts -----

export const branchOf = (id) => `${BRANCH_PREFIX}${id}`;
export const worktreeOf = (board, id) => {
  const p = path.join(board.wtRoot, id);
  return fs.existsSync(p) ? p : null;
};

export function mainHead(board) {
  return gitTry(board.root, 'rev-parse', '--verify', '--quiet', `refs/heads/${board.settings.main_branch}`).out || null;
}
