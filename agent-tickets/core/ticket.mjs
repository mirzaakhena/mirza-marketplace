// One ticket file (TKT-1): frontmatter, then the ticket contract (TKT-5) and
// the ticket record (TKT-11), each part a `## ` section in a fixed order.
import { createHash } from 'node:crypto';
import { die } from './util.mjs';

// Assumption P32XRS: the frontmatter fields are type, milestone, light,
// blocked_by, related, created, plus two marks the tool alone sets: `ready`
// while in todo (OPEN-10: ready is a mark, not a folder) and `passed` while
// in review (TKT-16). Everything else about a ticket's progress is read
// from its ticket log (REC-4), never stored twice (OPEN-1).
// TKT-19 (§122): no id field; the id is in the file name only.
// `group` (MODE-15) names the ticket whose group this one is in; written only when set.
export const FM_KEYS = ['type', 'milestone', 'light', 'ready', 'passed', 'blocked_by', 'related', 'group', 'created'];
export const LIST_KEYS = ['blocked_by', 'related'];
export const TYPES = ['feature', 'bug', 'task'];

// TKT-5 in its order; Title is the H1. How to reproduce exists for bugs only.
export const CONTRACT = ['Background', 'How to reproduce', 'Request', 'Done when', 'Out of scope'];
export const RECORD = ['Questions', 'Manual checks', 'Handoff', 'Pause note', 'Review'];
export const SECTIONS = [...CONTRACT, ...RECORD];

// Assumption T5RHNG: the seal covers Request, How to reproduce, Done when and
// Out of scope only; Title and Background may still be reworded (OPEN-20).
export const SEALED = ['Request', 'How to reproduce', 'Done when', 'Out of scope'];

export function parse(text) {
  text = text.replace(/\r\n?/g, '\n').replace(/^﻿/, '');
  const m = text.match(/^---\n([\s\S]*?)\n---\n?/);
  if (!m) die('the ticket has no frontmatter between two --- lines');
  const fm = {};
  for (const line of m[1].split('\n')) {
    const kv = line.match(/^([a-z_]+):\s?(.*)$/);
    if (!kv) continue;
    const v = kv[2].trim();
    fm[kv[1]] = LIST_KEYS.includes(kv[1]) ? v.replace(/^\[|\]$/g, '').split(',').map((x) => x.trim()).filter(Boolean) : v;
  }
  for (const k of LIST_KEYS) fm[k] ||= [];
  for (const k of ['light', 'ready', 'passed']) fm[k] = fm[k] === 'true';
  let title = '';
  const sections = {};
  const order = [];
  let cur = null;
  for (const line of text.slice(m[0].length).split('\n')) {
    const h1 = !title && line.match(/^# (.+)$/);
    if (h1) {
      title = h1[1].trim();
      continue;
    }
    const h2 = line.match(/^## (.+?)\s*$/);
    if (h2) {
      cur = h2[1];
      if (!(cur in sections)) order.push(cur);
      sections[cur] = '';
      continue;
    }
    if (cur) sections[cur] += line + '\n';
  }
  for (const k of Object.keys(sections)) sections[k] = sections[k].replace(/^\n+|\s+$/g, '');
  return { fm, title, sections, extra: order.filter((s) => !SECTIONS.includes(s)) };
}

export function serialize(t) {
  const lines = ['---'];
  for (const k of FM_KEYS) {
    const v = t.fm[k];
    if (['ready', 'passed', 'group'].includes(k) && !v) continue; // a mark is written only while set
    lines.push(LIST_KEYS.includes(k) ? `${k}: [${(v || []).join(', ')}]` : `${k}: ${v ?? ''}`.trimEnd());
  }
  lines.push('---', '', `# ${t.title}`, '');
  for (const s of [...CONTRACT, ...(t.extra || []), ...RECORD]) {
    if (s === 'How to reproduce' && t.fm.type !== 'bug' && !t.sections[s]) continue;
    if (s === 'Pause note' && !t.sections[s]) continue; // only while a paused job is open (AGT-56)
    lines.push(`## ${s}`, '');
    if (t.sections[s]) lines.push(t.sections[s], '');
  }
  return lines.join('\n').replace(/\n+$/, '') + '\n';
}

export const section = (t, name) => (t.sections[name] || '').trim();

// DOD-34: a Done when this long is pointed out to the DoD reviewer.
// Assumption K6P2CC: the spec names no size; 4000 characters is taken from one
// real board of 139 tickets (9 were longer; they changed a median of 35 files,
// all tickets 10). Characters, not lines: 46 of them had 8 lines or more. It
// only asks for a second look; no ticket is refused for its size.
export const DONE_WHEN_LONG = 4000;
export function sizeNote(t) {
  const s = section(t, 'Done when');
  if (s.length <= DONE_WHEN_LONG) return null;
  return `LONG DONE WHEN: ${s.split('\n').filter((l) => /^\s*[-*] \[[ xX]\]/.test(l)).length} lines, ${s.length} characters (over ${DONE_WHEN_LONG}): weigh first whether this is more than one ticket`;
}

// The seal's fingerprint (DOD-21, DOD-22): sha256 of the sealed sections,
// with spacing, blank lines and checkbox ticks left out, so ticking a line
// or re-wrapping it does not count as a change.
export function sealPrint(t) {
  const norm = (s) => String(s || '').split('\n').map((l) => l.replace(/\[[xX]\]/, '[ ]').replace(/\s+/g, ' ').trim()).filter(Boolean).join('\n');
  return createHash('sha256').update(JSON.stringify(SEALED.map((s) => norm(t.sections[s])))).digest('hex').slice(0, 16);
}

// ----- Questions: "- Q1 [open] text" with "  → ..." lines under it -----

export function questions(t) {
  const out = [];
  for (const line of section(t, 'Questions').split('\n')) {
    const m = line.match(/^- Q(\d+) \[(\w+)\] (.*)$/);
    if (m) out.push({ n: Number(m[1]), status: m[2], text: m[3], sub: [] });
    else if (out.length && /^\s+\S/.test(line)) out.at(-1).sub.push(line.trim());
  }
  return out;
}

export function writeQuestions(t, qs) {
  t.sections.Questions = qs.map((q) => [`- Q${q.n} [${q.status}] ${q.text}`, ...q.sub.map((s) => `  ${s}`)].join('\n')).join('\n');
}

export const oneLine = (s) => String(s || '').replace(/\s+/g, ' ').trim();

export function appendTo(t, name, text) {
  t.sections[name] = [section(t, name), String(text).trim()].filter(Boolean).join('\n');
}

export function template(type) {
  return { Background: '', ...(type === 'bug' ? { 'How to reproduce': '' } : {}), Request: '', 'Done when': '', 'Out of scope': '' };
}
