// Agents: agent (REC-3, AGT-41), context (AGT-45..48), guard (AGT-27..33).
import fs from 'node:fs';
import * as B from './board.mjs';
import { stateOf } from './state.mjs';
import { measure, findTranscript } from './context.mjs';
import { guardDecision } from './roles.mjs';
import { die, parseArgs } from './util.mjs';

// Assumption 133F4Y: OPEN-3. The foreman records every agent it dispatches or
// resumes with `agt agent`; a hook may call the same command. That record
// is how the tool tells a ticket whose agent is at work from one waiting
// for an agent (agt next), and it is the source for worker reuse (REC-4).
export function agent(argv) {
  const { pos, opt } = parseArgs(argv, { values: ['session'], bools: ['retire'] });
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
    if (t.status === 'done' || t.status === 'backlog') die(`${t.id} is in ${t.status}; agents work tickets in todo, in_progress and review`);
    const s = stateOf(board, t);
    // AGT-38, AGT-39: one reviewer per ticket, replaced only past the context limit.
    if (role === 'reviewer' && s.reviewer && s.reviewer !== id && !opt.retire) die(`${t.id} already has reviewer ${s.reviewer}; a reviewer is replaced only when it retires over the context limit: add --retire (AGT-39)`);
    B.log(board, t.id, 'agent', { role, agent: id, session, retired: opt.retire && s[role] && s[role] !== id ? s[role] : undefined });
    console.log(`RECORDED ${role} ${id} on ${t.id}`);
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
// stdout. Never fails the session: anything unexpected allows quietly.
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
  const out = d.deny
    ? { hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'deny', permissionDecisionReason: d.deny } }
    : { hookSpecificOutput: { hookEventName: 'PreToolUse', updatedInput: d.updatedInput } };
  console.log(JSON.stringify(out));
}
