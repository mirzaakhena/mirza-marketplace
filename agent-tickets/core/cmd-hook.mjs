// The SessionStart and SubagentStop hooks, as kerjaan2 had them
// (core/cmd-hook.mjs there). Each reads the hook's JSON on stdin and answers
// on stdout. A hook never fails the session: any error here ends quietly.
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import * as B from './board.mjs';
import { stateOf, debtOwed, pausedBoard, pauseTicket } from './state.mjs';
import { nextLines } from './cmd-next.mjs';
import { recordUsage } from './context.mjs';
import { hookReady, pendingLine } from './cmd-handoff.mjs';
import { ownerItems, ownerGroups, groupCounts } from './cmd-dod.mjs';

function input() {
  try {
    return JSON.parse(fs.readFileSync(0, 'utf8') || '{}');
  } catch {
    return {};
  }
}

const quietly = (fn) => {
  try {
    const r = fn(input());
    if (r && typeof r.catch === 'function') r.catch(() => { process.exitCode = 0; });
  } catch {
    process.exitCode = 0;
  }
};

// ----- the viewer starts itself (F91) -----

const VIEWER_PORT = 4380; // viewer/server.mjs DEFAULT_PORT (not imported: the hook stays light)
const RUN = fileURLToPath(new URL('./run.mjs', import.meta.url));

// What answers on the port, asked for at most `ms`: { kind: 'viewer', info }
// (an agent-tickets viewer and its /api/viewer answer), 'free' (nothing
// listens), 'slow' (no answer in time) or 'other'.
function probe(port, ms = 1000) {
  return new Promise((resolve) => {
    let done = false;
    const end = (v) => { if (!done) { done = true; resolve(typeof v === 'string' ? { kind: v } : v); } };
    const timer = setTimeout(() => { req.destroy(); end('slow'); }, ms);
    const req = http.get({ host: '127.0.0.1', port, path: '/api/viewer', headers: { host: `127.0.0.1:${port}` } }, (res) => {
      let body = '';
      res.setEncoding('utf8');
      res.on('data', (c) => { if (body.length < 1e5) body += c; });
      res.on('end', () => {
        clearTimeout(timer);
        try {
          const info = JSON.parse(body);
          if (res.statusCode === 200 && info.viewer === 'agent-tickets') return end({ kind: 'viewer', info });
        } catch {}
        end('other');
      });
      res.on('error', () => { clearTimeout(timer); end('other'); });
    });
    req.on('error', (e) => { clearTimeout(timer); end(e.code === 'ECONNREFUSED' ? 'free' : 'other'); });
  });
}

// Whether a viewer's root and depth reach this board (kerjaan2's serves()).
function serves(info, boardRoot) {
  if (!info || !info.root) return false;
  const real = (p) => { try { return fs.realpathSync(p); } catch { return path.resolve(p); } };
  const rel = path.relative(real(info.root), real(boardRoot));
  if (rel === '') return true;
  if (rel.startsWith('..') || path.isAbsolute(rel)) return false;
  return rel.split(path.sep).length <= (Number(info.depth) || 1);
}

// Assumption Y41S29: as kerjaan2's ensureViewer did, a session that starts on
// a board with work in flight makes sure a viewer answers on the default
// port (AGT_VIEWER_PORT for the tests; "off" starts none), showing the
// folder the repo sits in. A viewer already there is reused; nothing
// listening: `agt view` is started cut loose from the session and is not
// waited for; anything else on the port: none is started. The question
// takes at most 1 s and nothing here can fail the hook. A viewer is reused only
// when its root and depth reach this board (as kerjaan2's serves() did);
// otherwise the owner is told how to start one for it. Once started
// the viewer runs until it is stopped by hand.
export async function ensureViewer(board) {
  const env = process.env.AGT_VIEWER_PORT;
  if (env === 'off') return null;
  const port = Number(env) || VIEWER_PORT;
  const url = `http://127.0.0.1:${port}/`;
  const seen = await probe(port);
  if (seen.kind === 'viewer') {
    if (serves(seen.info, board.root)) return `Viewer: ${url} (read-only, already running; give the owner this address)`;
    return `Viewer: the one on ${url} shows ${seen.info.demo ? 'the demo boards (agt view --demo)' : `the boards under ${seen.info.root}`}, not this one; \`agt view --port <another>\` in this repo starts one for it`;
  }
  if (seen.kind === 'slow') return `Viewer: port ${port} did not answer in time, so none was started; if no viewer is up, \`agt view\` starts one`;
  if (seen.kind === 'other') return `Viewer: port ${port} answers as something else, so none was started; \`agt view --port <another>\` starts one by hand`;
  const childEnv = { ...process.env };
  for (const k of ['AGT_ROLE', 'AGT_AGENT', 'AGT_VIEWER_PORT']) delete childEnv[k];
  const child = spawn(process.execPath, [RUN, 'view', '--port', String(port)], { cwd: board.root, env: childEnv, detached: true, stdio: 'ignore' });
  child.on('error', () => {});
  child.unref();
  return `Viewer: ${url} (read-only, started in the background; give the owner this address)`;
}

// `agt session-start`: what a session needs to know when it starts, resumes
// or was just summarized: the work in flight and its agents live on disk,
// not in anyone's memory. Nothing in flight, or no board: nothing is said.
// Assumption BDRJHS: as kerjaan2 did, the START lines of agt next are left
// out (starting new work is the foreman's choice once it has read agt
// status), and so are the OWNER lines, which the count of agt questions
// stands for; OFFER-FULLTESTS and LESSONS-FULL alone are not work in flight.
export const sessionStart = () => quietly(async (inp) => {
  let board;
  try {
    board = B.openBoard({ cwd: inp.cwd || process.cwd() });
  } catch (e) {
    // A board that exists but cannot be read (bad settings) is worth saying; no board is not.
    const m = String(e.message || '');
    if (/settings\.json/.test(m) && !/^no board here/.test(m)) say(`agent-tickets: the board here cannot be read. ${m}`);
    return;
  }
  hookReady(board, inp);
  const live = nextLines(board, { session: inp.session_id, transcript: inp.transcript_path }).filter((l) => !/^(START|OWNER|BUSY|IDLE|OFFER-FULLTESTS|LESSONS-FULL|BRIEF)\b/.test(l));
  // NOTE, MODEL-MISMATCH and HANDOFF lines are warnings, not work in flight: alone they do not make the hook speak.
  const inFlight = live.filter((l) => !/^(NOTE|MODE-CHANGED|MODEL-MISMATCH|HANDOFF-SOON|HANDOFF-NOW)\b/.test(l));
  let owner = 0;
  let split = '';
  try {
    const items = ownerItems(board);
    const g = ownerGroups(items);
    owner = items.length;
    split = ` (${groupCounts(g)})`;
  } catch {}
  if (!inFlight.length && !owner) {
    // A fresh session (cleared, started or resumed) must learn of a pending handoff even on a quiet board.
    const note = inp.source !== 'compact' ? pendingLine(board) : null;
    if (note) say(note);
    return;
  }
  let viewer = null;
  try {
    viewer = await ensureViewer(board);
  } catch {}
  say([
    `agent-tickets board at ${board.dir}: work is in flight or waits for the owner. You are the foreman (skill agent-tickets).`,
    'First run `agt brief --role foreman`: your instructions for this board\'s mode. Read them again after every summary.',
    ...(live.length ? ['What to do next, from the board itself (agt next):', ...live] : []),
    ...(owner ? [`${owner} item(s) wait for the owner: run \`agt questions\` and put them to the owner by the ids it gives, those that hold work first${split}.`] : []),
    ...(pendingLine(board) ? [pendingLine(board)] : []),
    'Run `agt status` for the full picture before starting anything new.',
    ...(viewer ? [viewer] : []),
  ].join('\n'));
});

const say = (text) => console.log(JSON.stringify({ hookSpecificOutput: { hookEventName: 'SessionStart', additionalContext: text } }));

// The ticket a stopping worker still owes a report on: it is the recorded
// worker, the worker is the ticket's next actor, and the board did not move
// since the worker was dispatched or resumed (the WAIT ... worker line of
// agt next); or, after the owner's accept, its debt labels are not on the
// branch yet.
export function owedBy(board, agent) {
  for (const t of B.loadAll(board, ['todo', 'in_progress', 'review'])) {
    const s = stateOf(board, t);
    if (s.worker !== agent || !s.sent('worker')) continue;
    if (s.actor === 'worker' && t.status !== 'review') return { t, stage: t.status === 'todo' ? 'dod' : 'work' };
    if (t.status === 'review' && t.fm.passed && s.accepted && debtOwed(board, t, s)) return { t, stage: 'debt' };
  }
  return null;
}

// Every open ticket recorded to the agent that is not paused yet is paused:
// the one it was at work on, and any it served before (a reused worker).
function pauseEnded(board, role, agent) {
  for (const t of B.loadAll(board, ['todo', 'in_progress', 'review'])) {
    const s = stateOf(board, t);
    if (s[role] === agent) pauseTicket(board, t, s, { role, agent });
  }
}

// AGT-58: an agent that ends while its ticket still waits for it (a reviewer
// with no verdict; a worker told once already) is not at work: without this
// record agt next says WAIT for good, and agt handoff is refused.
function noteEnded(board, role, agent) {
  B.withLock(board, 'board', () => {
    for (const t of B.loadAll(board, ['todo', 'in_progress', 'review'])) {
      const s = stateOf(board, t);
      const owes = s[role] === agent && s.sent(role) && (s.actor === role || (role === 'worker' && owedBy(board, agent)?.t.id === t.id));
      if (owes) B.log(board, t.id, 'ended', { role, agent });
    }
  });
}

const ENDS = {
  dod: (id) => `\`agt propose ${id}\` (DOD-PROPOSED), \`agt question new "<question>" --ticket ${id}\` (QUESTION) or \`agt stop ${id} --prerequisite ...|--split ...\` (PREREQUISITE, SPLIT)`,
  work: (id) => `\`agt submit ${id}\` (SUBMITTED), \`agt question new "<question>" --ticket ${id} --detail "<...>" --gap <labelId>\` (GAP) or, for a DoD the owner amended, \`agt propose ${id}\` (DOD-PROPOSED)`,
  debt: (id) => `the commit of the TechDebt Shortcut labels naming ${id} on its branch (DEBT-LABELLED)`,
};

// `agt subagent-stop`: a worker must not end before it hands over. Told
// once (stop_hook_active), it may stop: its report says why, and the foreman
// reads agt next. A stopped ticket (TEST-15, LIFE-T26) waits for the owner,
// not its worker: owedBy finds nothing and its worker ends. agent-tickets runs tests in the foreground only, so no run
// of the worker's own can still be alive here (kerjaan2 let such a worker go).
// AGT-55, AGT-56: while the board is paused, a worker or reviewer that ends
// is let go, and the tickets recorded to it are paused from now.
export const subagentStop = () => quietly((inp) => {
  const role = String(inp.agent_type || '').match(/^agent-tickets:(worker|reviewer|analyst)$/)?.[1];
  if (!role || !inp.agent_id) return;
  const board = B.openBoard({ cwd: inp.cwd || process.cwd() });
  // 7QX4MB: what it used is kept; a failure here must not let a worker off.
  try {
    const own = inp.agent_transcript_path;
    recordUsage(board, String(inp.agent_id), own && fs.existsSync(own) ? own : undefined, undefined, role);
  } catch {}
  if (role === 'analyst') return;
  if (pausedBoard(board)) return pauseEnded(board, role, String(inp.agent_id));
  const agent = String(inp.agent_id);
  if (role !== 'worker' || inp.stop_hook_active === true) return noteEnded(board, role, agent);
  const owed = owedBy(board, agent);
  if (!owed) return;
  const { t, stage } = owed;
  // The mode changed while it wrote a DoD: the foreman seals the ticket now.
  if (stage === 'dod' && stateOf(board, t).fast) return noteEnded(board, role, agent);
  // MODE-8: a fast worker hands over or reports NOT-DONE; it asks nothing.
  if (stage === 'work' && stateOf(board, t).fast) return console.log(JSON.stringify({ decision: 'block', reason: `Ticket ${t.id} is still yours and you have not ended your job: the board has not moved since you were sent. Finish it with \`agt submit ${t.id}\` (SUBMITTED). If the same failure came back three times, or agt refuses what you cannot fix, commit what you have, report \`AGT ${t.id} worker: NOT-DONE — <reason>\` in one line, and end.` }));
  console.log(JSON.stringify({
    decision: 'block',
    reason: `Ticket ${t.id} is still yours and you have not ended your job: the board has not moved since you were sent. Finish it with one of your statuses: ${ENDS[stage](t.id)}, then report \`AGT ${t.id} worker: <status>\`. If you truly cannot go on for a reason outside your ticket, commit what you have and report \`STOPPED — <reason>\`; if agt refuses what you cannot fix, report \`NOT-DONE — <reason>\`; in one line, and end.`,
  }));
});
