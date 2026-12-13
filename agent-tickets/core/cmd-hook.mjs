// The SessionStart and SubagentStop hooks, as kerjaan2 had them
// (core/cmd-hook.mjs there). Each reads the hook's JSON on stdin and answers
// on stdout. A hook never fails the session: any error here ends quietly.
import fs from 'node:fs';
import * as B from './board.mjs';
import { stateOf, debtOwed } from './state.mjs';
import { nextLines } from './cmd-next.mjs';
import { ownerItems } from './cmd-dod.mjs';

function input() {
  try {
    return JSON.parse(fs.readFileSync(0, 'utf8') || '{}');
  } catch {
    return {};
  }
}

const quietly = (fn) => {
  try {
    fn(input());
  } catch {
    process.exitCode = 0;
  }
};

// `agt session-start`: what a session needs to know when it starts, resumes
// or was just summarized: the work in flight and its agents live on disk,
// not in anyone's memory. Nothing in flight, or no board: nothing is said.
// Assumption BDRJHS: as kerjaan2 did, the START lines of agt next are left
// out (starting new work is the foreman's choice once it has read agt
// status), and so are the OWNER lines, which the count of agt questions
// stands for; OFFER-FULLTESTS and LESSONS-FULL alone are not work in flight.
export const sessionStart = () => quietly((inp) => {
  let board;
  try {
    board = B.openBoard({ cwd: inp.cwd || process.cwd() });
  } catch (e) {
    // A board that exists but cannot be read (bad settings) is worth saying; no board is not.
    const m = String(e.message || '');
    if (/settings\.json/.test(m) && !/^no board here/.test(m)) say(`agent-tickets: the board here cannot be read. ${m}`);
    return;
  }
  const live = nextLines(board).filter((l) => !/^(START|OWNER|BUSY|IDLE|OFFER-FULLTESTS|LESSONS-FULL)\b/.test(l));
  let owner = 0;
  try {
    owner = ownerItems(board).length;
  } catch {}
  if (!live.length && !owner) return;
  say([
    `agent-tickets board at ${board.dir}: work is in flight or waits for the owner. You are the foreman (skill agent-tickets).`,
    ...(live.length ? ['What to do next, from the board itself (agt next):', ...live] : []),
    ...(owner ? [`${owner} item(s) wait for the owner: run \`agt questions\` and put them to the owner.`] : []),
    'Run `agt status` for the full picture before starting anything new.',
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
    if (s.worker !== agent || s.agentAt.worker <= s.need) continue;
    if (s.actor === 'worker' && t.status !== 'review') return { t, stage: t.status === 'todo' ? 'dod' : 'work' };
    if (t.status === 'review' && t.fm.passed && s.accepted && debtOwed(board, t, s)) return { t, stage: 'debt' };
  }
  return null;
}

const ENDS = {
  dod: (id) => `\`agt propose ${id}\` (DOD-PROPOSED), \`agt ask ${id} "<question>"\` (QUESTION) or \`agt stop ${id} --prerequisite ...|--split ...\` (PREREQUISITE, SPLIT)`,
  work: (id) => `\`agt submit ${id}\` (SUBMITTED), \`agt ask ${id} "<question>" --gap <labelId>\` (GAP) or, for a DoD the owner amended, \`agt propose ${id}\` (DOD-PROPOSED)`,
  debt: (id) => `the commit of the TechDebt Shortcut labels naming ${id} on its branch (DEBT-LABELLED)`,
};

// `agt subagent-stop`: a worker must not end before it hands over. Told
// once (stop_hook_active), it may stop: its report says why, and the foreman
// reads agt next. A stopped ticket (TEST-15, LIFE-T26) waits for the owner,
// not its worker: owedBy finds nothing and its worker ends. agent-tickets runs tests in the foreground only, so no run
// of the worker's own can still be alive here (kerjaan2 let such a worker go).
export const subagentStop = () => quietly((inp) => {
  if (inp.stop_hook_active === true) return;
  if (!/^agent-tickets:worker$/.test(String(inp.agent_type || '')) || !inp.agent_id) return;
  const board = B.openBoard({ cwd: inp.cwd || process.cwd() });
  const owed = owedBy(board, String(inp.agent_id));
  if (!owed) return;
  const { t, stage } = owed;
  console.log(JSON.stringify({
    decision: 'block',
    reason: `Ticket ${t.id} is still yours and you have not ended your job: the board has not moved since you were sent. Finish it with one of your statuses: ${ENDS[stage](t.id)}, then report \`AGT ${t.id} worker: <status>\`. If you truly cannot go on for a reason outside your ticket, commit what you have and report \`STOPPED — <reason>\`; if agt refuses what you cannot fix, report \`NOT-DONE — <reason>\`; in one line, and end.`,
  }));
});
