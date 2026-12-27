// Code labels (chapter 7): found in comments, checked for form (LBL-4),
// duplicate ids (LBL-6), dangling references (LBL-7, LBL-14), the open owner
// queue (LBL-17), TechDebt Shortcut debts due at a milestone (LBL-5), and
// those due before release (LBL-26).
import fs from 'node:fs';
import path from 'node:path';
import { gitTry, randomLabelId, ID_CHARS } from './util.mjs';
import { BOARD_DIR } from './board.mjs';

const ID = `[${ID_CHARS}]{6}`;
const KINDS = 'TechDebt|Gap|Assumption|Recommendation|Decision';
// A label is a comment whose first word is one of the five kinds.
const COMMENT = new RegExp(`(?://+|#+|/\\*+|<!--|^\\s*\\*+|(?:^|\\s)--|^\\s*;+)\\s*(${KINDS})\\b(.*)$`);
const MD_COMMENT = new RegExp(`<!--\\s*(${KINDS})\\b(.*)$`);
const FORMS = {
  Gap: new RegExp(`^ (${ID}): \\S`),
  Assumption: new RegExp(`^ (${ID}): \\S`),
  Recommendation: new RegExp(`^ (${ID}): \\S`),
  Decision: new RegExp(`^ (${ID}) \\((Gap|Assumption|Recommendation)\\): .+ => .+`),
  TechDebt: /^ (?:Planned ([^:]+?)|Shortcut (MS-\d{12}|release)): \S/,
};
const REF = new RegExp(`\\(:(${ID})\\)`, 'g');
const SKIP = [/(^|\/)\.git\//, /(^|\/)node_modules\//, new RegExp(`(^|/)${BOARD_DIR.replace('.', '\\.')}/`)];

// Assumption HSGWTA: the scan reads every file git tracks or would track
// (ignored files left out), skipping .git, node_modules and the board,
// binary files and files over 2 MB.
export function projectFiles(root) {
  const r = gitTry(root, 'ls-files', '-co', '--exclude-standard', '-z');
  return r.out.split('\0').filter(Boolean).filter((f) => !SKIP.some((re) => re.test(f)));
}

export function parseLine(line, file) {
  const m = (file.endsWith('.md') ? MD_COMMENT : COMMENT).exec(line);
  if (!m) return null;
  const kind = m[1];
  const rest = m[2].replace(/\s*(\*\/|-->)\s*$/, '');
  const f = FORMS[kind].exec(rest);
  if (!f) return { kind, malformed: true, text: (kind + rest).trim() };
  const label = { kind, text: (kind + rest).trim() };
  if (kind === 'TechDebt') Object.assign(label, f[1] ? { debt: 'Planned', layer: f[1].trim() } : { debt: 'Shortcut', milestone: f[2] });
  else label.id = f[1];
  if (kind === 'Decision') label.origin = f[2];
  return label;
}

// The label of a debt accepted as is (TNRCT4): a well-formed
// `TechDebt Shortcut <milestone>: ... (<ticket>)` due at that milestone.
export const namesDebt = (l, ticket, milestone) => !l.malformed && l.kind === 'TechDebt' && l.debt === 'Shortcut' && l.milestone === milestone && l.text.includes(`(${ticket})`);

// LBL-26: due before release, at no milestone.
export const isReleaseDebt = (l) => !l.malformed && l.kind === 'TechDebt' && l.milestone === 'release';

export function scan(root, files = projectFiles(root)) {
  const labels = [];
  const refs = [];
  for (const file of files) {
    const abs = path.join(root, file);
    let buf;
    try {
      const st = fs.statSync(abs);
      if (!st.isFile() || st.size > 2 * 1024 * 1024) continue;
      buf = fs.readFileSync(abs);
    } catch {
      continue;
    }
    if (buf.subarray(0, 8000).includes(0)) continue;
    buf.toString('utf8').split('\n').forEach((line, i) => {
      const at = `${file}:${i + 1}`;
      const l = parseLine(line, file);
      if (l) labels.push({ ...l, at });
      // A reference counts on a label line, or after a comment marker.
      for (const m of line.matchAll(REF)) if (l || /(\/\/|#|\/\*|<!--|^\s*\*)/.test(line.slice(0, m.index))) refs.push({ id: m[1], at });
    });
  }
  return { labels, refs };
}

// scanned: a scan already made (the viewer keeps one for a few seconds).
export function check(root, { answered = new Map(), scanned = scan(root) } = {}) {
  const { labels, refs } = scanned;
  const ok = labels.filter((l) => !l.malformed);
  const byId = new Map();
  for (const l of ok.filter((x) => x.id)) (byId.get(l.id) || byId.set(l.id, []).get(l.id)).push(l);
  const duplicates = [...byId.entries()].filter(([, ls]) => ls.length > 1);
  const decided = new Set(ok.filter((l) => l.kind === 'Decision').map((l) => l.id));
  const queue = ok.filter((l) => ['Gap', 'Assumption', 'Recommendation'].includes(l.kind) && !decided.has(l.id));
  return {
    labels: ok,
    refs,
    malformed: labels.filter((l) => l.malformed),
    duplicates,
    dangling: refs.filter((r) => !byId.has(r.id)),
    queue: queue.filter((l) => !answered.has(l.id)),
    answered: queue.filter((l) => answered.has(l.id)).map((l) => ({ ...l, words: answered.get(l.id) })),
    debts: ok.filter((l) => l.kind === 'TechDebt' && l.debt === 'Shortcut' && l.milestone !== 'release'),
    release: ok.filter(isReleaseDebt),
  };
}

export function freshId(root) {
  const used = new Set(scan(root).labels.map((l) => l.id).filter(Boolean));
  // §126: a question's id is taken too (OWN-21); its file name starts with it.
  const qdir = path.join(root, BOARD_DIR, 'questions');
  if (fs.existsSync(qdir)) for (const name of fs.readdirSync(qdir)) used.add(name.slice(0, 6));
  for (;;) {
    const id = randomLabelId();
    if (!used.has(id)) return id;
  }
}

// The line is the label comment and nothing else: the comment marker comes
// first, the kind right after it, and no code follows a closing marker. A
// label after code on its line is found by the scan, yet adds code.
const WHOLE = new RegExp(`^\\s*(?:\\{\\s*)?(?://+|#+|/\\*+|<!--|\\*+|--|;+)\\s*(?:${KINDS})\\b`);
const AFTER = /(?:\*\/|-->)(?!\s*\}?\s*$)/;
// A block comment opened on the line closes on it: left open it would turn
// the code below into comment.
const OPENS = /^\s*(?:\{\s*)?(?:\/\*|<!--)/;
const CLOSES = /(?:\*\/|-->)\s*\}?\s*$/;
const labelOnly = (text) => WHOLE.test(text) && !(/^\s*(?:\{\s*)?(?:\/\*|<!--|\*)/.test(text) && AFTER.test(text)) && !(OPENS.test(text) && !CLOSES.test(text));

// REV-13: a reviewer's commit adds label comment lines and nothing else.
// Returns what is more than that in from..to, empty when clean. A file added,
// deleted or renamed, a mode change and a binary file count as more. File
// headers are told by their place before the first hunk, not by how a line
// starts: a removed `-- comment` line reads `--- comment` inside a hunk.
export function nonLabelChanges(cwd, from, to) {
  const r = gitTry(cwd, '-c', 'core.quotepath=false', 'diff', '--unified=0', '--no-color', '--no-ext-diff', '--no-textconv', '--no-renames', '--text',
    '--submodule=short', '--ignore-submodules=none', '--src-prefix=a/', '--dst-prefix=b/', `${from}..${to}`, '--', '.', `:(exclude)${BOARD_DIR}`);
  if (r.code !== 0) return [`git diff ${from}..${to} failed: ${r.err}`];
  const bad = [];
  let file = '';
  let inHunk = false;
  for (const line of r.out.split('\n')) {
    if (line.startsWith('diff --git ')) {
      inHunk = false;
      file = line.slice(line.lastIndexOf(' b/') + 3);
    } else if (line.startsWith('@@')) inHunk = true;
    else if (!inHunk) {
      const whole = line.match(/^(new file|deleted file|new) mode/);
      if (whole) bad.push(`${file}: ${{ 'new file': 'file added', 'deleted file': 'file deleted', new: 'file mode changed' }[whole[1]]}`);
    } else if (line.startsWith('-')) bad.push(`${file}: removed "${line.slice(1).trim()}"`);
    else if (line.startsWith('+')) {
      const l = parseLine(line.slice(1), file);
      if (!l || l.malformed || !labelOnly(line.slice(1))) bad.push(`${file}: added "${line.slice(1).trim()}"`);
    }
  }
  return bad;
}
