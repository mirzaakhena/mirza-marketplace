// Small helpers shared by every agt module. No dependencies.
// Assumption M3K9BX: the tool runs on Node.js >= 20 as ES modules with no
// dependencies, and its own tests run with `node --test`.
import { spawnSync } from 'node:child_process';
import { randomInt } from 'node:crypto';

export class AgtError extends Error {
  constructor(message, code = 1) {
    super(message);
    this.code = code;
  }
}

export const die = (message, code = 1) => {
  throw new AgtError(message, code);
};

// Where a folder's repository is, asked of git once per folder instead of
// at every caller (~35 ms each). Only for a command that ends: cli.mjs turns
// it on, and not for the viewer, which lives on while folders change. A
// failed answer is not kept (the folder may become a repo, agt init).
let commonDirs = null;
export function rememberRepoRoots() {
  commonDirs = new Map();
}

export function run(cmd, args, opts = {}) {
  const key = commonDirs && cmd === 'git' && args.join(' ') === 'rev-parse --path-format=absolute --git-common-dir' ? String(opts.cwd || process.cwd()) : null;
  if (key && commonDirs.has(key)) return commonDirs.get(key);
  const r = spawnSync(cmd, args, { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024, ...opts });
  const res = { code: r.status ?? 1, out: (r.stdout || '').replace(/\s+$/, ''), err: (r.stderr || '').replace(/\s+$/, '') };
  if (key && res.code === 0) commonDirs.set(key, res);
  return res;
}

export const gitTry = (cwd, ...args) => run('git', args, { cwd });

export function git(cwd, ...args) {
  const r = gitTry(cwd, ...args);
  if (r.code !== 0) die(`git ${args.join(' ')} failed in ${cwd}: ${r.err || r.out}`);
  return r.out;
}

const pad = (n) => String(n).padStart(2, '0');

export function now(d = new Date()) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

export const today = () => now().slice(0, 10);
// YYYY-MM-DD HH:MM, local time: the Review entries (rounds can be minutes apart).
export const minute = () => now().slice(0, 16);

// yymmddHHMM: the minute part of ticket and milestone ids (TKT-19, MIL-6).
export function stamp(d = new Date()) {
  return `${pad(d.getFullYear() % 100)}${pad(d.getMonth() + 1)}${pad(d.getDate())}${pad(d.getHours())}${pad(d.getMinutes())}`;
}

// LBL-6: label ids are 6 random characters. Crockford base32 without I L O U.
export const ID_CHARS = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
export const randomLabelId = () => Array.from({ length: 6 }, () => ID_CHARS[randomInt(ID_CHARS.length)]).join('');

// --flag value, --flag=value, --bool. Repeated flags are kept in order in
// `all`. Text that begins with -- goes after a lone `--`.
export function parseArgs(argv, { values = [], bools = [] } = {}) {
  const pos = [];
  const all = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--') {
      pos.push(...argv.slice(i + 1));
      break;
    }
    if (a.startsWith('--') && a.length > 2) {
      let name = a.slice(2);
      let value;
      const eq = name.indexOf('=');
      if (eq >= 0) {
        value = name.slice(eq + 1);
        name = name.slice(0, eq);
      }
      if (bools.includes(name)) value = true;
      else if (!values.includes(name)) die(`unknown option --${name}. Text that begins with "--" goes after a lone "--".`);
      else if (value === undefined) {
        value = argv[++i];
        if (value === undefined) die(`--${name} needs a value`);
      }
      (all[name] ||= []).push(value);
    } else pos.push(a);
  }
  const opt = {};
  for (const k of Object.keys(all)) opt[k] = all[k][all[k].length - 1];
  return { pos, opt, all };
}

export function slugify(title, words = 5) {
  const s = String(title).normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ').trim().split(' ').filter(Boolean).slice(0, words).join('-');
  return s || 'ticket';
}

export const tail = (text, n) => String(text).split('\n').filter((l) => l.trim()).slice(-n).join('\n');

export function shellQuote(w) {
  return /^[A-Za-z0-9_@%+=:,./-]+$/.test(w) ? w : `'${String(w).replace(/'/g, `'\\''`)}'`;
}

// As in .gitignore: a pattern without a slash matches at any depth, one with a
// slash is taken from the repo root, `dir/` and `dir/**` cover the folder.
export function globHit(glob, file) {
  let g = glob.trim().replace(/^\.\//, '');
  const dirOnly = /\/(\*\*)?$/.test(g);
  g = g.replace(/\/\*\*$/, '').replace(/\/+$/, '');
  const anchored = g.includes('/');
  g = g.replace(/^\//, '');
  const body = g.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*\*\/?/g, '\u0000').replace(/\*/g, '[^/]*').replace(/\?/g, '[^/]').replace(/\u0000/g, '(?:.*/)?');
  const re = new RegExp(`^${anchored ? '' : '(?:.*/)?'}${body}$`);
  const parts = file.split('/');
  for (let i = 1; i <= parts.length; i++) {
    if (dirOnly && i === parts.length) break;
    if (re.test(parts.slice(0, i).join('/'))) return true;
  }
  return false;
}

export const listArg = (v) => String(v ?? '').split(/[\s,]+/).map((x) => x.trim()).filter(Boolean);

export const sleep = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
