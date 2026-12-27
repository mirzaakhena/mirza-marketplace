// Agents: agent (REC-3, AGT-41), context (AGT-45..48), guard (AGT-27..33),
// pause and resume (AGT-53..57).
import fs from 'node:fs';
import * as B from './board.mjs';
import { stateOf, pausedBoard, pauseTicket, atWork, sameGroup } from './state.mjs';
import { measure, measureForeman, growthText, findTranscript, recordUsage, readUsage, tok } from './context.mjs';
import { guardDecision, ROLE_OF_TYPE } from './roles.mjs';
import { die, parseArgs } from './util.mjs';

// Assumption 133F4Y: OPEN-3. The foreman records every agent it dispatches or
// resumes with `agt agent`; a hook may call the same command. That record
// is how the tool tells a ticket whose agent is at work from one waiting
// for an agent (agt next), and it is the source for worker reuse (REC-4).
export function agent(argv) {
  const { pos, opt } = parseArgs(argv, { values: ['session'], bools: ['retire', 'hook', 'ended'] });
  if (opt.hook) return fromHook();
  const [ref, role, id] = pos;
  if (!['worker', 'reviewer', 'analyst'].includes(role) || !/^[A-Za-z0-9_-]+$/.test(id || '')) die('usage: agt agent <ticket> worker|reviewer <agentId> [--session <id>] [--retire]   |   agt agent - analyst <agentId>');
  const board = B.openBoard();
  const session = opt.session || process.env.CLAUDE_SESSION_ID || process.env.CLAUDE_CODE_SESSION_ID;
  if (role === 'analyst') {
    B.boardLog(board, 'agent', { role, agent: id, session });
    return console.log(`RECORDED analyst ${id}`);
  }
  B.withLock(board, 'board', () => {
    const t = B.get(board, ref);
    if (['done', 'cancel', 'backlog'].includes(t.status)) die(`${t.id} is in ${t.status}; agents work tickets in todo, in_progress and review`);
    const s = stateOf(board, t);
    if (role === 'reviewer' && s.fast) die(`${t.id} is a fast ticket: nobody reviews it. Nothing was recorded.`);
    if (opt.ended) {
      // AGT-58
      if (s[role] !== id || !s.sent(role)) die(`${role} ${id} is not at work on ${t.id}`);
      B.log(board, t.id, 'ended', { role, agent: id });
      return console.log(`ENDED ${role} ${id} on ${t.id}: no longer at work (agt next)`);
    }
    // AGT-38, AGT-39: one reviewer per ticket, replaced only past the context limit.
    if (role === 'reviewer' && s.reviewer && s.reviewer !== id && !opt.retire) die(`${t.id} already has reviewer ${s.reviewer}; a reviewer is replaced only when it retires over the context limit: add --retire (AGT-39)`);
    B.log(board, t.id, 'agent', { role, agent: id, session, retired: opt.retire && s[role] && s[role] !== id ? s[role] : undefined });
    console.log(`RECORDED ${role} ${id} on ${t.id}`);
  });
}

// `agt agent --hook`: the same record, from a PostToolUse hook on the Agent
// and SendMessage tools (JSON on stdin). The role comes from subagent_type
// (agent-tickets:worker, :reviewer, :analyst), the agent id from the tool's
// answer, the ticket from "Ticket <id>" in the prompt or the only ticket id in it; a
// SendMessage resumes the agent already recorded under that id. Prints
// RECORDED, or nothing when the call was not about a ticket; never fails.
function fromHook() {
  let inp = {};
  try {
    inp = JSON.parse(fs.readFileSync(0, 'utf8') || '{}');
  } catch {
    return;
  }
  try {
    const board = B.openBoard({ cwd: inp.cwd || process.cwd() });
    const ti = inp.tool_input || {};
    const resp = inp.tool_response;
    const text = String(ti.prompt || ti.message || ti.content || '');
    const ids = [...new Set(text.match(/(?<!MS-)\b\d{12}\b/g) || [])];
    let ticket = text.match(/\bTicket (\d{12})\b/i)?.[1] || (ids.length === 1 ? ids[0] : null);
    let role;
    let id;
    // AGT-56: while the board is paused nobody is sent; a message then is
    // the foreman's notice to finish and end, not a resume.
    if (pausedBoard(board)) return;
    if (inp.tool_name === 'SendMessage') {
      id = String(ti.to || ti.recipient || '');
      const found = B.loadAll(board, ['todo', 'in_progress', 'review']).map((t) => ({ t, s: stateOf(board, t) }))
        .find(({ t, s }) => (!ticket || t.id === ticket) && (s.worker === id || s.reviewer === id));
      // MODE-15: a worker sent on to the next ticket of its group.
      const next = !found && ticket ? B.get(board, ticket) : null;
      if (!found && !(next?.status === 'in_progress' && stateOf(board, next).fast && !stateOf(board, next).worker && B.loadAll(board).some((o) => sameGroup(next, o) && stateOf(board, o).worker === id))) return;
      ticket = found ? found.t.id : next.id;
      role = !found || found.s.worker === id ? 'worker' : 'reviewer';
    } else {
      role = String(ti.subagent_type || '').match(ROLE_OF_TYPE)?.[1];
      id = (resp && typeof resp === 'object' ? resp.agentId || resp.agent_id : null) || String(resp ?? '').match(/\bagentId: ([A-Za-z0-9_-]{6,})/)?.[1];
    }
    if (!role || !id || !/^[A-Za-z0-9_-]+$/.test(id)) return;
    if (role === 'analyst') return agent(['-', 'analyst', id, ...(inp.session_id ? ['--session', inp.session_id] : [])]);
    if (!ticket) return;
    agent([ticket, role, id, ...(inp.session_id ? ['--session', inp.session_id] : [])]);
  } catch {
    process.exitCode = 0;
  }
}

export function context(argv) {
  const { pos, opt } = parseArgs(argv, { values: ['transcript', 'role'], bools: ['backfill', 'same-ticket'] });
  if (opt.backfill) return backfill();
  const id = pos[0] || die('usage: agt context <agentId> [--role worker|reviewer|analyst] [--transcript <file>] [--same-ticket]   |   agt context foreman');
  const board = B.openBoard();
  // §125: the foreman's own context, from its session transcript.
  if (id === 'foreman') {
    const f = measureForeman(board, {});
    if (!f) die('no transcript found for this session (CLAUDE_CODE_SESSION_ID is not set, or its file is not under ~/.claude/projects, or it holds no measured turn yet, as just after /compact)', 2);
    console.log(`CONTEXT foreman ${tok(f.tokens)} tokens (${f.tokens}/${board.settings.context_window}), soft ${tok(f.soft)}, hard ${tok(f.hard)}, model ${f.model || '?'} ${f.level === 'ok' ? 'OK' : f.level === 'soft' ? 'HANDOFF-SOON' : 'HANDOFF-NOW'}${f.mismatch ? ` MODEL-MISMATCH (models.foreman ${f.wanted})` : ''}${growthText(f) ? `\nGROWTH ${growthText(f)}` : ''}\nTRANSCRIPT ${f.file}`);
    if (f.level !== 'ok') process.exitCode = 3;
    return;
  }
  if (opt.role && !['worker', 'reviewer', 'analyst'].includes(opt.role)) die('--role is worker, reviewer or analyst');
  const file = opt.transcript || findTranscript(id);
  if (!file || !fs.existsSync(file)) die(`no transcript found for agent ${id} (looked under ${process.env.AGT_CLAUDE_DIR || '~/.claude'}/projects)`, 2);
  const m = measure(board, id, file, opt.role || null, Date.now(), false, !!opt['same-ticket']) || die(`the transcript ${file} has no token use yet`, 2);
  const flag = m.retire ? 'RETIRE' : m.cold ? 'COLD' : 'OK';
  console.log(`CONTEXT ${id} ${m.role} ${tok(m.tokens)} tokens (${m.tokens}/${m.window}, ${m.pct}%), max ${tok(m.max)}, idle ${m.idle}m, model ${m.model || '?'} ${flag}${m.mismatch ? ` MODEL-MISMATCH (${m.wanted} was meant)` : ''}${m.retire ? `\nWHY ${m.why}` : ''}\nTRANSCRIPT ${file}`);
  if (m.retire) process.exitCode = 3;
}

// 7QX4MB: the last context size of every agent the board's logs name, for
// those whose transcript is still there. Safe to run again.
function backfill() {
  const board = B.openBoard();
  const ids = new Map(); // agent -> role
  for (const log of [B.readBoardLog(board), ...B.listTickets(board).map((t) => B.readLog(board, t.id))]) {
    for (const e of log) if (e.event === 'agent' && e.agent) ids.set(e.agent, e.role);
  }
  const known = readUsage(board);
  let wrote = 0;
  for (const [id, role] of ids) if (recordUsage(board, id, findTranscript(id), known, role)) wrote++;
  console.log(`BACKFILLED ${wrote} of ${ids.size} agent(s) into .agent-tickets/context.jsonl; ${[...ids.keys()].filter((id) => !known.has(id)).length} without a reading`);
}

// The PreToolUse hook entry: reads the hook's JSON on stdin, answers on
// stdout. Never fails the session: anything unexpected gives no answer, and
// Claude Code's own permission flow decides.
export function guard() {
  let inp = {};
  try {
    inp = JSON.parse(fs.readFileSync(0, 'utf8') || '{}');
  } catch {
    return;
  }
  let d = null;
  try {
    d = guardDecision(inp);
  } catch {
    return;
  }
  if (!d) return;
  // An agt call gets its rewritten command and no decision (:65VFRV).
  const out = d.deny
    ? { hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'deny', permissionDecisionReason: d.deny } }
    : { hookSpecificOutput: { hookEventName: 'PreToolUse', updatedInput: d.updatedInput } };
  console.log(JSON.stringify(out));
}

// ----- pause, resume (AGT-53..57) -----
// The owner pauses the whole board: nobody is dispatched or resumed, the
// agents at work finish the step they are on and end. Each ticket's pause
// is recorded when it stops: a ticket whose agent is not at work at once,
// one whose agent is at work when that agent ends (agt subagent-stop).
// --ended: tickets whose agent ended already, without the hook seeing it
// (it ended before the pause was recorded): paused now, by the foreman.
export function pause(argv) {
  const { opt } = parseArgs(argv, { values: ['words', 'ended'] });
  const words = String(opt.words || '').replace(/\s+/g, ' ').trim();
  const ended = String(opt.ended || '').split(',').map((x) => x.trim()).filter(Boolean);
  if (!words && !ended.length) die('usage: agt pause --words "<owner\'s words>" [--ended <id>,...]   |   agt pause --ended <id>,...');
  const board = B.openBoard();
  B.withLock(board, 'board', () => {
    const was = pausedBoard(board);
    if (was && words) die(`the board is already paused since ${was.t} ("${was.words}"); agt resume when the owner says so`);
    if (!was && !words) die('the board is not paused: agt pause --words "<owner\'s words>" first');
    // every --ended ticket is checked before anything is written
    const gone = new Map();
    for (const x of ended) {
      const t = B.get(board, x);
      const w = atWork(board, t, stateOf(board, t));
      if (!w) die(`${t.id} has no agent at work; it is paused already or has nothing to pause`);
      gone.set(t.id, w);
    }
    if (!was) B.boardLog(board, 'pause', { words });
    for (const [id, w] of gone) B.log(board, id, 'paused', { ...w, ended: true });
    if (was) return console.log(`PAUSED ${[...gone.keys()].join(' ')}: their agents ended`);
    const busy = [];
    const now = [...gone.keys()];
    for (const t of B.loadAll(board, ['todo', 'in_progress', 'review'])) {
      if (gone.has(t.id)) continue;
      const s = stateOf(board, t);
      const w = atWork(board, t, s);
      if (w) busy.push(`${t.id} ${w.role} ${w.agent}`);
      else if (pauseTicket(board, t, s)) now.push(t.id);
    }
    console.log([
      `PAUSED the board ("${words}"): agt next dispatches and resumes nobody until agt resume.`,
      now.length ? `PAUSED-NOW ${now.join(' ')}` : null,
      ...busy.map((x) => `FINISH ${x}: tell it the owner paused the board; it finishes the step it is on cleanly and ends (its ticket is paused when it ends; one that has ended already: agt pause --ended <id>)`),
    ].filter(Boolean).join('\n'));
  });
}

export function resume(argv) {
  const { opt } = parseArgs(argv, { values: ['words'] });
  const words = String(opt.words || '').replace(/\s+/g, ' ').trim() || die('usage: agt resume --words "<owner\'s words>"');
  const board = B.openBoard();
  B.withLock(board, 'board', () => {
    const was = pausedBoard(board) || die('the board is not paused');
    B.boardLog(board, 'resume', { words });
    console.log(`RESUMED the board, paused since ${was.t}: every ticket's pause ends now; run agt next, which sends the agents of the paused tickets again`);
  });
}
