// A small reader of shell command lines for the role guard (AGT-27, AGT-28,
// AGT-30, AGT-33): the simple commands of a line with their words and the
// files they redirect into, and from those the files a command writes, the
// git commands that change a tree, and changes to AGT_ROLE / AGT_AGENT.
// No expansion is done: a word holding $, ` or a glob is taken as written.
import os from 'node:os';
import path from 'node:path';

// Splits a command line into simple commands: { words, redirs: [{ op, target }] }.
// Quotes, backslashes, comments, $(...) and `...` are kept inside their word;
// heredoc bodies are skipped. The list also carries `ops`, every control
// operator met (&&, ;, newline, |, ||, &, parentheses), and `subst`, true
// when the line runs a command substitution ($(...) or `...` outside single
// quotes, or inside the body of a heredoc whose delimiter is not quoted).
export function parseShell(src) {
  src = String(src);
  const cmds = [];
  const ops = [];
  let subst = false;
  let words = [];
  let redirs = [];
  let word = null;
  let pending = null;
  let heredocs = [];
  const endWord = () => {
    if (word === null) return;
    if (pending) redirs.push({ op: pending, target: word });
    else words.push(word);
    pending = null;
    word = null;
  };
  const endCmd = () => {
    endWord();
    if (words.length || redirs.length) cmds.push({ words, redirs });
    words = [];
    redirs = [];
  };
  const closing = (i, open, close) => {
    let depth = 0;
    for (let j = i; j < src.length; j++) {
      if (src[j] === '\\') j++;
      else if (src[j] === open) depth++;
      else if (src[j] === close && --depth === 0) return j;
    }
    return src.length - 1;
  };
  let i = 0;
  while (i < src.length) {
    const ch = src[i];
    if (ch === "'") {
      const j = src.indexOf("'", i + 1);
      const end = j < 0 ? src.length : j;
      word = (word ?? '') + src.slice(i + 1, end);
      i = end + 1;
    } else if (ch === '"') {
      let j = i + 1;
      let s = '';
      while (j < src.length && src[j] !== '"') {
        if (src[j] === '\\' && j + 1 < src.length) {
          s += src[j + 1];
          j += 2;
        } else if (src[j] === '$' && src[j + 1] === '(') {
          subst = true;
          const k = closing(j + 1, '(', ')');
          s += src.slice(j, k + 1);
          j = k + 1;
        } else {
          if (src[j] === '`') subst = true;
          s += src[j++];
        }
      }
      word = (word ?? '') + s;
      i = j + 1;
    } else if (ch === '\\') {
      if (src[i + 1] !== '\n') word = (word ?? '') + (src[i + 1] ?? '');
      i += 2;
    } else if (ch === '$' && src[i + 1] === '(') {
      subst = true;
      const k = closing(i + 1, '(', ')');
      word = (word ?? '') + src.slice(i, k + 1);
      i = k + 1;
    } else if (ch === '`') {
      subst = true;
      const j = src.indexOf('`', i + 1);
      const end = j < 0 ? src.length - 1 : j;
      word = (word ?? '') + src.slice(i, end + 1);
      i = end + 1;
    } else if (ch === '#' && word === null) {
      while (i < src.length && src[i] !== '\n') i++;
    } else if (ch === '\n') {
      endCmd();
      ops.push('\n');
      i++;
      for (const { d, quoted } of heredocs) {
        for (;;) {
          const nl = src.indexOf('\n', i);
          const line = src.slice(i, nl < 0 ? src.length : nl);
          i = nl < 0 ? src.length : nl + 1;
          if (line.replace(/^\t+/, '') === d || nl < 0) break;
          if (!quoted && /\$\(|`/.test(line)) subst = true;
        }
      }
      heredocs = [];
    } else if (ch === ' ' || ch === '\t') {
      endWord();
      i++;
    } else if (ch === '<' && src[i + 1] === '<' && src[i + 2] !== '<') {
      endWord();
      let k = i + 2;
      if (src[k] === '-') k++;
      while (src[k] === ' ' || src[k] === '\t') k++;
      let d = '';
      let quoted = false;
      while (k < src.length && !/[\s;&|<>()]/.test(src[k])) {
        if (src[k] !== "'" && src[k] !== '"' && src[k] !== '\\') d += src[k];
        else quoted = true;
        k++;
      }
      heredocs.push({ d, quoted });
      i = k;
    } else if (ch === '<' || ch === '>' || (ch === '&' && src[i + 1] === '>')) {
      if (word !== null && /^\d+$/.test(word) && !pending) word = null; // an fd number: 2>
      else endWord();
      let op = ch === '<' ? '<' : '>';
      i += ch === '&' ? 2 : 1;
      if (op === '>' && src[i] === '>') {
        op = '>>';
        i++;
      }
      if (src[i] === '&') {
        op += '&';
        i++;
      } else if (src[i] === '|' || (op === '<' && src[i] === '>')) i++;
      pending = op;
    } else if (';&|()'.includes(ch)) {
      endCmd();
      const op = ['&&', '||', ';;', '|&'].includes(src.slice(i, i + 2)) ? src.slice(i, i + 2) : ch;
      ops.push(op);
      i += op.length;
    } else {
      word = (word ?? '') + ch;
      i++;
    }
  }
  endCmd();
  return Object.assign(cmds, { ops, subst });
}

const base = (w) => path.basename(String(w));
const dynamic = (w) => /[$`]/.test(w);
const ENV_NAME = /^AGT_(ROLE|AGENT)$/;
const GIT_ENV = /^GIT_(DIR|WORK_TREE)$/;

// Git subcommands that change a work tree, its index or its branch.
const GIT_WRITES = new Set(['add', 'am', 'apply', 'checkout', 'cherry-pick', 'clean', 'commit', 'merge', 'mv', 'pull', 'reset', 'restore', 'revert', 'rm', 'stash', 'switch', 'rebase', 'tag', 'notes']);

// What a command line does, as far as its words show:
// { kind: 'write', path } a file it writes, creates, moves or deletes;
// { kind: 'git', sub, dir, gitDir } a git command that changes the tree at
//   dir (its work tree: -C, --work-tree or GIT_WORK_TREE, else the folder
//   it runs in), with the repository named by --git-dir or GIT_DIR;
// { kind: 'env', name } a change to AGT_ROLE or AGT_AGENT.
// A path that cannot be resolved (a variable, an unknown directory) is null.
export function shellEffects(line, cwd, depth = 0, lineEnv = {}) {
  const out = [];
  let dir = cwd || null;
  const at = (p, from = dir) => {
    if (!p || dynamic(p)) return null;
    if (p === '~' || p.startsWith('~/')) p = path.join(os.homedir(), p.slice(1));
    if (path.isAbsolute(p)) return path.normalize(p);
    return from ? path.resolve(from, p) : null;
  };
  const write = (p) => out.push({ kind: 'write', path: at(p) });
  // GIT_DIR and GIT_WORK_TREE: exported for the rest of the line, or set
  // in front of one command.
  const gitEnv = { ...lineEnv };
  for (const c of parseShell(line)) {
    const cmdEnv = { ...gitEnv };
    for (const r of c.redirs) {
      if (r.op === '<' || r.op.endsWith('&') || r.target.startsWith('/dev/')) continue;
      write(r.target);
    }
    let w = c.words.slice();
    const assigns = () => {
      while (w.length && /^[A-Za-z_][A-Za-z0-9_]*\+?=/.test(w[0])) {
        const a = w.shift();
        const name = a.split(/\+?=/)[0];
        if (ENV_NAME.test(name)) out.push({ kind: 'env', name });
        if (GIT_ENV.test(name)) cmdEnv[name] = a.slice(a.indexOf('=') + 1);
      }
    };
    assigns();
    for (;;) {
      const cmd = base(w[0] || '');
      if (cmd === 'env') {
        w.shift();
        while (w.length && (w[0].startsWith('-') || /^[A-Za-z_][A-Za-z0-9_]*=/.test(w[0]))) {
          const a = w.shift();
          if (a === '-' || a === '-i' || a === '--ignore-environment' || /^-\w*i/.test(a)) out.push({ kind: 'env', name: 'all' });
          if (a === '-u' || a === '--unset') {
            if (ENV_NAME.test(w[0] || '')) out.push({ kind: 'env', name: w[0] });
            w.shift();
          }
          if (/^(-u|--unset=)AGT_(ROLE|AGENT)$/.test(a)) out.push({ kind: 'env', name: a });
          if (/^AGT_(ROLE|AGENT)=/.test(a)) out.push({ kind: 'env', name: a.split('=')[0] });
        }
      } else if (['sudo', 'command', 'nohup', 'time', 'nice', 'exec', 'builtin'].includes(cmd)) {
        w.shift();
        while (w.length && w[0].startsWith('-')) w.shift();
      } else break;
      assigns();
    }
    const cmd = base(w[0] || '');
    const args = w.slice(1);
    const plain = args.filter((a) => !a.startsWith('-'));
    if (cmd === 'cd' || cmd === 'pushd') {
      dir = plain[0] && !dynamic(plain[0]) && plain[0] !== '-' ? at(plain[0]) : null;
      continue;
    }
    if (['export', 'declare', 'typeset', 'readonly', 'local', 'unset'].includes(cmd)) {
      for (const a of args) {
        const name = a.split(/\+?=/)[0];
        if (ENV_NAME.test(name)) out.push({ kind: 'env', name });
        if (GIT_ENV.test(name)) gitEnv[name] = cmd === 'unset' ? undefined : a.includes('=') ? a.slice(a.indexOf('=') + 1) : cmdEnv[name];
      }
      continue;
    }
    if (['sh', 'bash', 'zsh', 'dash', 'ksh'].includes(cmd) && depth < 3) {
      const k = args.findIndex((a) => /^-\w*c$/.test(a));
      if (k >= 0 && args[k + 1] !== undefined) out.push(...shellEffects(args[k + 1], dir, depth + 1, cmdEnv));
      continue;
    }
    if (cmd === 'eval' && depth < 3) {
      out.push(...shellEffects(args.join(' '), dir, depth + 1, cmdEnv));
      continue;
    }
    if (cmd === 'tee') plain.forEach(write);
    else if (['rm', 'rmdir', 'touch', 'mkdir', 'truncate', 'unlink', 'shred'].includes(cmd)) plain.forEach(write);
    else if (cmd === 'chmod' || cmd === 'chown' || cmd === 'chgrp') plain.slice(1).forEach(write);
    else if (cmd === 'mv') plain.forEach(write);
    else if (['cp', 'ln', 'install', 'rsync'].includes(cmd)) {
      const t = args.findIndex((a) => a === '-t' || a === '--target-directory');
      const te = args.find((a) => a.startsWith('--target-directory='));
      if (t >= 0) write(args[t + 1]);
      else if (te) write(te.split('=')[1]);
      else if (plain.length >= 2) write(plain.at(-1));
    } else if (cmd === 'dd') {
      for (const a of args) if (a.startsWith('of=')) write(a.slice(3));
    } else if (cmd === 'sed' || cmd === 'gsed') {
      if (!args.some((a) => /^-[a-zA-Z]*i/.test(a) || a.startsWith('--in-place'))) continue;
      const files = [];
      let script = !args.some((a) => /^-[a-zA-Z]*[ef]$/.test(a) || /^--(expression|file)/.test(a));
      for (let k = 0; k < args.length; k++) {
        const a = args[k];
        if (/^-[a-zA-Z]*[ef]$/.test(a)) k++;
        else if (/^-[a-zA-Z]*i$/.test(a) && args[k + 1] === '') k++; // BSD: -i ''
        else if (a.startsWith('-')) continue;
        else if (script) script = false;
        else files.push(a);
      }
      files.forEach(write);
    } else if (cmd === 'perl' || cmd === 'ruby') {
      if (!args.some((a) => /^-[a-zA-Z]*i/.test(a))) continue;
      const hasE = args.some((a) => /^-[a-zA-Z]*e$/.test(a));
      const files = [];
      let script = !hasE;
      for (let k = 0; k < args.length; k++) {
        const a = args[k];
        if (/^-[a-zA-Z]*e$/.test(a)) k++;
        else if (a.startsWith('-')) continue;
        else if (script) script = false;
        else files.push(a);
      }
      files.forEach(write);
    } else if (cmd === 'git') {
      // -C moves git first; a relative --work-tree or --git-dir (or
      // GIT_WORK_TREE, GIT_DIR) is taken from there.
      let k = 0;
      let gdir = dir;
      let tree = cmdEnv.GIT_WORK_TREE;
      let repo = cmdEnv.GIT_DIR;
      while (args[k] && args[k].startsWith('-')) {
        const a = args[k];
        const m = a.match(/^--(git-dir|work-tree)=(.*)$/);
        if (a === '-C') {
          gdir = at(args[k + 1], gdir);
          k += 2;
        } else if (m) {
          if (m[1] === 'git-dir') repo = m[2];
          else tree = m[2];
          k++;
        } else if (a === '--git-dir' || a === '--work-tree') {
          if (a === '--git-dir') repo = args[k + 1] ?? '';
          else tree = args[k + 1] ?? '';
          k += 2;
        } else k += a === '-c' ? 2 : 1;
      }
      const sub = args[k];
      if (GIT_WRITES.has(sub)) {
        out.push({ kind: 'git', sub, dir: tree !== undefined ? at(tree, gdir) : gdir, gitDir: repo !== undefined ? at(repo, gdir) : undefined });
      }
    }
  }
  return out;
}

// Words that run the next words as a command, and shell keywords before one.
const WRAPPERS = new Set(['sudo', 'doas', 'command', 'nohup', 'time', 'nice', 'ionice', 'exec', 'builtin', 'env', 'xargs', 'timeout', 'stdbuf', 'watch', 'caffeinate', 'script', 'unbuffer']);
const KEYWORDS = new Set(['if', 'then', 'else', 'elif', 'while', 'until', 'do', '!', '{']);

function runsAgt(words, depth) {
  const w = words.slice();
  for (;;) {
    while (w.length && /^[A-Za-z_][A-Za-z0-9_]*\+?=/.test(w[0])) w.shift();
    if (!w.length) return false;
    const cmd = base(w[0]);
    if (cmd === 'agt') return true;
    if (KEYWORDS.has(cmd)) {
      w.shift();
      continue;
    }
    // A wrapper's options may take values: any later word that is agt counts.
    if (WRAPPERS.has(cmd)) return w.slice(1).some((a) => base(a) === 'agt');
    if (cmd === 'find') {
      const k = w.findIndex((a) => ['-exec', '-execdir', '-ok', '-okdir'].includes(a));
      return k > 0 && w.slice(k + 1).some((a) => base(a) === 'agt');
    }
    if (['sh', 'bash', 'zsh', 'dash', 'ksh'].includes(cmd)) {
      const k = w.findIndex((a, i) => i > 0 && /^-\w*c$/.test(a));
      return k > 0 && w[k + 1] !== undefined && depth < 3 && agtCall(w[k + 1], depth + 1) !== 'none';
    }
    if (cmd === 'eval') return depth < 3 && agtCall(w.slice(1).join(' '), depth + 1) !== 'none';
    return false;
  }
}

// Whether a Bash line is an agt call, for the guard (:65VFRV):
// 'pure' when the whole line is one or more plain `agt ...` commands joined
// by &&, ; or newlines, with no command substitution and no redirection but
// stdin (a file, a heredoc), 2>&1-style duplication or /dev/null; 'mixed'
// when agt runs in it among other things (a cd, a pipe, a wrapper such as
// sudo, xargs or bash -c); 'none' when the words show no agt.
export function agtCall(line, depth = 0) {
  const cmds = parseShell(line);
  if (!cmds.some((c) => runsAgt(c.words, depth))) return 'none';
  const quiet = (r) => r.op === '<' || (r.op.endsWith('&') && /^(\d+|-)$/.test(r.target)) || r.target === '/dev/null';
  const pure = !cmds.subst && cmds.ops.every((o) => ['&&', ';', '\n'].includes(o)) && cmds.every((c) => c.words[0] === 'agt' && c.redirs.every(quiet));
  return pure ? 'pure' : 'mixed';
}
