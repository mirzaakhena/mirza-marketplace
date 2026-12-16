// Questions for the owner (§126, OWN-21..27): one markdown file each in
// .agent-tickets/questions/, the only home of a question's text and of the
// owner's answer. A ticket's Questions section and a Gap label in the code
// only point at it by its id.
import fs from 'node:fs';
import path from 'node:path';
import * as B from './board.mjs';
import * as T from './ticket.mjs';
import * as L from './labels.mjs';
import { die, now, today, randomLabelId, ID_CHARS } from './util.mjs';

// Assumption 7ZK4QW: §126. A question's id is six characters of the label id
// alphabet; a question about a Gap label takes that label's id. The file is
// questions/<id> <question, cut to 60 characters>.md, with frontmatter
// (created, by, gap, answered, ticket), the question as the H1, free markdown
// under it (situation, options, recommendation, in the project language) and
// the owner's answer under "## Answer", which only agt answer writes. Files
// stay in the one folder whatever their state: the state is computed.
const ID = `[${ID_CHARS}]{6}`;
export const QID = new RegExp(`^${ID}$`);
// The title after the id is for people: a file renamed to <id>.md is still the question.
const FILE = new RegExp(`^(${ID})(?: .*)?\\.md$`);
export const dirOf = (board) => path.join(board.dir, 'questions');

// Assumption P3HN8D: §126. A ticket's Questions entry for a question file is
// "- Q<n> [<status>] question <id>"; any other text is an entry from before
// §126 and is read as it always was.
export const refText = (id) => `question ${id}`;
export const refOf = (q) => String(q.text || '').match(new RegExp(`^question (${ID})$`))?.[1] || null;

const ANSWER = '\n## Answer\n';

export function parse(text) {
  const m = text.match(/^---\n([\s\S]*?)\n---\n?/);
  const fm = {};
  for (const line of (m ? m[1] : '').split('\n')) {
    const kv = line.match(/^([a-z]+):\s*(.*)$/);
    if (kv) fm[kv[1]] = kv[2].trim();
  }
  let body = '\n' + (m ? text.slice(m[0].length) : text);
  let answer = '';
  const at = body.lastIndexOf(ANSWER);
  if (at >= 0) {
    answer = body.slice(at + ANSWER.length).trim();
    body = body.slice(0, at);
  }
  const h = body.match(/^# (.*)$/m);
  const raw = fm.ticket || '';
  return {
    created: fm.created || '', by: fm.by || '', gap: fm.gap === 'true',
    answered: fm.answered || '',
    none: raw === 'none',
    tickets: raw === 'none' ? [] : raw.replace(/^\[|\]$/g, '').split(',').map((x) => x.trim()).filter(Boolean),
    text: h ? h[1].trim() : '',
    detail: (h ? body.slice(h.index + h[0].length) : body).trim(),
    answer,
  };
}

export function serialize(q) {
  const ticket = q.none ? ' none' : q.tickets.length ? ` [${q.tickets.join(', ')}]` : '';
  return `---\ncreated: ${q.created}\nby: ${q.by}\n${q.gap ? 'gap: true\n' : ''}answered:${q.answered ? ` ${q.answered}` : ''}\nticket:${ticket}\n---\n\n# ${q.text}\n\n${q.detail ? `${q.detail}\n\n` : ''}## Answer\n${q.answer ? `\n${q.answer}\n` : ''}`;
}

export function loadAll(board) {
  const d = dirOf(board);
  if (!fs.existsSync(d)) return [];
  const out = [];
  const status = statuses(board);
  for (const name of fs.readdirSync(d).sort()) {
    const m = name.match(FILE);
    if (!m) continue;
    try {
      const file = path.join(d, name);
      const q = { id: m[1], file, ...parse(fs.readFileSync(file, 'utf8')) };
      out.push({ ...q, live: liveOf(status, q.tickets) });
    } catch {}
  }
  return out.sort((a, b) => a.created.localeCompare(b.created) || a.id.localeCompare(b.id));
}

// OWN-24: a ticket holds an answer only while it is on the board and not
// cancelled; with none left, the answer is "not yet a ticket" again (§126).
const statuses = (board) => new Map(B.listTickets(board).map((t) => [t.id, t.status]));
const liveOf = (status, ids) => ids.filter((id) => status.has(id) && status.get(id) !== 'cancel');

export const find = (board, id) => loadAll(board).find((q) => q.id === id) || null;

// The four states, from the two fields alone (OWN-24).
export const stateWord = (q) => (!q.answered ? 'waiting' : q.none ? 'no-ticket' : q.live.length ? 'ticketed' : 'to-ticket');
const STATE_WORDS = {
  waiting: () => 'waiting for the owner\'s answer',
  'to-ticket': (q) => `answered ${q.answered}, not yet a ticket${q.tickets.length ? ` (${q.tickets.join(', ')} cancelled or gone)` : ''}`,
  ticketed: (q) => `answered ${q.answered}, ticket ${q.live.join(', ')}`,
  'no-ticket': (q) => `answered ${q.answered}, no ticket needed`,
};
export const stateText = (q) => STATE_WORDS[stateWord(q)](q);

const write = (q) => fs.writeFileSync(q.file, serialize(q));

function freshId(board) {
  const used = new Set([...L.scan(board.root).labels.map((l) => l.id), ...loadAll(board).map((q) => q.id)]);
  for (;;) {
    const id = randomLabelId();
    // Assumption V9D2MF: §126. An id of digits only is skipped: agt answer
    // takes a number for one of the old question numbers (§121).
    if (!used.has(id) && !/^\d+$/.test(id)) return id;
  }
}

// Writes a new question file. The caller holds the board lock.
export function create(board, { text, detail = '', gap = null, tickets = [] }) {
  const id = gap || freshId(board);
  if (find(board, id)) die(`question ${id} exists already (agt question show ${id})`);
  const q = { id, created: now().slice(0, 16), by: B.caller(), gap: !!gap, answered: '', none: false, tickets, live: [...tickets], text: T.oneLine(text), detail: String(detail || '').trim(), answer: '' };
  if (/^## Answer\s*$/m.test(q.detail)) die('the detail of a question has no "## Answer" heading: the answer is the owner\'s, written by agt answer');
  const slug = q.text.replace(/[\/\\:*?"<>|`]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60).replace(/[. ]+$/, '') || 'question';
  fs.mkdirSync(dirOf(board), { recursive: true });
  q.file = path.join(dirOf(board), `${id} ${slug}.md`);
  write(q);
  B.boardLog(board, 'question-new', { id, gap: gap || undefined, tickets: tickets.length ? tickets : undefined });
  return q;
}

export function addTickets(board, q, ids) {
  q.none = false;
  q.tickets = [...new Set([...q.tickets, ...ids])];
  q.live = liveOf(statuses(board), q.tickets);
  write(q);
}

export function setNone(board, q) {
  q.none = true;
  q.tickets = [];
  q.live = [];
  write(q);
}

export function recordAnswer(board, q, said) {
  q.answered = today();
  q.answer = `"${said}" (owner, ${q.answered})`;
  write(q);
}

// What a reader of a ticket needs: the full text of every question its
// Questions section points at (agt show, agt brief).
export function ofTicket(board, t) {
  const ids = [...new Set(T.questions(t).map(refOf).filter(Boolean))];
  if (!ids.length) return '';
  const all = new Map(loadAll(board).map((q) => [q.id, q]));
  return ids.map((id) => {
    const q = all.get(id);
    if (!q) return `### Question ${id}\n\nMISSING: no file for ${id} in ${dirOf(board)}`;
    return `### Question ${id} (${stateText(q)})\n\n${q.text}${q.detail ? `\n\n${q.detail.replace(/^#{1,3} /gm, '#### ')}` : ''}${q.answer ? `\n\nOwner's answer: ${q.answer}` : ''}`;
  }).join('\n\n');
}
