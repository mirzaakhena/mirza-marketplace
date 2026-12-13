// A small reader of shell command lines for the role guard (AGT-27, AGT-28,
// AGT-30, AGT-33): the simple commands of a line with their words and the
// files they redirect into, and from those the files a command writes, the
// git commands that change a tree, and changes to AGT_ROLE / AGT_AGENT.
// No expansion is done: a word holding $, ` or a glob is taken as written.
import os from 'node:os';
import path from 'node:path';

// Splits a command line into simple commands: { words, redirs: [{ op, target }] }.
// Quotes, backslashes, comments, $(...) and `...` are kept inside their word;
// heredoc bodies are skipped.
export function parseShell(src) {
  src = String(src);
  const cmds = [];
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
          const k = closing(j + 1, '(', ')');
          s += src.slice(j, k + 1);
          j = k + 1;
        } else s += src[j++];
      }
      word = (word ?? '') + s;
      i = j + 1;
    } else if (ch === '\\') {
      if (src[i + 1] !== '\n') word = (word ?? '') + (src[i + 1] ?? '');
      i += 2;
    } else if (ch === '$' && src[i + 1] === '(') {
      const k = closing(i + 1, '(', ')');
      word = (word ?? '') + src.slice(i, k + 1);
      i = k + 1;
    } else if (ch === '`') {
      const j = src.indexOf('`', i + 1);
      const end = j < 0 ? src.length - 1 : j;
      word = (word ?? '') + src.slice(i, end + 1);
      i = end + 1;
    } else if (ch === '#' && word === null) {
      while (i < src.length && src[i] !== '\n') i++;
    } else if (ch === '\n') {
      endCmd();
      i++;
      for (const d of heredocs) {
        for (;;) {
          const nl = src.indexOf('\n', i);
          const line = src.slice(i, nl < 0 ? src.length : nl);
          i = nl < 0 ? src.length : nl + 1;
          if (line.replace(/^\t+/, '') === d || nl < 0) break;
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
      while (k < src.length && !/[\s;&|<>()]/.test(src[k])) {
        if (src[k] !== "'" && src[k] !== '"' && src[k] !== '\\') d += src[k];
        k++;
      }
      heredocs.push(d);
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
      i += ['&&', '||', ';;', '|&'].includes(src.slice(i, i + 2)) ? 2 : 1;
    } else {
      word = (word ?? '') + ch;
      i++;
    }
  }
  endCmd();
  return cmds;
}

const base = (w) => path.basename(String(w));
const dynamic = (w) => /[$`]/.test(w);
const ENV_NAME = /^AGT_(ROLE|AGENT)$/;

// Git subcommands that change a work tree, its index or its branch.
const GIT_WRITES = new Set(['add', 'am', 'apply', 'checkout', 'cherry-pick', 'clean', 'commit', 'merge', 'mv', 'pull', 'reset', 'restore', 'revert', 'rm', 'stash', 'switch', 'rebase', 'tag', 'notes']);

// What a command line does, as far as its words show:
// { kind: 'write', path } a file it writes, creates, moves or deletes;
// { kind: 'git', sub, dir } a git command that changes the tree at dir;
// { kind: 'env', name } a change to AGT_ROLE or AGT_AGENT.
// A path that cannot be resolved (a variable, an unknown directory) is null.
export function shellEffects(line, cwd, depth = 0) {
  const out = [];
  let dir = cwd || null;
  const at = (p) => {
    if (!p || dynamic(p)) return null;
    if (p === '~' || p.startsWith('~/')) p = path.join(os.homedir(), p.slice(1));
    if (path.isAbsolute(p)) return path.normalize(p);
    return dir ? path.resolve(dir, p) : null;
  };
  const write = (p) => out.push({ kind: 'write', path: at(p) });
  for (const c of parseShell(line)) {
    for (const r of c.redirs) {
      if (r.op === '<' || r.op.endsWith('&') || r.target.startsWith('/dev/')) continue;
      write(r.target);
    }
    let w = c.words.slice();
    const assigns = () => {
      while (w.length && /^[A-Za-z_][A-Za-z0-9_]*\+?=/.test(w[0])) {
        const name = w.shift().split(/\+?=/)[0];
        if (ENV_NAME.test(name)) out.push({ kind: 'env', name });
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
      for (const a of args) if (ENV_NAME.test(a.split(/\+?=/)[0])) out.push({ kind: 'env', name: a.split(/\+?=/)[0] });
      continue;
    }
    if (['sh', 'bash', 'zsh', 'dash', 'ksh'].includes(cmd) && depth < 3) {
      const k = args.findIndex((a) => /^-\w*c$/.test(a));
      if (k >= 0 && args[k + 1] !== undefined) out.push(...shellEffects(args[k + 1], dir, depth + 1));
      continue;
    }
    if (cmd === 'eval' && depth < 3) {
      out.push(...shellEffects(args.join(' '), dir, depth + 1));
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
      let k = 0;
      let gdir = dir;
      while (args[k] && args[k].startsWith('-')) {
        if (args[k] === '-C') {
          gdir = args[k + 1] && !dynamic(args[k + 1]) ? at(args[k + 1]) : null;
          k += 2;
        } else k += ['-c', '--git-dir', '--work-tree'].includes(args[k]) ? 2 : 1;
      }
      const sub = args[k];
      if (GIT_WRITES.has(sub)) out.push({ kind: 'git', sub, dir: gdir });
    }
  }
  return out;
}
