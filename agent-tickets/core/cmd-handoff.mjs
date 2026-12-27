// `agt handoff`: the foreman hands its work to ITSELF, in the same tmux pane.
// Claude Code forbids a session to clear itself, but tmux can type from
// outside: after the foreman's turn ends, a detached job types `/clear` into
// the foreman's pane, waits until the fresh session is ready (the SessionStart
// hook writes a marker), and types one short fixed line telling the new
// session to run `agt handoff read`. The handoff text itself is never typed.
//
// Files, all in .agent-tickets/handoff/ (kept out of git by its own .gitignore):
//   pending.md   the handoff, front matter + message, until `read` or `discard`
//   waiting      the id of the handoff whose job is about to type /clear
//   ready        the new session id, written by `agt session-start` after /clear
//   job.log      every step of the job, timestamped
//   done/        handoffs read by the new session (the circuit breaker counts them)
//   failed/      handoffs the owner or foreman discarded after a failed job
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import * as B from './board.mjs';
import { nextLines } from './cmd-next.mjs';
import { die, parseArgs, shellQuote, sleep } from './util.mjs';

// Assumption RJPJCQ: the handoff message is capped at 32 KB (32768 bytes): it
// is the foreman's summary for its successor, not a transcript; more means it
// should point at files instead.
export const HANDOFF_MAX_BYTES = 32 * 1024;
// Assumption ESWY62: circuit breaker: a fourth handoff within one hour is
// refused (3 allowed), counted from the archived handoffs in done/; only
// --force overrides it. A loop of handoffs would burn the whole budget.
export const BREAKER_MAX = 3;
export const BREAKER_WINDOW_MS = 60 * 60 * 1000;
// Assumption RSYSNV: idle means 3 polls in a row, 0.5 s apart, each showing
// no `esc to interrupt` and an empty input line (measured with a real claude);
// the job gives up after 10 minutes without idle, and 20 s without the ready
// marker after /clear. Typing: text, 250 ms, Enter (typed at once, the slash
// picker eats the Enter); 500 ms safety after the marker.
export const POLL_MS = 500;
export const IDLE_POLLS = 3;
export const IDLE_TIMEOUT_MS = 10 * 60 * 1000;
export const READY_TIMEOUT_MS = 20 * 1000;
export const SUBMIT_DELAY_MS = 250;
export const AFTER_READY_MS = 500;
export const JOB_START_WAIT_MS = 3000;
// Assumption GN3JED: the fixed line typed into the new session. It carries no
// handoff content: what a fresh session needs is the skill and the command.
export const NEW_SESSION_LINE = 'You are the foreman of this agent-tickets board, continuing after a context reset. Load the agent-tickets skill, then run `agt brief --role foreman` and `agt handoff read`, and follow both.';

export const NOT_OPTED_IN = 'REFUSED agt handoff works only in a session the owner started with AGT_HANDOFF=1 (it clears the session, so it is never done by surprise). Nothing was changed. Hand the message to the owner instead.';

const RUN = fileURLToPath(new URL('./run.mjs', import.meta.url));

// ----- pure logic -----

// busy | idle | unknown, from the text of `tmux capture-pane -p`.
export function screenState(screen) {
  const s = String(screen || '');
  if (s.includes('esc to interrupt')) return 'busy';
  const line = s.split('\n').filter((l) => l.startsWith('❯')).at(-1);
  if (line === undefined) return 'unknown';
  return line.slice(1).replace(/[\s\u00a0]/g, '') === '' ? 'idle' : 'busy';
}

// What the job types, as steps: literal text, a pause, then Enter.
export const keyPlan = (text, delay = SUBMIT_DELAY_MS) => [{ literal: text }, { sleep: delay }, { key: 'Enter' }];

// The pane runs claude (or something that looks like it: node, bun), never a shell.
export const looksLikeClaude = (cmd) => /^(claude|node|bun)$|^\d+\.\d+\.\d+/.test(String(cmd || ''));

// $TMUX is `<socket path>,<server pid>,<session>`; the path may hold commas.
export const socketOf = (tmuxEnv) => { const a = String(tmuxEnv || '').split(','); return a.length >= 3 ? a.slice(0, -2).join(',') : a[0]; };

// tmux expands #{...} and #S in a run-shell command: every # is doubled.
export const tmuxEscape = (cmd) => String(cmd).replace(/#/g, '##');

// `waiting` is `<handoff id>\npid <job pid>\n...`, `ready` is `<handoff id> <new session id>`.
export const parseMarker = (text) => { const m = String(text || '').trim().split(/\s+/); return { id: m[0] || '', rest: m[1] === 'pid' ? m[2] : m[1] }; };

export const validPane = (p) => /^%\d+$/.test(String(p || ''));

export function frontMatter(obj) {
  const one = (v) => String(v ?? '').replace(/\s+/g, ' ').trim();
  return `---\n${Object.entries(obj).map(([k, v]) => `${k}: ${one(v)}`).join('\n')}\n---\n`;
}

export function parseHandoff(text) {
  const m = String(text).match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/);
  if (!m) return { fm: {}, body: String(text) };
  const fm = {};
  for (const l of m[1].split('\n')) {
    const i = l.indexOf(': ');
    if (i > 0) fm[l.slice(0, i)] = l.slice(i + 2);
  }
  return { fm, body: m[2] };
}

// Handoffs (their `created` times, ms) within the window, and whether another is allowed.
export const breakerCount = (createdMs, nowMs = Date.now()) => createdMs.filter((t) => Number.isFinite(t) && nowMs - t < BREAKER_WINDOW_MS).length;
export const breakerTripped = (createdMs, nowMs = Date.now()) => breakerCount(createdMs, nowMs) >= BREAKER_MAX;

export const ageText = (ms) => {
  const s = Math.max(0, Math.round(ms / 1000));
  return s < 90 ? `${s}s` : s < 5400 ? `${Math.round(s / 60)}m` : `${Math.round(s / 3600)}h`;
};

// ----- files -----

const dirOf = (board) => path.join(board.dir, 'handoff');
const P = (board) => {
  const d = dirOf(board);
  return { dir: d, pending: path.join(d, 'pending.md'), waiting: path.join(d, 'waiting'), ready: path.join(d, 'ready'), log: path.join(d, 'job.log'), done: path.join(d, 'done'), failed: path.join(d, 'failed') };
};
const rm = (f) => { try { fs.rmSync(f, { force: true }); } catch {} };
const readPending = (board) => {
  try {
    return parseHandoff(fs.readFileSync(P(board).pending, 'utf8'));
  } catch {
    return null;
  }
};

function ensureDir(board) {
  const p = P(board);
  fs.mkdirSync(p.dir, { recursive: true });
  // The folder keeps itself out of git, so boards made before it need no change.
  if (!fs.existsSync(path.join(p.dir, '.gitignore'))) fs.writeFileSync(path.join(p.dir, '.gitignore'), '*\n');
  return p;
}

function writeAtomic(file, text) {
  const tmp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, text);
  fs.renameSync(tmp, file);
}

// Called by `agt session-start` (the SessionStart hook). Never throws.
export function hookReady(board, inp) {
  try {
    if (inp.source !== 'clear') return;
    const p = P(board);
    const pend = readPending(board);
    const id = pend?.fm.id;
    // A /clear in another claude of the same repo is not ours: the hook must run in the handoff's own pane.
    if (!id || !process.env.TMUX_PANE || process.env.TMUX_PANE !== pend.fm.pane) return;
    // Only the job that owns `waiting` for THIS pending handoff is waiting for a marker.
    if (!fs.existsSync(p.waiting) || parseMarker(fs.readFileSync(p.waiting, 'utf8')).id !== id) return;
    writeAtomic(p.ready, `${id} ${inp.session_id || 'unknown'}\n`);
  } catch {}
}

export const pendingLine = (board) => (fs.existsSync(P(board).pending)
  ? 'A handoff from the previous session is pending: run `agt handoff read` and follow it.'
  : null);

// ----- tmux -----

function tmuxRun(socket, args) {
  const r = spawnSync('tmux', [...(socket ? ['-S', socket] : []), ...args], { encoding: 'utf8' });
  return { code: r.status ?? 1, out: (r.stdout || '').replace(/\s+$/, ''), err: (r.stderr || '').trim() };
}

// ----- agt handoff [message] | read | discard | --job -----

export function handoff(argv) {
  const { pos, opt } = parseArgs(argv, { bools: ['force', 'job'] });
  if (opt.job) return job(pos[0], pos[1]);
  const board = B.openBoard();
  // `read` and `discard` are subcommands only as the single argument; a message that is
  // one of those words goes on stdin (`-`) or after `--`.
  if (argv.length === 1 && argv[0] === 'read') return read(board);
  if (argv.length === 1 && argv[0] === 'discard') return discard(board);
  if (pos.length > 1 && (pos[0] === 'read' || pos[0] === 'discard') && argv[0] === pos[0]) die(`\`agt handoff ${pos[0]}\` takes no more arguments. To send a message that starts with the word "${pos[0]}", give it on stdin (agt handoff -) or after "--".`);
  return start(board, pos, !!opt.force);
}

function readStdin() {
  try {
    return fs.readFileSync(0, 'utf8');
  } catch {
    return '';
  }
}

function start(board, pos, force) {
  // Assumption CASJT8: the owner opts in per session, by starting claude with AGT_HANDOFF=1
  // (inherited by the Bash tool). A session that did not opt in is never cleared by a job.
  if (process.env.AGT_HANDOFF !== '1') die(NOT_OPTED_IN);
  const pane = process.env.TMUX_PANE || '';
  if (!process.env.TMUX || !validPane(pane)) die('REFUSED not inside a tmux pane ($TMUX_PANE is empty), so the session cannot be cleared from outside. Nothing was changed. Hand the message to the owner instead.');
  const message = (pos.length === 0 || (pos.length === 1 && pos[0] === '-') ? readStdin() : pos.join(' ')).trim();
  if (!message) die('REFUSED the handoff message is empty: give it as the argument, or on stdin (agt handoff - with a heredoc). Nothing was changed. (`agt handoff read` and `agt handoff discard` are subcommands; a message of just those words goes on stdin or after --.)');
  const bytes = Buffer.byteLength(message);
  if (bytes > HANDOFF_MAX_BYTES) die(`REFUSED the handoff message is ${bytes} bytes, over the ${HANDOFF_MAX_BYTES} byte limit; put the detail in files and point at them. Nothing was changed.`);
  const waits = nextLines(board).filter((l) => /^WAIT\b/.test(l));
  if (waits.length) die(`REFUSED ${waits.length} agent(s) are still at work (agt next: ${waits[0].slice(0, 80)}); hand off only when no WAIT line is left. Nothing was changed.`);
  const p = ensureDir(board);
  const pend = readPending(board);
  if (pend) die(`REFUSED another handoff is pending (${pend.fm.id || 'unknown'}). If the new session never read it, run \`agt handoff read\`; if its job failed, see ${path.relative(board.root, p.log)} and run \`agt handoff discard\`. Nothing was changed.`);
  const times = fs.existsSync(p.done) ? fs.readdirSync(p.done).filter((f) => f.endsWith('.md')).map((f) => Date.parse(parseHandoff(fs.readFileSync(path.join(p.done, f), 'utf8')).fm.created)) : [];
  if (!force && breakerTripped(times)) die(`REFUSED circuit breaker: ${breakerCount(times)} handoffs in the last hour (limit ${BREAKER_MAX}); a handoff loop burns the budget. Ask the owner; --force overrides only this check. Nothing was changed.`);

  const sid = process.env.CLAUDE_CODE_SESSION_ID || '';
  const backup = transcriptBackup(board, sid);
  const id = `${new Date().toISOString().replace(/\D/g, '').slice(2, 14)}-${Math.random().toString(36).slice(2, 6)}`;
  const text = frontMatter({ id, created: new Date().toISOString(), from_session_id: sid || 'unknown', pane, transcript: backup.outcome }) + message + '\n';
  writeAtomic(p.pending, text);

  // The job gets node and the entry file by absolute path: the tmux server's
  // PATH may not hold node. Its output goes nowhere: any output would put the
  // pane into view-mode and every send-keys would fail.
  const socket = socketOf(process.env.TMUX);
  const knob = ['AGT_HANDOFF_READY_TIMEOUT_MS', 'AGT_HANDOFF_SUBMIT_DELAY_MS'].filter((k) => process.env[k]).map((k) => `${k}=${shellQuote(process.env[k])} `).join(''); // tests only
  const cmd = `cd ${shellQuote(board.root)} && ${knob}AGT_HANDOFF_SOCKET=${shellQuote(socket)} ${shellQuote(process.execPath)} ${shellQuote(RUN)} handoff --job ${pane} ${id} >/dev/null 2>&1`;
  const r = tmuxRun(socket, ['run-shell', '-b', tmuxEscape(cmd)]);
  if (r.code !== 0) {
    rm(p.pending);
    die(`the handoff job could not be scheduled: ${r.err}. Nothing was changed.`);
  }
  if (backup.line) console.log(backup.line);
  // Cheap self-check: the job's first act is to log its start and take `waiting`.
  const t0 = Date.now();
  const started = () => {
    try {
      return parseMarker(fs.readFileSync(p.waiting, 'utf8')).id === id || fs.readFileSync(p.log, 'utf8').includes(`[${id}] job start`);
    } catch {
      return false;
    }
  };
  while (!started() && Date.now() - t0 < JOB_START_WAIT_MS) sleep(100);
  if (!started()) console.log(`WARN the handoff job did not start within ${JOB_START_WAIT_MS / 1000} s (see ${path.relative(board.root, p.log)}); if nothing happens, run \`agt handoff discard\` and ask the owner.`);
  console.log(`HANDOFF ${id} saved and scheduled for pane ${pane}. END YOUR TURN NOW with no further output and no further tool call: any more work keeps the pane busy and delays the clear. If it fails, the owner is notified and the handoff stays in ${path.relative(board.root, p.pending)}.`);
}

// Best effort; never blocks the handoff.
export function transcriptBackup(board, sid) {
  const warn = (why) => ({ outcome: `skipped (${why})`, line: `WARN no transcript backup: ${why}` });
  try {
    const candidates = [process.env.AGT_TRANSCRIPT_SCRIPT, process.env.CLAUDE_PLUGIN_ROOT && path.join(process.env.CLAUDE_PLUGIN_ROOT, '..', 'mir', 'scripts', 'transcript.py'), path.join(B.PLUGIN_ROOT, '..', 'mir', 'scripts', 'transcript.py')].filter(Boolean);
    const script = candidates.find((f) => fs.existsSync(f));
    if (!script) return warn('transcript.py of the mir plugin not found (AGT_TRANSCRIPT_SCRIPT)');
    if (!sid) return warn('CLAUDE_CODE_SESSION_ID is not set');
    const r = spawnSync('python3', [script, sid, board.root], { encoding: 'utf8', timeout: 60000 });
    const out = `${r.stdout || ''}\n${r.stderr || ''}`.trim();
    if (r.status !== 0) return warn(`transcript.py failed: ${out.split('\n').at(-1) || `exit ${r.status}`}`);
    const saved = out.split('\n').find((l) => l.startsWith('Saved:')) || out.split('\n').at(-1);
    return { outcome: saved || 'saved', line: saved };
  } catch (e) {
    return warn(String(e.message || e));
  }
}

function read(board) {
  const p = P(board);
  const h = readPending(board);
  if (!h) return console.log('no pending handoff');
  const id = h.fm.id || `unknown-${Date.now()}`;
  const age = Date.now() - Date.parse(h.fm.created);
  fs.mkdirSync(p.done, { recursive: true });
  fs.renameSync(p.pending, path.join(p.done, `${id}.md`));
  rm(p.ready);
  rm(p.waiting);
  console.log(`HANDOFF ${id} (written ${Number.isFinite(age) ? `${ageText(age)} ago` : 'at an unknown time'}${h.fm.transcript ? `; transcript: ${h.fm.transcript}` : ''}). It is acknowledged now and will not be shown again; follow it, then continue the work (agt brief --role foreman if you have not read it in this session, agt status, agt next).\n\n${h.body.trim()}`);
}

function discard(board) {
  const p = P(board);
  const h = readPending(board);
  if (!h) return console.log('no pending handoff');
  const id = h.fm.id || `unknown-${Date.now()}`;
  fs.mkdirSync(p.failed, { recursive: true });
  fs.renameSync(p.pending, path.join(p.failed, `${id}.md`));
  rm(p.ready);
  rm(p.waiting);
  console.log(`DISCARDED handoff ${id}; kept in ${path.relative(board.root, path.join(p.failed, `${id}.md`))}. It does not count for the circuit breaker.`);
}

// ----- the job: runs detached, never writes to stdout or stderr -----

// Assumption 8W1XN8: a job owns its handoff only while pending.md carries its id AND
// `waiting` carries its id and pid. Discard, read or a newer handoff (whose job takes
// `waiting`) end an older job quietly, before it types anything: it touches no marker
// and sends no notification. Only the owner removes `waiting`, and only a `ready`
// marker with its own id counts.
function job(pane, id) {
  let board;
  try {
    board = B.openBoard();
  } catch {
    return;
  }
  const p = ensureDir(board);
  const socket = process.env.AGT_HANDOFF_SOCKET || '';
  const log = (m) => { try { fs.appendFileSync(p.log, `${new Date().toISOString()} [${id}] ${m}\n`); } catch {} };
  const tmux = (...a) => tmuxRun(socket, a);
  const readMarker = (f) => { try { return parseMarker(fs.readFileSync(f, 'utf8')); } catch { return null; } };
  const owns = () => readPending(board)?.fm.id === id && readMarker(p.waiting)?.id === id && readMarker(p.waiting)?.rest === String(process.pid);
  let clearTyped = false;
  // Not ours any more: end without touching a marker or telling the owner.
  const quiet = () => {
    if (fs.existsSync(path.join(p.done, `${id}.md`))) log(`consumed before typed${clearTyped ? ' (the session was cleared)' : ''}: the new session already read the handoff; done`);
    else log(`superseded: ${readPending(board)?.fm.id === id ? 'another job took over' : 'the handoff was discarded or replaced'}; nothing more typed, markers untouched`);
  };
  const fail = (why) => {
    const after = clearTyped ? ' The session was cleared: the pane holds a blank session; run `agt handoff read` in that pane.' : '';
    log(`FAILED: ${why}; pending.md kept, nothing typed after this point.${after}`);
    if (readMarker(p.waiting)?.id === id) rm(p.waiting);
    if (readMarker(p.ready)?.id === id) rm(p.ready);
    if (process.platform === 'darwin' && !process.env.AGT_NO_NOTIFY) {
      try {
        spawnSync('osascript', ['-e', `display notification ${JSON.stringify(`Handoff ${id} failed: ${why}.${after} See .agent-tickets/handoff/job.log`)} with title "agent-tickets"`], { timeout: 5000 });
      } catch {}
    }
  };
  try {
    log(`job start pane=${pane} pid=${process.pid}`);
    if (!validPane(pane)) return fail('bad pane id');
    const h = readPending(board);
    if (!h || h.fm.id !== id) return quiet();
    // The first act: take `waiting` (a job of an older handoff then finds it is not the owner).
    fs.writeFileSync(p.waiting, `${id}\npid ${process.pid}\nstarted ${new Date().toISOString()}\n`);
    const cmdOf = () => tmux('display-message', '-p', '-t', pane, '#{pane_current_command}');
    const c = cmdOf();
    if (c.code !== 0) return fail(`pane ${pane} is gone`);
    if (!looksLikeClaude(c.out)) return fail(`pane runs "${c.out}", not claude: typed text would run as shell commands`);
    log(`pane runs ${c.out}`);
    // wait idle
    const t0 = Date.now();
    let n = 0;
    let screen = '';
    while (n < IDLE_POLLS) {
      if (!owns()) return quiet();
      if (Date.now() - t0 > IDLE_TIMEOUT_MS) return fail(`pane never idle in ${IDLE_TIMEOUT_MS / 1000}s`);
      const s = tmux('capture-pane', '-p', '-t', pane);
      if (s.code !== 0) return fail(`pane ${pane} is gone`);
      screen = s.out;
      n = screenState(screen) === 'idle' ? n + 1 : 0;
      if (n < IDLE_POLLS) sleep(POLL_MS);
    }
    log(`idle confirmed after ${Date.now() - t0} ms; last screen lines:\n${screen.split('\n').slice(-12).map((l) => `    | ${l}`).join('\n')}`);
    const gap = Number(process.env.AGT_HANDOFF_SUBMIT_DELAY_MS) || SUBMIT_DELAY_MS;
    // Types the text, waits, and presses Enter only if the job still owns the handoff;
    // otherwise the typed text is erased (C-u). Returns null, 'lost' or an error text.
    const type = (text) => {
      // Any output of the job's own command puts the pane in view-mode; leave it first.
      if (tmux('display-message', '-p', '-t', pane, '#{pane_in_mode}').out === '1') {
        tmux('send-keys', '-t', pane, '-X', 'cancel');
        log('pane was in a mode; cancelled');
      }
      for (const step of keyPlan(text, gap)) {
        if (step.key === 'Enter' && !owns()) {
          tmux('send-keys', '-t', pane, 'C-u');
          log('ownership lost before Enter; the typed text was erased');
          return 'lost';
        }
        if (step.sleep) sleep(step.sleep);
        else if (step.literal !== undefined) { const r = tmux('send-keys', '-t', pane, '-l', step.literal); if (r.code) return `send-keys: ${r.err}`; }
        else { const r = tmux('send-keys', '-t', pane, step.key); if (r.code) return `send-keys: ${r.err}`; }
      }
      return null;
    };
    if (!owns()) return quiet();
    rm(p.ready); // an old marker must not count
    let err = type('/clear');
    if (err === 'lost') return quiet();
    clearTyped = true;
    if (err) return fail(err);
    log('typed /clear');
    const t1 = Date.now();
    const readyTimeout = Number(process.env.AGT_HANDOFF_READY_TIMEOUT_MS) || READY_TIMEOUT_MS;
    for (;;) {
      if (!owns()) return quiet();
      if (readMarker(p.ready)?.id === id) break;
      if (Date.now() - t1 > readyTimeout) return fail(`no ready marker ${readyTimeout / 1000}s after /clear`);
      sleep(100);
    }
    log(`ready marker after ${Date.now() - t1} ms: new session ${readMarker(p.ready).rest}`);
    sleep(AFTER_READY_MS);
    if (!owns()) return quiet();
    const c2 = cmdOf();
    if (c2.code !== 0 || !looksLikeClaude(c2.out)) return fail('pane no longer runs claude');
    err = type(NEW_SESSION_LINE);
    if (err === 'lost') return quiet();
    if (err) return fail(err);
    log('typed the fixed line; done');
    rm(p.waiting);
  } catch (e) {
    fail(`unexpected error: ${e && e.message}`);
  }
}
