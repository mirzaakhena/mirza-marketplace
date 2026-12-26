// The parts of the board a page asks for: the server filters, searches,
// sorts and cuts, so a page never loads every row of a board. Pure: the
// real board (server.mjs) and the demo (demo.mjs) give it their rows, so
// both answer the same shape.
//
// Assumption 8PGN4K: a table answers PER rows a page (page=, per= up to
// PER_MAX), a Board column its first COLUMN cards (more=done:60 asks for
// more), whoever asks. Never cut: the questions that hold work, wait for an
// answer or wait for a ticket (the owner must see each), and the open
// tickets of the Dependencies tab (a graph with a part missing says
// something false). The search reads what a row shows, in the page's words, a
// text with its backticks and without them; not its dates.
import { STATUSES } from '../core/board.mjs';
import { ticketOrder } from './snapshot.mjs';

export const PER = 50;
export const PER_MAX = 200;
export const COLUMN = 30;

const whole = (v, max) => (/^\d{1,6}$/.test(v || '') && Number(v) > 0 ? Math.min(Number(v), max) : null);
const wanted = (sp) => (sp.get('q') || '').trim().toLowerCase();
const holds = (q, ...fields) => {
  const text = fields.flat().filter((x) => x !== null && x !== undefined).join(' ').replace(/\s+/g, ' ').toLowerCase();
  return text.includes(q) || text.replaceAll('`', '').includes(q);
};
const tally = (rows, of, keys) => Object.fromEntries(keys.map((k) => [k, rows.filter((r) => of(r) === k).length]));

// One page of rows. A page past the end (rows went away) is the last one.
export function pageOf(rows, sp, key = 'page') {
  const per = whole(sp.get('per'), PER_MAX) || PER;
  const pages = Math.max(1, Math.ceil(rows.length / per));
  const page = Math.min(whole(sp.get(key), 999999) || 1, pages);
  return { rows: rows.slice((page - 1) * per, page * per), page, pages, per, found: rows.length };
}

// ----- Board and Dependencies -----

// The board's head and the first cards of every column, in the Board's
// order; counts are of every ticket the search finds. cards=0: the head
// only, for the tabs that show no card.
export function boardPage(state, sp) {
  const q = wanted(sp);
  const { tickets: all, ...head } = state;
  const found = q ? all.filter((t) => t.title.toLowerCase().includes(q) || t.id.includes(q)) : all;
  const more = Object.fromEntries((sp.get('more') || '').split(',').map((x) => x.split(':')).map(([s, n]) => [s, whole(n, 999999)]));
  const sorted = sp.get('cards') === '0' ? [] : ticketOrder(found, state.milestones.find((m) => m.current)?.id);
  return {
    ...head, total: all.length, atWork: all.filter((t) => t.working).length, column: COLUMN,
    counts: tally(found, (t) => t.status, STATUSES),
    tickets: STATUSES.flatMap((s) => sorted.filter((t) => t.status === s).slice(0, more[s] || COLUMN)),
  };
}

// The open tickets, and the tickets not done they wait for.
export function depsPart(state) {
  const open = state.tickets.filter((t) => ['todo', 'in_progress', 'review'].includes(t.status));
  const named = new Set(open.flatMap((t) => t.blockedBy));
  const shown = state.tickets.filter((t) => open.includes(t) || (named.has(t.id) && t.status !== 'done'));
  return { tickets: shown.map(({ id, status, title, phase, phaseText, blockedBy, rank }) => ({ id, status, title, phase, phaseText, blockedBy, rank })) };
}

// ----- the counts beside the tabs -----

const groupOf = (r) => (r.status === 'open' ? r.group : r.status === 'to-ticket' ? 'toTicket' : 'done');
const GROUPS = ['holds', 'waiting', 'toTicket', 'review', 'done'];
export function countsPart(labels, questions) {
  const kinds = {};
  for (const l of labels) kinds[l.kind] = (kinds[l.kind] || 0) + 1;
  return { labels: kinds, questions: tally(questions, groupOf, GROUPS) };
}

// ----- the tables -----

// total: the rows of the open filters; found: those the search keeps.
export function ticketsPage(all, sp) {
  const q = wanted(sp);
  const st = sp.get('st');
  const kept = all.filter((t) => (sp.get('rej') !== '1' || t.rejected > 0) && (sp.get('lb') !== '1' || t.landBacks > 0));
  const rows = STATUSES.includes(st) ? kept.filter((t) => t.status === st) : kept;
  const hits = q ? rows.filter((t) => holds(q, t.id, t.title, t.type, t.light ? 'light' : null, t.milestone, t.phaseText, t.working ? `${t.working.role} at work` : null)) : rows;
  return { ...pageOf(hits, sp), total: rows.length, all: kept.length, counts: tally(kept, (t) => t.status, STATUSES) };
}

const LABEL_ORDER = { overdue: 0, due: 1, later: 2, planned: 3, accepted: 4, queue: 0, answered: 1, decided: 2 };
// The words the page shows for a status (app.js STATUS_WORDS, labelStatus).
const STATUS_WORDS = { queue: 'waiting for you', due: 'due now', accepted: 'accepted for good', 'to-ticket': 'answered, no ticket yet' };
const byPlace = new Intl.Collator(undefined, { numeric: true });
export function labelsPage(all, sp) {
  const q = wanted(sp);
  const kind = sp.get('kind');
  const rows = kind ? all.filter((l) => l.kind === kind) : all;
  const hits = q ? rows.filter((l) => holds(q, l.id, l.origin, l.debt, l.layer, l.milestone, l.text, l.words, STATUS_WORDS[l.status] || l.status, l.at, l.refs, l.tickets)) : [...rows];
  hits.sort((a, b) => (LABEL_ORDER[a.status] ?? 9) - (LABEL_ORDER[b.status] ?? 9) || byPlace.compare(a.at, b.at));
  return { ...pageOf(hits, sp), total: rows.length };
}

// The Kind column: a code label says its kind (Assumption, Gap, ...); a
// ticket question about a Gap says so.
const Q_KIND = { question: 'ticket question', choice: 'your choice', label: 'code label', gate: 'milestone gate' };
const kindWords = (r) => (r.file ? (r.gap ? 'question (Gap)' : 'question') : r.kind === 'label' && r.name && !r.name.startsWith('label ') ? `${r.name.split(' ')[0]} label` : r.gap ? 'ticket question (Gap)' : Q_KIND[r.kind] || r.kind);
// rows: what is never cut, then a page of the labels to review (rpage),
// then a page of what was answered (page). counts: of what the search keeps.
export function questionsPage(all, sp) {
  const q = wanted(sp);
  const hits = q ? all.filter((r) => holds(q, r.copyId, r.name, STATUS_WORDS[r.status] || r.status, kindWords(r), r.ticket, r.title, r.where, r.item ?? r.text, r.answer)) : all;
  const of = (...gs) => hits.filter((r) => gs.includes(groupOf(r)));
  const review = pageOf(of('review'), sp, 'rpage');
  const done = pageOf(of('done'), sp);
  const pager = ({ rows, ...p }) => p;
  return {
    rows: [...of('holds', 'waiting', 'toTicket'), ...review.rows, ...done.rows].map((r) => ({ ...r, kindWords: kindWords(r) })),
    total: all.length, found: hits.length, counts: tally(hits, groupOf, GROUPS), review: pager(review), done: pager(done),
  };
}

const agentState = (a) => (a.status === 'idle' && a.context?.retire ? 'toretire' : a.status);
const AGENT_SORTS = {
  role: { dir: 'asc', of: (a) => a.role || null },
  agent: { dir: 'asc', of: (a) => a.agent || null },
  model: { dir: 'asc', of: (a) => a.model || null, measured: true },
  served: { dir: 'desc', of: (a) => (a.served || []).length },
  status: { dir: 'asc', of: (a) => ({ working: 0, idle: 1, toretire: 2, retired: 3 })[agentState(a)] ?? 4 },
  since: { dir: 'desc', of: (a) => a.since || null },
  context: { dir: 'desc', of: (a) => (a.context ? a.context.pct : null), measured: true },
};
// Rows without a value stay at the bottom either way; ties keep their order.
function sortAgents(rows, key, dir) {
  const sort = Object.hasOwn(AGENT_SORTS, key || '') ? AGENT_SORTS[key] : null;
  if (!sort) return rows;
  const sign = (dir === 'asc' || dir === 'desc' ? dir : sort.dir) === 'asc' ? 1 : -1;
  const blank = (v) => v === null || v === undefined || Number.isNaN(v);
  return rows.map((a) => ({ a, v: sort.of(a) })).sort((x, y) => {
    if (blank(x.v) || blank(y.v)) return blank(x.v) - blank(y.v);
    return sign * (typeof x.v === 'number' ? x.v - y.v : byPlace.compare(String(x.v), String(y.v)));
  }).map((x) => x.a);
}
// all: the agents as the board records them; measure(a, worked) adds what
// is read from an agent's transcript (its step, model, context; its time at
// work, the dearest, only with worked). Only the rows of the page are
// measured, and before the cut only what a filter, sort or search needs:
// an idle agent may be "to retire" by its context, the model and the
// context are in no other place.
export function agentsPage(all, sp, measure = (a) => a) {
  const q = wanted(sp);
  const role = ['analyst', 'worker', 'reviewer'].includes(sp.get('role')) ? sp.get('role') : null;
  const hideIdle = sp.get('hideidle') === '1';
  const hideRetired = sp.get('hideretired') === '1';
  const key = sp.get('asort');
  const needsAll = !!q || (Object.hasOwn(AGENT_SORTS, key || '') && AGENT_SORTS[key].measured);
  const needsIdle = hideIdle || hideRetired || key === 'status';
  const rows = all.filter((a) => !role || a.role === role)
    .map((a) => (needsAll || (needsIdle && a.status === 'idle') ? measure(a, false) : a))
    .filter((a) => !(hideIdle && agentState(a) === 'idle') && !(hideRetired && ['retired', 'toretire'].includes(agentState(a))));
  const hits = q ? rows.filter((a) => holds(q, a.agent, a.role, a.model, agentState(a) === 'toretire' ? 'to retire' : a.status === 'working' ? 'at work' : a.status, a.served.flatMap((s) => [s.id, s.title]), a.step?.step)) : rows;
  const cut = pageOf(sortAgents(hits, key, sp.get('adir')), sp);
  return { ...cut, rows: cut.rows.map((a) => measure(a, true)), total: rows.length, counts: { all: all.length, ...tally(all, (a) => a.role, ['analyst', 'worker', 'reviewer']) } };
}
