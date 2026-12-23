// `agt foreman`: start (or re-enter) the foreman's claude session in tmux, with
// AGT_HANDOFF=1, the owner's opt-in for `agt handoff` (cmd-handoff.mjs).
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import * as B from './board.mjs';
import { die, parseArgs, shellQuote } from './util.mjs';

export const NOBOARD = 'NOBOARD no .agent-tickets board here yet: the foreman will set it up with you (agt init)';
export const DEFAULT_SESSION = 'foreman';
export const validSession = (n) => /^[A-Za-z0-9_-]+$/.test(String(n || ''));

const realpath = (p) => {
  try {
    return fs.realpathSync(p);
  } catch {
    return p;
  }
};

// The session of this repo when --session is not given (AGT-45f): named after the repo folder.
// sessions: name -> start folder of every tmux session.
export function repoSession(root, sessions) {
  const base = path.basename(root).replace(/[^A-Za-z0-9_-]+/g, '-').replace(/^-+|-+$/g, '') || DEFAULT_SESSION;
  const here = (n) => sessions.has(n) && realpath(sessions.get(n)) === realpath(root);
  const own = [...sessions.keys()].find((n) => (n === base || (n.startsWith(`${base}-`) && /^\d+$/.test(n.slice(base.length + 1)))) && here(n));
  if (own) return own;
  // A foreman started before sessions were named after the repo: still this repo's, never a second claude.
  if (here(DEFAULT_SESSION)) return DEFAULT_SESSION;
  // Another repo's folder may have the same name: take the next free number.
  let name = base;
  for (let k = 2; sessions.has(name); k++) name = `${base}-${k}`;
  return name;
}

// Variables of the launching claude session that must not reach the child:
// CLAUDE_CODE_CHILD_SESSION, for one, turns its transcripts off.
const ALWAYS_UNSET = ['CLAUDECODE', 'CLAUDE_CODE_CHILD_SESSION', 'CLAUDE_CODE_SESSION_ID', 'CLAUDE_CODE_ENTRYPOINT'];
export const varsToUnset = (env) => [...new Set([...ALWAYS_UNSET, ...Object.keys(env).filter((k) => k.startsWith('CLAUDE_CODE_'))])].sort();

// The shell command tmux runs: variables dropped, the opt-in set, claude by absolute path.
export const launchCommand = (claudePath, flags, env = process.env) => ['env', ...varsToUnset(env).flatMap((k) => ['-u', k]), 'AGT_HANDOFF=1', claudePath, ...flags].map(shellQuote).join(' ');

function which(bin, pathVar) {
  for (const d of String(pathVar || '').split(path.delimiter).filter(Boolean)) {
    const f = path.join(d, bin);
    try {
      fs.accessSync(f, fs.constants.X_OK);
      if (fs.statSync(f).isFile()) return f;
    } catch {}
  }
  return null;
}

export function foreman(argv) {
  const { pos, opt } = parseArgs(argv, { values: ['session'] });
  let name = opt.session;
  if (name !== undefined && !validSession(name)) die(`the session name "${name}" may hold only letters, digits, - and _`);
  // No board is needed, but a git repo is: agent-tickets works on git branches. agt never runs git init.
  let root;
  try {
    root = B.findRoot();
  } catch {
    die('this folder is not a git repository: agent-tickets works on git branches. Run git init -b main here first (agt never does it for you), then agt foreman again');
  }
  const hasBoard = fs.existsSync(path.join(root, B.BOARD_DIR, 'settings.json'));
  const board = { root };
  const sock = process.env.AGT_TMUX_SOCKET;
  const tmux = (...a) => spawnSync('tmux', [...(sock ? ['-S', sock] : []), ...a], { encoding: 'utf8' });
  if (spawnSync('tmux', ['-V'], { encoding: 'utf8' }).status !== 0) die('tmux is not installed (or not on PATH): agt foreman runs claude inside tmux');
  const inside = !!process.env.TMUX;
  const interactive = !inside && process.stdout.isTTY && process.stdin.isTTY;
  if (name === undefined) {
    // One "<name>:<folder>" line per session (a session name holds no ':'); no server yet: none.
    const ls = tmux('list-sessions', '-F', '#{session_name}:#{session_path}');
    const lines = ls.status === 0 ? ls.stdout.split('\n').filter(Boolean) : [];
    name = repoSession(board.root, new Map(lines.map((l) => [l.slice(0, l.indexOf(':')), l.slice(l.indexOf(':') + 1)])));
  }
  const enter = (created) => {
    if (!hasBoard) console.log(NOBOARD);
    if (interactive) {
      const r = spawnSync('tmux', [...(sock ? ['-S', sock] : []), 'attach-session', '-t', `=${name}`], { stdio: 'inherit' });
      process.exitCode = r.status ?? 1;
    } else console.log(`${created ? 'STARTED' : 'EXISTS'} tmux session ${name} in ${board.root}; ${inside ? `switch to it with: tmux ${sock ? `-S ${shellQuote(sock)} ` : ''}switch-client -t =${name}` : `attach with: tmux ${sock ? `-S ${shellQuote(sock)} ` : ''}attach -t =${name}`}`);
  };
  if (tmux('has-session', '-t', `=${name}`).status === 0) return enter(false); // never a second claude
  const claude = which('claude', process.env.PATH);
  if (!claude) die('claude was not found on PATH');
  // The tmux server's own PATH may lack claude and node: the launcher's PATH goes along.
  const r = tmux('new-session', '-d', '-s', name, '-c', board.root, '-e', `PATH=${process.env.PATH}`, launchCommand(claude, pos));
  if (r.status !== 0) die(`could not create the tmux session ${name}: ${(r.stderr || '').trim()}`);
  enter(true);
}
