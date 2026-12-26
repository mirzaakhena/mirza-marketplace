// The Flow tab: the ticket lifecycle diagram of docs/alur-tiket.html (one
// source: read from that file, never copied) and the path one ticket took
// through it, read from its ticket log. Read-only, like everything here.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as B from '../core/board.mjs';
import { stateOf, phase } from '../core/state.mjs';
import { openProject, phaseWords, statusAfter } from './snapshot.mjs';

export const DOC = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'docs', 'alur-tiket.html');
const ms = (t) => (t ? new Date(String(t).replace(' ', 'T')).getTime() : null);

// ----- the diagram -----

const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'", nbsp: ' ' };
const decode = (s) => s.replace(/&(amp|lt|gt|quot|#39|nbsp);/g, (_, k) => ENT[k]);
// A bit of the document's prose as plain pieces: text, bold or code; any
// other tag is dropped (the page builds them as text, never as HTML).
export function pieces(html) {
  const out = [];
  let b = false;
  let code = false;
  for (const part of String(html).split(/(<[^>]+>)/)) {
    const tag = part.match(/^<(\/?)(b|code)>$/);
    if (tag) {
      if (tag[2] === 'b') b = !tag[1];
      else code = !tag[1];
      continue;
    }
    if (part.startsWith('<') || !part) continue;
    out.push({ text: decode(part.replace(/\s+/g, ' ')), ...(b ? { b: true } : {}), ...(code ? { code: true } : {}) });
  }
  return out;
}

// The rules of the document's stylesheet that draw the diagram and its
// legend, each scoped under .flowdoc; the page's theme gives their colours.
const DRAWN = /^(svg|\.snode|\.frame|\.e\b|\.k-|\.m-|\.pt|\.lb|\.legend|\.canvas)/;
export function diagramCss(style) {
  const flat = style.replace(/@media[^{]*\{(?:[^{}]*\{[^{}]*\})*[^{}]*\}/g, '');
  const out = [];
  for (const [, sel, body] of flat.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const sels = sel.split(',').map((x) => x.trim()).filter(Boolean);
    if (!sels.length || !sels.every((x) => DRAWN.test(x))) continue;
    out.push(`${sels.map((x) => `.flowdoc ${x}`).join(',')}{${body}}`);
  }
  return out.join('\n');
}

export function parseDoc(html) {
  const one = (re) => html.match(re)?.[1] ?? '';
  const svg = one(/(<svg[\s\S]*?<\/svg>)/);
  // The file is the repo's own; still, nothing that runs is taken from it.
  if (!svg || /<script|\son\w+\s*=|javascript:/i.test(svg)) throw new Error(`${path.basename(DOC)} has no diagram the viewer can show`);
  return {
    title: decode(one(/<h1>([\s\S]*?)<\/h1>/).replace(/<[^>]+>/g, '')),
    intro: pieces(one(/<p class="sub">([\s\S]*?)<\/p>/)),
    legend: [...one(/<div class="legend">([\s\S]*?)<\/div>/).matchAll(/<span><i class="(k-\w+)"><\/i>([\s\S]*?)<\/span>/g)].map(([, kind, text]) => ({ kind, text: decode(text) })),
    notes: [...one(/<ul>([\s\S]*?)<\/ul>/).matchAll(/<li>([\s\S]*?)<\/li>/g)].map(([, li]) => pieces(li)),
    css: diagramCss(one(/<style>([\s\S]*?)<\/style>/)),
    svg,
    nodes: [...svg.matchAll(/data-node="([^"]+)"/g)].map((m) => m[1]),
    edges: [...new Set([...svg.matchAll(/data-edge="([^"]+)"/g)].map((m) => m[1]))],
  };
}

// Read at the first ask and again only when the file changed (its mtime
// and size).
let docCache = null;
export function flowDoc(file = DOC) {
  const st = fs.statSync(file);
  const sig = `${file}:${st.mtimeMs}:${st.size}`;
  if (docCache?.sig !== sig) docCache = { sig, doc: parseDoc(fs.readFileSync(file, 'utf8')) };
  return docCache.doc;
}

// ----- one ticket's path -----

// Where a ticket stands now, as a box of the diagram, from its status and
// phase (core/state.mjs phase()).
export function nodeOfPhase(status, ph) {
  if (status === 'backlog') return 'backlog';
  if (status === 'done') return 'done';
  if (status === 'cancel') return 'cancel';
  if (status === 'todo') {
    if (ph === 'ready') return 'ready';
    if (ph === 'owner:question') return 'owner-question-dod';
    if (ph === 'owner:dod') return 'owner-dod';
    if (ph === 'blocked') return 'blocked';
    if (ph === 'stopped:prerequisite') return 'prerequisite';
    if (ph === 'stopped:split') return 'split';
    if (ph === 'dod-proposed') return 'dod-proposed';
    return 'dod-stage';
  }
  if (status === 'in_progress') {
    if (ph === 'owner:question') return 'owner-gap';
    if (ph === 'owner:stopped') return 'stopped-work';
    if (ph === 'owner:dod') return 'owner-dod';
    return 'working';
  }
  if (status === 'review') {
    if (ph === 'landing:fulltests') return 'landing';
    if (ph.startsWith('passed')) return 'passed';
    if (ph === 'owner:rejections') return 'owner-rejections';
    if (ph === 'owner:raised-dod') return 'owner-raised-dod';
    if (ph === 'owner:stopped') return 'stopped-review';
    return 'reviewing';
  }
  return null;
}

// Assumption DSXWYN: the boxes a ticket passed, read from its log the way
// agt moves it (statusAfter gives the column): created in backlog ->
// Backlog, created in todo -> from the second start like a move to todo
// (§124, LIFE-T28; its "moved from null" line is that birth); moved
// to todo -> DoD stage, or "waits for another ticket" while a ticket of its
// blocked_by (as it is now) had not landed yet, until the last of them
// landed; a question in todo -> the owner's question box, in work -> the
// owner's Gap box (a question in review keeps the reviewer's box), the last
// answer -> back; stop --prerequisite / --split -> their boxes, the
// prerequisite left when its blocked_by tickets landed (or when it was set
// and they already had), a split -> DoD stage again; propose -> DoD
// proposed (light: ready at once); a DoD returned -> DoD stage, the second
// -> the owner's DoD choice; agreed (by the reviewer or the owner) ->
// ready; the owner's retry -> DoD stage. An amend in work, and the amended
// DoD's propose and verdicts, keep the worker's box (only two returns go to
// the owner's DoD choice); an amend from review -> worker, from todo or
// done -> DoD stage. start -> worker; submit -> reviewer (light: passed);
// a pass -> passed; a reject -> worker, the second since the owner last
// chose -> the owner's choice (on DoD grounds of a raised light ticket ->
// the raised-DoD choice); the owner's retry-same/new -> worker, accept ->
// passed, keep -> reviewer; the second timeout since the owner decided,
// or a worker released stopped -> the stopped box of where it stood (work,
// or review including passed), the owner's choice -> back there; raise ->
// reviewer; land-back -> worker; land -> Done (§123: the last ticket of
// a milestone through its full tests' box first); the gate of its milestone
// passed after it landed -> Gate; cancelled -> the cancel end. When the
// last box differs from where agt's own phase() puts the ticket now, a
// last step says where it is now.
export function flowSteps({ log, status, light = false, phase: ph = null, blockers = [], gates = [] }) {
  const evs = log.filter((e) => typeof e.event === 'string').map((e, i) => ({ ...e, at: ms(e.t), i })).filter((e) => Number.isFinite(e.at)).sort((a, b) => a.at - b.at || a.i - b.i);
  const steps = [];
  let node = null;
  let col = null;
  let returns = 0;
  let rejections = 0;
  let timeouts = 0;
  let raised = false;
  let asked = 0;
  let before = null; // the box a question was asked from
  let stoppedFrom = null; // the box a ticket stood in when it stopped
  let waitUntil = null; // the blockers' last land, while the ticket waits for them
  let landedAt = null;
  const go = (e, to, words, edge = node && to !== node ? `${node}->${to}` : null) => {
    steps.push({ t: e.at, node: to, edge, words, event: e.event });
    node = to;
  };
  const say = (e, words) => steps.push({ t: e.at, node, edge: null, words, event: e.event });
  // When every ticket of blocked_by had landed (null: one has not yet).
  const allLanded = blockers.length && blockers.every((b) => Number.isFinite(b.land)) ? Math.max(...blockers.map((b) => b.land)) : null;
  const release = (upTo) => {
    if (waitUntil === null || !(waitUntil <= upTo)) return;
    if (node === 'blocked' || node === 'prerequisite') go({ at: waitUntil, event: 'blockers-landed' }, 'dod-stage', node === 'blocked' ? 'The tickets it waited for landed' : 'Its prerequisite landed in main');
    waitUntil = null;
  };
  evs.forEach((e, i) => {
    release(e.at);
    const next = statusAfter(e, evs.slice(i + 1), status);
    const from = col;
    if (next) col = next;
    switch (e.event) {
      case 'created':
        // §124, LIFE-T28: born in todo, its milestone already chosen, from
        // the second start: to the DoD stage, or waiting for its blockers.
        if (e.status === 'todo') {
          if (blockers.length && !(allLanded !== null && allLanded <= e.at)) {
            go(e, 'blocked', `Created in todo; waits for ${blockers.map((b) => b.id).join(', ')}`, 'start-todo->blocked');
            waitUntil = allLanded;
          } else go(e, 'dod-stage', 'Created in todo: DoD stage', 'start-todo->dod-stage');
        } else go(e, 'backlog', 'Created in backlog', 'start->backlog');
        break;
      case 'moved':
        if (e.from === null && e.to === 'todo') break; // its birth in todo, drawn at created
        if (e.to === 'todo') {
          returns = 0;
          if (blockers.length && !(allLanded !== null && allLanded <= e.at)) {
            go(e, 'blocked', `Moved to todo; waits for ${blockers.map((b) => b.id).join(', ')}`);
            waitUntil = allLanded;
          } else go(e, 'dod-stage', 'Moved to todo: DoD stage');
        } else if (e.to === 'backlog') go(e, 'backlog', 'Moved back to backlog', null);
        break;
      case 'set':
        if (node === 'prerequisite' && e.keys && 'blocked_by' in e.keys) {
          if (allLanded !== null && allLanded <= e.at) go(e, 'dod-stage', 'Prerequisite named; it is in main already');
          else {
            say(e, `Prerequisite named: waits for ${[].concat(e.keys.blocked_by || []).join(', ')}`);
            waitUntil = allLanded;
          }
        }
        break;
      case 'reexamined': // older logs only
        say(e, 'Re-examined by the analyst: the owner decides (amend, cancel or keep)');
        break;
      case 'question':
        if (!asked++) before = node;
        if (col === 'todo') go(e, 'owner-question-dod', `Question Q${e.n} asked`);
        else if (col === 'in_progress') go(e, 'owner-gap', `Question Q${e.n} asked${e.gap ? ` (Gap ${e.gap})` : ''}`);
        else say(e, `Question Q${e.n} asked`);
        break;
      case 'answer':
        asked = Math.max(0, asked - 1);
        if (!asked && before && node !== before) go(e, before, `Owner answered Q${e.n}`);
        else say(e, `Owner answered Q${e.n}`);
        break;
      case 'stop':
        if (e.kind === 'prerequisite') go(e, 'prerequisite', 'Stopped: a prerequisite first');
        else if (e.kind === 'split') go(e, 'split', 'Stopped: too big, split asked');
        else say(e, `Stopped${e.kind ? `: ${e.kind}` : ''}`);
        break;
      case 'split':
        returns = 0;
        go(e, 'dod-stage', `Split${(e.into || []).length ? ` into ${e.into.join(', ')}` : ''}; DoD stage again`, null);
        break;
      case 'propose':
        if (from === 'in_progress') say(e, e.light ? 'Amended DoD proposed and sealed (light)' : 'Amended DoD proposed');
        else if (e.quick) go(e, 'ready', `DoD written and sealed (${e.quick} mode): ready`);
        else if (e.light || light) go(e, 'ready', 'DoD written and sealed (light): ready');
        else go(e, 'dod-proposed', 'DoD proposed');
        break;
      case 'dod-verdict':
        if (e.result === 'agree') {
          returns = 0;
          if (from === 'in_progress') say(e, 'Amended DoD agreed: work goes on');
          else go(e, 'ready', 'DoD agreed by the reviewer: sealed, ready');
        } else if (++returns >= 2) go(e, 'owner-dod', `DoD returned ${returns} times: the owner chooses`);
        else if (from === 'in_progress') say(e, 'Amended DoD returned');
        else go(e, 'dod-stage', 'DoD returned by the reviewer');
        break;
      case 'owner': {
        const c = e.choice;
        if (e.on === 'stopped') {
          timeouts = 0;
          go(e, stoppedFrom || (from === 'review' ? 'reviewing' : 'working'), `Owner chose ${c}: goes on where it stopped`, node === 'stopped-work' ? 'stopped-work->working' : 'stopped-review->reviewing');
        } else if (c === 'agree') {
          returns = 0;
          go(e, from === 'in_progress' ? 'working' : 'ready', 'Owner agreed the DoD: sealed');
        } else if (c === 'retry') {
          returns = 0;
          go(e, from === 'in_progress' ? 'working' : 'dod-stage', 'Owner asked for the DoD again');
        } else if (c === 'retry-same' || c === 'retry-new') {
          rejections = 0;
          timeouts = 0;
          go(e, 'working', `Owner chose ${c === 'retry-same' ? 'the same worker' : 'a new worker'}`);
        } else if (c === 'accept') go(e, 'passed', 'Owner accepted it as is');
        else if (c === 'keep') {
          raised = false;
          go(e, 'reviewing', 'Owner kept the sealed DoD');
        } else say(e, `Owner chose ${c}`);
        break;
      }
      case 'amend':
        returns = 0;
        rejections = 0;
        timeouts = 0;
        if (e.from === 'review' || e.from === 'in_progress') go(e, 'working', 'Owner amended the contract: back to the worker', null);
        else go(e, 'dod-stage', 'Owner amended the contract: DoD stage again', null);
        break;
      case 'start':
        go(e, 'working', 'Work started');
        break;
      case 'timeout':
        if (++timeouts >= 2) {
          stoppedFrom = node;
          go(e, col === 'review' ? 'stopped-review' : 'stopped-work', 'Tests reached the time limit twice: stopped, the owner chooses');
        } else say(e, 'Tests reached the time limit (once)');
        break;
      case 'released':
        stoppedFrom = node;
        go(e, col === 'review' ? 'stopped-review' : 'stopped-work', 'The worker could not go on: stopped, the owner chooses');
        break;
      case 'submit':
        if (e.passed) go(e, 'passed', e.docsConflict ? 'Handed over; passed again (documentation conflict only)' : e.note ? 'Handed over; passed on its tests (reviewer removed)' : 'Handed over; passed on its tests (no reviewer)', node === 'working' ? 'working->reviewing' : undefined);
        else go(e, 'reviewing', 'Handed over for review');
        break;
      case 'verdict':
        if (e.result === 'pass') go(e, 'passed', `Passed by the reviewer (round ${e.round || '?'})`);
        else if ((e.grounds || []).includes('dod') && raised) go(e, 'owner-raised-dod', 'Reviewer found the DoD wrong: the owner chooses');
        else if (++rejections >= 2) go(e, 'owner-rejections', `Rejected by the reviewer (round ${e.round || '?'}): twice, the owner chooses`);
        else go(e, 'working', `Rejected by the reviewer (round ${e.round || '?'})`);
        break;
      case 'raise':
        raised = true;
        go(e, 'reviewing', 'Raised at land: it gets a reviewer');
        break;
      case 'remove-reviewer': // older logs only
        say(e, 'Owner removed the reviewer');
        break;
      case 'land-back':
        go(e, 'working', `Sent back by land${e.kind ? ` (${e.kind})` : ''}`);
        break;
      case 'resubmit':
        go(e, 'working', 'Back to be handed over again: its branch changed');
        break;
      case 'land':
        landedAt = e.at;
        // §123: the milestone's last ticket waited in review for its full tests.
        if (e.fulltests) {
          go({ at: e.at - (e.fulltests.seconds || 0) * 1000, event: 'land' }, 'landing', 'Last ticket of its milestone: full tests run before it is done');
          go(e, 'done', `Landed in main; full tests ${e.fulltests.exit === 0 ? 'green' : e.fulltests.exit === 'timeout' ? 'cut short' : 'red, errors become bug tickets'}`);
        } else go(e, 'done', 'Landed in main');
        break;
      case 'cancelled': {
        // LIFE-T27: the arrow from its status's frame to Cancel (Backlog has none drawn)
        const was = e.from || from;
        go(e, 'cancel', 'Cancelled by the owner', ['todo', 'in_progress', 'review'].includes(was) ? `${was}->cancel` : null);
        break;
      }
      default:
    }
  });
  release(Infinity);
  // Its milestone's gate passed after it landed.
  if (node === 'done' && landedAt !== null) {
    const g = gates.filter((x) => x > landedAt).sort((a, b) => a - b)[0];
    if (g) go({ at: g, event: 'gate-passed' }, 'gate', 'Milestone gate passed');
  }
  const now = ph ? nodeOfPhase(status, ph) : null;
  if (now && now !== node && !(now === 'done' && node === 'gate')) {
    const at = steps.length ? steps.at(-1).t : Date.now();
    steps.push({ t: at, node: now, edge: node === 'passed' && now === 'landing' ? 'passed->landing' : null, words: `Now: ${phaseWords(ph)}`, event: 'now' });
    node = now;
  }
  return { steps, current: node };
}

// The answer for one ticket of a real board.
export function ticketFlow(p, id) {
  const board = openProject(p);
  const raw = B.listTickets(board).find((x) => x.id === id);
  if (!raw) return null;
  const t = B.load(raw);
  const log = B.readLog(board, t.id);
  const ph = phase(t, stateOf(board, t, log));
  const blockers = (t.fm.blocked_by || []).map((bid) => {
    const land = B.readLog(board, bid).filter((e) => e.event === 'land').at(-1);
    return { id: bid, land: land ? ms(land.t) : null };
  });
  const gates = t.fm.milestone ? B.readBoardLog(board).filter((e) => e.event === 'gate-passed' && e.id === t.fm.milestone).map((e) => ms(e.t)).filter(Number.isFinite) : [];
  const { steps, current } = flowSteps({ log, status: t.status, light: !!t.fm.light, phase: ph, blockers, gates });
  return { id: t.id, title: t.title, status: t.status, light: !!t.fm.light, milestone: t.fm.milestone || null, phase: ph, phaseText: phaseWords(ph), steps, current, now: Date.now() };
}
