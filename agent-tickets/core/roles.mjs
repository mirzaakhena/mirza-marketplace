// What each subagent may do (AGT-27..33, AGT-37, REV-12, REV-13).
// Assumption 7CTX0P: OPEN-4. The role reaches agt through the environment
// variable AGT_ROLE (worker, reviewer or analyst; AGT_AGENT carries the
// agent id), which the plugin's PreToolUse hook writes in front of every
// Bash command a subagent runs (`agt guard`). With no AGT_ROLE the caller
// is the foreman, speaking for the owner, and nothing is refused.
import fs from 'node:fs';
import path from 'node:path';
import * as B from './board.mjs';
import { stateOf } from './state.mjs';
import { shellEffects } from './shell.mjs';
import { run, die } from './util.mjs';

const READ = ['help', 'show', 'ls', 'status', 'history', 'questions', 'labels', 'label-id', 'next', 'milestone', 'lessons', 'context'];

export const MAY = {
  analyst: [...READ, 'new', 'set', 'write', 'move', 'split'],
  worker: [...READ, 'ask', 'stop', 'propose', 'write', 'test', 'submit', 'redproof'],
  reviewer: [...READ, 'dod-verdict', 'verdict', 'test'],
};

// Sections each role may write with `agt write` (AGT-32: the worker writes
// Done when, Out of scope and its ticket record; the analyst the rest of
// the contract, TKT-5).
export const WRITES = {
  analyst: ['Title', 'Background', 'How to reproduce', 'Request'],
  worker: ['Done when', 'Out of scope', 'Manual checks', 'Handoff'],
  reviewer: [],
};

// TechDebt Planned role-from-ancestors: the guard's prefix is the only carrier
// of AGT_ROLE. The guard denies a Bash line that unsets or reassigns it
// (unset, export, env -i/-u, NAME=...), but a script or program that runs
// agt with a cleaned environment still runs it as the foreman.
export const role = () => process.env.AGT_ROLE || null;

// Why the current role may not run this command, or null.
export function refusal(cmd, pos) {
  const r = role();
  if (!r) return null;
  if (!MAY[r]) return `unknown AGT_ROLE "${r}"`;
  if (!MAY[r].includes(cmd)) return `\`agt ${cmd}\` is not the ${r}'s to run`;
  if (cmd === 'milestone' && pos[0] && pos[0] !== 'ls' && pos[0] !== 'show' && r !== 'analyst') return `\`agt milestone ${pos[0]}\` is not the ${r}'s to run`;
  if (cmd === 'milestone' && pos[0] === 'pass') return 'a milestone gate is passed by the owner, through the foreman';
  if (cmd === 'milestone' && pos[0] === 'checked') return 'Manual checks are reviewed by the owner, recorded through the foreman';
  if (cmd === 'lessons' && pos[0] === 'add' && r === 'reviewer') return 'lessons come from workers (REC-5)';
  return null;
}

// A worker or reviewer acts only on the ticket it was sent for: the agent
// recorded for that role on the ticket (AGT-38, AGT-28).
export function ownTicket(board, t) {
  const r = role();
  const me = process.env.AGT_AGENT;
  if (!me || !['worker', 'reviewer'].includes(r)) return;
  const owner = stateOf(board, t)[r];
  if (owner && owner !== me) die(`ticket ${t.id} belongs to ${r} ${owner}, not to you (${me}). Nothing was changed.`, 6);
}

// ----- the PreToolUse guard -----

const inside = (dir, p) => {
  const rel = path.relative(dir, p);
  return rel === '' || (!!rel && !rel.startsWith('..') && !path.isAbsolute(rel));
};

const real = (p) => {
  let cur = path.resolve(p);
  const rest = [];
  for (;;) {
    try {
      return path.join(fs.realpathSync(cur), ...rest.reverse());
    } catch {
      const up = path.dirname(cur);
      if (up === cur) return path.resolve(p);
      rest.push(path.basename(cur));
      cur = up;
    }
  }
};

// AGT-30 for every subagent: no push, no branch switch, no history rewrite,
// no worktree surgery. A worker may still merge main into its own branch
// (LIFE-T20: it resolves the conflicts of a land).
export function gitRefusal(command) {
  for (const seg of String(command).split(/&&|\|\||[;|\n]/)) {
    const words = seg.trim().split(/\s+/).filter(Boolean);
    let i = words.findIndex((w) => w === 'git' || w.endsWith('/git'));
    if (i < 0) continue;
    i++;
    while (words[i] && /^-/.test(words[i])) i += ['-C', '-c', '--git-dir', '--work-tree'].includes(words[i]) ? 2 : 1;
    const sub = words[i];
    const args = words.slice(i + 1);
    const has = (...f) => args.some((a) => f.includes(a));
    if (sub === 'push') return 'git push';
    if (sub === 'switch') return 'switching branches';
    if (sub === 'checkout' && !args.includes('--')) return 'git checkout of a branch or commit (to restore files use `git checkout -- <file>` or `git restore`)';
    if (['rebase', 'filter-branch', 'filter-repo', 'replace', 'update-ref'].includes(sub)) return `git ${sub} (history rewrite)`;
    if (sub === 'reset' && (has('--hard', '--soft', '--keep', '--merge') || args.some((a) => /^(HEAD[~^]|ORIG_HEAD|[0-9a-f]{7,40}$|origin\/)/.test(a)))) return 'git reset to another commit (history rewrite)';
    if (sub === 'commit' && has('--amend')) return 'git commit --amend (history rewrite)';
    if (sub === 'branch' && has('-d', '-D', '-m', '-M', '-f', '--force', '--delete', '--move')) return 'deleting, moving or forcing a branch';
    if (sub === 'worktree' && has('add', 'remove', 'move', 'prune')) return 'changing worktrees (agt start and agt land do that)';
  }
  return null;
}

// Assumption RW58DB: a subagent is one of agent-tickets' own agents: agent_type
// "agent-tickets:worker" (the plugin's name space) or a bare "worker",
// "reviewer" or "analyst" (the same agent copied into a project). Agents of
// another plugin with the same name (e.g. "kerjaan2:worker") are left alone.
export const ROLE_OF_TYPE = /^(?:agent-tickets:)?(worker|reviewer|analyst)$/;

// The agent's ticket in work: the in_progress or review ticket whose
// recorded agent for this role is this agent.
function ticketOfAgent(board, r, agent) {
  for (const t of B.loadAll(board, ['in_progress', 'review'])) if (stateOf(board, t)[r] === agent) return t;
  return null;
}

// Where a path lies for a subagent: outside the project, in its own
// ticket's worktree, in another worktree, in the board, or in the main tree.
function placeOf(ctx, p) {
  const q = real(p);
  if (!inside(ctx.root, q)) return 'outside';
  const wt = ctx.ownWt();
  if (wt && inside(real(wt), q)) return 'own';
  if (inside(ctx.wtRoot, q)) return 'worktree';
  if (inside(ctx.boardDir, q)) return ctx.r === 'analyst' && (q === path.join(ctx.boardDir, 'lessons.md') || inside(path.join(ctx.boardDir, 'notes'), q)) ? 'notes' : 'board';
  return 'main';
}

// Assumption 3Z424S: AGT-27, AGT-28, AGT-30, AGT-33, REC-2. The guard reads
// a subagent's Bash line (core/shell.mjs) and denies: a change to AGT_ROLE
// or AGT_AGENT; a file written into the board (redirection, tee, sed -i,
// cp, mv, rm, touch, mkdir, ...), except the analyst's notes/ and
// lessons.md; a file written into another ticket's worktree; for a worker
// or reviewer, a file written into the main tree; and a git command that
// changes a tree (merge, commit, add, stash, checkout, ...) run in the main
// tree, the board or another worktree (for the analyst, anywhere in the
// project). Writes outside the project (scratch copies) are left alone.
// TechDebt Planned bash-guard: the line is read, not run: files written by
// programs (scripts, node -e, npm scripts, make, find -exec/-delete,
// xargs), paths built from variables or command substitution, and git
// aliases are not seen. agt's own refusals, submit's and verdict's checks
// of the branch, and land's checks of the main tree stand behind it.
function bashRefusal(ctx, command) {
  const bad = gitRefusal(command);
  if (bad) return `agent-tickets: ${bad} is not the ${ctx.r}'s to do (AGT-30). Land and the board do that; say what you need in your report.`;
  for (const e of shellEffects(command, ctx.cwd)) {
    if (e.kind === 'env') return `agent-tickets: AGT_ROLE and AGT_AGENT are set by the guard; a ${ctx.r} does not change or drop them (AGT-33).`;
    if (!ctx.root) continue;
    if (e.kind === 'write' && e.path) {
      const at = placeOf(ctx, e.path);
      if (at === 'board') return `agent-tickets: ${e.path} is in the board, which changes only through agt (AGT-28).`;
      if (at === 'worktree') return `agent-tickets: ${e.path} is in another ticket's worktree (AGT-27).`;
      if (at === 'main' && ctx.r !== 'analyst') return `agent-tickets: ${e.path} is in the main tree; a ${ctx.r} writes only ${ctx.ownWt() ? `inside its ticket's worktree ${ctx.ownWt()}` : 'in a scratch copy outside the project'} (AGT-27${ctx.r === 'reviewer' ? ', REV-12' : ''}).`;
    }
    if (e.kind === 'git' && e.dir) {
      const at = placeOf(ctx, e.dir);
      if (at === 'outside' || (at === 'own' && ctx.r !== 'analyst')) continue;
      return `agent-tickets: git ${e.sub} in ${e.dir} is not the ${ctx.r}'s to run: ${ctx.r === 'analyst' ? 'the analyst changes no code' : `a ${ctx.r} changes only its own ticket's worktree`}; main changes only through land (AGT-27, AGT-30, LIFE-5).`;
    }
  }
  return null;
}

// Input: the hook's JSON. Output: null (no decision: the normal permission
// flow), or { deny: reason }, or { allow: reason, updatedInput }.
export function guardDecision(inp, env = process.env) {
  const r = env.AGT_ROLE || String(inp.agent_type || '').match(ROLE_OF_TYPE)?.[1];
  if (!r || !inp.agent_id && !env.AGT_ROLE) return null; // the main session: the foreman
  const agent = String(env.AGT_AGENT || inp.agent_id || '').replace(/[^A-Za-z0-9_-]/g, '');
  const ti = inp.tool_input || {};
  const cwd = inp.cwd || process.cwd();
  if (inp.tool_name === 'Bash') {
    if (typeof ti.command !== 'string') return null;
    const rr = run('git', ['rev-parse', '--path-format=absolute', '--git-common-dir'], { cwd });
    const root = rr.code === 0 ? real(path.dirname(rr.out)) : null;
    const boardDir = root && path.join(root, B.BOARD_DIR);
    let own;
    const ctx = {
      r, cwd, root, boardDir, wtRoot: boardDir && path.join(boardDir, 'worktrees'),
      ownWt: () => {
        if (own === undefined) {
          own = null;
          try {
            const t = r === 'analyst' ? null : ticketOfAgent(B.openBoard({ cwd: root }), r, agent);
            own = t ? path.join(boardDir, 'worktrees', t.id) : null;
          } catch {}
        }
        return own;
      },
    };
    const why = bashRefusal(ctx, ti.command);
    if (why) return { deny: why };
    // Assumption 65VFRV: a Bash call the guard has checked and allowed for
    // the subagent's role is answered "allow" together with its rewritten
    // command, because Claude Code applies a hook's updatedInput reliably
    // only with a decision (without one, auto mode may refuse the changed
    // call). This approves those subagent calls without a permission
    // prompt; the user's own deny and ask rules are still applied.
    return { allow: `agent-tickets guard: allowed for the ${r}`, updatedInput: { ...ti, command: `export AGT_ROLE=${r} AGT_AGENT=${agent}; ${ti.command}` } };
  }
  const file = ti.file_path || ti.notebook_path;
  if (!['Edit', 'Write', 'MultiEdit', 'NotebookEdit'].includes(inp.tool_name) || !file) return null;
  const rr = run('git', ['rev-parse', '--path-format=absolute', '--git-common-dir'], { cwd });
  if (rr.code !== 0) return null;
  const root = real(path.dirname(rr.out));
  const p = real(path.resolve(cwd, file));
  if (!inside(root, p)) return null; // a scratch copy outside the project
  const boardDir = path.join(root, B.BOARD_DIR);
  const wtRoot = path.join(boardDir, 'worktrees');
  if (inside(boardDir, p) && !inside(wtRoot, p)) {
    // REC-8: the analyst tidies lessons.md; AGT-16: it keeps its notes in
    // the board's notes/ folder (:031MDD).
    if (r === 'analyst' && (p === path.join(boardDir, 'lessons.md') || inside(path.join(boardDir, 'notes'), p))) return null;
    return { deny: `agent-tickets: the board changes only through agt (AGT-28). Use agt write / agt ask / agt propose and the like.` };
  }
  // Assumption 9YP51N: OPEN-11. In the DoD stage the worker reads the code in
  // the main tree and has no worktree; it may edit files only in the worktree
  // of a ticket in work recorded to it (LIFE-2: the DoD stage changes no code).
  if (r === 'analyst') return inside(wtRoot, p) ? { deny: 'agent-tickets: the analyst does not touch a ticket worktree.' } : null;
  let own = null;
  try {
    own = ticketOfAgent(B.openBoard({ cwd: root }), r, agent);
  } catch {}
  const wt = own && path.join(wtRoot, own.id);
  if (wt && inside(real(wt), p)) return null;
  // AGT-27 (worker) and REV-12 (reviewer: experiments go in a copy, labels
  // in its ticket's worktree only).
  return { deny: `agent-tickets: ${r}s change files only ${wt ? `inside their ticket's worktree ${wt}` : 'inside the worktree of a ticket recorded to them (none is: the foreman records it with agt agent)'}${r === 'reviewer' ? ', and only label comments there; experiments go in a copy outside the project' : ''} (AGT-27).` };
}
