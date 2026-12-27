// What each subagent may do (AGT-27..33, AGT-37, REV-12, REV-13).
// Assumption 7CTX0P: OPEN-4. The role reaches agt through the environment
// variable AGT_ROLE (worker, reviewer or analyst; AGT_AGENT carries the
// agent id), which the plugin's PreToolUse hook writes in front of every
// Bash call a subagent makes (`agt guard`). With no AGT_ROLE the caller
// is the foreman, speaking for the owner, and nothing is refused.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import * as B from './board.mjs';
import { stateOf } from './state.mjs';
import { shellEffects } from './shell.mjs';
import { hangReason, hangMessage } from './hang.mjs';
import { run, die } from './util.mjs';

const READ = ['help', 'brief', 'show', 'ls', 'status', 'history', 'questions', 'question', 'labels', 'label-id', 'next', 'milestone', 'lessons', 'context', 'workers'];

export const MAY = {
  analyst: [...READ, 'new', 'set', 'write', 'move', 'split'],
  worker: [...READ, 'stop', 'propose', 'write', 'test', 'submit', 'redproof'],
  reviewer: [...READ, 'dod-verdict', 'verdict', 'test'],
};

// Sections each role may write with `agt write` (AGT-32: the worker writes
// Done when, Out of scope and its ticket record; the analyst the rest of
// the contract, TKT-5).
export const WRITES = {
  analyst: ['Title', 'Background', 'How to reproduce', 'Request'],
  worker: ['Done when', 'Out of scope', 'Manual checks', 'Handoff', 'Pause note'],
  reviewer: [],
};

export const role = () => process.env.AGT_ROLE || null;

// Assumption SRZV7G: AGT-33. A process an agent started is that agent's,
// whatever its environment says now: the tests agt submit runs (which drop
// AGT_ROLE) or a script that empties the environment. The guard's prefix
// names the board too (AGT_BOARD, a hash of its root), and the prefix stays
// in the command line of the agent's shell, which no process below it can
// change. So before anything runs, agt walks up its ancestor processes
// (ps) and takes the role of the outermost one whose prefix names this
// board; a test suite's throwaway boards have other names and stay free.
// TechDebt Planned role-from-ancestors: with no ps (Windows) nothing is
// found but the environment; and a Bash call made outside the board's repo
// carries no prefix (the guard gives no answer there), so agt started
// inside it runs as the foreman.
export const boardMark = (root) => createHash('sha1').update(real(root)).digest('hex').slice(0, 12);

const PREFIX = /export AGT_ROLE=(worker|reviewer|analyst) AGT_AGENT=([A-Za-z0-9_-]*) AGT_BOARD=([0-9a-f]{12})/;

export function ancestorRole(mark) {
  if (process.platform === 'win32') return null;
  const r = spawnSync('ps', ['-A', '-ww', '-o', 'pid=,ppid=,args='], { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 });
  if (r.status !== 0 || !r.stdout) return null;
  const procs = new Map();
  for (const line of r.stdout.split('\n')) {
    const m = line.match(/^\s*(\d+)\s+(\d+)\s(.*)$/);
    if (m) procs.set(Number(m[1]), { ppid: Number(m[2]), args: m[3] });
  }
  let found = null;
  const seen = new Set();
  for (let pid = process.ppid; pid > 1 && procs.has(pid) && !seen.has(pid); pid = procs.get(pid).ppid) {
    seen.add(pid);
    const m = procs.get(pid).args.match(PREFIX);
    if (m && m[3] === mark) found = { role: m[1], agent: m[2] };
  }
  return found;
}

// Puts the role of an ancestor agent back into the environment (SRZV7G).
export function adoptAncestorRole(cwd = process.cwd()) {
  const r = run('git', ['rev-parse', '--path-format=absolute', '--git-common-dir'], { cwd });
  if (r.code !== 0) return;
  const root = path.dirname(r.out);
  if (!fs.existsSync(path.join(root, B.BOARD_DIR, 'settings.json'))) return;
  const a = ancestorRole(boardMark(root));
  if (!a) return;
  process.env.AGT_ROLE = a.role;
  if (a.agent) process.env.AGT_AGENT = a.agent;
}

// Why the current role may not run this command, or null.
export function refusal(cmd, pos) {
  const r = role();
  if (!r) return null;
  if (!MAY[r]) return `unknown AGT_ROLE "${r}"`;
  if (!MAY[r].includes(cmd)) return `\`agt ${cmd}\` is not the ${r}'s to run`;
  if (cmd === 'milestone' && pos[0] && pos[0] !== 'ls' && pos[0] !== 'show' && r !== 'analyst') return `\`agt milestone ${pos[0]}\` is not the ${r}'s to run`;
  if (cmd === 'milestone' && pos[0] === 'pass') return 'a milestone gate is passed by the owner, through the foreman';
  if (cmd === 'milestone' && pos[0] === 'checked') return 'Manual checks are reviewed by the owner, recorded through the foreman';
  // A worker's agt question new takes only --ticket <its ticket> (cmd-dod.mjs).
  if (cmd === 'question' && pos[0] && !['ls', 'show'].includes(pos[0]) && !(r === 'worker' && pos[0] === 'new')) return `\`agt question ${pos[0]}\` is the foreman's: ${r === 'analyst' ? 'an analyst names the question in its report, and the foreman records it' : `a ${r} names the question in its report`}`;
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

// Assumption RW58DB: the guard and the dispatch record act only for
// agent-tickets' own agents, agent_type exactly "agent-tickets:worker",
// "agent-tickets:reviewer" or "agent-tickets:analyst", and the guard only
// inside a git repo whose root holds a board (.agent-tickets/settings.json).
// Any other agent (a bare "worker" of the user's, another plugin's
// "kerjaan2:worker") and any other repo get no answer from it at all.
export const ROLE_OF_TYPE = /^agent-tickets:(worker|reviewer|analyst)$/;

// The agent's ticket in work: the in_progress or review ticket whose
// recorded agent for this role is this agent.
function ticketOfAgent(board, r, agent) {
  const own = B.loadAll(board, ['in_progress', 'review']).map((t) => ({ t, s: stateOf(board, t) })).filter(({ s }) => s[r] === agent);
  // MODE-15: of two tickets of one fast worker, the one it is at work on.
  return (own.find(({ s }) => s.fast && s.working) || own[0])?.t || null;
}

// The work tree a git directory belongs to: <common>/worktrees/<name> is
// the linked worktree of that name, the common git directory itself the
// main tree; any other folder stands for itself.
function treeOfGitDir(ctx, g) {
  const q = real(g);
  const linked = path.join(ctx.gitCommon, 'worktrees');
  if (inside(linked, q) && q !== linked) return path.join(ctx.wtRoot, path.relative(linked, q).split(path.sep)[0]);
  if (inside(ctx.gitCommon, q)) return ctx.root;
  return q;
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
// lessons.md; a file written into another ticket's worktree; a file
// written into the main tree (for the analyst, who never touches code,
// anywhere in the project but notes/ and lessons.md); and a git command
// that changes a tree (merge, commit, add, stash, checkout, ...) whose work
// tree or repository (the folder it runs in, -C, --work-tree, --git-dir,
// GIT_WORK_TREE, GIT_DIR) is the main tree, the board or another worktree
// (for the analyst, anywhere in the project). Writes outside the project
// (scratch copies) are left alone.
// TechDebt Planned bash-guard: the line is read, not run: files written by
// programs (scripts, node -e, python -c, npm scripts, make, find
// -exec/-delete, xargs), paths built from variables or command
// substitution (a git -C "$d" or --work-tree "$d" included), and git
// aliases are not seen. The guard approves nothing (:65VFRV): what it
// misses goes through the user's own permission flow;
// agt's own refusals, submit's and verdict's checks of the branch, and
// land's checks of the main tree stand behind it.
function bashRefusal(ctx, command) {
  const bad = gitRefusal(command);
  if (bad) return `agent-tickets: ${bad} is not the ${ctx.r}'s to do (AGT-30). Land and the board do that; say what you need in your report.`;
  for (const e of shellEffects(command, ctx.cwd)) {
    if (e.kind === 'env') return `agent-tickets: AGT_ROLE and AGT_AGENT are set by the guard; a ${ctx.r} does not change or drop them (AGT-33).`;
    if (e.kind === 'write' && e.path) {
      const at = placeOf(ctx, e.path);
      if (at === 'board') return `agent-tickets: ${e.path} is in the board, which changes only through agt (AGT-28).`;
      if (at === 'worktree') return `agent-tickets: ${e.path} is in another ticket's worktree (AGT-27).`;
      if (at === 'main' && ctx.r === 'analyst') return `agent-tickets: ${e.path} is in the project; the analyst changes no code and writes only .agent-tickets/notes/ and .agent-tickets/lessons.md (AGT-28).`;
      if (at === 'main') return `agent-tickets: ${e.path} is in the main tree; a ${ctx.r} writes only ${ctx.ownWt() ? `inside its ticket's worktree ${ctx.ownWt()}` : 'in a scratch copy outside the project'} (AGT-27${ctx.r === 'reviewer' ? ', REV-12' : ''}).`;
    }
    if (e.kind === 'git') {
      const targets = [e.dir, e.gitDir && treeOfGitDir(ctx, e.gitDir)].filter(Boolean);
      for (const target of targets) {
        const at = placeOf(ctx, target);
        if (at === 'outside' || (at === 'own' && ctx.r !== 'analyst')) continue;
        return `agent-tickets: git ${e.sub} on ${target} is not the ${ctx.r}'s to run: ${ctx.r === 'analyst' ? 'the analyst changes no code' : `a ${ctx.r} changes only its own ticket's worktree`}; main changes only through land (AGT-27, AGT-30, LIFE-5).`;
      }
    }
  }
  return null;
}

// Input: the hook's JSON. Output: null (no answer at all: Claude Code's
// normal permission flow, as without the plugin), { deny: reason }, or
// { updatedInput } for a Bash call (the role prefix).
export function guardDecision(inp) {
  const r = String(inp.agent_type || '').match(ROLE_OF_TYPE)?.[1];
  if (!r || !inp.agent_id) return null; // the main session (the foreman), or not our agent
  const agent = String(inp.agent_id).replace(/[^A-Za-z0-9_-]/g, '');
  const ti = inp.tool_input || {};
  // A command that can never end in an agent's shell is refused in any repo,
  // board or not, as kerjaan2 did: it costs the owner hours, a wrong refusal
  // one rewritten command.
  if (inp.tool_name === 'Bash' && typeof ti.command === 'string') {
    const hang = hangReason(ti.command);
    if (hang) return { deny: hangMessage(hang) };
  }
  // In auto mode Claude Code may refuse a rewritten call ("a hook changed
  // this call's input") and tell the agent to send the rewritten line itself.
  // A line that already starts with exactly the prefix the guard would write
  // (same role, agent and board) is checked without it and left unchanged;
  // any other change to AGT_ROLE or AGT_AGENT is still refused.
  const prefixed = (pre, check) => {
    const done = ti.command.startsWith(pre);
    const why = check(done ? ti.command.slice(pre.length) : ti.command);
    if (why) return { deny: why };
    return done ? null : { updatedInput: { ...ti, command: pre + ti.command } };
  };
  const cwd = inp.cwd || process.cwd();
  const rr = run('git', ['rev-parse', '--path-format=absolute', '--git-common-dir'], { cwd });
  const root = rr.code === 0 ? real(path.dirname(rr.out)) : null;
  const boardDir = root && path.join(root, B.BOARD_DIR);
  // Assumption 2QJ8VW: §115, as kerjaan2 did: the session may sit in a folder
  // without a board (another repo, or none) while its agents cd into the
  // board's repo. Their Bash calls still carry the role (without AGT_BOARD,
  // which names a board), so agt refuses what is not theirs and logs who
  // acted; AGT-30's git refusals hold too. The checks that need a board
  // (writes into it, the main tree, other worktrees) run only where the
  // session's folder has one.
  if (!boardDir || !fs.existsSync(path.join(boardDir, 'settings.json'))) {
    if (inp.tool_name !== 'Bash' || typeof ti.command !== 'string' || !ti.command.trim()) return null;
    return prefixed(`export AGT_ROLE=${r} AGT_AGENT=${agent}; `, (command) => {
      const bad = gitRefusal(command);
      return bad && `agent-tickets: ${bad} is not the ${r}'s to do (AGT-30). Land and the board do that; say what you need in your report.`;
    });
  }
  const wtRoot = path.join(boardDir, 'worktrees');
  if (inp.tool_name === 'Bash') {
    if (typeof ti.command !== 'string' || !ti.command.trim()) return null;
    let own;
    const ctx = {
      r, cwd, root, boardDir, wtRoot, gitCommon: real(rr.out),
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
    // Assumption 65VFRV: OPEN-4. As kerjaan2's guard did, every Bash call
    // of the agent that is not denied gets the prefix (export
    // AGT_ROLE=<role> AGT_AGENT=<id> AGT_BOARD=<board>;) as updatedInput,
    // with no permission decision, so the user's permission flow (prompts,
    // their allow, ask and deny rules) applies to it as to any call, and agt
    // started anywhere inside it (a script, npm, bash -c, after a cd) knows
    // its caller.
    return prefixed(`export AGT_ROLE=${r} AGT_AGENT=${agent} AGT_BOARD=${boardMark(root)}; `, (command) => bashRefusal(ctx, command));
  }
  const file = ti.file_path || ti.notebook_path;
  if (!['Edit', 'Write', 'MultiEdit', 'NotebookEdit'].includes(inp.tool_name) || !file) return null;
  const p = real(path.resolve(cwd, file));
  if (!inside(root, p)) return null; // a scratch copy outside the project
  // REC-8: the analyst tidies lessons.md; AGT-16: it keeps its notes in
  // the board's notes/ folder (:031MDD).
  if (r === 'analyst' && (p === path.join(boardDir, 'lessons.md') || inside(path.join(boardDir, 'notes'), p))) return null;
  if (inside(boardDir, p) && !inside(wtRoot, p)) {
    let fast = false;
    try {
      fast = B.openBoard({ cwd: root }).settings.mode === 'fast';
    } catch {}
    return { deny: `agent-tickets: the board changes only through agt (AGT-28). Use ${fast ? 'agt write' : 'agt write / agt question new / agt propose and the like'}.` };
  }
  if (r === 'analyst') return { deny: 'agent-tickets: the analyst changes no code; it writes only .agent-tickets/notes/ and .agent-tickets/lessons.md (AGT-28).' };
  // Assumption 9YP51N: OPEN-11. In the DoD stage the worker reads the code in
  // the main tree and has no worktree; it may edit files only in the worktree
  // of a ticket in work recorded to it (LIFE-2: the DoD stage changes no code).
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
