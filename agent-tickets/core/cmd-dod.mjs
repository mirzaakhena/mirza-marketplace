// The DoD stage and the owner's words: question, answer, questions, stop,
// propose, dod-verdict, amend, owner, cancel.
import fs from 'node:fs';
import * as B from './board.mjs';
import * as T from './ticket.mjs';
import * as L from './labels.mjs';
import * as QF from './questions.mjs';
import { stateOf, blockers, cancelledBlockers, cancelledHow, pausedBoard } from './state.mjs';
import { role, ownTicket } from './roles.mjs';
import { labelAnswers, textArg, gateConditions } from './cmd-board.mjs';
import { isWave } from './wave.mjs';
import { die, today, minute, parseArgs, gitTry } from './util.mjs';

const say = (...lines) => console.log(lines.filter((l) => l !== null && l !== undefined && l !== '').join('\n'));
const ownerOnly = (what) => {
  if (role()) die(`${what} is the owner's, given through the foreman (DOD-23, OWN-10); not the ${role()}'s`, 6);
};
const words = (opt) => T.oneLine(opt.words) || die('the owner\'s words are needed, as said: --words "<owner\'s words>" (OWN-9)');

// Assumption QG1JHC: OPEN-19. The tool writes the Review section from the
// reviewer's verdicts and the owner's choices, and the answers in Questions
// from the foreman's agt answer; no agent edits either by hand. Each entry
// starts with its local date and time (YYYY-MM-DD HH:MM); entries written
// before carry the date only, and readers take both.
export function review(t, head, notes = []) {
  T.appendTo(t, 'Review', [`- ${minute()} ${head}`, ...notes.map((n) => `  - ${T.oneLine(n)}`)].join('\n'));
}

// TEST-15, LIFE-T26: why a ticket stopped, written in its Questions as a
// [stopped] entry; the owner's decision goes under it. The caller holds the
// board lock.
export function recordStop(board, id, text) {
  const t = B.get(board, id);
  const qs = T.questions(t);
  qs.push({ n: qs.reduce((m, q) => Math.max(m, q.n), 0) + 1, status: 'stopped', text: `${T.oneLine(text)} (${today()})`, sub: [] });
  T.writeQuestions(t, qs);
  B.save(board, t);
}

// DOD-21: the seal is the fingerprint of the sealed sections, in the log.
export function seal(board, t, by) {
  const print = T.sealPrint(t);
  B.log(board, t.id, 'seal', { print, via: by });
  if (t.status === 'todo') t.fm.ready = true; // DOD-3, OPEN-10
  return print;
}

// MODE-2: a fast ticket's contract is the Request and two fixed lines, the
// same for every ticket, so it is sealed the moment the ticket is in todo.
// Assumption F4STDW: the fixed lines are in the project language when that is
// Indonesian, else in English; settings.json fast_done_when (a list) and
// fast_out_of_scope replace them, for another language or other lines.
const FIXED = {
  id: { done: ['Alur utamanya jalan dan satu tesnya hijau.', 'Pemeriksaan proyek lolos.'], out: 'Selain alur utama itu: kasus pinggir, perapian, dan masalah lain yang ditemukan di jalan.' },
  en: { done: ['The main path works and its one test is green.', 'The project\'s checks pass.'], out: 'Everything beside that main path: edge cases, polish, and other problems met on the way.' },
};
export function sealFast(board, t) {
  const st = board.settings;
  const fixed = FIXED[/indonesia/i.test(st.language) ? 'id' : 'en'];
  t.sections['Done when'] ||= (st.fast_done_when.length ? st.fast_done_when : fixed.done).map((l) => `- [ ] ${l}`).join('\n');
  t.sections['Out of scope'] ||= st.fast_out_of_scope || fixed.out;
  delete t.sections['Pause note'];
  B.log(board, t.id, 'propose', { quick: 'fast' });
  const print = seal(board, t, 'mode');
  B.save(board, t);
  return [`SEALED ${t.id} ${print}`, t.status === 'todo' ? `READY ${t.id}: the foreman starts it` : `CONTINUE ${t.id}: the work goes on under the amended contract`];
}

// ----- a question on a ticket, which then waits for the answer (LIFE-T4, LIFE-T13) -----

// agt question new --ticket <id>: its worker's, or the foreman's for what
// the owner must decide about a ticket whose blocker was cancelled (AGT-F21),
// wherever that ticket stands.
function askOnTicket(board, id, { text, detail, opt }) {
  B.withLock(board, 'board', () => {
    const t = B.get(board, id);
    ownTicket(board, t);
    const fast = stateOf(board, t).fast;
    if (role() === 'worker' && fast) die(`${t.id} is a fast ticket: nothing in it waits for the owner. Take the sensible choice, write it as one Assumption line in the code, and go on (MODE-8)`);
    if (!role() && !B.CLOSED.includes(t.status) && cancelledBlockers(board, t).length) {
      // CSSG8T: allowed in any open status
    } else if (fast) {
      die(`${t.id} is a fast ticket: it waits for no answer (MODE-8). A question worth keeping stands alone: agt question new "<question>" --detail ...`);
    } else if (t.status === 'todo') {
      if (t.fm.ready) die(`${t.id} is ready: its DoD stage is over`);
    } else if (t.status === 'in_progress') {
      // DOD-18: in the work stage only a Gap about money, data or access waits for the owner.
      if (!opt.gap) die('in the work stage a business choice inside the ticket becomes an Assumption label and work goes on (LBL-20); only a Gap about money, data or access waits for the owner: write the Gap label in the code, then agt question new "<question>" --ticket <id> --gap <its id> (DOD-18)');
    } else die(`${t.id} is in ${t.status}; questions are asked in the DoD stage (todo) or, for a Gap, in in_progress`);
    if (opt.gap !== undefined && !QF.QID.test(opt.gap)) die(`--gap takes the 6-character id of the Gap label`);
    // §126, OWN-21: the text goes to questions/<id>; the ticket gets a reference.
    // Assumption H4T6XB: a Gap whose question is on the board already (the
    // foreman recorded it, or another ticket asked it) is not written again:
    // the ticket waits on that file and joins its tickets. An answered one
    // is refused with the answer, since there is nothing left to wait for.
    let file = opt.gap ? QF.find(board, opt.gap) : null;
    if (file && file.answered) die(`question ${file.id} is answered already: ${file.answer}. Write the Decision label (LBL-8); the ticket waits for nothing`);
    const qs = T.questions(t);
    if (file && qs.some((q) => q.status === 'open' && QF.refOf(q) === file.id)) die(`${t.id} waits on question ${file.id} already`);
    if (file) QF.addTickets(board, file, [t.id]);
    else file = QF.create(board, { text, detail, gap: opt.gap || null, tickets: [t.id] });
    const n = qs.reduce((m, q) => Math.max(m, q.n), 0) + 1;
    qs.push({ n, status: 'open', text: QF.refText(file.id), sub: [] });
    T.writeQuestions(t, qs);
    B.save(board, t);
    B.log(board, t.id, 'question', { n, id: file.id, gap: opt.gap });
    say(`ASKED ${t.id} Q${n} question ${file.id}: the ticket waits for the owner's answer; the foreman brings it (agt questions)`, `FILE ${file.file}`);
  });
}

// ----- question: record, read, link to tickets (§126) -----

const QUESTION_USAGE = 'usage: agt question new "<question>" [--ticket <id>] [--detail "<situation, options, recommendation>"|-] [--gap <labelId>]  |  agt question ls  |  agt question show <id>  |  agt question ticket <id> <ticket...>|none --words "<owner\'s words>"';
export function question(argv) {
  const { pos, opt } = parseArgs(argv, { values: ['gap', 'detail', 'words', 'ticket'] });
  const board = B.openBoard();
  const [sub, ...rest] = pos;
  if (sub === 'ls' || sub === undefined) {
    const all = QF.loadAll(board);
    return say(...(all.length ? all.map((q) => `${q.id} [${QF.stateWord(q)}] ${q.text}`) : ['NONE']));
  }
  if (sub === 'show') {
    const q = QF.find(board, rest[0]) || die(`no question ${rest[0] || '<id>'} (agt question ls)`);
    return say(`QUESTION ${q.id}: ${QF.stateText(q)}`, `FILE ${q.file}`, q.text, q.detail, q.answer ? `Owner's answer: ${q.answer}` : null);
  }
  if (sub === 'new') {
    // The worker's one form: a question on its own ticket (OWN-22).
    if (role() && !(role() === 'worker' && opt.ticket)) die(role() === 'worker' ? 'a worker asks on its own ticket: agt question new "<question>" --ticket <id>. Nothing was changed.' : `a question from the conversation is the foreman's; the ${role()} names it in its report. Nothing was changed.`, 6);
    const text = T.oneLine(rest.join(' ')) || die(QUESTION_USAGE);
    const detail = opt.detail === undefined ? '' : textArg(opt.detail);
    if (opt.ticket !== undefined) return askOnTicket(board, opt.ticket, { text, detail, opt });
    return B.withLock(board, 'board', () => {
      let gap = null;
      if (opt.gap !== undefined) {
        const c = L.check(board.root, { answered: labelAnswers(board) });
        const l = c.queue.find((x) => x.id === opt.gap && x.kind === 'Gap');
        if (!l) die(`no open Gap label ${opt.gap} in the code of the main tree (agt labels): --gap names an existing, unanswered Gap; leave it out for a question with no code`);
        const asked = gapQuestion(board, opt.gap);
        if (asked) die(`Gap ${opt.gap} is asked already as ${asked.t.id} Q${asked.q.n}; answer that one`);
        gap = opt.gap;
      }
      const q = QF.create(board, { text, detail, gap });
      say(`QUESTION ${q.id} recorded: it waits for the owner's answer (agt questions)`, `FILE ${q.file}`);
    });
  }
  if (sub === 'ticket') {
    ownerOnly('whether an answer becomes a ticket');
    const [id, ...ids] = rest;
    if (!id || !ids.length) die(QUESTION_USAGE);
    return B.withLock(board, 'board', () => {
      const q = QF.find(board, id) || die(`no question ${id} (agt question ls)`);
      if (!q.answered) die(`question ${id} is not answered yet: the answer comes first (agt answer ${id} "<owner's words>")`);
      // Assumption N6RC3J: §126. "none" is the owner's decision, so it needs
      // their words; linking tickets that exist does not. A link adds to the
      // tickets named before and takes a "none" back.
      if (ids.length === 1 && ids[0] === 'none') {
        const said = words(opt);
        if (q.live.length) die(`question ${id} has ticket ${q.live.join(', ')} already; cancel a ticket the owner no longer wants (agt cancel)`);
        QF.setNone(board, q);
        B.boardLog(board, 'question-ticket', { id, none: true, words: said });
        // No ticket means no worker who would write the Decision label (LBL-8).
        const gap = q.gap && L.scan(board.root).labels.find((l) => l.id === id && l.kind === 'Gap');
        return say(`QUESTION ${id}: no ticket needed`, gap ? `DECISION-DUE ${id}: the Gap label still stands at ${gap.at}, and no ticket will replace it with its Decision label (LBL-8): tell the owner, or have a light ticket write it` : null);
      }
      const found = ids.flatMap((x) => x.split(',')).filter(Boolean).map((x) => {
        const t = B.findTicket(board, x);
        if (t.status === 'cancel') die(`${t.id} is cancelled: it cannot hold the answer of question ${id}; name a ticket that will be worked, or write a new one`);
        return t.id;
      });
      QF.addTickets(board, q, found);
      B.boardLog(board, 'question-ticket', { id, tickets: found, words: opt.words ? T.oneLine(opt.words) : undefined });
      say(`QUESTION ${id}: ticket ${q.tickets.join(', ')}`);
    });
  }
  die(QUESTION_USAGE);
}

// ----- questions: one list for the owner, each item by its id (OWN-10, OPEN-7, §121) -----

// The list holds the open ticket questions, the owner's choices (DoD after
// two round trips, two rejections, a raised light ticket's DoD, a stopped
// ticket), the open owner queue in the code and the
// milestone gates waiting. c: a label check already made (the viewer passes
// its cached scan). §121: no numbers; every item carries one stable id
// (it.id), the same in the viewer (copyId), agt questions, agt answer and
// the foreman's messages: the label id for a code label and for a Gap
// asked in a ticket, "<ticket> Q<n>" for a plain ticket question, the
// ticket id for an owner's choice, the milestone id for a gate.
// Assumption DPT39Y: §113. A ticket question asked with --gap <id> (its
// text ends "(Gap <id>)") and the Gap label of that id in the open owner
// queue are one item for the owner: one id (the label's), its text naming
// the ticket and where the label stands. Answering it, by the label id or
// by "<ticket> Q<n>", records both: the ticket's Questions entry and the
// label answer.
const GAP_OF = /\(Gap ([0-9A-Z]{6})\)$/;
export const gapOf = (q) => String(q.text || '').match(GAP_OF)?.[1] || null;
export function ownerItems(board, c = L.check(board.root, { answered: labelAnswers(board) })) {
  const items = [];
  const queued = new Map(c.queue.map((l) => [l.id, l]));
  const merged = new Set();
  // §126: a question file is one item, whichever tickets wait on it.
  const files = QF.loadAll(board);
  const fileIds = new Set(files.map((f) => f.id));
  const waiters = new Map();
  const bornFree = new Set(B.readBoardLog(board).filter((e) => e.event === 'question-new' && !e.tickets).map((e) => e.id));
  for (const t of B.loadAll(board, ['backlog', 'todo', 'in_progress', 'review'])) {
    const s = stateOf(board, t);
    for (const q of s.openQuestions) {
      const fid = QF.refOf(q);
      if (fid && fileIds.has(fid)) {
        (waiters.get(fid) || waiters.set(fid, []).get(fid)).push({ t, n: q.n, fast: s.fast });
        continue;
      }
      const ref = `Q:${t.id}:${q.n}`;
      const gone = fid ? ` (its file is MISSING in .agent-tickets/questions/: restore it, or answer ${t.id} Q${q.n} and the words close the entry)` : '';
      const head = `${t.id} Q${q.n} [${stageOf(t, s.fast)}] ${q.text}${gone}`;
      const g = gapOf(q);
      const l = g && !merged.has(g) ? queued.get(g) : null;
      if (!l) {
        items.push({ id: `${t.id} Q${q.n}`, ref, holds: true, ticket: t.id, title: t.title, q: q.n, ask: `${q.text}${gone}`, text: head });
        continue;
      }
      merged.add(g);
      const lref = `L:${g}`;
      items.push({ id: g, ref, refs: [ref, lref], holds: true, ticket: t.id, title: t.title, q: q.n, ask: q.text, gap: g, at: l.at, text: `${head}; the Gap label stands at ${l.at}` });
    }
    const choice = (ref, text) => items.push({ id: t.id, ref, choice: true, holds: true, on: s.owner, ticket: t.id, title: t.title, words: choiceWords(s.owner, choiceFacts(t, s)), text });
    if (s.owner === 'dod') choice(`O:${t.id}:dod:${s.need}`, `${t.id} DoD not agreed after two round trips (DOD-32): agt owner ${t.id} agree|retry --words "..." (or agt amend)`);
    if (s.owner === 'rejections') choice(`O:${t.id}:rejections:${s.need}`, `${t.id} rejected twice (REV-4): agt owner ${t.id} retry-same|retry-new|accept --words "..."`);
    if (s.owner === 'stopped') choice(`O:${t.id}:stopped:${s.stopped.at}`, `${t.id} stopped [${stageOf(t)}]: ${s.stopped.why}: agt owner ${t.id} retry-same|retry-new --words "..." (or agt amend)`);
    if (s.owner === 'raised-dod') choice(`O:${t.id}:raised-dod:${s.need}`, `${t.id} the reviewer of this ticket raised at land finds its DoD wrong: agt owner ${t.id} keep --words "..." or agt amend`);
  }
  const labelAt = new Map(c.labels.filter((l) => l.kind === 'Gap').map((l) => [l.id, l.at]));
  // Assumption C8WY5E: §126, OWN-25. A question a ticket waits on holds
  // work; another unanswered one waits for the owner without holding any; an
  // answered one stays listed until it has a ticket or the owner said none.
  // A Gap label with a question file is that one item, never a second.
  for (const f of files) {
    const w = waiters.get(f.id) || [];
    // An entry still open in a ticket keeps its question listed, whatever the
    // file says (an answer written by hand or cut off half way).
    const state = w.length ? 'waiting' : QF.stateWord(f);
    if (state === 'ticketed' || state === 'no-ticket') continue;
    // Assumption T5GX9R: §126, LIFE-T27. An unanswered question asked only
    // by tickets the owner cancelled (or that are gone) leaves the list with
    // them; its file stays. One recorded from the conversation, or about a
    // Gap that still stands in main's code, was never theirs alone and stays.
    if (state === 'waiting' && !w.length && f.tickets.length && !f.live.length && !bornFree.has(f.id) && !(f.gap && queued.has(f.id))) continue;
    const first = w[0];
    const at = f.gap ? labelAt.get(f.id) || null : null;
    const on = w.map((x) => `${x.t.id} Q${x.n} [${questionStage(x.t, x.fast)}]`).join(', ');
    items.push({
      id: f.id, ref: `N:${f.id}`, file: f, state, holds: state === 'waiting' && w.length > 0,
      ticket: first ? first.t.id : null, title: first ? first.t.title : null, q: first ? first.n : null,
      gap: f.gap ? f.id : null, at, ask: f.text,
      text: `${on ? `${on} ` : ''}${f.text}${state === 'to-ticket' ? ` => ${f.answer}` : ''}${w.length && f.answered ? ` (its file holds an answer already: ${f.answer}; agt answer ${f.id} "<owner's words>" closes the ticket's entry)` : ''}${at ? `; the Gap label stands at ${at}` : ''}`,
    });
  }
  for (const l of c.queue) if (!merged.has(l.id) && !fileIds.has(l.id)) items.push({ id: l.id, ref: `L:${l.id}`, holds: false, label: l, text: `${l.kind} ${l.id} ${l.at} ${l.text}` });
  const blog = B.readBoardLog(board);
  for (const m of B.milestones(board).filter((x) => x.reached && !x.passed && !isWave(board, x))) {
    const cond = gateConditions(board, m, c, blog);
    const words = gateWords(m, cond);
    items.push({ id: m.id, ref: `G:${m.id}`, holds: false, gate: m.id, title: m.title || '', cond, words, cmd: gateCmd(m.id, cond), text: `${words} ${gateCmd(m.id, cond)}` });
  }
  return items;
}

// Assumption 23JXDZ: a milestone reached whose gate the owner has not
// passed is one item in the owner's list, in "to review" (it holds no
// ticket), ref G:<MS-id>; it leaves the list when agt milestone pass
// records the gate passed. Its words: the milestone, and the three
// conditions of MIL-14 as agt milestone pass checks them.
export const gateWords = (m, { tests, debts, manual }) => `${m.title ? `${m.title} (${m.id})` : m.id}: all tickets done; the gate waits for you. Full tests: ${tests} · Debts due: ${debts} unpaid · Manual checks: ${manual} not reviewed.`;
export const gateCmd = (id, { tests, debts, manual }) => [
  tests !== 'green' ? `agt fulltest ${id}` : null,
  manual ? `agt milestone checked ${id} --words "..."` : null,
  `agt milestone pass ${id} --words "..."${debts ? ' --accept-debts <debt>,...' : ''}`,
].filter(Boolean).join(', then ');

const stageOf = (t, fast = false) => (t.status === 'todo' ? (fast ? 'not started' : 'DoD stage') : t.status === 'review' ? 'review' : 'work stage');
const questionStage = (t, fast) => (t.status === 'todo' ? stageOf(t, fast) : 'work stage');
const choiceFacts = (t, s) => ({ id: t.id, title: t.title, stage: stageOf(t), why: s.stopped?.why || '' });

// Assumption AY3JED: what the owner reads for each owner's choice (the
// viewer's Question tab and Dashboard): the ticket's title and id, what
// happened, and the options in plain words, English like the rest of the
// viewer; the agt command stays in text (the foreman's). The demo builds
// its rows with this too.
export function choiceWords(on, { id, title, stage = 'work stage', why = '' }) {
  const who = `${title || id} (${id})`;
  if (on === 'dod') return `${who}: the worker and the reviewer did not agree on what "done" means after two round trips. Choose: agree to the DoD as it stands, or let the worker write it again with your words (or change the ticket).`;
  if (on === 'rejections') return `${who}: rejected twice. Choose: try again with the same worker, try again with a new worker, or accept as is (the unmet lines become debt).`;
  if (on === 'stopped') return `${who}: stopped in the ${stage}: ${why}. Choose: try again with the same agent, try again with a new one, or change the ticket.`;
  if (on === 'raised-dod') return `${who}: this ticket was raised to a full review, and its reviewer finds its DoD wrong. Choose: keep the DoD as it is, or change the ticket.`;
  return who;
}

// Assumption PG5BBP: the owner's list in groups, in the order it is shown
// (§126): "holds" (the owner's choices and the open questions a ticket waits
// on), "waiting" (open questions no ticket waits on), "toTicket" (answered,
// not yet a ticket and not said to need none), and "review" (the open owner
// queue in the code: an Assumption, a Recommendation, a Gap nobody asked;
// and a milestone gate waiting for the owner, 23JXDZ).
export const groupOf = (it) => (it.holds ? 'holds' : !it.file ? 'review' : it.state === 'to-ticket' ? 'toTicket' : 'waiting');
export const ownerGroups = (items) => {
  const g = { holds: [], waiting: [], toTicket: [], review: [] };
  for (const it of items) g[groupOf(it)].push(it);
  return g;
};
export const groupCounts = (g) => `${g.holds.length} hold work${g.waiting.length ? `, ${g.waiting.length} more waiting for an answer` : ''}${g.toTicket.length ? `, ${g.toTicket.length} answered and not yet a ticket` : ''}, ${g.review.length} to review`;

// The open ticket question that asks about Gap <id> (asked with --gap), if any.
export function gapQuestion(board, id) {
  for (const t of B.loadAll(board, ['todo', 'in_progress', 'review'])) {
    const q = T.questions(t).find((x) => x.status === 'open' && gapOf(x) === id);
    if (q) return { t, q };
  }
  return null;
}

// One line per item for agt questions: its id, then what it is (the id
// is not said twice when the text starts with it).
const itemLine = (it) => `${it.id}: ${it.text.startsWith(`${it.id} `) ? it.text.slice(it.id.length + 1) : it.text}`;

export function questions() {
  const board = B.openBoard();
  const items = ownerItems(board);
  if (!items.length) return say('NONE');
  const { holds, waiting, toTicket, review } = ownerGroups(items);
  say(
    ...(holds.length ? [`HOLDS WORK ${holds.length}: a ticket waits on each; put these to the owner first`, ...holds.map(itemLine)] : []),
    ...(waiting.length ? [`WAITING FOR YOUR ANSWER ${waiting.length}: questions no ticket waits on`, ...waiting.map(itemLine)] : []),
    ...(toTicket.length ? [`ANSWERED, NOT YET A TICKET ${toTicket.length}: record the owner's choice with agt question ticket <id> <ticket...>|none`, ...toTicket.map(itemLine)] : []),
    ...(review.length ? [`TO REVIEW ${review.length}: labels in the code${review.some((it) => it.gate) || board.settings.mode !== 'fast' ? ' and milestone gates' : ''}; they hold no work`, ...review.map(itemLine)] : []),
    `TOTAL ${items.length}`,
    'Name each item by its id, as given here; agt answer <id> "<owner\'s words>"; the whole text of a question: agt question show <id>',
  );
}

// ----- answer (OWN-9, TKT-14) -----

export function answer(argv) {
  const { pos } = parseArgs(argv);
  const board = B.openBoard();
  if (role()) die('answers are the owner\'s, recorded by the foreman', 6);
  B.withLock(board, 'board', () => {
    const { ref, rest } = answerRef(board, pos);
    const said = T.oneLine(rest.join(' '));
    const [kind, a, b] = ref.split(':');
    if (kind === 'G') die(`${a} is the gate of a milestone: the owner passes it with agt milestone pass ${a} --words "${said || '...'}" (agt milestone show ${a} lists what it waits for)`);
    if (kind === 'O') {
      const t = B.get(board, a);
      const s = stateOf(board, t);
      if (s.owner) die(`${t.id} names the owner's choice for that ticket: owner choices are recorded with agt owner ${t.id} <choice> --words "${said || '...'}" (the choices are in agt questions)`);
      const open = s.openQuestions.map((q) => QF.refOf(q) || `${t.id} Q${q.n}`);
      die(open.length ? `${t.id} waits on its questions: name one by its id, ${open.join(', ')}: agt answer ${open[0]} "<owner's words>"` : `${t.id} waits for no answer from the owner (agt questions)`);
    }
    if (!said) die('the owner\'s words are needed, as said (OWN-9)');
    // §126: a question file is answered in its file, also when it was named
    // by "<ticket> Q<n>" of a ticket that waits on it.
    const fid = kind === 'N' ? a : kind === 'Q' ? QF.refOf(T.questions(B.get(board, a)).find((x) => x.n === Number(b)) || {}) : null;
    // An entry whose question file is gone is closed like an entry from before §126.
    const orphans = kind === 'L' && !QF.find(board, a) ? B.loadAll(board, ['backlog', 'todo', 'in_progress', 'review']).flatMap((t) => T.questions(t).filter((x) => x.status === 'open' && QF.refOf(x) === a).map((x) => ({ t, n: x.n }))) : [];
    if (orphans.length) return say(...orphans.map((o) => answerQuestion(board, B.get(board, o.t.id), o.n, said)));
    if (fid && QF.find(board, fid)) return say(answerFile(board, fid, said));
    // DPT39Y: a Gap asked in a ticket is one item; its answer goes to both places.
    const answered = labelAnswers(board);
    const labelAnswer = (id, via) => {
      if (answered.has(id)) return null;
      B.boardLog(board, 'label-answer', { id, words: said, via });
      return `ANSWERED label ${id}: a Decision label with the same id replaces it where it stands (LBL-8, LBL-22)`;
    };
    // Assumption E842B8: an answer to a label in the owner queue is kept on
    // the board log until a worker writes the Decision label in its place;
    // agt labels shows it as ANSWERED meanwhile.
    if (kind === 'L') {
      const partner = gapQuestion(board, a);
      if (!partner && !L.scan(board.root).labels.some((l) => l.id === a)) die(`no label ${a} in the code`);
      if (!partner) {
        B.boardLog(board, 'label-answer', { id: a, words: said });
        return say(`ANSWERED label ${a}: a Decision label with the same id replaces it where it stands (LBL-8, LBL-22)`);
      }
      return say(labelAnswer(a, `Q:${partner.t.id}:${partner.q.n}`), answerQuestion(board, partner.t, partner.q.n, said));
    }
    const t = B.get(board, a);
    const q = T.questions(t).find((x) => x.n === Number(b));
    const out = answerQuestion(board, t, Number(b), said);
    const g = q && gapOf(q);
    say(out, g ? labelAnswer(g, `Q:${t.id}:${q.n}`) : null);
  });
}

// §126, OWN-23, OWN-26: the owner's words go into the question's file; every
// open ticket entry that points at it is closed with a pointer to it (the
// words are not copied), and a Gap's answer is also kept as a label answer
// until the Decision label stands in the code (LBL-8), which may still be in
// a worktree now. The caller holds the board lock.
function answerFile(board, id, said) {
  const f = QF.find(board, id) || die(`no question ${id} (agt question ls)`);
  // Answered already, with a ticket entry still open: the recorded answer
  // stands and the entries are closed (a half-done answer is finished).
  const before = !!f.answered;
  if (before && !B.loadAll(board, ['backlog', 'todo', 'in_progress', 'review']).some((t) => T.questions(t).some((q) => q.status === 'open' && QF.refOf(q) === id))) die(`question ${id} is already answered: ${f.answer}`);
  if (!before) QF.recordAnswer(board, f, said);
  if (!B.readBoardLog(board).some((e) => e.event === 'question-answer' && e.id === id)) B.boardLog(board, 'question-answer', { id, words: said });
  if (f.gap && !labelAnswers(board).has(id)) B.boardLog(board, 'label-answer', { id, words: said, via: `N:${id}` });
  const out = [before ? `ANSWERED question ${id} already, its recorded answer stands: ${f.answer}` : `ANSWERED question ${id}`];
  for (const t of B.loadAll(board, ['backlog', 'todo', 'in_progress', 'review'])) {
    const qs = T.questions(t);
    const open = qs.filter((q) => q.status === 'open' && QF.refOf(q) === id);
    if (!open.length) continue;
    for (const q of open) {
      q.status = 'answered';
      q.sub.push(`→ answered ${f.answered} in question ${id}`);
    }
    T.writeQuestions(t, qs);
    B.save(board, t);
    for (const q of open) B.log(board, t.id, 'answer', { n: q.n, id, words: said });
    const left = qs.filter((x) => x.status === 'open').length;
    const about = cancelledBlockers(board, t).some((c) => c.asked === id);
    out.push(`ANSWERED ${t.id} Q${open.map((q) => q.n).join(' Q')}${left ? `; ${left} question(s) still open` : about ? `; now record it: ${cancelledHow(t.id)}` : `; its worker continues${t.status === 'in_progress' ? ', writing a Decision label where the answer takes effect (TKT-14)' : ''}${pausedBoard(board) ? ' after agt resume (the board is paused)' : ''}`}`);
  }
  if (!f.live.length && !f.none) out.push(`OFFER ${id}: no ticket holds this answer. If it means work, ask the owner first whether it becomes a ticket now or later; record the choice: agt question ticket ${id} <ticket...> or agt question ticket ${id} none --words "<owner's words>" (later: record nothing, it stays listed)`);
  return out.join('\n');
}

// §121: which item an answer names, by its id as agt questions gives it:
// a label id (6 characters), "<ticket> Q<n>" (two words or one with a
// space), a ticket id alone (an owner's choice), a milestone id (a gate).
// A number alone is refused: questions have no numbers.
// Assumption 2GB9ZN: §121. "<ticket> <n>" without the Q is still taken as
// "<ticket> Q<n>"; a ticket id alone for a ticket that waits on questions,
// not on a choice, is refused naming its question ids; a 6-character id of
// digits only is a label when the code has a label of that id, else it is
// refused as a number. agt questions prints "<id>: <what it is>", the id
// not repeated when the item's text starts with it.
const ANSWER_USAGE = 'usage: agt answer <id from agt questions> "<owner\'s words>": <labelId> | <ticket> Q<n> (owner choices: agt owner; gates: agt milestone pass)';
function answerRef(board, pos) {
  let [first = '', ...rest] = pos;
  const glued = first.match(/^(\S+)\s+(Q\d+)$/i);
  if (glued) {
    first = glued[1];
    rest = [glued[2], ...rest];
  }
  if (B.MS_ID.test(first)) return { ref: `G:${first}`, rest };
  if (QF.QID.test(first) && QF.find(board, first)) return { ref: `N:${first}`, rest };
  // An all-digit label id is rare but possible: it is a label only when the code has it.
  if (/^[0-9A-Z]{6}$/.test(first) && (!/^\d+$/.test(first) || L.scan(board.root).labels.some((l) => l.id === first))) return { ref: `L:${first}`, rest };
  if (/^\d{1,6}$/.test(first)) die(`questions have no numbers any more (§121): name the item by its id from agt questions: a label id, or "<ticket> Q<n>"; ${ANSWER_USAGE}`);
  if (/^\d{12}/.test(first)) {
    const id = B.findTicket(board, first).id;
    if (/^Q?\d+$/i.test(rest[0] || '')) return { ref: `Q:${id}:${rest[0].replace(/^q/i, '')}`, rest: rest.slice(1) };
    return { ref: `O:${id}`, rest };
  }
  die(ANSWER_USAGE);
}

// Marks a ticket question answered with the owner's words (TKT-14); the
// line to say. The caller holds the board lock.
function answerQuestion(board, t, n, said) {
  const qs = T.questions(t);
  const q = qs.find((x) => x.n === n) || die(`${t.id} has no Q${n}`);
  if (q.status !== 'open') die(`${t.id} Q${n} is already ${q.status}`);
  q.status = 'answered';
  q.sub.push(`→ "${said}" (owner, ${today()})`);
  T.writeQuestions(t, qs);
  B.save(board, t);
  B.log(board, t.id, 'answer', { n: q.n, words: said });
  const left = qs.filter((x) => x.status === 'open').length;
  return `ANSWERED ${t.id} Q${q.n}${left ? `; ${left} question(s) still open` : `; its worker continues${t.status === 'in_progress' ? ', writing a Decision label where the answer takes effect (TKT-14)' : ''}${pausedBoard(board) ? ' after agt resume (the board is paused)' : ''}`}`;
}

// ----- stop (LIFE-T5, LIFE-T6, LIFE-T26) -----

export function stop(argv) {
  const { pos, opt } = parseArgs(argv, { values: ['prerequisite', 'at', 'split', 'stopped'] });
  const board = B.openBoard();
  if (opt.stopped !== undefined) return stopWork(board, pos[0], opt);
  B.withLock(board, 'board', () => {
    const t = B.get(board, pos[0]);
    ownTicket(board, t);
    if (stateOf(board, t).fast) die(`${t.id} is a fast ticket: build what is missing inside it, just enough, and leave the rest out (MODE-8)`);
    if (t.status !== 'todo' || t.fm.ready) die(`${t.id} is not in its DoD stage; a stop is made before the DoD is proposed (DOD-19)`);
    let data;
    if (opt.prerequisite) {
      if (!/\S:\d+/.test(opt.at || '')) die('a prerequisite stop shows its evidence: --at <file:line> (DOD-19)');
      data = { kind: 'prerequisite', why: T.oneLine(opt.prerequisite), at: opt.at };
    } else if (opt.split) data = { kind: 'split', why: T.oneLine(opt.split) };
    else die('usage: agt stop <id> --prerequisite "<what must be in main first>" --at <file:line>  |  agt stop <id> --split "<why it is too big>"  |  (the foreman, in the work stage) agt stop <id> --stopped "<the worker\'s reason>"');
    B.log(board, t.id, 'stop', data);
    say(`STOPPED ${t.id} ${data.kind}: ${data.kind === 'prerequisite' ? 'the foreman puts the prerequisite first (its ticket goes into blocked_by)' : 'the foreman asks the analyst to split it'}`);
  });
}

// LIFE-T26: a worker that cannot go on in the middle of the work stage; the
// foreman records it from its report: the ticket waits for the owner and
// uses no room. Its log event keeps the name `released`, as in older logs.
function stopWork(board, id, opt) {
  if (role()) die(`a stop in the work stage is recorded by the foreman (LIFE-T26): report STOPPED with the reason; not the ${role()}'s. Nothing was changed.`, 6);
  const why = T.oneLine(opt.stopped);
  if (!why || opt.prerequisite || opt.split) die('usage: agt stop <id> --stopped "<the worker\'s reason>"');
  B.withLock(board, 'board', () => {
    const t = B.get(board, id);
    if (t.status !== 'in_progress') die(`${t.id} is in ${t.status}; only a ticket in in_progress takes --stopped (LIFE-T26)`);
    const s = stateOf(board, t);
    if (s.owner === 'stopped') die(`${t.id} is already stopped (${s.stopped.why}); it waits for the owner`);
    if (s.ownerWait) die(`${t.id} already waits for the owner (${s.ownerWait}); put that to the owner first (agt questions)`);
    B.log(board, t.id, 'released', { role: 'worker', agent: s.worker || undefined, stopped: why });
    recordStop(board, t.id, `Worker ${s.worker || ''} stopped: ${why}`.replace('  ', ' '));
    say(`STOPPED ${t.id}: its worker stopped (${why}). The ticket waits for the owner and uses no room meanwhile (agt questions).`);
  });
}

// ----- propose (LIFE-T7, LIFE-T11) -----

// MODE-2: what keeps a ticket under full review in any mode.
export const RISKS = ['money', 'login', 'permission', 'personal-data', 'deletion'];

export function propose(argv) {
  const { pos, opt, all } = parseArgs(argv, { values: ['done-when', 'out-of-scope', 'risk'] });
  const board = B.openBoard();
  B.withLock(board, 'board', () => {
    const t = B.get(board, pos[0]);
    ownTicket(board, t);
    const s = stateOf(board, t);
    // 333KEH: after an amend, a ticket in work proposes its DoD again.
    const amended = t.status === 'in_progress' && s.amendOpen;
    if (s.fast && (t.fm.ready || !['todo', 'in_progress'].includes(t.status) || (t.status === 'in_progress' && !s.amendOpen))) die(`${t.id} is ${t.fm.ready ? 'sealed already: agt start' : `in ${t.status}, and its contract is sealed`}`);
    if (!amended && (t.status !== 'todo' || t.fm.ready)) die(`${t.id} is ${t.fm.ready ? 'already ready' : `in ${t.status}`}; a DoD is proposed in the DoD stage, or in work after the owner's amend`);
    if (s.fast && s.ownerWait) die(`${t.id} waits for the owner (${s.ownerWait}); it is sealed after the answer`);
    if (s.ownerWait) die(`${t.id} waits for the owner (${s.ownerWait}); the DoD is written after the answer (LIFE-T4)`);
    if (s.stop) die(`${t.id} is stopped (${s.stop.kind})`);
    if (blockers(board, t).length) die(`${t.id} waits for ${blockers(board, t).join(', ')} to land first`);
    if (s.proposed) die(`${t.id}: a DoD is already proposed and waits for its reviewer`);
    // MODE-2: no DoD round in fast mode.
    if (s.fast) {
      if (opt['done-when'] !== undefined) t.sections['Done when'] = all['done-when'].map((v) => textArg(v)).join('\n');
      if (opt['out-of-scope'] !== undefined) t.sections['Out of scope'] = textArg(opt['out-of-scope']);
      return say(...sealFast(board, t));
    }
    // Several --done-when flags are several lines, in order (a real board lost all but the last).
    if (opt['done-when'] !== undefined) t.sections['Done when'] = all['done-when'].map((v) => textArg(v)).join('\n');
    if (opt['out-of-scope'] !== undefined) t.sections['Out of scope'] = textArg(opt['out-of-scope']);
    // TKT-5: Done when is lines to tick; Out of scope is the upper bound.
    if (!/^\s*[-*] \[[ xX]\] \S/m.test(T.section(t, 'Done when'))) die('Done when needs lines to tick: "- [ ] <condition, with its depth of proof>" (TKT-5, DOD-15)');
    if (!T.section(t, 'Out of scope')) die('Out of scope is empty: write what is deliberately not done (PRN-1)');
    delete t.sections['Pause note']; // the job it spoke of is done (AGT-56)
    // MODE-2, MODE-3: in balanced mode the worker says what the ticket risks;
    // with none, the DoD holds as written.
    const mode = board.settings.mode;
    let quick = null;
    if (mode === 'balanced' && !t.fm.light && !s.everRaised && !s.full) {
      const risk = String(opt.risk || '').split(',').map((x) => x.trim()).filter(Boolean);
      const bad = risk.filter((x) => x !== 'none' && !RISKS.includes(x));
      if (!risk.length || bad.length || (risk.includes('none') && risk.length > 1)) die(`this board is in ${mode} mode: say what the ticket touches, --risk ${RISKS.join(',')} (those that apply) or --risk none (MODE-2)`);
      if (risk[0] === 'none') quick = mode;
    }
    if (quick) {
      B.log(board, t.id, 'propose', { quick });
      const print = seal(board, t, 'mode');
      B.save(board, t);
      const then = 'its reviewer checks the result only';
      return say(`SEALED ${t.id} ${print}`, amended ? `CONTINUE ${t.id}: ${quick} mode, ${then}; the work goes on under the amended DoD` : `READY ${t.id}: ${quick} mode, ${then}; the foreman starts it`);
    }
    if (!s.reviewed) {
      // DOD-27: a light ticket's DoD holds as soon as it is written.
      B.log(board, t.id, 'propose', { light: true });
      const print = seal(board, t, 'light');
      B.save(board, t);
      return say(`SEALED ${t.id} ${print}`, amended ? `CONTINUE ${t.id}: light ticket, no reviewer; the work goes on under the amended DoD` : `READY ${t.id}: light ticket, no reviewer; the foreman starts it`);
    }
    B.save(board, t);
    // MODE-2: what was answered is kept, to see how often a ticket is called risky.
    B.log(board, t.id, 'propose', { amended: amended || undefined, risk: opt.risk || undefined });
    say(`PROPOSED ${t.id}: its reviewer judges the ${amended ? 'amended ' : ''}DoD against the Request${amended ? '; the work waits for that agreement (DOD-21, DOD-23)' : ''}`);
  });
}

// ----- dod-verdict (LIFE-T8, LIFE-T9, LIFE-T10) -----

export function needReviewer(board, t, s) {
  if (s.fast) die(`${t.id} is a fast ticket: nobody reviews it, its test decides. Nothing was changed.`, 6);
  if (!s.reviewer) die(`no reviewer is recorded for ${t.id}; the foreman records it first: agt agent ${t.id} reviewer <agentId> (AGT-38)`);
  ownTicket(board, t);
}

export function dodVerdict(argv) {
  const { pos, all } = parseArgs(argv, { values: ['note'] });
  const board = B.openBoard();
  const result = pos[1];
  if (!['agree', 'return'].includes(result)) die('usage: agt dod-verdict <id> agree|return --note "<why>"');
  const notes = (all.note || []).map(T.oneLine).filter(Boolean);
  if (!notes.length) die('a DoD verdict says why: --note "<too empty / too full against the Request, and where>" (DOD-13)');
  B.withLock(board, 'board', () => {
    const t = B.get(board, pos[0]);
    const s = stateOf(board, t);
    needReviewer(board, t, s);
    const amended = t.status === 'in_progress' && s.amendOpen;
    if (!s.proposed || !(t.status === 'todo' || amended)) die(`${t.id} has no DoD waiting for a verdict`);
    if (result === 'agree') {
      review(t, amended ? 'Amended DoD agreed' : 'DoD agreed', notes);
      B.log(board, t.id, 'dod-verdict', { result, notes });
      const print = seal(board, t, 'reviewer');
      B.save(board, t);
      return say(`AGREED ${t.id}`, `SEALED ${t.id} ${print}`, amended ? `CONTINUE ${t.id}: back to its worker ${s.worker || ''}; the work goes on under the amended DoD`.replace('  ', ' ') : `READY ${t.id}: the foreman starts it`);
    }
    review(t, `${amended ? 'Amended DoD' : 'DoD'} returned (${s.dodReturns + 1}/2)`, notes);
    B.save(board, t);
    B.log(board, t.id, 'dod-verdict', { result, notes });
    say(s.dodReturns + 1 >= 2 ? `OWNER ${t.id} dod: two round trips without agreement; the foreman brings it to the owner (DOD-32)` : `RETURNED ${t.id} 1/2: the same worker revises the DoD`);
  });
}

// ----- amend (DOD-23, DOD-24, DOD-33, LIFE-T22) -----

// Assumption 333KEH: LIFE-7, LIFE-T22. An amend opens the sealed sections
// for writing (agt write: the analyst rewrites Request and How to
// reproduce, the worker Done when and Out of scope) until the seal is taken
// again. A ticket in todo loses ready and goes through its DoD stage again.
// A ticket in work (in_progress, or review, which goes back to in_progress)
// has its worker propose the DoD again (agt propose); with a reviewer the
// work waits until that reviewer agrees it (DOD-21, DOD-23), and submit is
// refused meanwhile; a light ticket is sealed when its worker proposes it,
// or at submit. A landed ticket goes back to todo, to its DoD stage with the
// same worker: its earlier work stays in main, and the change is built on
// top of main in a new worktree once the DoD is agreed (agt start). If its
// milestone's gate has passed, it moves to the next milestone (MIL-11).
export function amend(argv) {
  const { pos, opt } = parseArgs(argv, { values: ['words'] });
  ownerOnly('an amend');
  const board = B.openBoard();
  const said = words(opt);
  B.withLock(board, 'board', () => {
    const t = B.get(board, pos[0]);
    const s = stateOf(board, t);
    if (t.status === 'cancel') die(`${t.id} is cancelled; what the owner wants now is a new ticket`);
    if (!s.seal) die(`${t.id} is not sealed yet: its contract is still written with agt write, no amend needed`);
    const qs = T.questions(t);
    qs.push({ n: qs.reduce((m, q) => Math.max(m, q.n), 0) + 1, status: 'amend', text: `Owner amended the contract: "${said}" (${today()})`, sub: [] });
    T.writeQuestions(t, qs);
    t.fm.ready = false;
    const from = t.status;
    const to = from === 'review' ? 'in_progress' : from === 'done' ? 'todo' : from;
    const out = [];
    if (from !== 'done') out.push(B.intoNextWave(board, t));
    else {
      const ms = B.milestones(board).find((m) => m.id === t.fm.milestone);
      if (ms?.passed) {
        t.fm.milestone = B.resolveMilestone(board, 'next');
        out.push(`MILESTONE ${t.id} ${t.fm.milestone}: ${ms.closed ? 'its wave is closed' : 'its milestone\'s gate had passed'}, so it goes to the next one (MIL-11)`);
      }
    }
    B.save(board, t, to);
    B.log(board, t.id, 'amend', { words: said, from, milestone: from === 'done' ? t.fm.milestone : undefined });
    const fast = stateOf(board, t).fast;
    const resealed = fast ? (to === 'todo' ? `by the foreman, agt propose ${t.id}, once the analyst has rewritten what the amend changes (agt next: SEAL)` : 'at submit') : to === 'todo' ? (s.dodReviewed ? 'when its reviewer agrees the DoD' : 'when its worker proposes the DoD')
      : s.dodReviewed ? 'when its reviewer agrees the amended DoD (agt propose, then agt dod-verdict); the work waits for it' : 'when its worker proposes the DoD again, or at submit';
    say(`AMENDED ${t.id}: the sealed sections may be edited now (agt write ${t.id} "<section>" ...): Request and How to reproduce by the analyst${fast ? '' : ', Done when and Out of scope by the worker'}`,
      board.settings.mode === 'fast' && !fast ? `OLD-WAY ${t.id}: it was agreed with a reviewer and is again; run agt brief --role foreman for how (MODE-3)` : null,
      ...out,
      from === 'done' ? `REOPENED ${t.id} todo: its earlier work stays in main; ${fast ? 'once it is sealed again' : 'the DoD stage runs again, then'} the change is built on top of main in a new worktree (agt start)` : null,
      `BACK ${t.id} ${to} to its worker ${s.worker || '(none recorded)'}; the seal is taken again ${resealed}`);
  });
}

// ----- owner choices (REV-21, DOD-32, OPEN-21, OPEN-25, OPEN-26) -----

// Assumption HA43B4: OPEN-26. After two DoD round trips the owner chooses
// agree (the DoD as written is sealed) or retry (two more round trips, with
// the owner's words for the worker); after two rejections retry-same,
// retry-new or accept (REV-21). OPEN-21: when the reviewer of a raised light
// ticket finds its DoD wrong, the owner chooses keep (judge it as sealed)
// or amends it.
// Assumption KM5469: OPEN-25 and OPEN-24. Accepted as is means passed: the
// ticket lands. The unmet Done when lines are written in its Review and on
// the board log as accepted debt, reported by agt labels and at the
// milestone gate until a `TechDebt Shortcut <milestone>: ...` label naming
// the ticket stands where the gap is.
// Assumption S4H8N8: TEST-15, LIFE-T26. A stopped ticket (two test
// timeouts, or a worker that cannot go on) gets retry-same (the same agent
// goes on) or retry-new (a new one), or the owner amends it. Either way the
// ticket stays where it stood; a ticket stopped in review is its reviewer's
// again, and retry-new there asks for a new reviewer.
const CHOICES = { dod: ['agree', 'retry'], rejections: ['retry-same', 'retry-new', 'accept'], 'raised-dod': ['keep'], stopped: ['retry-same', 'retry-new'] };

export function owner(argv) {
  const { pos, opt } = parseArgs(argv, { values: ['words', 'unmet'] });
  ownerOnly('this choice');
  const board = B.openBoard();
  const said = words(opt);
  const choice = pos[1];
  B.withLock(board, 'board', () => {
    const t = B.get(board, pos[0]);
    const s = stateOf(board, t);
    const allowed = t.status === 'cancel' ? null : CHOICES[s.owner];
    if (!allowed) die(`${t.id} waits for no owner's choice${s.ownerWait === 'question' ? ' (its open questions are answered with agt answer)' : ''}`);
    if (!allowed.includes(choice)) die(`${t.id} waits for the owner on ${s.owner}: choose ${allowed.join(' | ')}`);
    review(t, `Owner chose ${choice}: "${said}"`);
    const data = { choice, words: said };
    let to = t.status;
    const out = [];
    if (s.owner === 'stopped') {
      out.push(B.intoNextWave(board, t));
      const role = t.status === 'review' ? 'reviewer' : 'worker';
      const qs = T.questions(t);
      qs.filter((q) => q.status === 'stopped').at(-1)?.sub.push(`→ owner chose ${choice}: "${said}" (owner, ${today()})`);
      T.writeQuestions(t, qs);
      B.log(board, t.id, 'owner', { ...data, on: 'stopped', role });
      out.push(`CONTINUE ${t.id}: ${choice === 'retry-same' ? `the same ${role} ${s[role] || ''} goes on` : `a new ${role} goes on (agt next says so)`}; the timeout count starts again`.replace('  ', ' '));
    } else if (choice === 'agree') {
      B.log(board, t.id, 'owner', data);
      out.push(`SEALED ${t.id} ${seal(board, t, 'owner')}`, t.status === 'todo' ? `READY ${t.id}` : `CONTINUE ${t.id}: the work goes on under the amended DoD`);
    } else if (choice === 'retry') {
      B.log(board, t.id, 'owner', data);
      out.push(`RETRY ${t.id}: the same worker revises the DoD with the owner's words; two more round trips`);
    } else if (choice === 'keep') {
      B.log(board, t.id, 'owner', data);
      out.push(`KEEP ${t.id}: its reviewer judges against the sealed DoD`);
    } else if (choice === 'accept') {
      const unmet = opt.unmet ? opt.unmet.split(',').map(Number).filter(Boolean)
        : (s.lastReject?.grounds || []).map((g) => g.match(/^done-when:(\d+)$/)?.[1]).filter(Boolean).map(Number);
      const wt = B.worktreeOf(board, t.id);
      // REV-22: what was judged, not the branch's tip: a commit nobody handed
      // over is sent back by land like any change after the accept.
      const commit = s.lastReject?.commit || (wt ? gitTry(wt, 'rev-parse', 'HEAD').out : null);
      const unhanded = wt && commit && L.nonLabelChanges(wt, commit, 'HEAD').length;
      t.fm.passed = true;
      review(t, `Accepted as is; unmet Done when ${unmet.join(', ') || '(none named)'} stay as TechDebt to be labelled (REV-21 c)`);
      B.log(board, t.id, 'owner', { ...data, unmet, commit });
      B.boardLog(board, 'debt', { ticket: t.id, unmet, milestone: t.fm.milestone, words: said });
      out.push(unmet.length ? `PASSED ${t.id}: accepted as is by the owner; it lands once its debt is labelled`
        : `PASSED ${t.id}: accepted as is by the owner; the foreman lands it`,
      unmet.length ? `DEBT ${t.id} Done when ${unmet.join(',')}: its worker ${s.worker || ''} writes TechDebt Shortcut ${t.fm.milestone} labels naming ${t.id}, label lines only, in one commit (agt next says DEBT, then LAND)`.replace('  ', ' ') : null,
      unhanded ? `NOTE ${t.id}: its branch has commits that were never handed over; unless its worker takes them back${unmet.length ? ' in the debt commit' : ''}, land sends it back for one more review before it lands (REV-22)` : null);
    } else {
      to = 'in_progress';
      B.log(board, t.id, 'owner', data);
      out.push(`BACK ${t.id} in_progress: ${choice === 'retry-same' ? `the same worker ${s.worker || ''} fixes it` : 'a new worker fixes it (agt next says so)'}`);
    }
    B.save(board, t, to);
    say(...out);
  });
}

// ----- cancel (§112, LIFE-T27) -----

// The owner no longer wants a ticket that has not landed. Its words are the
// reason, written in Review, the ticket log and the board log. A cancelled
// ticket leaves its milestone, its room and agt next; it blocks nothing.
// Assumption PEK2CY: §112. Nothing of the work is lost by cancelling: the
// worktree is removed only when it holds no uncommitted change (otherwise it
// is kept and named, and agt doctor reports it), and branch agt/<id> is
// deleted only when main holds all of it (otherwise it is kept and named).
// An agent still at work on the ticket is the foreman's to stop.
export function cancel(argv) {
  const { pos, opt } = parseArgs(argv, { values: ['words'] });
  ownerOnly('cancelling a ticket');
  const board = B.openBoard();
  const said = words(opt);
  B.withLock(board, 'board', () => {
    const t = B.get(board, pos[0]);
    if (t.status === 'done') die(`${t.id} has landed; a landed ticket is not cancelled (a change to it is agt amend, or a new ticket)`);
    if (t.status === 'cancel') die(`${t.id} is already cancelled`);
    const s = stateOf(board, t);
    const from = t.status;
    const out = [`CANCELLED ${t.id} (was in ${from})${t.fm.milestone ? `; it leaves ${t.fm.milestone}` : ''}`];
    const wt = B.worktreeOf(board, t.id);
    let keptWt = false;
    if (wt) {
      if (gitTry(wt, '--no-optional-locks', 'status', '--porcelain').out) {
        keptWt = true;
        out.push(`KEPT-WORKTREE ${wt}: it holds uncommitted changes; look at it, then agt doctor --fix or remove it by hand`);
      } else {
        if (gitTry(board.root, 'worktree', 'remove', '--force', wt).code !== 0) fs.rmSync(wt, { recursive: true, force: true });
        gitTry(board.root, 'worktree', 'prune');
        out.push(`REMOVED-WORKTREE ${wt}`);
      }
    }
    const branch = B.branchOf(t.id);
    if (gitTry(board.root, 'rev-parse', '--verify', '--quiet', `refs/heads/${branch}`).code === 0) {
      const merged = gitTry(board.root, 'merge-base', '--is-ancestor', branch, board.settings.main_branch).code === 0;
      if (merged && !keptWt && gitTry(board.root, 'branch', '-D', branch).code === 0) out.push(`REMOVED-BRANCH ${branch}`);
      else out.push(`KEPT-BRANCH ${branch}${merged ? '' : `: it holds commits ${board.settings.main_branch} does not have`}`);
    }
    review(t, `Owner cancelled the ticket (it was in ${from}): "${said}"`);
    B.save(board, t, 'cancel');
    B.log(board, t.id, 'cancelled', { words: said, from });
    B.boardLog(board, 'cancelled', { ticket: t.id, from, milestone: t.fm.milestone || undefined, words: said });
    const ms = t.fm.milestone && B.milestones(board).find((m) => m.id === t.fm.milestone);
    if (ms?.reached && !ms.passed) out.push(`REACHED ${ms.id}: every ticket left in it is done; ${isWave(board, ms) ? 'the closing of the wave follows' : 'its full tests and gate follow'} (agt next)`);
    if (s.working) out.push(`STOP-AGENT ${s.actor} ${s[s.actor]} is still at work on ${t.id}; stop it, its work is no longer wanted`);
    const waiting = B.loadAll(board, ['backlog', 'todo', 'in_progress', 'review']).filter((o) => o.fm.blocked_by.includes(t.id)).map((o) => o.id);
    if (waiting.length) out.push(`WAITING-ON-CANCELLED ${waiting.join(' ')}: ${t.id} in their blocked_by still holds them; the analyst re-examines each (agt next: REEXAMINE, §112)`);
    say(...out);
  });
}
