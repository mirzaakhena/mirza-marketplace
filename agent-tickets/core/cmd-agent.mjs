// Agents: agent (REC-3, AGT-41), context (AGT-45..48), guard (AGT-27..33).
import fs from 'node:fs';
import * as B from './board.mjs';
import { stateOf } from './state.mjs';
import { measure, findTranscript } from './context.mjs';
import { guardDecision, ROLE_OF_TYPE } from './roles.mjs';
import { recordStop } from './cmd-dod.mjs';
import { die, parseArgs } from './util.mjs';

// Assumption 133F4Y: OPEN-3. The foreman records every agent it dispatches or
// resumes with `agt agent`; a hook may call the same command. That record
// is how the tool tells a ticket whose agent is at work from one waiting
// for an agent (agt next), and it is the source for worker reuse (REC-4).
export function agent(argv) {
  const { pos, opt } = parseArgs(argv, { values: ['session'], bools: ['retire', 'hook'] });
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
    const ids = [...new Set(text.match(/\b\d{12}(?:-\d+)?\b/g) || [])];
    let ticket = text.match(/\bTicket (\d{12}(?:-\d+)?)\b/i)?.[1] || (ids.length === 1 ? ids[0] : null);
    let role;
    let id;
    if (inp.tool_name === 'SendMessage') {
      id = String(ti.to || ti.recipient || '');
      const found = B.loadAll(board, ['todo', 'in_progress', 'review']).map((t) => ({ t, s: stateOf(board, t) }))
        .find(({ t, s }) => (!ticket || t.id === ticket) && (s.worker === id || s.reviewer === id));
      if (!found) return;
      ticket = found.t.id;
      role = found.s.worker === id ? 'worker' : 'reviewer';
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

// LIFE-T26: `agt release <id> worker --stopped "<reason>"`. A worker that
// cannot go on in the middle of the work stage: the ticket waits for the
// owner and uses no room. Release without --stopped is not adopted (§111):
// a new agent is recorded with agt agent.
export function release(argv) {
  const { pos, opt } = parseArgs(argv, { values: ['stopped'] });
  const why = String(opt.stopped || '').replace(/\s+/g, ' ').trim();
  if (pos[1] !== 'worker' || !why) die('usage: agt release <id> worker --stopped "<the worker\'s reason>"');
  const board = B.openBoard();
  B.withLock(board, 'board', () => {
    const t = B.get(board, pos[0]);
    if (t.status !== 'in_progress') die(`${t.id} is in ${t.status}; only a ticket in in_progress is released (LIFE-T26)`);
    const s = stateOf(board, t);
    if (s.owner === 'stopped') die(`${t.id} is already stopped (${s.stopped.why}); it waits for the owner`);
    if (s.ownerWait) die(`${t.id} already waits for the owner (${s.ownerWait}); put that to the owner first (agt questions)`);
    B.log(board, t.id, 'released', { role: 'worker', agent: s.worker || undefined, stopped: why });
    recordStop(board, t.id, `Worker ${s.worker || ''} stopped: ${why}`.replace('  ', ' '));
    console.log(`STOPPED ${t.id}: its worker stopped (${why}). The ticket waits for the owner and uses no room meanwhile (agt questions).`);
  });
}

export function context(argv) {
  const { pos, opt } = parseArgs(argv, { values: ['transcript'] });
  const id = pos[0] || die('usage: agt context <agentId> [--transcript <file>]');
  const board = B.openBoard();
  const file = opt.transcript || findTranscript(id);
  if (!file || !fs.existsSync(file)) die(`no transcript found for agent ${id} (looked under ${process.env.AGT_CLAUDE_DIR || '~/.claude'}/projects)`, 2);
  const m = measure(board, id, file) || die(`the transcript ${file} has no token use yet`, 2);
  console.log(`CONTEXT ${id} ${m.pct}% (${m.tokens}/${m.window} tokens, limit ${m.limit}%) ${m.retire ? 'RETIRE' : 'OK'}\nTRANSCRIPT ${file}`);
  if (m.retire) process.exitCode = 3;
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
