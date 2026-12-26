// The agent-tickets viewer page. Read-only: it asks /api/... and draws.
// Everything open is in the address (F94): /b/<board>?tab=<tab>&t=<ticket>
// &pane=contract&q=<search>&hide=<statuses>&more=<status>:<n>,... (more: how
// many cards a column shows past its first; hide=- shows every
// column; without hide, cancel is hidden); Home is /?tab=archived. tab is
// one of BOARD_TABS (none: Board); page=<n> (Question's labels to review:
// rpage=<n>) is the page of a table, cut by the server; with tab=control, sub=<one of SUB_TABS>
// (none: Question); q searches the open table; on tab=agents, role=<analyst|
// worker|reviewer> keeps one role and agent=<id> opens an agent's detail
// (apane=<files|agt|calls>, none: tickets served)
// (an old tab=control&sub=agents address is turned into tab=agents);
// tab=tests shows the test runs going now and the latest finished (tsub=
// finished); run=<name of its log> with rs=<started> (a run going) or
// ra=<end time> (a finished row) opens a test run's drawer;
// tab=dashboard shows how the tickets are running (charts from the logs);
// tab=tickets shows every ticket as a table, st=<status> keeping one status
// tab=flow shows the ticket lifecycle diagram, with id=<ticket> that
// ticket's journey on it (the drawer's Show flow opens it);
// tab=deps shows which open ticket waits for which (web/deps.js);
// (an old tab=history address is turned into tab=tickets).
'use strict';

const STATUSES = ['backlog', 'todo', 'in_progress', 'review', 'done', 'cancel'];
const LABEL = { backlog: 'Backlog', todo: 'Todo', in_progress: 'In progress', review: 'Review', done: 'Done', cancel: 'Cancel' };
// Cancelled tickets stay out of sight until asked for, as in kerjaan2's viewer.
const HIDDEN_BY_DEFAULT = ['cancel'];
// Board tabs (§112): Board, Tickets (the board as a table), Control, whose sub-tabs are
// Question and one per label kind, Agents, and Tests (owner's idea #3).
const KINDS = ['TechDebt', 'Gap', 'Decision', 'Assumption', 'Recommendation'];
// The owner may rename the tab that holds the sub-tabs: its label is here only.
const CONTROL_LABEL = 'Control';
const SUB_TABS = [{ id: 'question', label: 'Question' }, ...KINDS.map((k) => ({ id: k.toLowerCase(), label: k, kind: k }))];
// Dashboard sits before Board, but Board stays the tab a board opens on.
const BOARD_TABS = [{ id: 'dashboard', label: 'Dashboard' }, { id: 'board', label: 'Board' }, { id: 'tickets', label: 'Tickets' }, { id: 'control', label: CONTROL_LABEL }, { id: 'agents', label: 'Agents' }, { id: 'tests', label: 'Tests' }, { id: 'flow', label: 'Flow' }, { id: 'deps', label: 'Dependencies' }];
const VIEWS = [...BOARD_TABS, ...SUB_TABS];
// The view open: board, tickets, agents, tests, or the sub-tab of Control.
const tabOf = () => {
  const tab = S.route.q.get('tab');
  if (tab === 'tickets' || tab === 'agents' || tab === 'tests' || tab === 'dashboard' || tab === 'flow' || tab === 'deps') return tab;
  if (tab !== 'control') return 'board';
  const sub = S.route.q.get('sub');
  return SUB_TABS.some((t) => t.id === sub) ? sub : 'question';
};
const topOf = () => (SUB_TABS.some((t) => t.id === tabOf()) ? 'control' : tabOf());
const ARCHIVE_KEY = 'agt-view:archived';
const ID_RE = /(?<!MS-)\b\d{12}\b/g; // TKT-19; not the digits of a milestone id

const $ = (sel, root = document) => root.querySelector(sel);
const S = { agent: null, route: null, boards: null, boardsKey: '', board: null, steps: {}, foremen: null, foremenOpen: false, running: [], ticket: null, es: null, conn: null, error: null, down: false, pickerOpen: false, tabs: {}, demo: false, demoOpen: false, demoBoard: null };

// ----- tiny DOM builder: text is always text, never HTML -----
function h(tag, attrs, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'style') el.style.cssText = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const kid of kids.flat(Infinity)) if (kid !== null && kid !== undefined && kid !== false) el.append(kid instanceof Node ? kid : String(kid));
  return el;
}
// Element.append does not flatten lists and writes null as text: this does.
function add(el, ...kids) {
  for (const k of kids.flat(Infinity)) if (k !== null && k !== undefined && k !== false) el.append(k);
  return el;
}
const fill = (el, ...kids) => add((el.replaceChildren(), el), ...kids);
const svg = (d) => {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  s.setAttribute('viewBox', '0 0 24 24');
  s.setAttribute('fill', 'none');
  s.setAttribute('stroke', 'currentColor');
  s.setAttribute('stroke-width', '1.8');
  s.setAttribute('stroke-linecap', 'round');
  s.setAttribute('stroke-linejoin', 'round');
  s.setAttribute('aria-hidden', 'true');
  for (const part of d.split('|')) {
    const p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    p.setAttribute('d', part);
    s.append(p);
  }
  return s;
};
const ICON = {
  info: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20z|M12 16v-4|M12 8h.01',
  doc: 'M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z|M14 2v6h6|M8 13h8|M8 17h6',
  check: 'M9 11l3 3 8-8|M20 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11',
  fence: 'M4 4l16 16|M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20z',
  list: 'M8 6h13|M8 12h13|M8 18h13|M3 6h.01|M3 12h.01|M3 18h.01',
  bug: 'M8 2l1.9 1.9|M16 2l-1.9 1.9|M9 7.1V6a3 3 0 0 1 6 0v1.1|M12 20c-3.3 0-6-2.7-6-6v-3a4 4 0 0 1 4-4h4a4 4 0 0 1 4 4v3c0 3.3-2.7 6-6 6z|M12 20v-9|M6 13H2|M22 13h-4',
  target: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20z|M12 18a6 6 0 1 0 0-12 6 6 0 0 0 0 12z|M12 14a2 2 0 1 0 0-4 2 2 0 0 0 0 4z',
  help: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20z|M9.1 9a3 3 0 0 1 5.8 1c0 2-3 3-3 3|M12 17h.01',
  eye: 'M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z|M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
  review: 'M22 11.1V12a10 10 0 1 1-5.9-9.1|M22 4L12 14l-3-3',
  hand: 'M5 12h14|M12 5l7 7-7 7',
  tag: 'M20.6 13.4l-7.2 7.2a2 2 0 0 1-2.8 0L2 12V2h10l8.6 8.6a2 2 0 0 1 0 2.8z|M7 7h.01',
  copy: 'M20 9h-9a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h9a2 2 0 0 0 2-2v-9a2 2 0 0 0-2-2z|M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1',
  x: 'M18 6L6 18|M6 6l12 12',
  sun: 'M12 17a5 5 0 1 0 0-10 5 5 0 0 0 0 10z|M12 1v2|M12 21v2|M4.2 4.2l1.4 1.4|M18.4 18.4l1.4 1.4|M1 12h2|M21 12h2|M4.2 19.8l1.4-1.4|M18.4 5.6l1.4-1.4',
  moon: 'M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z',
  half: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20z|M12 2v20|M12 2a10 10 0 0 0 0 20',
};

// ----- time -----
const pad = (n) => String(n).padStart(2, '0');
function span(ms) {
  const s = Math.max(0, Math.round(ms / 1000));
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m`;
  const hr = Math.floor(m / 60);
  if (hr < 48) return `${hr}h ${m % 60}m`;
  return `${Math.floor(hr / 24)}d`;
}
const ago = (t) => h('span', { 'data-ago': t }, `${span(Date.now() - t)} ago`);
const since = (t) => h('span', { 'data-since': t }, span(Date.now() - t));
// F89: the clocks tick on the page.
setInterval(() => {
  for (const el of document.querySelectorAll('[data-ago]')) el.textContent = `${span(Date.now() - Number(el.dataset.ago))} ago`;
  for (const el of document.querySelectorAll('[data-since]')) el.textContent = span(Date.now() - Number(el.dataset.since));
}, 1000);

// ----- address -----
// The view choices this browser remembers (localStorage): the Control
// sub-tab, filters, sorts and the views inside cards. A choice in the
// address wins and is kept; one left out of the address comes back from
// what was kept; going back to a default forgets it (setParams).
const PREFS_KEY = 'agt-view:prefs:v1';
const STICKY = ['sub', 'msf', 'wtab', 'tsub', 'role', 'asort', 'adir', 'hideidle', 'hideretired', 'hide'];
const prefs = () => {
  try { return JSON.parse(localStorage.getItem(PREFS_KEY)) || {}; } catch { return {}; }
};
function savePrefs(changes) {
  const p = prefs();
  for (const [k, v] of Object.entries(changes)) if (STICKY.includes(k)) (v ? (p[k] = v) : delete p[k]);
  try { localStorage.setItem(PREFS_KEY, JSON.stringify(p)); } catch {}
}
function readRoute() {
  const parts = location.pathname.split('/').filter(Boolean).map(decodeURIComponent);
  const q = new URLSearchParams(location.search);
  if (parts[0] === 'b' && parts[1]) {
    const kept = {};
    for (const k of STICKY) if (q.has(k) && (k !== 'sub' || q.get('tab') === 'control')) kept[k] = q.get(k);
    if (Object.keys(kept).length) savePrefs(kept);
    const p = prefs();
    for (const k of STICKY) if (!q.has(k) && p[k]) q.set(k, p[k]);
    return { page: 'board', name: parts[1], q };
  }
  return { page: 'home', q };
}
function href(page, name, params = {}) {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v) q.set(k, v);
  const s = q.toString();
  return (page === 'board' ? `/b/${encodeURIComponent(name)}` : '/') + (s ? `?${s}` : '');
}
// Changes the address without a new history entry (filters) or with one (navigation).
function setParams(changes, push = false) {
  const q = new URLSearchParams(location.search);
  for (const [k, v] of Object.entries(changes)) (v ? q.set(k, v) : q.delete(k));
  savePrefs(changes);
  const s = q.toString();
  history[push ? 'pushState' : 'replaceState'](null, '', location.pathname + (s ? `?${s}` : ''));
  S.route = readRoute();
  if (S.route.page === 'board' && S.es) connect(S.route.name);
}
function go(url) {
  history.pushState(null, '', url);
  route();
}
document.addEventListener('click', (e) => {
  const a = e.target.closest('a[data-nav]');
  if (!a || e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
  e.preventDefault();
  go(a.getAttribute('href'));
});
window.addEventListener('popstate', route);

// ----- data -----
async function api(path) {
  const r = await fetch(demoQ(path), { cache: 'no-store' });
  const body = await r.json().catch(() => ({ error: `bad answer from the server (${r.status})` }));
  if (!r.ok) throw Object.assign(new Error(body.error || r.statusText), { status: r.status });
  return body;
}
const archived = () => {
  try {
    return new Set(JSON.parse(localStorage.getItem(ARCHIVE_KEY) || '[]'));
  } catch {
    return new Set();
  }
};
function setArchived(name, on) {
  const a = archived();
  if (on) a.add(name);
  else a.delete(name);
  localStorage.setItem(ARCHIVE_KEY, JSON.stringify([...a]));
}
async function loadBoards() {
  try {
    const b = await api('/api/boards');
    S.down = false;
    const key = JSON.stringify(b);
    const changed = key !== S.boardsKey;
    S.boards = b;
    S.boardsKey = key;
    return changed;
  } catch (e) {
    S.down = !e.status;
    return true;
  }
}

function banner() {
  const el = $('#banner');
  const text = S.down ? 'The viewer server cannot be reached. The page shows what it last read.' : S.error ? `This board cannot be read: ${S.error}` : '';
  el.hidden = !text;
  el.textContent = text;
}

// ----- top bar -----
function topBar() {
  const top = $('#top');
  fill(top);
  const crumb = h('nav', { class: 'crumb', 'aria-label': 'Breadcrumb' }, h('a', { class: 'brand', href: '/', 'data-nav': '' }, 'agent-tickets'));
  add(top, crumb);
  if (S.route.page !== 'board') return add(top, h('span', { class: 'spacer' }), demoBits(), themeButton());
  add(crumb, h('span', { class: 'sep' }, '/'), picker());
  const tab = topOf();
  add(top, h('nav', { class: 'tabs', 'aria-label': 'Board views' }, BOARD_TABS.map((t) => {
    const n = tabCount(t);
    return h('a', { href: href('board', S.route.name, { tab: t.id === 'board' ? null : t.id }), 'data-nav': '', 'aria-current': t.id === tab ? 'page' : null }, t.label, t.id === 'control' ? ownerCountEl() : n === null ? null : h('span', { class: 'n' }, n));
  })));
  add(top, h('span', { class: 'spacer' }));
  add(top, foremanEl());
  const c = S.conn === true ? 'on' : S.conn === false ? 'off' : '';
  add(top, demoBits());
  // AGT-53: the owner paused the board; its agents finish their step and end.
  if (S.board?.paused) add(top, h('span', { class: 'bpaused', title: `Paused by the owner since ${S.board.paused.t}: "${S.board.paused.words}". Nobody is dispatched or resumed; agents at work finish their step and end (agt resume).` }, '❚❚ paused'));
  add(top, h('span', { class: `conn ${c}`, title: c === 'on' ? 'Live: changes appear as they happen' : 'Not connected: changes do not appear until the stream is back' }, h('i'), c === 'on' ? 'live' : c === 'off' ? 'offline' : 'connecting'));
  add(top, themeButton());
}

// The foremen of the board alive now with their context (viewer/foreman.mjs):
// one shows its tokens against its soft limit, amber over it and red over
// the hard one; more than one is a warning, since only one should run a
// board. A click lists them.
const FM_LEVEL = { ok: 'within its limits', soft: 'over its soft limit: it takes no new ticket and hands over (AGT-45a)', hard: 'over its hard limit: its handoff is overdue (AGT-45a)' };
function foremanEl() {
  const fs = S.foremen;
  if (!fs) return null;
  if (!fs.length) return h('span', { class: 'foreman none', title: 'No running session has dispatched an agent on this board. A foreman shows from its first dispatch on.' }, 'no foreman');
  const size = (f) => (f.tokens === null ? '–' : kTok(f.tokens));
  // of the context window, as the status line counts it
  const pct = (n, f) => `${Math.round((100 * n) / f.window)}%`;
  const share = (f) => (f.tokens === null ? '' : ` (${pct(f.tokens, f)})`);
  const worst = ['hard', 'soft'].find((l) => fs.some((f) => f.level === l)) || 'ok';
  const two = fs.length > 1;
  const wrap = h('div', { class: 'picker fmpick' }, h('button', {
    class: `foreman ${two ? 'two' : worst}`, 'aria-haspopup': 'true', 'aria-expanded': String(S.foremenOpen),
    title: two ? `${fs.length} sessions dispatch agents on this board: only one should` : `The foreman's context: ${FM_LEVEL[fs[0].level] || 'not measured yet'}`,
    onclick: () => { S.foremenOpen = !S.foremenOpen; topBar(); $('.fmpick > button')?.focus(); },
  }, two ? `⚠ ${fs.length} foremen` : ['Foreman ', h('b', {}, size(fs[0]), share(fs[0])), ` / ${kTok(fs[0].soft)}`]));
  if (S.foremenOpen) {
    add(wrap, h('div', { class: 'menu' },
      two ? h('p', { class: 'fmwarn' }, `${fs.length} sessions run this board at once. Keep one: they may dispatch the same ticket.`) : null,
      fs.map((f) => h('div', { class: 'fmrow' },
        h('div', {}, h('b', { class: `foreman ${f.level || ''}` }, size(f), share(f)), ` of ${kTok(f.window)} · soft ${kTok(f.soft)} (${pct(f.soft, f)}) · hard ${kTok(f.hard)} (${pct(f.hard, f)})`),
        h('div', { class: 'muted small' }, FM_LEVEL[f.level] || 'not measured yet (just started or just compacted)'),
        h('div', { class: 'muted small' }, 'active ', ago(f.at), ` · ${f.dispatches} dispatch${f.dispatches === 1 ? '' : 'es'}`, f.model ? ` · ${f.model}` : ''),
        h('div', { class: 'small' }, copyId(f.session, { what: 'session id', plain: true, show: `session ${f.session.slice(0, 8)}` }))))));
  }
  return wrap;
}

// Assumption GJ74TQ: one button cycles the theme System -> Light -> Dark;
// the choice is kept in this browser (localStorage), System (none kept)
// follows prefers-color-scheme. index.html sets it before the first paint.
const THEME_KEY = 'agt-view:theme';
const THEMES = { system: { next: 'light', icon: ICON.half, words: 'follows the system' }, light: { next: 'dark', icon: ICON.sun, words: 'light' }, dark: { next: 'system', icon: ICON.moon, words: 'dark' } };
const theme = () => {
  const v = document.documentElement.dataset.theme;
  return v === 'light' || v === 'dark' ? v : 'system';
};
function themeButton() {
  const cur = THEMES[theme()];
  return h('button', {
    class: 'iconbtn themebtn', 'aria-label': `Theme: ${cur.words}. Switch to ${cur.next}`, title: `Theme: ${cur.words} (click: ${cur.next})`,
    onclick: () => {
      const next = cur.next;
      if (next === 'system') delete document.documentElement.dataset.theme;
      else document.documentElement.dataset.theme = next;
      try { next === 'system' ? localStorage.removeItem(THEME_KEY) : localStorage.setItem(THEME_KEY, next); } catch {}
      topBar();
      $('.themebtn')?.focus();
    },
  }, svg(cur.icon), h('span', { class: 'tlabel' }, theme()));
}
const workBadge = (n, small) => (n ? h('span', { class: `badge work${small ? ' small' : ''}`, title: `${n} ticket(s) with an agent at work` }, h('i', { class: 'pulse' }), `${n} at work`) : null);
// "need you": the items that hold work; the labels to review are in its
// tooltip, or a quiet badge of their own when nothing holds work.
const needBadge = (n, small, review = 0) => (n
  ? h('span', { class: `badge need${small ? ' small' : ''}`, title: `${n} item(s) wait for your answer${review ? ` · ${review} to review` : ''} (agt questions)` }, `${n} need you`)
  : review ? h('span', { class: `badge review${small ? ' small' : ''}`, title: `${review} to review (labels, milestone gates); nothing holds work (agt questions)` }, `${review} to review`) : null);

// F15: the other active boards, with their badges; switching keeps the tab.
function picker() {
  const name = S.route.name;
  const others = (S.boards?.boards || []).filter((b) => b.name !== name && !archived().has(b.name));
  if (!others.length) return h('span', { class: 'here' }, name);
  const wrap = h('div', { class: 'picker' });
  const btn = h('button', { 'aria-haspopup': 'true', 'aria-expanded': String(S.pickerOpen), onclick: (e) => { e.stopPropagation(); S.pickerOpen = !S.pickerOpen; topBar(); if (S.pickerOpen) $('.picker .menu a')?.focus(); } }, name, h('span', { class: 'caret' }, '▼'));
  add(wrap, btn);
  if (S.pickerOpen) {
    const tab = S.route.q.get('tab');
    const sub = S.route.q.get('sub');
    add(wrap, h('div', { class: 'menu', role: 'menu' }, others.map((b) => h('a', { role: 'menuitem', href: href('board', b.name, { tab, sub }), 'data-nav': '', onclick: () => { S.pickerOpen = false; } }, h('span', { class: 'name' }, b.name), workBadge(b.atWork, true), needBadge(b.needYou, true, b.toReview)))));
  }
  return wrap;
}
document.addEventListener('click', (e) => {
  if (S.foremenOpen && !e.target.closest('.fmpick')) {
    S.foremenOpen = false;
    topBar();
  }
  if (S.pickerOpen && !e.target.closest('.picker')) {
    S.pickerOpen = false;
    topBar();
  }
});

// ----- Home -----
function homePage() {
  const view = $('#view');
  view.className = '';
  const b = S.boards;
  if (!b) return fill(view, h('p', { class: 'note' }, S.down ? 'The viewer server cannot be reached.' : 'Loading…'));
  const arch = archived();
  const tab = S.route.q.get('tab') === 'archived' ? 'archived' : 'active';
  const shown = b.boards.filter((x) => (tab === 'archived') === arch.has(x.name));
  const nArch = b.boards.filter((x) => arch.has(x.name)).length;
  const page = h('div', { class: 'home' },
    h('div', { class: 'home-head' },
      h('h1', {}, 'Boards'),
      h('nav', { class: 'segmented', 'aria-label': 'Active or archived boards' },
        h('a', { href: '/', 'data-nav': '', 'aria-current': tab === 'active' ? 'page' : null }, `Active ${b.boards.length - nArch}`),
        h('a', { href: '/?tab=archived', 'data-nav': '', 'aria-current': tab === 'archived' ? 'page' : null }, `Archived ${nArch}`)),
      h('span', { class: 'root' }, b.root)));
  if (!b.boards.length) {
    add(page, h('div', { class: 'empty' }, h('p', {}, `No board under this folder yet (${b.root}, ${b.depth} level${b.depth > 1 ? 's' : ''} down).`), h('p', {}, 'Run ', h('code', {}, 'agt init'), ' in a project repo; its board appears here by itself.')));
  } else if (!shown.length) {
    add(page, h('div', { class: 'empty' }, tab === 'archived' ? 'No archived board.' : 'Every board is archived.'));
  } else {
    add(page, h('div', { class: 'cards' }, shown.map((p) => projectCard(p, tab === 'archived'))));
  }
  fill(view, page);
}

// F1–F5: one card per board; counts that read at a glance.
function projectCard(p, isArchived) {
  const card = h('article', { class: 'pcard' },
    h('div', { class: 'head' }, h('a', { class: 'title', href: href('board', p.name), 'data-nav': '' }, p.name), workBadge(p.atWork), needBadge(p.needYou, false, p.toReview)),
    p.path !== p.name && p.path !== '.' ? h('div', { class: 'path' }, p.path) : null);
  if (p.error) add(card, h('div', { class: 'err' }, p.error));
  else {
    // Cancel is counted only when the board has a cancelled ticket.
    const sts = STATUSES.filter((s) => s !== 'cancel' || p.counts[s]);
    const total = sts.reduce((n, s) => n + p.counts[s], 0);
    add(card, 
      h('div', { class: 'bar', role: 'img', 'aria-label': sts.map((s) => `${LABEL[s]} ${p.counts[s]}`).join(', ') }, total ? sts.filter((s) => p.counts[s]).map((s) => h('span', { style: `width:${(p.counts[s] / total) * 100}%;background:var(--${s})` })) : null),
      h('div', { class: `tiles${sts.length > 5 ? ' six' : ''}` }, sts.map((s) => h('div', { class: `tile${p.counts[s] ? '' : ' zero'}`, style: `--c:var(--${s})` }, h('b', {}, p.counts[s]), h('small', {}, LABEL[s])))));
  }
  add(card, h('div', { class: 'foot' }, h('button', { class: 'linkbtn', onclick: () => { setArchived(p.name, !isArchived); render(); } }, isArchived ? 'Unarchive' : 'Archive')));
  return card;
}

// ----- Board -----
const msName = (id) => {
  const m = S.board?.milestones.find((x) => x.id === id);
  return m?.title ? `${id} ${m.title}` : id;
};
// The board now is searched by the server; the replay's history here.
function filtered(all) {
  const q = (S.route.q.get('q') || '').trim().toLowerCase();
  return q ? all.filter((t) => t.title.toLowerCase().includes(q) || t.id.includes(q)) : all;
}
// What the page asks of the board: the first cards of every column (more:
// how many a column shows past its first), or no card on the other tabs.
function boardQuery() {
  if (tabOf() !== 'board') return 'cards=0';
  const q = new URLSearchParams();
  for (const k of ['q', 'more']) if (S.route.q.get(k)) q.set(k, S.route.q.get(k));
  return q.toString();
}
// A search waits for the typing to pause before the server is asked.
let typing = null;
function whenTyped(fn) {
  clearTimeout(typing);
  typing = setTimeout(fn, 200);
}
// hide=<statuses> once a pill was clicked ("-" for none); before that, the default.
const hidden = () => new Set(S.route.q.has('hide') ? S.route.q.get('hide').split(',').filter((x) => x && x !== '-') : HIDDEN_BY_DEFAULT);

function boardPage() {
  const view = $('#view');
  const tab = tabOf();
  if (tab !== 'flow') flowStop();
  if (tab !== 'board') {
    closeReplay(false);
    return tab === 'flow' ? flowPage() : tab === 'deps' ? depsPage() : tabPage(tab);
  }
  view.className = 'fill';
  // Coming from another tab the board has no cards yet (boardQuery).
  if (!S.board || (S.board.query !== boardQuery() && !$('.boardpage', view))) return fill(view, h('p', { class: 'note' }, S.error ? '' : 'Loading…'));
  if (!$('.boardpage', view)) {
    const search = h('input', { type: 'search', placeholder: 'Search title or id…', 'aria-label': 'Search tickets by title or id', value: S.route.q.get('q') || '', oninput: (e) => { setParams({ q: e.target.value.trim(), more: null }); if (R) columns(); else whenTyped(loadBoard); } });
    // F34: the replay of the board's whole history.
    const replayBtn = h('button', { class: 'linkbtn replaybtn', id: 'r-open', title: 'Play the whole history of this board, from before its first ticket to now', onclick: openReplay }, '▶ Replay');
    fill(view, h('div', { class: 'boardpage' }, h('div', { class: 'toolbar' }, search, h('div', { class: 'pills', id: 'pills', role: 'group', 'aria-label': 'Show or hide columns' }), replayBtn), h('div', { id: 'replay' }), h('div', { class: 'columns', id: 'columns' })));
    replayBar();
  }
  // A replay on show stays as it is: what is new waits for Back to live.
  if (R) replayPaint(false);
  else columns();
}

function columns() {
  if (!$('#columns')) return;
  const rp = R?.model ? replayTickets() : null;
  const hide = hidden();
  const ts = rp ? filtered(rp) : S.board?.tickets || [];
  const by = Object.fromEntries(STATUSES.map((s) => [s, ts.filter((t) => t.status === s)]));
  const count = (s) => (rp ? by[s].length : S.board?.counts[s] || 0);
  // F32: one pill per status; a click hides or shows its column.
  fill($('#pills'), STATUSES.map((s) => h('button', {
    class: 'pill', style: `--c:var(--${s})`, 'aria-pressed': String(!hide.has(s)), title: `${hide.has(s) ? 'Show' : 'Hide'} ${LABEL[s]}`,
    onclick: () => { hide.has(s) ? hide.delete(s) : hide.add(s); setParams({ hide: [...hide].join(',') || '-' }); columns(); },
  }, h('i'), LABEL[s], h('b', {}, count(s)))));
  const cols = STATUSES.filter((s) => !hide.has(s)).map((s) => {
    const list = h('div', { class: 'list' });
    const items = by[s];
    if (!items.length) add(list, h('div', { class: 'none' }, 'nothing here'));
    else if (rp) add(list, [...items].sort(s === 'done' || s === 'cancel' ? (a, b) => b.since - a.since || b.id.localeCompare(a.id) : (a, b) => a.id.localeCompare(b.id)).map(replayCard));
    else {
      // F20: the server's order (done newest landed first), its first cards.
      add(list, s === 'todo' ? todoGroups(items) : items.map(card));
      const left = count(s) - items.length;
      if (left > 0) add(list, h('button', { class: 'linkbtn more', onclick: () => showMore(s, items.length) }, `Show ${Math.min(left, S.board.column)} more of ${left}`));
    }
    return h('section', { class: 'col', style: `--c:var(--${s})`, 'aria-label': LABEL[s] }, h('h2', {}, LABEL[s], h('span', { class: 'n' }, count(s))), list);
  });
  const el = $('#columns');
  const scroll = [...el.querySelectorAll('.list')].map((l) => l.scrollTop);
  fill(el, ...cols);
  [...el.querySelectorAll('.list')].forEach((l, i) => { l.scrollTop = scroll[i] || 0; });
}

function showMore(status, shown) {
  const more = new Map((S.route.q.get('more') || '').split(',').filter(Boolean).map((x) => x.split(':')));
  more.set(status, shown + S.board.column);
  setParams({ more: [...more].map((x) => x.join(':')).join(',') });
  loadBoard();
}

// Idea #4: todo grouped by milestone, the milestone in progress first;
// inside a group the order of agt next (rank, from the server).
function todoGroups(items) {
  const sorted = [...items].sort((a, b) => (a.rank ?? Infinity) - (b.rank ?? Infinity) || a.id.localeCompare(b.id));
  const cur = S.board.milestones.find((m) => m.current)?.id;
  const keys = [...new Set(sorted.map((t) => t.milestone || ''))].sort((a, b) => (a === cur ? -1 : b === cur ? 1 : !a ? 1 : !b ? -1 : a.localeCompare(b)));
  return keys.map((k) => {
    const m = S.board.milestones.find((x) => x.id === k);
    return h('div', { class: `group${k && k === cur ? ' current' : ''}`, role: 'group', 'aria-label': k ? `Milestone ${k}` : 'No milestone' },
      h('header', {}, h('b', {}, k || 'no milestone'), m?.title ? h('span', { class: 't' }, m.title) : null, k === cur ? h('span', { class: 'cur' }, 'in progress') : null),
      sorted.filter((t) => (t.milestone || '') === k).map(card));
  });
}

const shortId = (id) => h('span', { class: 'id' }, id.slice(0, 6), '·', h('b', {}, id.slice(6)));
// A card's id: a click copies it (and does not open the card). Also the
// ids of the Control sub-tabs (labels, tickets, milestones, question
// numbers): what is the kind of id, for the tooltip; plain: shown as is
// (a ticket id is split for reading). Enter or Space copies too.
function copyId(id, { what = 'ticket id', plain = false, show = null } = {}) {
  const tip = `Click to copy the ${what}`;
  const el = h('span', { class: `id copyid${plain ? ' plain' : ''}`, title: tip, role: 'button', tabindex: '0', 'aria-label': `Copy ${what} ${id}` },
    show ?? (plain ? id : [id.slice(0, 6), '·', h('b', {}, id.slice(6))]));
  const copy = async (e) => {
    e.stopPropagation();
    e.preventDefault();
    try {
      await navigator.clipboard.writeText(id);
      el.classList.add('copied');
      el.title = 'Copied';
      setTimeout(() => { el.classList.remove('copied'); el.title = tip; }, 1200);
    } catch {}
  };
  el.addEventListener('click', copy);
  el.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') copy(e); });
  return el;
}
// Assumption NT8BGS: in the Control sub-tabs every id copies on a
// click (or Enter, Space): label, ticket and milestone ids and the
// question number. A ticket that opened its drawer from its id opens it
// now from its title (Question tab) or from a small arrow after the id
// (the label tabs' Tickets column, where no title is shown).
const ticketRef = (id) => h('span', { class: 'tref' }, copyId(id, { plain: true }),
  h('button', { class: 'idlink open', title: `Open ticket ${id}`, 'aria-label': `Open ticket ${id}`, onclick: (e) => { e.stopPropagation(); openTicket(id); } }, '↗'));
// Done when: one square per line, filled once the ticket met its DoD (YDP4RV).
const dwWords = (t) => `${t.checks.length} line${t.checks.length > 1 ? 's' : ''}${t.met ? ', met' : ', not met yet'}`;
const checksEl = (t) => (t.checks.length ? h('span', { class: 'checks', title: `Done when: ${dwWords(t)}` }, t.checks.map((c) => h('i', { class: c ? 'on' : '' })), h('span', {}, `${t.checks.length}`)) : null);
const phClass = (ph) => (ph.startsWith('owner:') ? 'owner' : ph.startsWith('rejected:') ? 'rework' : /^(land-back|stopped)/.test(ph) ? 'bad' : '');

function liveEl(t, step) {
  if (!t.working) return null;
  return h('div', { class: 'live' },
    h('span', { class: 'who' }, h('i', { class: 'pulse' }), `${t.working.role} at work`, t.working.since ? [' · ', since(t.working.since)] : null),
    step ? h('span', { class: 'step', title: step.step }, step.step) : null);
}

// F28: a ticket whose tests run now (a live marker in runs/).
function testingEl(t) {
  const r = S.running.filter((x) => x.ticket === t.id);
  if (!r.length) return null;
  const first = r[0];
  return h('div', { class: 'testing', title: r.map((x) => `${x.kind}${x.part ? ` ${x.part}` : ''}: ${x.command}`).join('\n') },
    h('i', { class: 'pulse' }), h('span', {}, 'tests running', first.started ? [' · ', since(first.started)] : null));
}

function card(t) {
  const open = S.route.q.get('t') === t.id;
  const step = S.steps[t.id];
  const c = h('button', { class: `card${open ? ' open' : ''}${t.ownerWait ? ' needs' : ''}`, 'data-id': t.id, onclick: () => openTicket(t.id) },
    h('span', { class: 'row' }, copyId(t.id), h('span', {}, t.type)),
    h('span', { class: 'title' }, t.title),
    t.checks.length || t.questions ? h('span', { class: 'marks' }, checksEl(t), t.questions ? h('span', { class: 'qbadge' }, `? ${t.questions} question${t.questions > 1 ? 's' : ''}`) : null) : null,
    t.status === 'done' || t.status === 'backlog' || t.status === 'cancel'
      ? h('span', { class: 'state' }, t.status === 'done' && t.landed ? ['landed ', ago(t.landed)] : null, t.status === 'cancel' && t.last ? ['cancelled ', ago(t.last)] : null, t.light ? h('span', { class: 'tag' }, 'light') : null, t.milestone ? h('span', { class: 'ms' }, t.milestone) : null)
      : h('span', { class: 'state' }, h('span', { class: `ph ${phClass(t.phase)}`, title: t.phaseTip || null }, t.phaseText), t.light ? h('span', { class: 'tag' }, 'light') : null, t.milestone ? h('span', { class: 'ms' }, t.milestone) : null),
    liveEl(t, step),
    testingEl(t),
    t.status === 'review' ? h('span', { class: 'lamps' }, [['review', 'in review'], ['owner', 'waits for owner'], ['land', 'passed, ready to land']].map(([k, l]) => h('span', { class: t.lamp === k ? `on ${k}` : '' }, h('i'), l))) : null);
  return c;
}

// ----- the replay of the board (F34–F39) -----
// The board's whole history (/api/b/<name>/replay, read once when the
// replay opens) laid on a clock that is played, paused and scrubbed. Two
// clocks: the board's own (real time) and the replay's (v, in the same
// milliseconds), where a quiet stretch counts at most QUIET. Nothing runs
// while the replay is paused or closed.
// Assumption KNMZR2: a stretch with no event plays as at most 3 minutes of
// history, and one of 10 minutes or more is said on the bar ("skipped 1h
// 8m with no event"); speeds 1 min/s (the default, so a board of a few
// hours plays in under a minute), 5 min/s, 20 min/s, 1 h/s; todo is one
// flat column in id order during a replay (no milestone groups), done and
// cancel newest first; the replay is not kept in the address; a card's
// click opens the ticket as it is now.
const SPEEDS = [[60, '1 min/s'], [300, '5 min/s'], [1200, '20 min/s'], [3600, '1 h/s']];
const QUIET = 3 * 60000;
const LEAD = 3000; // the empty board, before the first ticket
const HOLD = 1200; // ms the empty board, or the start played again, is held before the clock runs
const SKIP_SAID = 10 * 60000;
let R = null; // { model, v, playing, speed, wait, last, raf, dragging, sig, shown, flying, newer, error }

// The replay's clock over the given moments (real ms): v counts real time,
// a stretch with no moment counting at most QUIET. Used by the board's
// replay and the Flow tab's.
function clockOf(times, start, end) {
  const pieces = [];
  let v = 0;
  let prev = start;
  for (const t of times) {
    const gap = t - prev;
    if (gap <= 0) continue;
    const len = Math.min(gap, QUIET);
    pieces.push({ t0: prev, t1: t, v0: v, v1: v + len, quiet: gap > QUIET });
    v += len;
    prev = t;
  }
  const length = v;
  const piece = (key, x) => {
    let lo = 0;
    let hi = pieces.length - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (pieces[mid][`${key}1`] < x) lo = mid + 1;
      else hi = mid;
    }
    return pieces[lo];
  };
  const real = (x) => {
    if (!pieces.length || x >= length) return end;
    if (x <= 0) return start;
    const p = piece('v', x);
    return p.t0 + ((x - p.v0) / (p.v1 - p.v0)) * (p.t1 - p.t0);
  };
  // The clock's position of real time t.
  const vOf = (t) => {
    if (!pieces.length || t <= start) return 0;
    if (t >= end) return length;
    const p = piece('t', t);
    return p.v0 + ((t - p.t0) / (p.t1 - p.t0)) * (p.v1 - p.v0);
  };
  const quietAt = (x) => {
    if (!pieces.length || x <= 0 || x >= length) return null;
    const p = piece('v', x);
    return p.quiet ? { from: p.t0, to: p.t1 } : null;
  };
  return { start, end, length, real, vOf, quietAt };
}

function replayModel(hist) {
  const tickets = new Map(hist.tickets.map((t) => [t.id, t]));
  const events = hist.events.filter((e) => Number.isFinite(e.at) && (!e.ticket || tickets.has(e.ticket)));
  const times = [...new Set([...events.map((e) => e.at), ...hist.tickets.flatMap((t) => t.steps.map((s) => s.at))])].sort((a, b) => a - b);
  const first = times.length ? times[0] : hist.now;
  const clock = clockOf(times, first - LEAD, times.length ? times.at(-1) : first);
  const mine = new Map();
  for (const e of events) (mine.get(e.ticket || '') || mine.set(e.ticket || '', []).get(e.ticket || '')).push(e);
  const lastOf = (list, t) => {
    let last = null;
    for (const e of list || []) if (e.at <= t) last = e; else break;
    return last;
  };
  // The board at real time t: each ticket that existed then, its column,
  // since when, and the last line of its log.
  function at(t) {
    const out = new Map();
    for (const tk of hist.tickets) {
      const step = lastOf(tk.steps, t);
      if (step) out.set(tk.id, { status: step.status, since: step.at, step: step.event, last: lastOf(mine.get(tk.id), t) });
    }
    return out;
  }
  return { ...clock, at, tickets, events, boardAt: (t) => lastOf(mine.get(''), t) };
}

const stamp = (t) => {
  const d = new Date(t);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
};
// The tickets as they were at the replay's clock.
function replayTickets() {
  const rs = R.model.at(R.model.real(R.v));
  return [...rs].map(([id, x]) => ({ ...R.model.tickets.get(id), ...x }));
}
// F37: a replay card says only what was true then: its last log line and when.
function replayCard(t) {
  const what = t.step === 'untracked' && (!t.last || t.last.at <= t.since) ? 'Moved outside its log' : t.last ? eventWords(t.last, new Set()).title : '–';
  return h('button', { class: `card${S.route.q.get('t') === t.id ? ' open' : ''}`, 'data-id': t.id, 'data-rid': t.id, onclick: () => openTicket(t.id), title: 'Open the ticket as it is now' },
    h('span', { class: 'row' }, copyId(t.id), h('span', {}, t.type)),
    h('span', { class: 'title' }, t.title),
    h('span', { class: 'state' }, h('span', { class: 'ph' }, what), t.last ? h('span', { class: 'ms' }, stamp(t.last.at).slice(5, 16)) : null, t.light ? h('span', { class: 'tag' }, 'light') : null, t.milestone ? h('span', { class: 'ms' }, t.milestone) : null));
}

function openReplay() {
  if (R) return;
  R = { model: null, v: 0, playing: false, speed: 60, wait: 0, last: 0, raf: 0, dragging: false, sig: null, shown: new Map(), flying: new Set(), newer: false, error: null };
  const mine = R;
  replayBar();
  api(`/api/b/${encodeURIComponent(S.route.name)}/replay`).then((hist) => {
    if (R !== mine) return;
    R.model = replayModel(hist);
    R.playing = true;
    R.wait = HOLD;
    replayBar();
    replayPaint(false);
    play();
  }).catch((e) => {
    if (R !== mine) return;
    R.error = e.message;
    replayBar();
  });
}
function closeReplay(redraw = true) {
  if (!R) return;
  cancelAnimationFrame(R.raf);
  for (const g of document.querySelectorAll('.card.ghost')) g.remove();
  R = null;
  if (!redraw) return;
  replayBar();
  columns();
  if (S.board && S.board.query !== boardQuery()) loadBoard(); // searched during the replay
}
function play() {
  if (!R?.model) return;
  cancelAnimationFrame(R.raf);
  R.last = 0;
  const step = (ts) => {
    if (!R?.model || !R.playing) return;
    const dt = R.last ? ts - R.last : 0;
    if (R.wait > 0) R.wait -= dt;
    else if (!R.dragging) R.v = Math.min(R.model.length, R.v + dt * R.speed);
    R.last = ts;
    if (R.v >= R.model.length) R.playing = false;
    replayPaint(true);
    if (R.playing) R.raf = requestAnimationFrame(step);
  };
  R.raf = requestAnimationFrame(step);
}
function playPause() {
  if (!R?.model) return;
  if (R.playing) {
    R.playing = false;
    cancelAnimationFrame(R.raf);
  } else {
    if (R.v >= R.model.length) {
      R.v = 0;
      R.wait = HOLD;
    }
    R.playing = true;
    play();
  }
  replayPaint(false);
}

// F35: the bar. Built once per state of the replay; the clock, the slider,
// the play button and the note are updated in place while it plays.
function replayBar() {
  const slot = $('#replay');
  if (!slot) return;
  $('#columns')?.classList.toggle('replaying', !!R);
  const open = $('#r-open');
  if (open) open.hidden = !!R;
  if (!R) return fill(slot);
  const exit = h('button', { class: 'livebtn', id: 'r-exit', onclick: () => closeReplay() }, '■ Back to live');
  const tag = h('span', { class: 'rtag', title: 'The board shows its history, not the board now' }, 'Replay · history');
  if (R.error) return fill(slot, h('div', { class: 'replay', role: 'group', 'aria-label': 'Replay' }, tag, h('span', { class: 'rnote bad' }, R.error), exit));
  if (!R.model) return fill(slot, h('div', { class: 'replay', role: 'group', 'aria-label': 'Replay' }, tag, h('span', { class: 'rnote' }, 'Reading the whole history…'), exit));
  const m = R.model;
  fill(slot, h('div', { class: 'replay', role: 'group', 'aria-label': 'Replay of the board\'s history' },
    tag,
    h('button', { class: 'linkbtn', id: 'r-play', onclick: playPause }),
    h('select', { id: 'r-speed', 'aria-label': 'Speed', onchange: (e) => { R.speed = Number(e.target.value); } }, SPEEDS.map(([v, label]) => h('option', { value: v, selected: v === R.speed }, label))),
    h('span', { class: 'rclock', id: 'r-clock' }),
    h('input', {
      type: 'range', id: 'r-pos', min: 0, max: Math.max(1, Math.round(m.length)), step: 1000, value: Math.round(R.v), 'aria-label': 'Point in the history',
      oninput: (e) => { R.v = Number(e.target.value); replayPaint(false); },
      onpointerdown: () => { R.dragging = true; },
    }),
    exit,
    h('span', { class: 'rspan' }, `${stamp(m.start + LEAD).slice(0, 16)} → ${stamp(m.end).slice(0, 16)} · ${m.events.length} events`),
    h('span', { class: 'rnote', id: 'r-note', 'aria-live': 'polite' })));
  replayPaint(false);
}

for (const ev of ['pointerup', 'pointercancel']) document.addEventListener(ev, () => { if (R) R.dragging = false; });

const boardWords = (e) => (e.event === 'milestone' ? `milestone ${e.id} made` : e.event === 'gate-passed' ? `gate of ${e.id} passed` : e.event === 'fulltest' ? `full test ${e.exit === 0 ? 'passed' : 'failed'}${e.milestone ? ` (${e.milestone})` : ''}` : e.event);

// The clock, the bar, and the cards when the board of that moment differs
// from the one shown (F38: a card that changed column moves there, a new
// card fades in; nothing moves for prefers-reduced-motion or a scrub).
function replayPaint(animate) {
  if (!R?.model || !$('#columns')) return;
  const m = R.model;
  const t = m.real(R.v);
  const c = $('#r-clock');
  if (c) c.textContent = stamp(t);
  const pos = $('#r-pos');
  if (pos && !R.dragging) pos.value = Math.round(R.v);
  const pb = $('#r-play');
  if (pb) {
    const label = R.playing ? 'Pause' : R.v >= m.length ? 'Play again' : 'Play';
    pb.textContent = `${R.playing ? '❚❚' : '▶'} ${label}`;
    pb.setAttribute('aria-label', label);
  }
  const note = $('#r-note');
  if (note) {
    const q = m.quietAt(R.v);
    const b = m.boardAt(t);
    const parts = [
      q && q.to - q.from >= SKIP_SAID ? `⏩ skipped ${span(q.to - q.from)} with no event` : null,
      R.v >= m.length ? 'This is the board as it was when the replay opened.' : null,
      b ? `Board: ${boardWords(b)} at ${stamp(b.at).slice(11, 16)}` : null,
      R.newer ? 'The live board changed since: Back to live shows it.' : null,
    ].filter(Boolean);
    const text = parts.join(' · ');
    if (note.textContent !== text) note.textContent = text;
    note.classList.toggle('newer', R.newer);
  }
  const rs = m.at(t);
  const sig = [...rs].map(([id, x]) => `${id}:${x.status}:${x.last ? x.last.at + x.last.event : ''}`).join('|');
  if (sig === R.sig) return;
  R.sig = sig;
  const before = new Map();
  if (animate) for (const el of document.querySelectorAll('#columns [data-rid]')) before.set(el.dataset.rid, el.getBoundingClientRect());
  columns();
  const was = R.shown;
  R.shown = new Map([...rs].map(([id, x]) => [id, x.status]));
  for (const id of R.flying) {
    const el = document.querySelector(`#columns [data-rid="${CSS.escape(id)}"]`);
    if (el) el.style.visibility = 'hidden';
  }
  if (!animate || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  for (const [id, status] of R.shown) {
    const el = document.querySelector(`#columns [data-rid="${CSS.escape(id)}"]`);
    if (!el) continue;
    if (!was.has(id)) { el.classList.add('born'); continue; }
    const from = before.get(id);
    if (was.get(id) !== status && from) fly(id, el, from);
  }
}
// A card that changed column flies from where it was to where it is now
// (a copy above the page, so the columns' scrolling does not clip it).
function fly(id, el, from) {
  const to = el.getBoundingClientRect();
  const g = el.cloneNode(true);
  g.classList.add('ghost');
  g.style.cssText = `left:${from.left}px;top:${from.top}px;width:${from.width}px`;
  document.body.append(g);
  el.style.visibility = 'hidden';
  R.flying.add(id);
  const mine = R;
  const done = () => {
    g.remove();
    if (R !== mine) return;
    R.flying.delete(id);
    const now = document.querySelector(`#columns [data-rid="${CSS.escape(id)}"]`);
    if (now) now.style.visibility = '';
  };
  const a = g.animate([{ transform: 'translate(0, 0)' }, { transform: `translate(${to.left - from.left}px, ${to.top - from.top}px)` }], { duration: 650, easing: 'cubic-bezier(.4, 0, .2, 1)' });
  a.onfinish = done;
  a.oncancel = done;
}

// ----- the Flow tab -----
// The ticket lifecycle diagram of docs/alur-tiket.html (/api/flow, read
// once per page; the server reads the file again when it changed) and,
// with id=<ticket>, the boxes that ticket went through
// (/api/b/<name>/flow/<id>): the box it stands in now lit, the arrows and
// boxes it passed drawn strong with their visits counted, its steps listed
// beside, and a replay of its journey on the same clock as the board's
// replay (quiet stretches shortened and said). Nothing runs unless it plays.
// Assumption SKAXFG: the journey opens showing the whole path up to now
// (Play starts it from the first step); a click on a step pauses there;
// the default speed is 1 min/s as the board's replay; the diagram's own
// colours are kept and given dark values with the page's theme; a
// cancelled ticket ends in the Cancel box, its pill saying so.
const FL = { doc: null, docErr: null, docLoading: false, key: null, data: null, err: null, model: null, v: 0, playing: false, played: false, speed: 60, wait: 0, last: 0, raf: 0, dragging: false, shown: -2, mk: null, route: [], walk: 0 };
const flowId = () => S.route.q.get('id') || null;
function flowStop() {
  cancelAnimationFrame(FL.raf);
  FL.playing = false;
  // Paused: the marker stops walking and stands on the box of its step.
  cancelAnimationFrame(FL.walk);
  if (FL.route.length) {
    FL.mk = FL.route.at(-1);
    FL.route = [];
    const mk = $('#f-marker');
    if (mk) flowPlace(mk, FL.mk);
  }
}
async function loadFlowDoc() {
  if (FL.doc || FL.docLoading) return;
  FL.docLoading = true;
  try {
    FL.doc = await api('/api/flow');
    FL.docErr = null;
  } catch (e) {
    FL.docErr = e.message;
  }
  FL.docLoading = false;
  if (tabOf() === 'flow') flowPage(true);
}
// The ticket's path, asked again when the board changed (not while it plays).
async function loadFlow() {
  const id = flowId();
  if (!id || tabOf() !== 'flow' || FL.playing) return;
  const key = `${S.route.name}|${id}`;
  try {
    const d = await api(`/api/b/${encodeURIComponent(S.route.name)}/flow/${encodeURIComponent(id)}`);
    if (key !== `${S.route.name}|${flowId()}`) return;
    const atEnd = !FL.model || FL.v >= FL.model.length;
    FL.data = d;
    FL.err = null;
    const times = d.steps.map((x) => x.t).filter(Number.isFinite);
    FL.model = times.length ? clockOf(times, times[0] - LEAD, times.at(-1)) : null;
    if (atEnd && FL.model) FL.v = FL.model.length;
  } catch (e) {
    FL.err = e.message;
  }
  FL.shown = -2;
  if (tabOf() === 'flow') flowPage(true);
}

// The box of a node in the diagram's own units: { x, y, w, h }.
function boxOf(svgEl, node) {
  const g = svgEl.querySelector(`[data-node="${CSS.escape(node)}"]`);
  if (!g) return null;
  const r = g.querySelector('rect.box');
  if (r) return { x: +r.getAttribute('x'), y: +r.getAttribute('y'), w: +r.getAttribute('width'), h: +r.getAttribute('height') };
  const c = g.querySelector('circle');
  if (!c) return null;
  const rr = +c.getAttribute('r');
  return { x: +c.getAttribute('cx') - rr, y: +c.getAttribute('cy') - rr, w: 2 * rr, h: 2 * rr };
}
const sv2 = (tag, attrs, text) => {
  const el = document.createElementNS(SVGNS, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  if (text !== undefined) el.textContent = text;
  return el;
};

function flowPage(force = false) {
  const view = $('#view');
  view.className = '';
  const id = flowId();
  const key = `${S.route.name}|${id || ''}`;
  if (FL.key !== key) {
    flowStop();
    Object.assign(FL, { key, data: null, err: null, model: null, v: 0, played: false, shown: -2 });
    force = true;
  }
  if (!FL.doc && !FL.docErr) loadFlowDoc();
  if (id && !FL.data && !FL.err) loadFlow();
  if (!force && $('.flowpage', view)) return;
  const d = FL.doc;
  if (!d) return fill(view, h('div', { class: 'tabpage flowpage' }, h('p', { class: FL.docErr ? 'note err' : 'note' }, FL.docErr || 'Loading the diagram…')));
  let css = $('#flowcss');
  if (!css) document.head.append(css = h('style', { id: 'flowcss' }));
  if (css.textContent !== d.css) css.textContent = d.css;
  const prose = (ps) => ps.map((p) => (p.code ? h('code', {}, p.text) : p.b ? h('b', {}, p.text) : p.text));
  const tpl = document.createElement('template');
  tpl.innerHTML = d.svg;
  const svgEl = tpl.content.querySelector('svg');
  const legend = h('div', { class: 'legend' }, d.legend.map((l) => h('span', {}, h('i', { class: l.kind }), l.text)));
  const canvas = h('div', { class: 'canvas', id: 'f-canvas' }, svgEl);
  const notes = h('ul', { class: 'fnotes' }, d.notes.map((n) => h('li', {}, prose(n))));
  if (!id) {
    fill(view, h('div', { class: 'tabpage flowpage' },
      h('p', { class: 'lead' }, 'How a ticket travels through agent-tickets, from backlog to done. To see one ticket\'s journey on it, open the ticket and choose Show flow. The diagram is docs/alur-tiket.html, in the project\'s language.'),
      h('div', { class: 'flowdoc' }, h('h2', { class: 'ftitle' }, d.title), h('p', { class: 'fsub' }, prose(d.intro)), legend, canvas, notes)));
    return;
  }
  const t = FL.data;
  const back = h('a', { class: 'linkbtn', href: href('board', S.route.name, { tab: 'flow' }), 'data-nav': '' }, 'General flow');
  if (!t) {
    fill(view, h('div', { class: 'tabpage flowpage' }, h('div', { class: 'fhead' }, h('span', { class: 'mono' }, id), back), h('p', { class: FL.err ? 'note err' : 'note' }, FL.err || 'Loading the ticket\'s journey…')));
    return;
  }
  svgEl.append(sv2('g', { class: 'fvisits', id: 'f-visits' }), sv2('g', { class: 'fmarker', id: 'f-marker' }));
  const head = h('div', { class: 'fhead' },
    copyId(t.id), h('span', { class: 'spill', style: `--c:var(--${t.status})` }, LABEL[t.status]),
    h('b', { class: 'ftt' }, t.title),
    h('span', { class: 'fnow' }, 'now: ', t.phaseText),
    h('span', { class: 'spacer' }),
    h('button', { class: 'linkbtn', onclick: () => openTicket(t.id) }, 'Open ticket'), back);
  const list = h('ol', { class: 'fsteps', id: 'f-steps', 'aria-label': 'Steps of the ticket' });
  let day = '';
  t.steps.forEach((s, i) => {
    const st = stamp(s.t);
    if (st.slice(0, 10) !== day) {
      day = st.slice(0, 10);
      add(list, h('li', { class: 'fday' }, day));
    }
    add(list, h('li', {}, h('button', { 'data-i': i, title: 'Show the ticket at this step', onclick: () => flowJump(i) }, h('time', {}, st.slice(11, 16)), h('span', {}, s.words))));
  });
  fill(view, h('div', { class: 'tabpage flowpage' }, head,
    flowBar(),
    h('div', { class: 'fgrid' }, h('div', { class: 'flowdoc trip' }, legend, canvas), h('aside', { class: 'fside' }, h('h3', {}, `Steps · ${t.steps.length}`), list)),
    h('details', { class: 'flowdoc fabout' }, h('summary', {}, `About this diagram: ${d.title}`), h('p', { class: 'fsub' }, prose(d.intro)), notes)));
  FL.shown = -2;
  flowPaint(false, 'list');
  flowTop();
}
// The diagram opens at its top (where every ticket starts); the step list
// still shows the step on show.
function flowTop() {
  $('#f-canvas')?.scrollTo({ left: 0, top: 0, behavior: 'auto' });
}

function flowBar() {
  if (!FL.model) return h('div', { class: 'replay fbar' }, h('span', { class: 'rnote' }, 'No step with a time in its log.'));
  return h('div', { class: 'replay fbar', role: 'group', 'aria-label': 'Replay of the ticket\'s journey' },
    h('span', { class: 'rtag' }, 'Journey'),
    h('button', { class: 'linkbtn', id: 'f-play', onclick: flowPlayPause }),
    h('button', { class: 'linkbtn', id: 'f-stop', title: 'Stop the journey and show it as it opened; Play starts it again from the first step', onclick: flowStopBtn }, '■ Stop'),
    h('select', { id: 'f-speed', 'aria-label': 'Speed', onchange: (e) => { FL.speed = Number(e.target.value); } }, SPEEDS.map(([v, label]) => h('option', { value: v, selected: v === FL.speed }, label))),
    h('span', { class: 'rclock', id: 'f-clock' }),
    h('input', {
      type: 'range', id: 'f-pos', min: 0, max: Math.max(1, Math.round(FL.model.length)), step: 1000, value: Math.round(FL.v), 'aria-label': 'Point in the journey',
      oninput: (e) => { FL.v = Number(e.target.value); FL.played = true; flowPaint(false); },
      onpointerdown: () => { FL.dragging = true; },
    }),
    h('span', { class: 'rnote', id: 'f-note', 'aria-live': 'polite' }));
}
for (const ev of ['pointerup', 'pointercancel']) document.addEventListener(ev, () => { FL.dragging = false; });

function flowRun() {
  cancelAnimationFrame(FL.raf);
  FL.last = 0;
  const step = (ts) => {
    if (!FL.model || !FL.playing || tabOf() !== 'flow') return;
    const dt = FL.last ? ts - FL.last : 0;
    if (FL.wait > 0) FL.wait -= dt;
    else if (!FL.dragging) FL.v = Math.min(FL.model.length, FL.v + dt * FL.speed);
    FL.last = ts;
    if (FL.v >= FL.model.length) FL.playing = false;
    flowPaint(true);
    if (FL.playing) FL.raf = requestAnimationFrame(step);
  };
  FL.raf = requestAnimationFrame(step);
}
function flowRestart() {
  if (!FL.model) return;
  FL.v = 0;
  FL.wait = HOLD;
  FL.playing = true;
  FL.played = true;
  flowPaint(false);
  flowRun();
}
// Stop: the journey back to how it opened (the whole path up to now, the
// button Play); it moves again only on Play, from its first step.
function flowStopBtn() {
  if (!FL.model) return;
  flowStop();
  FL.v = FL.model.length;
  FL.wait = 0;
  FL.played = false;
  FL.pick = null;
  flowPaint(false, 'list');
  flowTop();
}
function flowPlayPause() {
  if (!FL.model) return;
  if (FL.playing) {
    flowStop();
    return flowPaint(false);
  }
  if (FL.v >= FL.model.length) return flowRestart();
  FL.playing = true;
  FL.played = true;
  flowRun();
  flowPaint(false);
}
function flowJump(i) {
  const s = FL.data?.steps[i];
  if (!s || !FL.model) return;
  flowStop();
  FL.played = true;
  FL.v = FL.model.vOf(s.t);
  FL.pick = i; // several steps at one moment: the one clicked
  flowPaint(false, true);
}

// The marker's place at rest: inside its box, bottom left.
const flowRest = (b) => ({ x: b.x + 14, y: b.y + b.h - 14 });
function flowPlace(mk, p) {
  mk.setAttribute('transform', `translate(${p.x} ${p.y})`);
  mk.style.transform = `translate(${p.x}px, ${p.y}px)`;
}
// The points the marker goes through from step `from` to step `to`: out of
// its box to the arrow taken, along the arrow (its drawn wire), into the
// next box, each step in turn. Between a box and an arrow it moves square
// to the arrow's end (one corner), never across the drawing; a move with
// no arrow in the diagram turns one corner from box to box.
function flowRoute(svgEl, steps, from, to, rest) {
  const pts = FL.route;
  const corner = (p, r, flat) => {
    const c = flat ? { x: r.x, y: p.y } : { x: p.x, y: r.y };
    if (Math.abs(c.x - p.x) + Math.abs(c.y - p.y) > 1 && Math.abs(c.x - r.x) + Math.abs(c.y - r.y) > 1) pts.push(c);
  };
  let here = pts.at(-1) || FL.mk;
  for (let i = from + 1; i <= to; i++) {
    const s = steps[i];
    if (s.node === steps[i - 1]?.node) continue;
    const b = i < to ? boxOf(svgEl, s.node) : null;
    const next = b ? flowRest(b) : i === to ? rest : null;
    if (!next) continue;
    const wire = s.edge && svgEl.querySelector(`[data-edge="${CSS.escape(s.edge)}"] path.wire`);
    if (wire) {
      const len = wire.getTotalLength();
      const n = Math.max(2, Math.ceil(len / 6));
      const w = [];
      for (let k = 0; k <= n; k++) {
        const q = wire.getPointAtLength((len * k) / n);
        w.push({ x: q.x, y: q.y });
      }
      const flat = (a, c) => Math.abs(c.x - a.x) >= Math.abs(c.y - a.y);
      corner(w[0], here, flat(w[0], w[1]));
      pts.push(...w);
      corner(w.at(-1), next, flat(w.at(-2), w.at(-1)));
    } else {
      corner(here, next, true);
    }
    pts.push(next);
    here = next;
  }
  if (pts.at(-1) !== rest) pts.push(rest);
}
// Moves the marker along FL.route, fast enough to finish what is left in
// under a second, so a run of quick steps never falls behind the clock.
function flowWalk() {
  cancelAnimationFrame(FL.walk);
  let last = 0;
  const step = (ts) => {
    const mk = $('#f-marker');
    if (!mk || !FL.mk || !FL.route.length) return;
    const dt = last ? Math.min(ts - last, 50) : 16;
    last = ts;
    let left = 0;
    let p0 = FL.mk;
    for (const p of FL.route) {
      left += Math.hypot(p.x - p0.x, p.y - p0.y);
      p0 = p;
    }
    let d = Math.max(0.5, left / 900) * dt;
    while (d > 0 && FL.route.length) {
      const p = FL.route[0];
      const seg = Math.hypot(p.x - FL.mk.x, p.y - FL.mk.y);
      if (seg <= d) {
        FL.mk = p;
        FL.route.shift();
        d -= seg;
      } else {
        FL.mk = { x: FL.mk.x + ((p.x - FL.mk.x) * d) / seg, y: FL.mk.y + ((p.y - FL.mk.y) * d) / seg };
        d = 0;
      }
    }
    flowPlace(mk, FL.mk);
    flowFollow(FL.mk);
    if (FL.route.length) FL.walk = requestAnimationFrame(step);
  };
  FL.walk = requestAnimationFrame(step);
}

// Keeps the walking marker in sight: when it leaves the middle of the
// canvas, the view eases toward it.
function flowFollow(p) {
  const canvas = $('#f-canvas');
  const svgEl = canvas?.querySelector('svg');
  if (!svgEl) return;
  const k = svgEl.getBoundingClientRect().width / svgEl.viewBox.baseVal.width;
  const x = p.x * k - canvas.scrollLeft;
  const y = p.y * k - canvas.scrollTop;
  const mx = canvas.clientWidth * 0.25;
  const my = canvas.clientHeight * 0.25;
  const dx = x < mx ? x - mx : x > canvas.clientWidth - mx ? x - (canvas.clientWidth - mx) : 0;
  const dy = y < my ? y - my : y > canvas.clientHeight - my ? y - (canvas.clientHeight - my) : 0;
  if (dx || dy) canvas.scrollTo({ left: canvas.scrollLeft + dx * 0.2, top: canvas.scrollTop + dy * 0.2, behavior: 'auto' });
}

// The diagram, the step list and the bar at the clock's position.
function flowPaint(animate, scroll = false) {
  const t = FL.data;
  const svgEl = $('#f-canvas svg');
  if (!t || !svgEl) return;
  const m = FL.model;
  const at = m ? m.real(FL.v) : Infinity;
  let idx = t.steps.length - 1;
  if (m && FL.v < m.length) {
    idx = -1;
    t.steps.forEach((s, i) => { if (s.t <= at) idx = i; });
  }
  if (FL.pick !== undefined && FL.pick !== null) {
    if (t.steps[FL.pick] && t.steps[FL.pick].t === t.steps[Math.max(0, idx)]?.t) idx = FL.pick;
    if (FL.playing) FL.pick = null;
  }
  const sb = $('#f-stop');
  if (sb) sb.disabled = !FL.played;
  const pb = $('#f-play');
  if (pb) {
    const label = FL.playing ? 'Pause' : !m || FL.v >= m.length || !FL.played ? 'Play' : 'Resume';
    pb.textContent = `${FL.playing ? '❚❚' : '▶'} ${label}`;
    pb.setAttribute('aria-label', label);
  }
  const c = $('#f-clock');
  if (c) c.textContent = idx >= 0 ? stamp(Math.min(at, t.steps.at(-1).t)) : m ? stamp(m.start + LEAD) : '';
  const pos = $('#f-pos');
  if (pos && !FL.dragging) pos.value = Math.round(FL.v);
  const note = $('#f-note');
  if (note && m) {
    const q = m.quietAt(FL.v);
    const parts = [
      FL.playing && q && q.to - q.from >= SKIP_SAID ? `⏩ skipped ${span(q.to - q.from)} with no step` : null,
      idx >= 0 ? t.steps[idx].words : 'Before its first step',
      FL.v >= m.length ? 'This is where the ticket stands now.' : null,
    ].filter(Boolean);
    const text = parts.join(' · ');
    if (note.textContent !== text) note.textContent = text;
  }
  if (idx === FL.shown) return;
  const before = FL.shown;
  FL.shown = idx;
  // The path up to the step: boxes passed, arrows taken, visits.
  for (const el of svgEl.querySelectorAll('.seen, .went, .here')) el.classList.remove('seen', 'went', 'here');
  const visits = new Map();
  let prev = null;
  let where = null;
  for (let i = 0; i <= idx; i++) {
    const s = t.steps[i];
    if (s.edge) for (const el of svgEl.querySelectorAll(`[data-edge="${CSS.escape(s.edge)}"]`)) el.classList.add('went');
    if (s.node !== prev) visits.set(s.node, (visits.get(s.node) || 0) + 1);
    if (i === 0) svgEl.querySelector(`[data-node="${s.edge?.startsWith('start-todo->') ? 'start-todo' : 'start'}"]`)?.classList.add('seen');
    where = s.node;
    prev = s.node;
  }
  for (const n of visits.keys()) svgEl.querySelector(`[data-node="${CSS.escape(n)}"]`)?.classList.add('seen');
  const cancelled = idx >= 0 && t.steps[idx].node === 'cancel';
  if (where) svgEl.querySelector(`[data-node="${CSS.escape(where)}"]`)?.classList.add('here');
  const vg = $('#f-visits');
  vg.replaceChildren();
  for (const [n, k] of visits) {
    const b = boxOf(svgEl, n);
    if (!b || k < 2) continue;
    const x = b.x + b.w - 34;
    vg.append(sv2('rect', { x, y: b.y - 11, width: 40, height: 20, rx: 10, class: 'fvbg' }), sv2('text', { x: x + 20, y: b.y + 3, 'text-anchor': 'middle', class: 'fvtx' }, `×${k}`));
  }
  // The marker: on the box it stands in, with the time of the step.
  const mk = $('#f-marker');
  const b = where && boxOf(svgEl, where);
  let walking = false;
  mk.replaceChildren();
  if (!b || idx < 0) {
    mk.style.display = 'none';
  } else {
    mk.style.display = '';
    const s = t.steps[idx];
    const label = `${stamp(s.t).slice(5, 16)}${cancelled ? ' · cancelled' : ''}`;
    mk.append(sv2('circle', { cx: 0, cy: 0, r: 9, class: 'fdot' }), sv2('rect', { x: 14, y: -11, width: label.length * 7.4 + 12, height: 22, rx: 11, class: `fpill${cancelled ? ' bad' : ''}` }), sv2('text', { x: 20, y: 4, class: 'fptx' }, label));
    const rest = flowRest(b);
    // While it plays forward the marker walks along the arrows it took;
    // anything else (a jump, a scrub, a redraw) puts it on its box at once.
    if (animate && FL.mk && before >= 0 && idx > before && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      flowRoute(svgEl, t.steps, before, idx, rest);
      flowWalk();
      walking = true;
    } else {
      cancelAnimationFrame(FL.walk);
      FL.route = [];
      FL.mk = rest;
      flowPlace(mk, rest);
    }
  }
  if (!b || idx < 0) {
    cancelAnimationFrame(FL.walk);
    FL.route = [];
    FL.mk = null;
  }
  // The list: the step on show, the ones still to come.
  for (const el of document.querySelectorAll('#f-steps button[data-i]')) {
    const i = Number(el.dataset.i);
    el.classList.toggle('cur', i === idx);
    el.classList.toggle('later', i > idx);
    if (i === idx) el.setAttribute('aria-current', 'step');
    else el.removeAttribute('aria-current');
  }
  // Keep the marker and its step in sight while it plays, or on a jump.
  if ((animate || scroll) && b) {
    // A walking marker is followed by flowWalk instead, so the view does
    // not run ahead of it to the box it is going to.
    if (!walking && scroll !== 'list') {
      const canvas = $('#f-canvas');
      const k = svgEl.getBoundingClientRect().width / svgEl.viewBox.baseVal.width;
      const cx = (b.x + b.w / 2) * k;
      const cy = (b.y + b.h / 2) * k;
      canvas.scrollTo({ left: cx - canvas.clientWidth / 2, top: cy - canvas.clientHeight / 2, behavior: animate ? 'smooth' : 'auto' });
    }
    const cur = $('#f-steps button.cur');
    const list = $('#f-steps');
    if (cur && list && list.scrollHeight > list.clientHeight) list.scrollTop = cur.offsetTop - list.offsetTop - list.clientHeight / 2;
  }
}

// ----- the Dependencies tab -----
// Which ticket in Todo, In progress or Review waits for which (web/deps.js), drawn like the Flow tab's
// diagram: the same stylesheet (docs/alur-tiket.html through /api/flow), the
// same boxes, arrows and grid. Hover or focus a box to keep only its chain
// lit; a click opens the ticket. − and +, Fit width, or Ctrl/⌘ with the wheel
// (a trackpad pinch) zoom the graph; the zoom stays while the page is open.
const DEPS_ZOOM = { min: 0.2, max: 2, step: 1.25, now: 1 };
// The bar, and the zoom it sets on the graph's svg of the size w × h.
function depsZoom(canvas, root, w, h0) {
  const pct = h('button', { class: 'linkbtn zpct', title: 'Back to 100%', onclick: () => to(1) });
  const out = h('button', { class: 'linkbtn', title: 'Zoom out', 'aria-label': 'Zoom out', onclick: () => to(DEPS_ZOOM.now / DEPS_ZOOM.step) }, '−');
  const inn = h('button', { class: 'linkbtn', title: 'Zoom in', 'aria-label': 'Zoom in', onclick: () => to(DEPS_ZOOM.now * DEPS_ZOOM.step) }, '+');
  const show = () => {
    const z = DEPS_ZOOM.now;
    root.setAttribute('width', Math.floor(w * z));
    root.setAttribute('height', Math.floor(h0 * z));
    pct.textContent = `${Math.round(z * 100)}%`;
    out.disabled = z <= DEPS_ZOOM.min;
    inn.disabled = z >= DEPS_ZOOM.max;
  };
  // The point of the graph under `at` (the pointer, or else the middle of
  // what is seen) stays where it is.
  function to(z, at) {
    const seen = canvas.getBoundingClientRect();
    const x = at ? at.clientX : seen.left + seen.width / 2;
    const y = at ? at.clientY : (Math.max(seen.top, 0) + Math.min(seen.bottom, innerHeight)) / 2;
    const a = root.getBoundingClientRect();
    DEPS_ZOOM.now = Math.min(DEPS_ZOOM.max, Math.max(DEPS_ZOOM.min, z));
    show();
    const b = root.getBoundingClientRect();
    canvas.scrollLeft += b.left + ((x - a.left) / a.width) * b.width - x;
    scrollBy(0, b.top + ((y - a.top) / a.height) * b.height - y);
  }
  canvas.addEventListener('wheel', (e) => {
    if (!e.ctrlKey && !e.metaKey) return;
    e.preventDefault();
    // A mouse notch is far larger than a pinch's steps: it is capped.
    to(DEPS_ZOOM.now * Math.exp(-Math.max(-25, Math.min(25, e.deltaY)) / 100), e);
  }, { passive: false });
  show();
  const fit = h('button', { class: 'linkbtn', title: 'Zoom out until the whole width shows', onclick: () => to(Math.min(1, canvas.clientWidth / w)) }, 'Fit width');
  return h('div', { class: 'zoombar', role: 'group', 'aria-label': 'Zoom' }, out, pct, inn, fit);
}

function depsPage(force = false) {
  const view = $('#view');
  view.className = '';
  if (!FL.doc && !FL.docErr) loadFlowDoc().then(() => { if (tabOf() === 'deps') depsPage(true); });
  const note = (text, err) => fill(view, h('div', { class: 'tabpage depspage' }, h('p', { class: err ? 'note err' : 'note' }, text)));
  if (FL.docErr) return note(FL.docErr, true);
  const deps = S.tabs.deps;
  if (deps?.error) return note(deps.error, true);
  if (!FL.doc || !deps) return note(S.error ? '' : 'Loading…');
  // Drawn again only when what it shows changed, so scrolling and hovering
  // are not lost to every board update.
  const key = JSON.stringify([S.route.name, deps.tickets.map((t) => [t.id, t.status, t.title, t.phaseText, t.blockedBy])]);
  const old = $('.depspage', view);
  if (!force && old?.dataset.key === key) return;
  const keep = $('#d-canvas', view);
  const at = keep && old.dataset.board === S.route.name ? keep.scrollLeft : null;

  let css = $('#flowcss');
  if (!css) document.head.append(css = h('style', { id: 'flowcss' }));
  if (css.textContent !== FL.doc.css) css.textContent = FL.doc.css;

  // In the order agt next takes them: its rank.
  const all = [...deps.tickets].sort((a, b) => (a.rank ?? Infinity) - (b.rank ?? Infinity) || a.id.localeCompare(b.id));
  const byId = new Map(all.map((t) => [t.id, t]));
  const g = AgtDeps.layout(all);
  const waits = (n) => n.outside.map((id) => `${id} (${LABEL[byId.get(id).status]})`).join(', ');
  const free = (n) => !n.from.length && !n.outside.length;
  const lead = h('p', { class: 'lead' }, 'Which ticket in Todo, In progress or Review waits for which (blocked_by). An arrow goes from the ticket to finish first to the ticket that waits for it. Hover a box to see its whole chain; click it to open the ticket.');
  const legend = h('div', { class: 'legend' },
    ['todo', 'in_progress', 'review'].map((s) => h('span', { class: 'spill', style: `--c:var(--${s})` }, LABEL[s])),
    h('span', {}, h('i', { class: 'k-main' }), 'waits for'),
    h('span', {}, h('i', { class: 'dimplied' }), 'waits for, also said by a longer chain'),
    h('span', {}, h('i', { class: 'dfree' }), 'waits for no unfinished ticket'),
    h('span', {}, h('i', { class: 'dout' }), 'also waits for a ticket in Backlog or Cancel'));

  let canvas = null;
  let zoom = null;
  if (g.boxes.length) {
    const root = sv2('svg', { viewBox: `0 0 ${g.width} ${g.height}`, width: g.width, height: g.height, role: 'group', 'aria-label': 'Dependencies of the open tickets' });
    const marker = sv2('marker', { id: 'dep-main', viewBox: '0 0 10 10', refX: 9, refY: 5, markerWidth: 7, markerHeight: 7, orient: 'auto' });
    marker.append(sv2('path', { d: 'M0,0 L10,5 L0,10 z', class: 'm-main' }));
    const defs = sv2('defs', {});
    defs.append(marker);
    root.append(defs);
    const wires = g.wires.map((w) => {
      const el = sv2('g', { class: `e k-main${w.implied ? ' implied' : ''}` });
      el.append(sv2('title', {}, `${w.to} waits for ${w.from}${w.implied ? ' (a longer chain says it too)' : ''}`), sv2('path', { d: w.d, class: 'ins', fill: 'none' }), sv2('path', { d: w.d, class: 'wire', 'marker-end': 'url(#dep-main)' }));
      root.append(el);
      return { ...w, el };
    });
    const boxes = new Map();
    const light = (id) => {
      root.classList.toggle('focus', !!id);
      const c = id ? AgtDeps.chainOf(g.boxes, id) : null;
      const on = (x) => !!c && (x === id || c.before.has(x) || c.after.has(x));
      for (const [x, el] of boxes) el.classList.toggle('on', on(x));
      // Only the arrows on the chain: into the ticket's blockers, or out of
      // what waits for it.
      for (const w of wires) w.el.classList.toggle('on', !!c && ((c.before.has(w.from) && (w.to === id || c.before.has(w.to))) || (c.after.has(w.to) && (w.from === id || c.after.has(w.from)))));
    };
    for (const n of g.boxes) {
      const t = byId.get(n.id);
      const el = sv2('g', { class: `snode${free(n) ? ' free' : ''}${n.outside.length ? ' out' : ''}`, style: `--c:var(--${t.status})`, 'data-id': n.id, tabindex: 0, role: 'button', 'aria-label': `${n.id} ${t.title}, ${LABEL[t.status]}` });
      el.append(
        sv2('title', {}, [`${n.id} ${t.title}`, `${LABEL[t.status]} · ${t.phaseText}`, n.from.length ? `Waits for: ${n.from.join(', ')}` : null, n.outside.length ? `Not open yet or cancelled: ${waits(n)}` : null].filter(Boolean).join('\n')),
        sv2('rect', { x: n.x + 3, y: n.y + 4, width: n.w, height: n.h, rx: 10, class: 'shadow' }),
        sv2('rect', { x: n.x, y: n.y, width: n.w, height: n.h, rx: 10, class: 'box' }),
        sv2('rect', { x: n.x + 10, y: n.y + 9, width: LABEL[t.status].length * 7.2 + 16, height: 18, rx: 9, class: 'dstate' }),
        sv2('text', { x: n.x + 18, y: n.y + 22, class: 'dstatetx' }, LABEL[t.status]),
        ...AgtDeps.wrap(t.title, 30, 2).map((line, i) => sv2('text', { x: n.x + 12, y: n.y + 45 + i * 16, class: 'nm' }, line)),
        sv2('text', { x: n.x + 12, y: n.y + 81, class: 'sb' }, AgtDeps.wrap(`${n.id} · ${t.phase === 'blocked' ? 'blocked' : t.phaseText}`, 35, 1)[0]));
      if (n.outside.length) {
        const first = byId.get(n.outside[0]);
        el.append(sv2('text', { x: n.x + 12, y: n.y + 98, class: 'sb dwait' }, n.outside.length > 1 ? `+ ${n.outside.length} in Backlog or Cancel` : `+ ${first.id} · ${LABEL[first.status]}`));
      }
      el.addEventListener('pointerenter', () => light(n.id));
      el.addEventListener('pointerleave', () => light(null));
      el.addEventListener('focus', () => light(n.id));
      el.addEventListener('blur', () => light(null));
      el.addEventListener('click', () => openTicket(n.id));
      el.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openTicket(n.id); } });
      boxes.set(n.id, el);
      root.append(el);
    }
    canvas = h('div', { class: 'canvas', id: 'd-canvas' }, root);
    zoom = depsZoom(canvas, root, g.width, g.height);
  }
  const empty = !g.total ? 'No ticket is in Todo, In progress or Review.' : !g.wires.length ? 'No open ticket waits for another one.' : null;
  fill(view, h('div', { class: 'tabpage depspage', 'data-key': key, 'data-board': S.route.name }, lead,
    empty ? h('p', { class: 'note' }, empty) : null,
    canvas ? h('div', { class: 'flowdoc deps' }, legend, zoom, canvas) : null));
  // A wide graph opens at its left, where the largest group stands.
  if (canvas) canvas.scrollLeft = at ?? 0;
}

// ----- the ticket drawer -----
function openTicket(id) {
  S.lastFocus = id;
  setParams({ t: id, pane: null }, true);
  S.ticket = null;
  loadTicket(true);
  columns();
}
function closeTicket() {
  setParams({ t: null, pane: null }, true);
  S.ticket = null;
  drawer();
  columns();
  const back = S.lastFocus && document.querySelector(`.card[data-id="${CSS.escape(S.lastFocus)}"]`);
  back?.focus();
}
async function loadTicket(focus = false) {
  const id = S.route.q.get('t');
  if (!id || S.route.page !== 'board') {
    S.ticket = null;
    return drawer();
  }
  try {
    S.ticket = await api(`/api/b/${encodeURIComponent(S.route.name)}/ticket/${encodeURIComponent(id)}`);
  } catch (e) {
    S.ticket = { error: e.message, id };
  }
  drawer(focus);
}
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && S.foremenOpen) {
    S.foremenOpen = false;
    topBar();
    $('.fmpick > button')?.focus();
  } else if (e.key === 'Escape' && S.pickerOpen) {
    S.pickerOpen = false;
    topBar();
  } else if (e.key === 'Escape' && S.route?.q.get('t')) closeTicket();
  else if (e.key === 'Escape' && S.route?.q.get('run')) closeRun();
  else if (e.key === 'Escape' && S.route?.q.get('agent')) closeAgent();
  else if (e.key === 'Escape' && S.demoOpen) closeDemo();
});

// Text with `code` and ticket ids that open the ticket (F62).
function inline(text) {
  const out = [];
  String(text).split(/(`[^`]+`)/).forEach((part) => {
    if (/^`[^`]+`$/.test(part)) return out.push(h('code', {}, part.slice(1, -1)));
    let last = 0;
    for (const m of part.matchAll(ID_RE)) {
      out.push(part.slice(last, m.index));
      const id = m[0];
      out.push(h('button', { class: 'idlink', title: `Open ticket ${id}`, onclick: () => openTicket(id) }, id));
      last = m.index + id.length;
    }
    out.push(part.slice(last));
  });
  return out;
}
// A section's text: paragraphs and "- " lists, nested by indentation.
function md(text) {
  if (!String(text || '').trim()) return h('p', { class: 'empty-s' }, 'empty');
  const frag = [];
  let para = [];
  let stack = [];
  const flushPara = () => {
    if (para.length) frag.push(h('p', {}, para.flatMap((l, i) => (i ? [h('br'), ...inline(l)] : inline(l)))));
    para = [];
  };
  const closeLists = () => { stack = []; };
  for (const raw of String(text).split('\n')) {
    const m = raw.match(/^(\s*)(?:[-*]|→|\d+\.)\s+(.*)$/);
    if (m) {
      flushPara();
      const depth = Math.floor(m[1].replace(/\t/g, '  ').length / 2);
      while (stack.length > depth + 1) stack.pop();
      while (stack.length < depth + 1) {
        const ul = h('ul');
        if (stack.length) (stack.at(-1).lastElementChild || stack.at(-1)).append(ul);
        else frag.push(ul);
        stack.push(ul);
      }
      stack.at(-1).append(h('li', {}, inline(m[2])));
    } else if (!raw.trim()) {
      flushPara();
      closeLists();
    } else if (stack.length && /^\s+\S/.test(raw)) {
      const li = stack.at(-1).lastElementChild;
      if (li) li.append(' ', ...inline(raw.trim()));
    } else {
      closeLists();
      para.push(raw);
    }
  }
  flushPara();
  return frag;
}

const PANES = [{ id: 'contract', label: 'Contract' }, { id: 'record', label: 'Record' }, { id: 'timeline', label: 'Timeline' }];

function drawer(focus = false) {
  const root = $('#drawer-root');
  const id = S.route?.q.get('t');
  if (!id || S.route.page !== 'board') return fill(root);
  const t = S.ticket;
  const prevPane = $('.pane', root);
  const keep = prevPane && root.dataset.id === id ? prevPane.scrollTop : 0;
  root.dataset.id = id;
  const close = h('button', { class: 'iconbtn close', 'aria-label': 'Close ticket', title: 'Close (Escape)', onclick: closeTicket }, svg(ICON.x));
  const head = h('header', {});
  const panel = h('aside', { class: 'drawer', role: 'dialog', 'aria-modal': 'true', 'aria-label': `Ticket ${id}` }, head);
  fill(root, h('div', { class: 'scrim', onclick: closeTicket }), panel);
  if (!t) {
    add(head, h('div', { class: 'hrow' }, h('span', { class: 'id' }, id), close), h('p', { class: 'note' }, 'Loading…'));
    if (focus) close.focus();
    return;
  }
  if (t.error) {
    add(head, h('div', { class: 'hrow' }, h('span', { class: 'id' }, id), close), h('p', { class: 'note' }, t.error));
    if (focus) close.focus();
    return;
  }
  // F59: id with copy button.
  const copy = h('button', { class: 'iconbtn', 'aria-label': 'Copy ticket id', title: 'Copy id', onclick: async () => { try { await navigator.clipboard.writeText(t.id); copy.title = 'Copied'; } catch {} } }, svg(ICON.copy));
  const pane = PANES.some((p) => p.id === S.route.q.get('pane')) ? S.route.q.get('pane') : 'contract';
  const openQ = (t.questionList || []).filter((q) => q.status === 'open').length;
  add(head, 
    h('div', { class: 'hrow' }, h('span', { class: 'id' }, t.id), copy, h('span', { class: 'spill', style: `--c:var(--${t.status})` }, LABEL[t.status]),
      h('a', { class: 'linkbtn flowbtn', href: href('board', S.route.name, { tab: 'flow', id: t.id }), 'data-nav': '', title: 'The ticket\'s journey on the lifecycle diagram' }, 'Show flow'), close),
    h('h1', {}, t.title),
    h('div', { class: 'chips' }, h('span', { class: 'tag' }, t.type), t.light ? h('span', { class: 'tag' }, 'light') : null, t.milestone ? h('span', { class: 'tag mono' }, msName(t.milestone)) : null,
      !['done', 'backlog', 'cancel'].includes(t.status) ? h('span', { class: `state` }, h('span', { class: `ph ${phClass(t.phase)}`, title: t.phaseTip || null }, t.phaseText)) : null,
      t.questions ? h('span', { class: 'qbadge' }, `? ${t.questions} question${t.questions > 1 ? 's' : ''}`) : null,
      t.last ? h('span', { class: 'state' }, 'last change ', ago(t.last)) : null),
    t.working ? liveEl(t, S.steps[t.id] || t.step) : null,
    h('div', { class: 'dtabs', role: 'tablist' }, PANES.map((p) => h('button', {
      role: 'tab', 'aria-selected': String(p.id === pane), onclick: () => { setParams({ pane: p.id === 'contract' ? null : p.id }); drawer(); },
    }, p.label, p.id === 'record' && openQ ? h('small', {}, `${openQ} open`) : null, p.id === 'timeline' ? h('small', {}, t.log.length) : null))));
  const sections = pane === 'contract' ? contract(t) : pane === 'record' ? record(t) : timeline(t);
  const body = h('div', { class: 'pane', role: 'tabpanel' }, sections.map((s) => s.el));
  // F61: one icon per section on the left rail.
  const rail = h('nav', { class: 'rail', 'aria-label': 'Sections' }, sections.filter((s) => s.icon).map((s) => h('button', { title: s.title, 'aria-label': s.title, onclick: () => s.el.scrollIntoView({ behavior: 'smooth', block: 'start' }) }, svg(s.icon))));
  add(panel, h('div', { class: 'dbody' }, rail.childElementCount ? rail : null, body));
  body.scrollTop = keep;
  if (focus) close.focus();
}

const sec = (title, icon, ...content) => ({ title, icon, el: h('section', {}, h('h3', {}, title), ...content) });

// F63–F65.
function contract(t) {
  const out = [sec('Background', ICON.info, md(t.sections.Background))];
  if (t.type === 'bug' || t.sections['How to reproduce']) out.push(sec('How to reproduce', ICON.bug, md(t.sections['How to reproduce'])));
  out.push(sec('Request', ICON.target, md(t.sections.Request)));
  const dw = t.doneWhen || [];
  out.push(sec(dw.length ? `Done when · ${dwWords(t)}` : 'Done when', ICON.check,
    dw.length ? h('ul', { class: 'dw' }, dw.map((l, i) => h('li', {}, h('i', { class: t.checks[i] ? 'on' : '', 'aria-label': t.checks[i] ? 'met' : 'not met yet' }), h('div', {}, md(l.text))))) : h('p', { class: 'empty-s' }, 'not written yet')));
  out.push(sec('Out of scope', ICON.fence, md(t.sections['Out of scope'])));
  for (const x of t.extra || []) out.push(sec(x, null, md(t.sections[x])));
  const ids = (list) => (list.length ? list.flatMap((id, i) => (i ? [', ', ...inline(id)] : inline(id))) : '–');
  const row = (k, v) => [h('dt', {}, k), h('dd', {}, v)];
  out.push(sec('Details', ICON.list, h('dl', { class: 'details' },
    row('Type', t.type), row('Milestone', t.milestone ? msName(t.milestone) : '–'), row('Light', t.light ? 'yes (no reviewer unless raised)' : 'no'),
    row('Created', t.created || '–'), row('Blocked by', ids(t.fm.blocked_by || [])), row('Related', ids(t.fm.related || [])),
    row('Ready', t.fm.ready ? 'yes' : 'no'),
    row('Sealed', t.sealed ? (t.amendOpen ? 'yes, amend open' : t.sealOk ? 'yes' : 'yes, changed without amend') : 'no'),
    row('Agents', [t.worker ? `worker ${t.worker}` : null, t.reviewer ? `reviewer ${t.reviewer}` : null].filter(Boolean).join(' · ') || '–'))));
  return out;
}

// F66.
function record(t) {
  const qs = t.questionList || [];
  return [
    sec('Questions', ICON.help, qs.length ? qs.map((q) => h('div', { class: 'q' }, h('span', { class: `qs ${q.status}` }, q.status), h('b', {}, `Q${q.n} `), inline(q.text), q.sub.map((s) => h('div', { class: 'sub' }, inline(s))))) : md(t.sections.Questions)),
    sec('Manual checks', ICON.eye, md(t.sections['Manual checks'])),
    sec('Review', ICON.review, md(t.sections.Review)),
    sec('Handoff', ICON.hand, md(t.sections.Handoff)),
    // The code labels that name this ticket id (the same scan as the label tabs).
    sec('Labels', ICON.tag, (t.labels || []).length ? h('ul', { class: 'lbls' }, t.labels.map((l) => h('li', {},
      h('span', { class: `kind k-${l.kind}` }, l.kind === 'TechDebt' ? `TechDebt ${l.debt}` : l.kind), l.id ? h('code', {}, l.id) : null,
      h('span', { class: 'where' }, where(l.at)), labelStatus(l), h('div', {}, inline(l.text))))) : h('p', { class: 'empty-s' }, 'No code label names this ticket.')),
  ];
}

// F68, F69: the ticket log in plain words, grouped by day.
function eventWords(e, seen) {
  const notes = (e.notes || []).map(String);
  const sh = (c) => String(c || '').slice(0, 7);
  switch (e.event) {
    case 'created': return { title: `Created in ${e.status}`, d: e.milestone ? [`milestone ${e.milestone}`] : [] };
    case 'moved': return { title: `Moved to ${e.to}`, d: e.from ? [`from ${e.from}`] : [] };
    case 'agent': {
      const again = seen.has(`${e.role}:${e.agent}`);
      seen.add(`${e.role}:${e.agent}`);
      return { title: `${e.role[0].toUpperCase()}${e.role.slice(1)} ${again ? 'resumed' : 'sent'}`, d: [`agent ${e.agent}`, e.retired ? `replaces ${e.retired}` : null] };
    }
    case 'propose': return { title: e.amended ? 'Amended DoD proposed' : e.quick ? `DoD written and sealed (${e.quick} mode)` : e.light ? 'DoD proposed (light: sealed at once)' : 'DoD proposed' };
    case 'dod-verdict': return e.result === 'agree' ? { title: 'DoD agreed', tone: 'good', d: notes } : { title: 'DoD returned', tone: 'bad', d: notes };
    case 'seal': return { title: 'Contract sealed', tone: 'good', d: [`fingerprint ${e.print}${e.via ? ` · by the ${e.via}` : ''}`] };
    case 'start': return { title: 'Work started', d: [`branch ${e.branch}${e.base ? ` from ${e.base}` : ''}`] };
    case 'tests': return { title: 'Specific tests named', d: [e.command] };
    case 'test': {
      const parts = (e.parts || []).map((p) => `${p.kind}: ${p.command} · exit ${p.exit}${p.seconds !== undefined ? ` · ${p.seconds}s` : ''}${p.timedOut ? ' · time limit' : ''}${(p.failed || []).length ? ` · ${p.failed.length} failed` : ''}`);
      const what = e.kind === 'submit' ? 'Hand-over tests' : e.kind === 'land' ? 'Land tests' : 'Tests';
      return { title: `${what} ${e.exit === 0 ? 'passed' : 'failed'}${e.counts ? ' (counted)' : ''}`, tone: e.exit === 0 ? 'good' : 'bad', d: parts };
    }
    case 'write': return { title: `Wrote ${e.section}` };
    case 'submit': return { title: e.passed ? (e.docsConflict ? 'Handed over; passed again (documentation conflict only)' : 'Handed over; passed at once (no reviewer)') : 'Handed over', tone: e.passed ? 'good' : null, d: [`commit ${sh(e.commit)}${e.files !== undefined ? ` · ${e.files} file(s)` : ''}`] };
    case 'redproof': return { title: 'Red-proof recorded', d: [e.text] };
    case 'verdict': return e.result === 'pass'
      ? { title: `Passed, round ${e.round}`, tone: 'good', d: [`at ${sh(e.commit)}`, ...notes] }
      : { title: `Rejected, round ${e.round}`, tone: 'bad', d: [(e.grounds || []).length ? `grounds ${e.grounds.join(', ')}` : null, ...notes] };
    case 'raise': return { title: 'Raised: it gets a reviewer', tone: 'warn', d: [e.why] };
    case 'land-back': return { title: 'Sent back by land', tone: 'bad', d: [e.kind ? `kind ${e.kind}` : null, e.why] };
    case 'resubmit': return { title: 'Back to be handed over again', tone: 'warn', d: ['its branch changed after the hand-over'] };
    case 'land': return { title: 'Landed in main', tone: 'good', d: e.files ? [`${e.files.length} file(s): ${e.files.slice(0, 8).join(', ')}${e.files.length > 8 ? ', …' : ''}`] : [] };
    case 'question': return { title: `Question Q${e.n} asked`, tone: 'warn', d: [e.gap ? `gap ${e.gap}` : null] };
    case 'answer': return { title: `Owner answered Q${e.n}`, d: [e.words ? `"${e.words}"` : null] };
    case 'amend': return { title: 'Owner amended the contract', tone: 'warn', d: [e.words ? `"${e.words}"` : null, e.from ? `from ${e.from}` : null] };
    case 'owner': return { title: `Owner chose ${e.choice}${e.on === 'stopped' ? ' after the ticket stopped' : ''}`, tone: 'warn', d: [e.words ? `"${e.words}"` : null, (e.unmet || []).length ? `unmet Done when ${e.unmet.join(', ')}` : null] };
    case 'cancelled': return { title: 'Owner cancelled the ticket', tone: 'bad', d: [e.words ? `"${e.words}"` : null, e.from ? `from ${e.from}` : null] };
    case 'remove-reviewer': return { title: 'Owner removed the reviewer', tone: 'warn', d: [e.words ? `"${e.words}"` : null] };
    case 'stop': return { title: e.kind === 'prerequisite' ? 'Stopped: a prerequisite first' : e.kind === 'split' ? 'Stopped: too big, split asked' : `Stopped${e.kind ? `: ${e.kind}` : ''}`, tone: 'warn', d: [e.why, e.at ? `at ${e.at}` : null] };
    case 'split': return { title: 'Split', d: [(e.into || []).length ? `into ${e.into.join(', ')}` : null] };
    case 'set': return { title: `Changed ${Object.keys(e.keys || {}).join(', ') || 'fields'}`, d: [Object.entries(e.keys || {}).map(([k, v]) => `${k}=${Array.isArray(v) ? v.join(',') : v}`).join(' '), e.words ? `"${e.words}"` : null] };
    case 'timeout': return { title: 'Tests reached the time limit', tone: 'bad', d: [`${e.minutes} min · ${e.command || ''}`] };
    case 'released': return { title: 'Worker could not go on', tone: 'bad', d: [e.stopped] };
    default: return { title: e.event, d: [] };
  }
}
function timeline(t) {
  const seen = new Set();
  const days = new Map();
  for (const e of t.log) {
    const day = String(e.t || '').slice(0, 10) || 'undated';
    (days.get(day) || days.set(day, []).get(day)).push(e);
  }
  if (!t.log.length) return [sec('Timeline', null, h('p', { class: 'empty-s' }, 'Nothing logged yet.'))];
  return [{ title: 'Timeline', icon: null, el: h('div', { class: 'tl' }, [...days.entries()].map(([day, evs]) => [
    h('div', { class: 'day' }, day),
    evs.map((e) => {
      const w = eventWords(e, seen);
      return h('div', { class: 'ev' }, h('time', {}, String(e.t || '').slice(11, 19)), h('i', { class: `dot ${w.tone || ''}` }),
        h('div', {}, h('b', {}, w.title), (w.d || []).filter(Boolean).map((d) => h('div', { class: 'd' }, inline(d))), e.by ? h('div', { class: 'by' }, `by ${e.by}`) : null));
    }),
  ])) }];
}

// ----- the table tabs: Tickets, Question, label kinds, Agents, Tests -----
// What waits for the owner, as agt questions groups it: the open items that
// hold work (a ticket waits on each) and the labels to review.
function ownerCounts() {
  const c = S.tabs.counts?.questions;
  // §126: a question waiting for an answer counts with what holds work;
  // answered and not yet a ticket is shown in the tab, not counted here.
  return c ? { holds: c.holds + c.waiting, review: c.review } : null;
}
// The count on Control and Question: the items that hold work, loud; the
// labels to review after it, quiet ("1 · 66").
function ownerCountEl() {
  const c = ownerCounts();
  if (!c) return null;
  return [
    h('span', { class: `n${c.holds ? ' hot' : ''}`, title: `${c.holds} item(s) wait for your answer` }, c.holds),
    c.review ? h('span', { class: 'n2', title: `${c.review} to review (labels, milestone gates); they hold no work` }, `· ${c.review}`) : null,
  ];
}
// Their look is skeleto explorer's queue: plain tables in a box that
// scrolls sideways on its own, a search box that keeps the rows holding
// the text and counts "n of all", a file path that breaks only after a
// slash, and "referred to n×" under a label.
const DATA_OF = { tickets: 'tickets', question: 'questions', agents: 'agents', tests: 'tests', dashboard: 'dashboard', deps: 'deps' };
const dataOf = (tab) => DATA_OF[tab] || 'labels';
function tabCount(t) {
  if (t.id === 'board' || t.id === 'dashboard' || t.id === 'flow' || t.id === 'deps') return null;
  if (t.id === 'control') return tabCount(SUB_TABS[0]); // what waits for the owner
  if (t.id === 'tickets') return S.board ? S.board.total : null;
  if (t.id === 'question') return ownerCounts()?.holds ?? null;
  // agents at work: an agent is at work exactly when a ticket has it as its working agent
  if (t.id === 'agents') return S.board ? S.board.atWork || null : null;
  if (t.id === 'tests') return S.running.length || null; // runs going now
  return S.tabs.counts?.labels ? S.tabs.counts.labels[t.kind] || 0 : null;
}
// What the page asks of a table: its page, filters, sort and search; the
// server answers with those rows only.
const ASKS = { tickets: ['st', 'rej', 'lb', 'q', 'page'], questions: ['q', 'page', 'rpage'], labels: ['q', 'page'], agents: ['role', 'hideidle', 'hideretired', 'asort', 'adir', 'q', 'page'] };
function tabQuery(k) {
  const q = new URLSearchParams();
  if (k === 'labels') q.set('kind', SUB_TABS.find((t) => t.id === tabOf())?.kind || '');
  for (const p of ASKS[k] || []) if (S.route.q.get(p)) q.set(p, S.route.q.get(p));
  return q.toString();
}
// The data of the tab open, if it is a table, a chart or the graph.
const openTab = () => (['board', 'flow'].includes(tabOf()) ? [] : [dataOf(tabOf())]);
// Another page of the open table, or its filters changed (back to page 1).
function refilter(changes, push = false) {
  setParams({ page: null, rpage: null, ...changes }, push);
  tabBody();
  loadTabs(openTab());
}
// Each answer is drawn as it comes: a table does not wait for the counts.
async function loadTabs(which) {
  const name = S.route.name;
  await Promise.all([...new Set(which)].map(async (k) => {
    const query = tabQuery(k);
    const tab = tabOf();
    let d;
    try {
      d = await api(`/api/b/${encodeURIComponent(name)}/${k}${query ? `?${query}` : ''}`);
    } catch (e) {
      d = { error: e.message };
    }
    // An answer to what is no longer asked is dropped; tab: the one it is for.
    if (S.route.page !== 'board' || S.route.name !== name || tabQuery(k) !== query) return;
    S.tabs[k] = { ...d, tab };
    if (k === 'counts') {
      topBar();
      subTabs();
    } else if (k === openTab()[0]) {
      if (tabOf() === 'deps') depsPage();
      else tabBody();
    }
  }));
}

function tabPage(tab) {
  const view = $('#view');
  view.className = '';
  if ($('.tabpage', view)?.dataset.tab !== tab) {
    const status = h('span', { class: 'count', role: 'status' });
    const search = h('input', { type: 'search', placeholder: `Search ${VIEWS.find((t) => t.id === tab).label}…`, 'aria-label': 'Search the rows', autocomplete: 'off', value: S.route.q.get('q') || '', oninput: (e) => { setParams({ q: e.target.value.trim(), page: null, rpage: null }); if (ASKS[dataOf(tab)]) whenTyped(() => loadTabs(openTab())); else tabBody(); } });
    if (tab === 'dashboard') fill(view, h('div', { class: 'tabpage', 'data-tab': tab }, h('p', { class: 'lead', id: 'lead' }), h('div', { id: 'tabbody' })));
    else fill(view, h('div', { class: 'tabpage', 'data-tab': tab }, h('div', { class: 'toolbar' }, search, status, topOf() === 'control' ? h('nav', { class: 'subtabs segtabs', id: 'subtabs', 'aria-label': `${CONTROL_LABEL} views` }) : null, h('div', { class: 'toolslot', id: 'toolslot' })), h('p', { class: 'lead', id: 'lead' }), h('div', { id: 'tabbody' })));
  }
  const fresh = !$('#tabbody').childElementCount;
  tabBody();
  // On a narrow screen the open sub-tab is scrolled into sight once.
  const cur = fresh && $('#subtabs [aria-current]');
  if (cur) $('#subtabs').scrollLeft = cur.offsetLeft - 8;
}

const LEADS = {
  dashboard: 'How the tickets are running, read from the ticket logs: speed, where the time goes, review outcomes, milestones, workers and fast tests. Hover or focus a mark for its numbers; each chart has its table.',
  tickets: 'Every ticket of the board as a table, in the Board\'s order: its situation in the cards\' words, its times from the ticket log, rejections, land-backs, DoD returned.',
  question: 'Everything agt questions lists, each by its ID, the one name the owner and the foreman use (copy it to answer): first what holds work, then what is to review (labels in the code, milestone gates waiting for you), then what was answered.',
  TechDebt: 'Debts in the code: Planned (a skeleton waiting for its layer) and Shortcut (a short cut due at its milestone gate).',
  Gap: 'Business gaps the owner has not decided yet. Open ones are in the owner queue.',
  Decision: 'The owner\'s answers, written where they take effect, with what they decide.',
  Assumption: 'Choices a worker made without the owner\'s answer; the code depends on them. Open ones are in the owner queue.',
  Recommendation: 'Proposals waiting for the owner\'s decision; the code does not depend on them yet.',
};

// What a reader sees of a cell, for the search.
const textOf = (el) => el.textContent.replace(/\s+/g, ' ').toLowerCase();
function tabBody() {
  const body = $('#tabbody');
  if (!body) return;
  const tab = tabOf();
  const def = VIEWS.find((t) => t.id === tab);
  subTabs();
  // Rows of another sub-tab are not this one's: it is loading.
  const had = S.tabs[dataOf(tab)];
  const d = had && had.tab === tab ? had : null;
  const lead = topOf() === 'control' ? null : LEADS[def.kind || tab];
  fill($('#lead'), lead);
  $('#lead').hidden = !lead;
  if (!d && tab === 'dashboard' && body.childElementCount) return; // the last drawing stays while it loads
  if (tab === 'dashboard' && d && !d.error) return dashboardView(body, d);
  if (tab !== 'agents' && tab !== 'tests' && tab !== 'tickets' && tab !== 'dashboard') fill($('#toolslot'));
  const keepX = $('.tablewrap', body)?.scrollLeft || 0;
  if (!d) return fill(body, h('p', { class: 'note' }, 'Loading…'));
  if (d.error) return fill(body, h('p', { class: 'note err' }, d.error));
  const built = tab === 'tickets' ? ticketsTable(d) : tab === 'question' ? questionTable(d) : tab === 'agents' ? agentsTable(d) : tab === 'tests' ? testsTables(d) : labelTable(def.kind, d);
  fill(body, built);
  // The search: the server's for the tables it pages (ASKS); in Tests the rows without the text are hidden here.
  const q = (S.route.q.get('q') || '').trim().toLowerCase();
  let { total, found } = d;
  if (!ASKS[dataOf(tab)]) {
    const rows = [...body.querySelectorAll('tbody tr')];
    for (const r of rows) r.hidden = !!q && !textOf(r).includes(q);
    total = rows.length;
    found = rows.filter((r) => !r.hidden).length;
  }
  const count = $('.tabpage .count');
  if (count) count.textContent = total ? (q ? `${found} of ${total}` : `${total} row${total > 1 ? 's' : ''}`) : '';
  if (q && total && !found) add(body, h('p', { class: 'note' }, `No row matches "${q}".`));
  const w = $('.tablewrap', body);
  if (w) w.scrollLeft = keepX;
}

// The pages of a table: d is the server's { page, pages, per, found }; key
// is its address parameter. Nothing when one page holds every row.
function pager(d, key = 'page') {
  if (!d || d.pages < 2) return null;
  const to = (n, label, title) => h('button', {
    class: 'linkbtn', title, disabled: n < 1 || n > d.pages || n === d.page,
    onclick: () => { refilter({ page: S.route.q.get('page'), rpage: S.route.q.get('rpage'), [key]: n > 1 ? String(n) : null }, true); scrollTo({ top: 0 }); },
  }, label);
  return h('nav', { class: 'pager', 'aria-label': 'Pages' },
    to(1, '« First', 'First page'), to(d.page - 1, '‹ Previous', 'Previous page'),
    h('span', { class: 'muted small' }, `${(d.page - 1) * d.per + 1}–${Math.min(d.page * d.per, d.found)} of ${d.found} · page ${d.page} of ${d.pages}`),
    to(d.page + 1, 'Next ›', 'Next page'), to(d.pages, 'Last »', 'Last page'));
}

// The sub-tabs of Control, each with its count; the one open is in the address.
function subTabs() {
  const nav = $('#subtabs');
  if (!nav) return;
  const open = tabOf();
  fill(nav, SUB_TABS.map((t) => {
    const n = tabCount(t);
    return h('a', { href: href('board', S.route.name, { tab: 'control', sub: t.id }), 'data-nav': '', 'aria-current': t.id === open ? 'page' : null },
      t.label, t.id === 'question' ? ownerCountEl() : n === null ? null : h('span', { class: 'n' }, n));
  }));
}

// sort (optional): { key, dir, on(key) }; a head with a third item, its
// sort key, becomes a button that sorts the table by that column.
function table(heads, rows, sort = null) {
  const head = ([label, cls, key]) => {
    if (!sort || !key) return h('th', { class: cls || null }, label);
    const on = sort.key === key;
    return h('th', { class: cls || null, 'aria-sort': on ? (sort.dir === 'asc' ? 'ascending' : 'descending') : null },
      h('button', { class: `thsort${on ? ' on' : ''}`, title: `Sort by ${String(label).toLowerCase()}`, onclick: () => sort.on(key) }, label, h('span', { class: 'arrow', 'aria-hidden': 'true' }, on ? (sort.dir === 'asc' ? ' ▲' : ' ▼') : ' ↕')));
  };
  return h('div', { class: 'tablewrap' }, h('table', { class: 'grid' },
    h('thead', {}, h('tr', {}, heads.map(head))),
    h('tbody', {}, rows)));
}
const tr = (cells, attrs = {}) => h('tr', attrs, cells.map(([v, cls]) => h('td', { class: cls || null }, v)));
const none = (text) => h('p', { class: 'empty' }, text);
// A path breaks only after a slash.
const where = (at) => h('code', { class: 'path' }, String(at).split('/').flatMap((part, i, all) => (i < all.length - 1 ? [`${part}/`, h('wbr')] : [part])));
const ticketLinks = (ids) => (ids && ids.length ? ids.flatMap((id, i) => [i ? ' ' : null, h('button', { class: 'idlink', title: `Open ticket ${id}`, onclick: () => openTicket(id) }, id)]) : '—');
// In the label sub-tabs: each id copies, its arrow opens the ticket.
const ticketRefs = (ids) => (ids && ids.length ? ids.flatMap((id, i) => [i ? ' ' : null, ticketRef(id)]) : '—');
const STATUS_WORDS = { 'to-ticket': 'answered, no ticket yet', queue: 'in owner queue', answered: 'answered', decided: 'decided', planned: 'planned', due: 'due now', overdue: 'overdue', accepted: 'accepted for good', later: 'later', open: 'open', gone: 'gone' };
// Owner decision A: a label in the owner queue says so loudly; it is named by its id (§121).
const labelStatus = (l) => (l.status === 'queue'
  ? h('span', { class: 'st st-waiting', title: `In the owner queue: agt answer ${l.id} "<words>"` }, 'waiting for you')
  : h('span', { class: `st st-${l.status}`, title: l.words ? `Owner said: "${l.words}"` : null }, STATUS_WORDS[l.status] || l.status));
function referrers(l) {
  if (!l.id) return null;
  if (!l.refs.length) return h('div', { class: 'muted small' }, 'not referred to');
  return h('details', { class: 'refs' }, h('summary', {}, `referred to ${l.refs.length}×`), l.refs.map((r) => h('div', {}, where(r))));
}

// The Tickets tab: every ticket as a row, a sub-tab per status (st=, none: All).
const tsubOf = () => (STATUSES.includes(S.route.q.get('st')) ? S.route.q.get('st') : null);
const ENDED = { done: 'landed', cancel: 'cancelled' };
function ticketState(t) {
  if (t.status === 'done' || t.status === 'backlog' || t.status === 'cancel') return h('span', { class: 'muted' }, t.phaseText);
  return [h('span', { class: `ph ${phClass(t.phase)}`, title: t.phaseTip || null }, t.phaseText), t.questions ? h('span', { class: 'qbadge', title: `${t.questions} open question(s)` }, `? ${t.questions}`) : null];
}
function ticketWork(t) {
  const run = S.running.filter((x) => x.ticket === t.id);
  const bits = [
    t.working ? h('div', { class: 'live' }, h('span', { class: 'who' }, h('i', { class: 'pulse' }), `${t.working.role} at work`, t.working.since ? [' · ', since(t.working.since)] : null)) : null,
    run.length ? h('div', { class: 'testing' }, h('i', { class: 'pulse' }), h('span', {}, 'tests running', run[0].started ? [' · ', since(run[0].started)] : null)) : null,
  ].filter(Boolean);
  return bits.length ? bits : '–';
}
function took(t) {
  if (t.took !== null && t.took !== undefined) return span(t.took);
  if (t.started && (t.status === 'in_progress' || t.status === 'review')) return since(t.started);
  return '–';
}
// The Tickets filters "Rejected at least once" (rej=1) and "Land-back at
// least once" (lb=1) combine with the status sub-tabs and the search; the
// sub-tab counts follow them.
function ticketsTable(d) {
  const st = tsubOf();
  const rej = S.route.q.get('rej') === '1';
  const lb = S.route.q.get('lb') === '1';
  const box = (key, on, label) => h('label', { class: 'chk' }, h('input', { type: 'checkbox', checked: on ? '' : null, onchange: (e) => { refilter({ [key]: e.target.checked ? '1' : null }); } }), label);
  const pick = h('div', { class: 'segmented', role: 'group', 'aria-label': 'Tickets by status' }, [null, ...STATUSES].map((s) => h('button', {
    'aria-pressed': String(s === st), onclick: () => refilter({ st: s }),
  }, s ? LABEL[s] : 'All', ' ', h('span', { class: 'muted' }, s ? d.counts[s] : d.all))));
  fill($('#toolslot'), h('div', { class: 'agentfilters' }, box('rej', rej, 'Rejected at least once'), box('lb', lb, 'Land-back at least once'), pick));
  const rows = d.rows;
  if (!d.total) return none(rej || lb ? `No ticket${st ? ` in ${LABEL[st]}` : ''} matches the filters (untick ${[rej && 'Rejected', lb && 'Land-back'].filter(Boolean).join(' or ')}).` : st ? `No ticket in ${LABEL[st]}.` : 'No ticket on this board yet.');
  const heads = [['ID', 'c-id'], ['Title', 'c-text'], ['Type'], ['Light'], ['Milestone', 'c-id'], ['Situation'], ['At work'], ['Created'], ['Started'], ['Landed / cancelled'], ['Start to end', 'num'], ['Rejected', 'num'], ['Land-backs', 'num'], ['DoD returned', 'num']];
  const row = (t) => tr([
    [copyId(t.id), 'c-id'],
    [h('button', { class: 'linkish', onclick: () => openTicket(t.id) }, t.title), 'c-text'],
    [t.type], [t.light ? 'light' : '–'], [t.milestone ? h('span', { class: 'mono small', title: msName(t.milestone) }, t.milestone) : '–', 'c-id'],
    [ticketState(t), 'nowrap'], [ticketWork(t), 'nowrap'],
    [dayClock(t.createdAt), 'mono nowrap small'], [dayClock(t.started), 'mono nowrap small'],
    [ENDED[t.status] ? h('span', { title: ENDED[t.status] }, dayClock(t.status === 'done' ? t.landed : t.cancelled || t.last)) : '–', 'mono nowrap small'],
    [took(t), 'num'], [t.rejected || '–', `num${t.rejected ? ' bad' : ''}`], [t.landBacks || '–', `num${t.landBacks ? ' bad' : ''}`],
    [t.dodReturned ? (t.dodReturned > 1 ? `yes, ${t.dodReturned}×` : 'yes') : '–', `num${t.dodReturned ? ' warn' : ''}`],
  ], { class: `${S.route.q.get('t') === t.id ? 'sel' : ''}${t.ownerWait ? ' open' : ''}`.trim() || null });
  if (!rows.length) return null;
  // In All the rows are grouped by status, in the Board's order.
  return [table(heads, st ? rows.map(row) : STATUSES.filter((s) => rows.some((t) => t.status === s)).map((s) => [
    h('tr', { class: 'day' }, h('td', { colspan: heads.length }, LABEL[s], h('span', { class: 'muted' }, ` · ${d.counts[s]}`))),
    rows.filter((t) => t.status === s).map(row),
  ])), pager(d)];
}

// The ID column: the one identifier of the row (copyId from the server,
// 9JBJQT), copied on a click to name the item to Claude.
const Q_COPY = { label: 'label id', choice: 'ticket id', gate: 'milestone id', question: 'question id' };
const qId = (r) => (r.copyId ? copyId(r.copyId, { what: r.gap ? 'label id' : Q_COPY[r.kind] || 'id', plain: true }) : '–');
// The context column: a ticket's title opens its drawer; a gate shows its milestone's title.
const qContext = (r) => {
  if (r.ticket) return h('button', { class: 'qtitle linkish', title: `Open ticket ${r.ticket}`, onclick: (e) => { e.stopPropagation(); openTicket(r.ticket); } }, r.title || r.ticket);
  if (r.kind === 'gate' && r.title) return h('div', { class: 'qtitle' }, r.title);
  return '–';
};
// The Item column shows one line, cut with an ellipsis; a click opens the
// whole item in a dialog in the middle of the screen, easier to read.
// Assumption 7QH3LC: in the dialog the options of a question ("(a) ...",
// "Pilihan (b) ...") each start a new line; the text itself is not changed.
const qItemShort = (r) => h('button', { class: 'qitem', title: 'Click to read it whole', onclick: (e) => { e.stopPropagation(); openItem(r); } }, String(r.item ?? r.text ?? '').replace(/\s+/g, ' '));
const optionLines = (text) => String(text ?? '').split(/(?<=[.:;?!])\s+(?=(?:Pilihan|Option|Opsi)?\s*\([a-z]\)\s)/i);
function openItem(r) {
  document.querySelector('dialog.qdialog')?.remove();
  const close = () => dlg.close();
  const dlg = h('dialog', { class: 'qdialog', 'aria-label': `${r.kindWords} ${r.copyId || ''}`.trim(), onclick: (e) => { if (e.target === dlg) close(); }, onclose: () => dlg.remove() },
    h('div', { class: 'qdhead' },
      h('span', { class: `st st-${r.status}` }, STATUS_WORDS[r.status] || r.status), h('span', { class: 'muted' }, r.kindWords), qId(r),
      h('button', { class: 'close', 'aria-label': 'Close', title: 'Close (Esc)', onclick: close }, '×')),
    r.title ? h('h3', {}, qContext(r)) : null,
    r.where ? h('p', { class: 'muted small' }, where(r.where)) : null,
    // an owner's choice reads in plain words; the agt command is its tooltip (for the foreman)
    h('div', { class: 'qdbody' }, r.cmd ? h('p', { title: `agt: ${r.cmd}` }, r.item) : optionLines(r.item ?? r.text).map((x) => h('p', {}, inline(x)))),
    r.detail ? h('div', { class: 'qddetail' }, md(r.detail)) : null,
    r.answer ? h('div', { class: 'qdanswer' }, h('b', {}, 'Answer '), inline(r.answer)) : null);
  document.body.append(dlg);
  dlg.showModal();
}
function qTable(rows) {
  return table([['ID', 'c-id'], ['Status'], ['Kind'], ['Ticket', 'c-text'], ['Where', 'c-where'], ['Item', 'c-text'], ['Answer', 'c-text']], rows.map((r) => tr([
    [qId(r), 'c-id nowrap'],
    [h('span', { class: `st st-${r.status}` }, STATUS_WORDS[r.status] || r.status)],
    [r.kindWords, 'nowrap'],
    [qContext(r), 'c-text'],
    [r.where ? where(r.where) : '–', 'c-where'],
    [qItemShort(r), 'c-text c-item'],
    [r.answer ? inline(r.answer) : '–', 'c-text'],
  ], { class: r.status === 'open' ? `open${r.group === 'holds' ? ' holds' : ''}` : null })));
}
// Assumption 530M63: the Question tab in three blocks, ids as agt
// questions gives them (§121): "Holds work" (owner's choices and ticket questions)
// on top; "To review" (the open labels) below, folded while something holds
// work unless opened (rev=1 in the address; rev=0 folds it otherwise, and a
// search opens it); then what was answered.
function questionTable(d) {
  const { rows, counts } = d;
  if (!d.total) return none('Nothing waits for the owner, and nothing was answered yet.');
  // §126: after what holds work come the questions no ticket waits on, then
  // what was answered and is not a ticket yet.
  const open = rows.filter((r) => r.status === 'open');
  const holds = open.filter((r) => r.group === 'holds');
  const waiting = open.filter((r) => r.group === 'waiting');
  const toTicket = rows.filter((r) => r.status === 'to-ticket');
  const review = open.filter((r) => r.group === 'review');
  const done = rows.filter((r) => r.status !== 'open' && r.status !== 'to-ticket');
  const rev = S.route.q.get('rev');
  const unfold = !!(S.route.q.get('q') || '').trim() || (rev ? rev === '1' : !holds.length && !waiting.length && !toTicket.length);
  return h('div', { class: 'qgroups' },
    h('section', { class: `qgroup holds${holds.length ? ' hot' : ''}` },
      h('h3', {}, 'Holds work', h('span', { class: 'qcount' }, holds.length), h('span', { class: 'qhint' }, 'a ticket waits for your answer on each')),
      holds.length ? qTable(holds) : h('p', { class: 'empty' }, 'Nothing holds work: no ticket waits for you.')),
    waiting.length ? h('section', { class: 'qgroup waiting' },
      h('h3', {}, 'Waiting for your answer', h('span', { class: 'qcount' }, waiting.length), h('span', { class: 'qhint' }, 'questions no ticket waits on')),
      qTable(waiting)) : null,
    toTicket.length ? h('section', { class: 'qgroup to-ticket' },
      h('h3', {}, 'Answered, not yet a ticket', h('span', { class: 'qcount' }, toTicket.length), h('span', { class: 'qhint' }, 'tell Claude to make the ticket, or that none is needed')),
      qTable(toTicket)) : null,
    review.length ? h('details', { class: 'qgroup review', open: unfold, ontoggle: (e) => { if (e.target.open !== unfold) setParams({ rev: e.target.open ? '1' : '0' }); } },
      h('summary', {}, h('h3', {}, 'To review (does not hold work)', h('span', { class: 'qcount' }, counts.review), h('span', { class: 'qhint' }, 'labels in the code and milestone gates: answer when you can'))),
      qTable(review), pager(d.review, 'rpage')) : null,
    done.length ? h('section', { class: 'qgroup done' }, h('h3', {}, 'Answered', h('span', { class: 'qcount' }, counts.done)), qTable(done), pager(d.done)) : null);
}

function labelTable(kind, d) {
  if (!d.total) return none(`No ${kind} label in the code.`);
  return d.found ? [labelRowsTable(kind, d.rows), pager(d)] : null;
}
function labelRowsTable(kind, sorted) {
  const whereCell = (l) => [h('div', {}, where(l.at)), referrers(l)];
  if (kind === 'TechDebt') {
    // LBL-4: a TechDebt has no id; its location (file:line) is what the owner copies.
    return table([['Where', 'c-where'], ['Debt'], ['Layer or deadline', 'c-id'], ['Status'], ['Reason', 'c-text'], ['Tickets', 'c-id']], sorted.map((l) => tr([
      [[h('div', {}, copyId(l.at, { what: 'location', plain: true, show: where(l.at) })), referrers(l)], 'c-where'],
      [l.debt],
      [l.debt === 'Planned' ? l.layer : (l.milestone ? h('span', { class: 'small', title: l.milestoneTitle || null }, copyId(l.milestone, { what: 'milestone id', plain: true })) : '–'), 'c-id'],
      [labelStatus(l)], [inline(l.text), 'c-text'], [ticketRefs(l.tickets), 'c-id'],
    ])));
  }
  if (kind === 'Decision') {
    // A decision reads `<id> (<origin>): <question> => <decision>`: the origin says what was asked.
    return table([['ID', 'c-id'], ['Decides', 'c-id'], ['Question', 'c-text'], ['Decision', 'c-text'], ['Where', 'c-where'], ['Tickets', 'c-id']], sorted.map((l) => tr([
      [copyId(l.id, { what: 'label id', plain: true }), 'c-id'], [`${l.origin} ${l.id}`, 'c-id'], [inline(l.question), 'c-text'],
      [l.decision === null ? h('span', { class: 'warn' }, 'no decision written') : inline(l.decision), 'c-text'],
      [whereCell(l), 'c-where'], [ticketRefs(l.tickets), 'c-id'],
    ], { id: `l-${l.id}` })));
  }
  const head = kind === 'Gap' ? 'Question' : kind;
  return table([['ID', 'c-id'], [head, 'c-text'], ['Status'], ['Where', 'c-where'], ['Tickets', 'c-id']], sorted.map((l) => tr([
    [copyId(l.id, { what: 'label id', plain: true }), 'c-id'], [[h('div', {}, inline(l.text)), l.words ? h('div', { class: 'muted small' }, `owner said "${l.words}"`) : null], 'c-text'],
    [labelStatus(l)], [whereCell(l), 'c-where'], [ticketRefs(l.tickets), 'c-id'],
  ], { id: `l-${l.id}` })));
}

const AGENT_WORDS = { working: 'at work', idle: 'idle', toretire: 'to retire', retired: 'retired' };
// What the Status column says: an idle agent that is not resumed again (AGT-45) is "to retire".
const agentState = (a) => (a.status === 'idle' && a.context && a.context.retire ? 'toretire' : a.status);
const statusEl = (a) => {
  const s = agentState(a);
  const pill = h('span', { class: `st ag-${s}`, title: s === 'toretire' ? `${a.context.over ? 'Over the context limit' : 'Cold and large'}: a new agent takes its place when it is next needed (AGT-45)` : null }, s === 'working' ? h('i', { class: 'pulse' }) : null, AGENT_WORDS[s]);
  if (s !== 'working' || !a.context?.retire) return pill;
  return h('span', { class: 'stwrap', title: 'Over its limit: it finishes this job, then a new agent takes its place (AGT-47)' }, pill, h('small', {}, 'retire after this job'));
};
const ROLES = [{ id: null, label: 'All' }, { id: 'analyst', label: 'Analyst' }, { id: 'worker', label: 'Worker' }, { id: 'reviewer', label: 'Reviewer' }];
// A role reads by its colour: a badge with the role's name (analyst, worker, reviewer).
const roleBadge = (role) => h('span', { class: `rolebadge r-${role}` }, role);
const roleOf = () => (ROLES.some((r) => r.id && r.id === S.route.q.get('role')) ? S.route.q.get('role') : null);
// Every ticket an agent served, in the order of its first dispatch; the one it serves now in bold.
const servedLinks = (a) => (a.served || []).map((s) => h('div', { class: `served${s.id === a.ticket ? ' now' : ''}` },
  h('button', { class: 'idlink', title: `Open ticket ${s.id}${s.title ? `: ${s.title}` : ''}`, onclick: (e) => { e.stopPropagation(); openTicket(s.id); } }, s.id),
  s.id === a.ticket ? h('span', { class: 'nowtag' }, 'now') : null,
  s.title ? h('span', { class: 'muted small' }, ` ${s.title}`) : null));
function agentsTable(d) {
  const role = roleOf();
  const hideIdle = S.route.q.get('hideidle') === '1';
  const hideRetired = S.route.q.get('hideretired') === '1';
  const sort = agentSort();
  const rows = d.rows;
  const filter = h('div', { class: 'segmented', role: 'group', 'aria-label': 'Filter agents by role' }, ROLES.map((r) => h('button', {
    'aria-pressed': String(r.id === role), onclick: () => refilter({ role: r.id }),
  }, r.id ? h('i', { class: `roledot r-${r.id}`, 'aria-hidden': 'true' }) : null, r.label, ' ', h('span', { class: 'muted' }, d.counts[r.id || 'all']))));
  if (!d.counts.all) return none('No agent recorded on this board yet (agt agent records every dispatch).');
  const open = S.route.q.get('agent');
  const box = (key, on, label) => h('label', { class: 'chk' }, h('input', { type: 'checkbox', checked: on ? '' : null, onchange: (e) => { refilter({ [key]: e.target.checked ? '1' : null }); } }), label);
  fill($('#toolslot'), h('div', { class: 'agentfilters' }, box('hideidle', hideIdle, 'Hide idle'), box('hideretired', hideRetired, 'Hide retired'), filter));
  const sorter = { ...sort, on: (k) => refilter(k === sort.key ? { adir: sort.dir === 'asc' ? 'desc' : 'asc' } : { asort: k, adir: AGENT_SORTS[k] === 'asc' ? null : 'desc' }) };
  if (d.total && !rows.length) return null; // the search finds none
  return [rows.length ? table([['Role', null, 'role'], ['Agent', 'c-id', 'agent'], ['Model', null, 'model'], ['Tickets served', 'c-text', 'served'], ['Status', null, 'status'], ['Doing now', 'c-doing'], ['Since', null, 'since'], ['Context', 'num', 'context']], rows.map((a) => {
    const step = a.status === 'working' ? (S.steps[a.ticket] || a.step) : a.step;
    return tr([
      [roleBadge(a.role)],
      [h('button', { class: 'linkish mono', title: `Show what ${a.agent} did`, onclick: (e) => { e.stopPropagation(); openAgent(a.agent); } }, a.agent.slice(0, 8)), 'c-id'],
      [modelEl(a), 'nowrap'],
      [a.served && a.served.length ? servedLinks(a) : '—', 'c-text'],
      [statusEl(a)],
      [step ? h('span', { class: a.status === 'working' ? 'step' : 'muted small', title: step.step }, a.status === 'working' ? briefStep(step.step) : `last: ${briefStep(step.step)}`) : '—', 'c-doing'],
      [a.since ? (a.status === 'working' ? since(a.since) : ago(a.since)) : '–', 'nowrap'],
      [ctxEl(a.context, a.worked), 'num'],
    ], { class: `clickable${a.status === 'retired' ? ' dim' : ''}${a.agent === open ? ' sel' : ''}`, 'data-agent': a.agent, onclick: () => openAgent(a.agent) });
  }), sorter) : none(role && !d.counts[role] ? `No ${role} recorded on this board.` : 'No agent to show: the filters hide them all (untick Hide idle or Hide retired).'), pager(d)];
}
// The Agents table sorts by a column (address parameters asort and adir):
// the server sorts every agent, then cuts the page; without asort it keeps
// its own order. Each column has the
// direction of its first click (numbers and times high first, words A to
// Z); a second click turns it. Rows without a value (no model, no context
// reading) stay at the bottom either way; ties keep the server's order.
const AGENT_SORTS = { role: 'asc', agent: 'asc', model: 'asc', served: 'desc', status: 'asc', since: 'desc', context: 'desc' };
function agentSort() {
  const key = AGENT_SORTS[S.route.q.get('asort')] ? S.route.q.get('asort') : null;
  const d = S.route.q.get('adir');
  return { key, dir: d === 'asc' || d === 'desc' ? d : key ? AGENT_SORTS[key] : null };
}
// A step in the Agents table: without its leading export and cd, and short; the
// whole is the tooltip. A step comes with its newlines as spaces, so a prefix is
// dropped only when it is nothing but plain assignments or a cd to a plain path
// up to its ; or && : anything else could hide a command that ran.
const PLAIN = String.raw`[^\s;&|<>()$\x60'"\\]`;
const STEP_PREFIX = new RegExp(String.raw`^(?:\s*(?:export(?:\s+[A-Za-z_]\w*=${PLAIN}*)+|cd\s+${PLAIN}+)\s*(?:;|&&))+\s*`);
const briefStep = (s) => {
  const t = String(s).replace(STEP_PREFIX, '') || String(s);
  return t.length > 48 ? `${t.slice(0, 47)}…` : t;
};
const modelEl = (a) => (a.model ? h('span', { title: a.modelId || a.model }, a.model) : '—');
// A shortened command: a click shows the whole of it, another click shortens it again.
// What is open survives the drawer's redraw on a live update.
const opened = new Set();
function expandable(tag, cls, text, full) {
  if (!full || full === text) return h(tag, { class: cls, title: text }, text);
  const key = `${cls}|${full}`;
  const was = opened.has(key);
  const el = h(tag, { class: `${cls} expandable`, tabindex: '0', role: 'button', 'aria-expanded': String(was), title: 'Click to show the whole command' }, was ? full : text);
  const flip = (e) => {
    e.stopPropagation();
    const open = el.getAttribute('aria-expanded') !== 'true';
    if (open) opened.add(key); else opened.delete(key);
    el.setAttribute('aria-expanded', String(open));
    el.textContent = open ? full : text;
  };
  el.addEventListener('click', flip);
  el.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); flip(e); } });
  return el;
}
const kTok = (n) => (n < 1000 ? String(n) : n < 10000 ? `${Math.round(n / 100) / 10}k` : `${Math.round(n / 1000)}k`);
// §125: tokens against the window with the role's maximum marked, how long it
// has been idle, and why it is large or cold; a retired agent shows only what
// it used. What becomes of the agent is the Status column's to say.
const ctxEl = (c, worked = null) => {
  // how long it has worked, on the left under the bar (D4W8KN)
  const took = worked === null || worked === undefined ? null : h('span', { class: 'took', title: 'Time at work, all its jobs together; the time it was idle between them is not counted' }, `⏱ ${worked < 60000 ? '<1m' : span(worked)}`);
  if (!c) return took || '—';
  const bar = h('span', { class: 'meter' }, h('i', { style: `width:${Math.min(100, c.pct)}%` }), h('s', { style: `left:${c.limit}%` }));
  const size = `${c.tokens} tokens of ${c.window} (${c.pct}%); limit ${c.max} tokens for its role`;
  if (c.past) return h('span', { class: 'ctx gone', title: `${size}; its last reading` }, bar, took, kTok(c.tokens));
  return h('span', { class: `ctx${c.retire ? ' over' : ''}`, title: `${size}; idle ${c.idle} min${c.cold ? ' (prompt cache cold: a resume writes its context again)' : ''}` },
    bar, took, `${kTok(c.tokens)} · idle ${c.idle}m`,
    c.cold ? h('em', { class: 'cold', title: 'The prompt cache lives one hour from the last request; it is gone, so a resume pays for the whole context again' }, ' cold') : null,
    c.over ? h('em', { class: 'overw' }, ' over limit') : null);
};

// ----- Tests: runs going now and the latest finished (F28) -----
const shortCmd = (c) => (String(c).length > 70 ? `${String(c).slice(0, 69)}…` : String(c));
const runWhat = (x) => (x.ticket ? ticketTag(x.ticket) : h('span', {}, 'full tests', x.milestone ? h('span', { class: 'ms' }, ` ${x.milestone}`) : null));
const runKind = (x) => `${x.kind || 'test'}${x.part ? ` · ${x.part}` : ''}`;
const RESULT_WORDS = { pass: 'pass', fail: 'fail', timeout: 'timeout' };
function testsTables(d) {
  const running = S.running;
  const now = running.length
    ? table([['Ticket', 'c-id'], ['Kind'], ['Command', 'c-text'], ['Started by'], ['Running for', 'num']], running.map((x) => tr([
      [runWhat(x), 'c-id'], [runKind(x), 'nowrap'], [expandable('code', 'cmd', shortCmd(x.command), x.command), 'c-text'],
      [x.by || '—', 'muted small nowrap'], [x.started ? since(x.started) : '—', 'num nowrap'],
    ], runRow({ name: x.name, rs: x.started }))))
    : none('No test run going now.');
  const fin = d.finished || [];
  const done = fin.length
    ? table([['Time'], ['Ticket', 'c-id'], ['Kind'], ['Result'], ['Seconds', 'num'], ['Failing tests', 'c-text'], ['Log', 'c-where']], fin.map((x) => tr([
      [dayClock(x.at), 'mono nowrap'], [runWhat(x), 'c-id'],
      [[runKind(x), x.counts ? h('span', { class: 'muted small' }, ' counts') : null, x.commands?.length ? h('div', {}, x.commands.map((c) => h('div', {}, expandable('code', 'cmd small', shortCmd(c.command), c.command)))) : null], 'nowrap'],
      [h('span', { class: `st res-${x.result}` }, RESULT_WORDS[x.result] || x.result)],
      [x.seconds ?? '—', 'num'],
      [x.failed?.length ? x.failed.slice(0, 8).map((n) => h('div', { class: 'small' }, n)).concat(x.failed.length > 8 ? [h('div', { class: 'muted small' }, `… and ${x.failed.length - 8} more`)] : []) : '—', 'c-text'],
      [x.log ? h('span', { title: x.log }, where(x.log.replace(/^.*\/(\.agent-tickets\/)/, '$1'))) : '—', 'c-where'],
    ], x.run ? runRow({ name: x.run, ra: x.at }) : {})))
    : none('No finished test run recorded on this board yet.');
  const sub = S.route.q.get('tsub') === 'finished' ? 'finished' : 'running';
  const pick = h('div', { class: 'segmented', role: 'group', 'aria-label': 'Test runs' }, [['running', 'Running now', running.length], ['finished', 'Latest finished', fin.length]].map(([k, l, n]) => h('button', {
    'aria-pressed': String(k === sub), onclick: () => { setParams({ tsub: k === 'running' ? null : k }); tabBody(); },
  }, l, ' ', h('span', { class: 'muted' }, n))));
  fill($('#toolslot'), pick);
  return [sub === 'running' ? now : done];
}

// ----- the Dashboard tab: how the tickets are running -----
// Inline SVG and HTML drawn by the page at the width each chart gets (again
// when the window is resized). Colours: the categorical slots --s1..--s5 of
// style.css (.dash), validated for light and dark; board statuses keep the
// Board's colours. Every chart says what it shows in one line and has its
// table; hover or focus a mark for its numbers.
// Assumption H3EHCR: the Dashboard tab stands before Board, but a board
// opens on Board; landed per day shows the last 14 local days; start to
// landed the latest 40 landed tickets; the context meters the 8 workers
// using most context; days and times are the browser's local time.
const SVGNS = 'http://www.w3.org/2000/svg';
function sv(tag, attrs, ...kids) {
  const el = document.createElementNS(SVGNS, tag);
  for (const [k, v] of Object.entries(attrs || {})) if (v !== null && v !== undefined && v !== false) el.setAttribute(k, v);
  for (const kid of kids.flat(Infinity)) if (kid !== null && kid !== undefined && kid !== false) el.append(kid instanceof Node ? kid : document.createTextNode(String(kid)));
  return el;
}
const STAGE_WORDS = { dod: 'DoD stage', ready: 'Ready, not started', work: 'Work', review: 'In review', land: 'Passed, waiting to land' };
const dur = (ms) => (ms === null || ms === undefined ? '—' : span(ms));
const dayKey = (t) => {
  const d = new Date(t);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};
const dayWords = (t) => new Date(t).toLocaleDateString('en', { month: 'short', day: 'numeric' });
const ends = (a, b) => (dayKey(a) === dayKey(b) ? [a, b].map((t) => `${pad(new Date(t).getHours())}:${pad(new Date(t).getMinutes())}`) : [dayWords(a), dayWords(b)]);
const tip = (...lines) => ({ 'data-tip': lines.filter(Boolean).join('\n'), tabindex: '0' });
// A clean axis: a step of 1, 2 or 5 times a power of ten, about `n` steps to cover max.
function niceAxis(max, n = 3) {
  const raw = Math.max(max, 1e-9) / n;
  const p = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 5, 10].map((k) => k * p).find((s) => s >= raw);
  const top = Math.ceil(max / step) * step || step;
  return { top, ticks: Array.from({ length: Math.round(top / step) + 1 }, (_, i) => Math.round(i * step * 1000) / 1000) };
}
// A column with a 4px rounded top and a square foot.
function colPath(x, y, w, h) {
  const r = Math.min(4, w / 2, h);
  return `M${x},${y + h}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h}Z`;
}
// The frame of a chart: hairline grid at the ticks, their labels on the left.
function frame(w, H, pad, axis, fmt) {
  const ih = H - pad.t - pad.b;
  const y = (v) => pad.t + ih * (1 - v / axis.top);
  const g = sv('g', { class: 'grid' }, axis.ticks.map((v) => [
    sv('line', { x1: pad.l, x2: w - pad.r, y1: y(v), y2: y(v), class: v === 0 ? 'base' : 'hair' }),
    sv('text', { x: pad.l - 6, y: y(v) + 4, 'text-anchor': 'end', class: 'tick' }, fmt(v)),
  ]));
  return { y, g, ih };
}
// A dashed reference line over the plot, ending in its name and number.
function refLine(w, pad, yv, words, left = false) {
  return sv('g', { class: 'ref' }, sv('line', { x1: pad.l, x2: w - pad.r, y1: yv, y2: yv }), sv('text', left ? { x: pad.l + 4, y: yv - 5 } : { x: w - pad.r, y: yv - 5, 'text-anchor': 'end' }, words));
}

// The "Waiting for you" tile: what holds work, named by its id and ticket
// title (up to three, §121), the labels to review under it; the whole tile opens Control → Question.
function waitingTile(s, items) {
  const more = s.waiting - items.length;
  return h('a', { class: `kpi kgroup waiting${s.waiting ? ' hot' : ''}`, href: href('board', S.route.name, { tab: 'control' }), 'data-nav': '', title: 'Open Control → Question' },
    h('span', { class: 'kl' }, 'Waiting for you'), h('b', {}, s.waiting),
    items.length ? h('ul', { class: 'kw' }, items.map((x) => h('li', {}, x.id ? h('code', { class: 'qn' }, x.id) : null, ' ', x.title, h('span', { class: 'muted' }, x.kind === 'choice' ? ' · your choice' : ' · question'))), more > 0 ? h('li', { class: 'muted' }, `… and ${more} more`) : null) : null,
    h('span', { class: 'ks' }, `${s.toReview || 0} to review`));
}
function kpi(label, value, sub, cls = '') {
  return h('div', { class: `kpi ${cls}` }, h('span', { class: 'kl' }, label), h('b', {}, value), h('span', { class: 'ks' }, sub));
}
// A card: its title and one short line on what it answers, its filter on
// the right of the title (tools), its chart or list, its table folded below.
function dcard(title, sub, body, twin = null, cls = '', tools = null) {
  return h('section', { class: `dcard ${cls}` },
    h('div', { class: 'dhead' }, h('h3', {}, title), sub ? h('span', { class: 'dsub' }, sub) : null, tools ? h('div', { class: 'dtools' }, tools) : null),
    body, twin ? h('details', { class: 'dtable' }, h('summary', {}, 'Table'), twin) : null);
}
// A group of figures in the top row: its name, then each figure with its line.
const fig = (value, sub) => h('div', { class: 'fig' }, h('b', {}, value), h('span', { class: 'ks' }, sub));
const kgroup = (label, ...figs) => h('div', { class: 'kpi kgroup' }, h('span', { class: 'kl' }, label), h('div', { class: 'kfigs' }, figs));
// Landed tickets per hour agents were working (dashboard.mjs CW3CBH).
const rateWords = (r) => (r?.perHour ?? null) === null ? '—' : r.perHour.toFixed(1);
const perHour = (r, label, before) => h('div', { ...tip(rateWords(r), label, r ? `${r.landed} landed in ${dur(r.work)} of work; silences over 30 minutes are not counted` : '') },
  fig(rateWords(r), before ? `${label} · ${rateWords(before)} the 24 h before` : label));
// The last DAYS days as small columns, today on the right.
function miniDays(days) {
  const max = Math.max(1, ...days.map((d) => d.n));
  return h('div', { class: 'minidays', title: `Landed per day, the last ${days.length} days` }, days.map((d, i) => h('i', {
    style: `height:${d.n ? Math.max(8, (100 * d.n) / max) : 0}%`,
    ...tip(`${d.n} landed`, i === days.length - 1 ? 'today' : dayWords(d.t)),
  })));
}

// Landed per day: the last 14 days, today on the right.
const DAYS = 14;
function landedDays(times, now) {
  const days = [];
  for (let i = DAYS - 1; i >= 0; i--) {
    const d = new Date(now);
    d.setHours(12, 0, 0, 0);
    d.setDate(d.getDate() - i);
    days.push({ t: d.getTime(), key: dayKey(d.getTime()), n: 0 });
  }
  for (const t of times) {
    const day = days.find((d) => d.key === dayKey(t));
    if (day) day.n++;
  }
  return days;
}

// Start to landed per landed ticket, oldest left, newest right, with the median.
const CYCLE_MAX = 40;
// Assumption 9DLR4V: a landed ticket is an outlier of Start to landed when
// it took over an hour; such points take the second colour, and one line
// under the chart counts them.
const OUTLIER_MS = 3600000;
function unitOf(maxMs) {
  if (maxMs < 2 * 3600000) return { ms: 60000, sx: 'm' };
  if (maxMs < 72 * 3600000) return { ms: 3600000, sx: 'h' };
  return { ms: 86400000, sx: 'd' };
}
function drawCycle(w, rows, med) {
  const H = 190;
  const pad = { t: 22, r: 12, b: 24, l: 36 };
  const u = unitOf(Math.max(...rows.map((r) => r.cycle)));
  const axis = niceAxis(Math.max(...rows.map((r) => r.cycle)) / u.ms, 3);
  const { y, g } = frame(w, H, pad, axis, (v) => `${v}${u.sx}`);
  const step = (w - pad.l - pad.r) / rows.length;
  const s = sv('svg', { width: w, height: H, class: 'plot' }, g);
  const [e0, e1] = ends(rows[0].at, rows.at(-1).at);
  add(s, sv('text', { x: pad.l, y: H - 6, class: 'tick' }, e0), sv('text', { x: w - pad.r, y: H - 6, 'text-anchor': 'end', class: 'tick' }, `${e1} (newest)`));
  rows.forEach((r, i) => {
    const cx = pad.l + step * (i + 0.5);
    const cy = y(r.cycle / u.ms);
    add(s, sv('circle', { cx, cy, r: 4, class: `dot ${r.cycle > OUTLIER_MS ? 'm2' : 'm1'}` }));
    add(s, sv('circle', { cx, cy, r: Math.max(8, Math.min(14, step / 2)), class: 'hit', ...tip(span(r.cycle), `${r.id} ${r.title}`, `landed ${dayWords(r.at)}`, r.rejected ? `${r.rejected} rejection(s)` : null, r.landBacks ? `${r.landBacks} land-back(s)` : null) }));
  });
  // the median over the dots, its label readable on top of them
  if (med !== null) add(s, refLine(w, pad, y(med / u.ms), `median ${span(med)}`, true));
  return s;
}

// Where the time of the landed tickets went: one whole, split by stage.
function drawStages(w, st) {
  const total = st.keys.reduce((n, k) => n + st.total[k], 0);
  const parts = st.keys.map((k, i) => ({ k, i: i + 1, v: st.total[k] })).filter((p) => p.v > 0);
  const room = w - 2 * (parts.length - 1);
  const bar = h('div', { class: 'seg tall' }, parts.map((p) => {
    const share = p.v / total;
    const pct = `${Math.round(share * 100)}%`;
    const fits = share * room >= pct.length * 8 + 12;
    return h('div', { class: `s${p.i}`, style: `flex-grow:${p.v}`, ...tip(pct, STAGE_WORDS[p.k], `median ${dur(st.median[p.k])} per ticket`) }, fits ? pct : null);
  }));
  // every stage under the bar: its colour, name, share and median per ticket
  const cols = h('div', { class: 'stagecols' }, st.keys.map((k, i) => h('div', {},
    h('div', { class: 'sc1' }, h('i', { class: `sw s${i + 1}` }), STAGE_WORDS[k]),
    h('b', {}, dur(st.median[k])), h('span', { class: 'muted small' }, ` median · ${Math.round((100 * st.total[k]) / (total || 1))}%`))));
  return h('div', {}, bar, cols);
}

// A list of bars on one baseline, a count at each tip.
// link(label): the address a bar's label leads to (none: plain text).
function barList(rows, words, link = () => null, top = null) {
  const max = top || Math.max(1, ...rows.map((r) => r.n));
  return h('div', { class: 'blist' }, rows.map((r) => [
    h('span', { class: 'bl' }, link(r.label) ? h('a', { href: link(r.label), 'data-nav': '', title: 'Show these tickets in the Tickets tab' }, words(r.label)) : words(r.label)),
    h('span', { class: 'bt' }, r.n ? h('span', { class: 'bb m1', style: `width:${(r.n / max) * 100}%`, ...tip(`${r.n} ticket(s)`, words(r.label)) }) : null, h('span', { class: 'bv' }, r.n)),
  ]));
}

// The fast part of the latest test runs against fast_test_threshold_seconds.
function drawFast(w, runs, limit) {
  const H = 190;
  const pad = { t: 22, r: 12, b: 24, l: 36 };
  const top = Math.max(limit || 0, ...runs.map((r) => r.seconds));
  const axis = niceAxis(top * 1.05, 3);
  const { y, g } = frame(w, H, pad, axis, (v) => `${v}s`);
  const step = runs.length > 1 ? (w - pad.l - pad.r) / (runs.length - 1) : 0;
  const x = (i) => (runs.length > 1 ? pad.l + i * step : (pad.l + w - pad.r) / 2);
  const s = sv('svg', { width: w, height: H, class: 'plot' }, g);
  if (limit) add(s, refLine(w, pad, y(limit), `threshold ${limit} s`));
  add(s, sv('polyline', { points: runs.map((r, i) => `${x(i)},${y(r.seconds)}`).join(' '), class: 'line l1' }));
  const last = runs.at(-1);
  add(s, sv('circle', { cx: x(runs.length - 1), cy: y(last.seconds), r: 4, class: 'dot m1' }));
  add(s, sv('text', { x: x(runs.length - 1) - 8, y: y(last.seconds) - 8, 'text-anchor': 'end', class: 'val' }, `${last.seconds} s`));
  const [e0, e1] = ends(runs[0].at, last.at);
  add(s, sv('text', { x: pad.l, y: H - 6, class: 'tick' }, e0), sv('text', { x: w - pad.r, y: H - 6, 'text-anchor': 'end', class: 'tick' }, `${e1} (newest)`));
  const band = Math.max(step, 8);
  runs.forEach((r, i) => add(s, sv('rect', { x: x(i) - band / 2, y: pad.t, width: band, height: H - pad.t - pad.b, class: 'hit col', ...tip(`${r.seconds} s`, `${r.ticket}`, dayClock(r.at), r.ok ? null : 'the run failed') })));
  return s;
}

const GATE_WORDS = { passed: 'gate passed', waiting: 'all done · gate waits', 'in progress': 'in progress', later: 'later' };
// Assumption 4RQW7K: the Milestones card shows the not done milestones
// (by default), the done ones or all (address parameter msf). A milestone is done
// once its gate passed; one whose tickets are all done while its gate
// waits for the owner is not done yet.
const MS_SHOWS = {
  open: { label: 'Not done', test: (m) => m.gate !== 'passed' },
  done: { label: 'Done', test: (m) => m.gate === 'passed' },
  all: { label: 'All', test: () => true },
};
const msShown = () => (MS_SHOWS[S.route.q.get('msf')] ? S.route.q.get('msf') : 'open');
function milestonePick(ms) {
  const on = msShown();
  return h('div', { class: 'filterbar' }, h('div', { class: 'segmented', role: 'group', 'aria-label': 'Milestones shown' }, Object.entries(MS_SHOWS).map(([k, x]) => h('button', {
    'aria-pressed': String(k === on), onclick: () => { setParams({ msf: k === 'open' ? null : k }); tabBody(); },
  }, x.label, ' ', h('span', { class: 'muted' }, ms.filter(x.test).length)))));
}
function milestoneRows(ms) {
  if (!ms.length) return h('p', { class: 'dnone' }, 'No milestone of this kind.');
  return h('div', { class: 'mlist' }, ms.map((m) => {
    const total = m.done + m.open + m.cancel;
    return h('div', { class: `mrow${m.current ? ' cur' : ''}` },
      h('div', { class: 'mhead' }, m.current ? h('span', { class: 'chip' }, 'current') : null, h('b', {}, m.title || m.id)),
      h('div', { class: 'seg thin', ...tip(`${m.done} done, ${m.open} open, ${m.cancel} cancelled`, m.title || m.id) }, total ? [['done', m.done], ['todo', m.open], ['cancel', m.cancel]].filter(([, n]) => n).map(([k, n]) => h('div', { style: `flex-grow:${n};background:var(--${k})` })) : h('div', { class: 'empty-seg' })),
      h('div', { class: 'mfoot' }, h('span', {}, `${m.done} of ${total - m.cancel} done`, m.cancel ? ` · ${m.cancel} cancelled` : '', m.title ? h('span', { class: 'mid', title: m.id }, ` · …${m.id.slice(-4)}`) : null), h('span', { class: `gate g-${m.gate.replace(' ', '-')}` }, GATE_WORDS[m.gate] || m.gate)));
  }));
}

// What a worker is doing, in words a glance reads: at work on a ticket for
// how long, or idle (retired) since when; the ticket it served last is the tooltip.
const workerState = (x) => (x.status === 'working'
  ? h('span', { class: 'small wk-on', title: `at work on ${x.ticket}` }, 'at work · ', x.ticket ? `…${x.ticket.slice(-4)}` : '', x.since ? [' · ', since(x.since)] : null)
  : h('span', { class: 'muted small', title: x.ticket ? `last ticket ${x.ticket}` : null }, AGENT_WORDS[x.status] || x.status, x.since ? [' · ', ago(x.since)] : null));
// The workers using the most context (the server's first); the rest are counted.
function contextRows(shown, count) {
  if (!count) return h('p', { class: 'muted small' }, 'No worker that is not retired has a context reading.');
  return h('div', {}, h('div', { class: 'meters' }, shown.map((c) => {
    const over = !!c.retire;
    const limit = c.limit;
    return h('div', { class: 'meter' },
      h('span', { class: 'ml' }, h('code', {}, c.agent.slice(0, 9)), ' ', workerState(c)),
      h('span', { class: 'mt', ...tip(`${kTok(c.tokens)} tokens, ${c.pct}% of the context window, idle ${c.idle}m${c.cold ? ', cache cold' : ''}`, c.over ? `over its limit of ${kTok(c.max)} tokens` : c.cold && over ? 'cold and large' : `limit ${kTok(c.max)} tokens`, c.agent) },
        h('span', { class: `mf${over ? ' over' : ''}`, style: `width:${Math.min(100, c.pct)}%` }),
        limit !== null ? h('span', { class: 'mlim', style: `left:${limit}%` }) : null),
      h('span', { class: 'mv' }, `${kTok(c.tokens)} · ${c.idle}m`, c.cold ? h('span', { class: 'cold' }, ' cold') : null, over ? h('span', { class: 'overw' }, c.over ? ' over limit' : ' retire') : null));
  })), count > shown.length ? h('p', { class: 'muted small' }, `… and ${count - shown.length} more with less context (Agents tab).`) : null);
}

// The Workers card in three views (address parameter wtab): context
// against the limit, the most reused, the latest active. A worker opens its
// drawer of the Agents tab.
const WORKER_VIEWS = [['context', 'Context'], ['reused', 'Most reused'], ['latest', 'Latest active'], ['busy', 'Longest at work'], ['retired', 'Retired'], ['rejects', 'Rejections'], ['reviewers', 'Reviewers']];
function workersBody(a) {
  const on = WORKER_VIEWS.some(([k]) => k === S.route.q.get('wtab')) ? S.route.q.get('wtab') : 'context';
  const pick = h('div', { class: 'filterbar wrap' }, h('div', { class: 'segmented', role: 'group', 'aria-label': 'Workers shown' }, WORKER_VIEWS.map(([k, l]) => h('button', {
    'aria-pressed': String(k === on), onclick: () => { setParams({ wtab: k === 'context' ? null : k }); tabBody(); },
  }, l))));
  const who = (x) => h('button', { class: 'linkish', title: `Show what ${x.agent} did`, onclick: () => openAgent(x.agent) }, h('code', {}, x.agent.slice(0, 9)));
  const none_ = (text) => [pick, h('p', { class: 'muted small' }, text)];
  const s_ = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
  // two lines an agent: who, what, and a figure on the right; then its context against the limit
  const twoLines = (rows, right, role = false) => h('div', { class: 'wlatest' }, rows.map((x) => {
    const over = !!(x.ctx && x.ctx.retire);
    const limit = x.ctx ? x.ctx.limit : null;
    return h('div', { class: 'wl' },
      h('div', { class: 'wl1' }, role ? roleBadge(x.role) : null, who(x), ' ', workerState(x), h('span', { class: 'muted small wl-when' }, right(x))),
      x.ctx ? h('div', { class: `meter wl2${x.ctx.past ? ' gone' : ''}` },
        h('span', { class: 'mt', ...tip(`${kTok(x.ctx.tokens)} tokens, ${x.ctx.pct}% of the context window${x.ctx.past ? ', its last reading' : `, idle ${x.ctx.idle}m${x.ctx.cold ? ', cache cold' : ''}`}`, x.ctx.over ? `over its limit of ${kTok(x.ctx.max)} tokens` : over ? 'cold and large' : `limit ${kTok(x.ctx.max)} tokens`, x.agent) },
          h('span', { class: `mf${over ? ' over' : ''}`, style: `width:${Math.min(100, x.ctx.pct)}%` }),
          limit !== null ? h('span', { class: 'mlim', style: `left:${limit}%` }) : null),
        h('span', { class: 'mv' }, x.ctx.past ? kTok(x.ctx.tokens) : `${kTok(x.ctx.tokens)} · ${x.ctx.idle}m`, x.ctx.cold ? h('span', { class: 'cold' }, ' cold') : null, over ? h('span', { class: 'overw' }, x.ctx.over ? ' over limit' : ' retire') : null))
        : x.status === 'retired' ? null : h('div', { class: 'muted small wl2' }, 'no context reading'));
  }));
  // a bar a worker, its length the figure against the largest
  const bars = (rows, value, words, detail) => {
    const top = Math.max(1, ...rows.map(value));
    return h('div', { class: 'meters' }, rows.map((x) => h('div', { class: 'meter' },
      h('span', { class: 'ml' }, who(x), ' ', workerState(x)),
      h('span', { class: 'mt', ...tip(words(x), detail(x), x.agent) }, h('span', { class: 'mf', style: `width:${(100 * value(x)) / top}%` })),
      h('span', { class: 'mv' }, words(x)))));
  };
  switch (on) {
    case 'context': return [pick, contextRows(a.context, a.contextCount)];
    case 'reused':
      return a.reused.length ? [pick, bars(a.reused, (x) => x.n, (x) => s_(x.n, 'ticket'), (x) => x.tickets.join(' '))] : none_('No worker has served more than one ticket yet.');
    case 'latest':
      return a.latest.length ? [pick, twoLines(a.latest, (x) => s_(x.n, 'ticket'))] : none_('No worker recorded yet.');
    case 'busy':
      return a.busy.length ? [pick, h('p', { class: 'muted small' }, 'At work now, the longest first: one at work far longer than the rest may be stuck.'), twoLines(a.busy, (x) => (x.since ? ['for ', since(x.since)] : '—'), true)] : none_('No worker or reviewer is at work now.');
    case 'retired':
      return a.retired.length ? [pick, h('p', { class: 'muted small' }, `${s_(a.retiredCount, 'worker')} replaced for their context (over their token limit, or cold and large, AGT-45); the latest:`), twoLines(a.retired, (x) => s_(x.n, 'ticket'))] : none_('No worker was retired for its context yet.');
    case 'rejects':
      return a.rejects.length ? [pick, h('p', { class: 'muted small' }, 'Rejections and land-backs of each worker\'s work. A hard ticket is rejected more often, whoever works it.'),
        bars(a.rejects, (x) => x.rejected + x.landBacks, (x) => [x.rejected ? s_(x.rejected, 'rejection') : null, x.landBacks ? s_(x.landBacks, 'land-back') : null].filter(Boolean).join(' · '), (x) => `${s_(x.n, 'ticket')}: ${x.tickets.join(' ')}`)] : none_('No worker\'s work was rejected or sent back yet.');
    default:
      return a.reviewers.length ? [pick, twoLines(a.reviewers, (x) => s_(x.rounds, 'round'))] : none_('No reviewer recorded yet.');
  }
}
let dashDraws = [];
function dashboardView(body, d) {
  const s = d.summary;
  const now = Date.now();
  const landed = d.landed || [];
  const times_ = d.landedAt || []; // the landings of the last days
  const day24 = times_.filter((t) => t > now - 86400000).length;
  const day48 = times_.filter((t) => t > now - 2 * 86400000 && t <= now - 86400000).length;
  dashDraws = [];
  const chart = (label, fn) => {
    const el = h('div', { class: 'chart', role: 'img', 'aria-label': label });
    dashDraws.push([el, fn]);
    return el;
  };
  const days = landedDays(times_, now);
  // the top row: what waits for you first, then throughput, speed, quality
  const kpis = h('div', { class: 'kpis' },
    waitingTile(s, d.waiting || []),
    kgroup('Throughput', fig(day24, `landed in 24 h · ${day48} the 24 h before`), fig(s.landed, 'landed in all'), landed.length ? miniDays(days) : null),
    kgroup('Tickets per hour', perHour(d.rate?.day, 'last 24 h', d.rate?.before), perHour(d.rate?.all, 'since the start')),
    kgroup('Speed (median)', fig(dur(s.cycleMedian), 'start to landed'), fig(dur(s.dodMedian), `DoD stage · ${s.dodCount} ticket(s)`)),
    kgroup('Quality', fig(s.reviewed ? `${Math.round((100 * s.firstPass) / s.reviewed)}%` : '—', `first pass · ${s.firstPass} of ${s.reviewed}`),
      fig(s.landBacks, s.landBacks ? h('a', { href: href('board', S.route.name, { tab: 'tickets', lb: '1' }), 'data-nav': '', title: 'Show these tickets in the Tickets tab' }, `land-backs · ${s.landBackTickets} ticket(s)`) : 'land-backs')));
  const nothing = (text) => h('p', { class: 'dnone' }, text);
  const recent = landed.slice(-CYCLE_MAX).filter((x) => x.cycle !== null);
  const outliers = recent.filter((x) => x.cycle > OUTLIER_MS);
  const fast = d.fast || [];
  const top = Math.max(1, ...d.rejections.map((r) => r.n), ...d.dodReturns.map((r) => r.n));
  const times = (l) => (l === '0' ? 'none' : l);
  const left = [
    dcard('Where the time goes', `share of worked time, ${d.stages.n} landed ticket(s); the wait in todo and pauses not counted`,
      d.stages.n ? chart('Share of time per stage', (w) => drawStages(w, d.stages)) : nothing('No ticket has landed yet.'),
      d.stages.n ? table([['Stage'], ['Share', 'num'], ['Median per ticket', 'num'], ['Total', 'num']], (() => {
        const total = d.stages.keys.reduce((n, k) => n + d.stages.total[k], 0) || 1;
        return d.stages.keys.map((k) => tr([[STAGE_WORDS[k]], [`${Math.round((100 * d.stages.total[k]) / total)}%`, 'num'], [dur(d.stages.median[k]), 'num'], [dur(d.stages.total[k]), 'num']]));
      })()) : null),
    dcard('Start to landed, per ticket', `latest ${CYCLE_MAX} landed, newest right`,
      recent.length ? [chart('Start to landed per ticket', (w) => drawCycle(w, recent, d.summary.cycleMedian)),
        outliers.length ? h('p', { class: 'muted small' }, h('i', { class: 'sw s2' }), ` ${outliers.length} over 1 h: ${outliers.map((x) => x.id).join(', ')}`) : null] : nothing('No landed ticket with a start yet.'),
      recent.length ? table([['Landed'], ['Ticket', 'c-id'], ['Title', 'c-text'], ['Start to landed', 'num'], ['Rejections', 'num'], ['Land-backs', 'num']], recent.slice().reverse().map((x) => tr([[dayClock(x.at), 'mono nowrap'], [ticketLinks([x.id]), 'c-id'], [x.title, 'c-text'], [span(x.cycle), 'num nowrap'], [x.rejected, 'num'], [x.landBacks, 'num']]))) : null),
    h('div', { class: 'dpair' },
      dcard('Review outcomes', 'tickets per number of returns',
        h('div', {},
          h('h4', {}, `Rejections · ${s.reviewed} reviewed`), s.reviewed ? barList(d.rejections, times, (l) => (l === '0' ? null : href('board', S.route.name, { tab: 'tickets', rej: '1' })), top) : nothing('No reviewed ticket has landed yet.'),
          h('h4', { class: 'h4gap' }, `DoD returns · ${s.dodCount} sealed`), s.dodCount ? barList(d.dodReturns, times, () => null, top) : nothing('No DoD sealed yet.'))),
      dcard('Fast test runs', `seconds, latest ${fast.length || ''}`,
        fast.length ? chart('Fast test run seconds against the threshold', (w) => drawFast(w, fast, d.settings?.fastThreshold)) : nothing('No fast test run recorded yet.'),
        fast.length ? table([['Time'], ['Ticket', 'c-id'], ['Seconds', 'num'], ['Result']], fast.slice().reverse().map((r) => tr([[dayClock(r.at), 'mono nowrap'], [ticketLinks([r.ticket]), 'c-id'], [r.seconds, 'num'], [r.ok ? 'pass' : 'fail']]))) : null)),
  ];
  const right = [
    dcard('Milestones', null,
      d.milestones.length ? [milestoneRows(d.milestones.filter(MS_SHOWS[msShown()].test)), h('ul', { class: 'legend' }, [['done', 'Done'], ['todo', 'Open'], ['cancel', 'Cancelled']].map(([k, l]) => h('li', {}, h('i', { class: 'sw', style: `background:var(--${k})` }), l)))] : nothing('No milestone on this board.'),
      null, '', d.milestones.length ? milestonePick(d.milestones) : null),
    dcard('Workers', `${d.agents.workers} for ${d.agents.tickets} tickets${d.agents.perWorker !== null ? ` · ${d.agents.perWorker} each` : ''}`,
      workersBody(d.agents)),
  ];
  const open = new Set([...body.querySelectorAll('details.dtable[open]')].map((x) => x.closest('.dcard')?.querySelector('h3')?.textContent));
  fill(body, h('div', { class: 'dash' }, kpis, h('div', { class: 'dcols' }, h('div', { class: 'dcol' }, left), h('div', { class: 'dcol side' }, right))));
  for (const c of body.querySelectorAll('.dcard')) if (open.has(c.querySelector('h3').textContent)) c.querySelector('details')?.setAttribute('open', '');
  drawDash();
}
function drawDash() {
  for (const [el, fn] of dashDraws) if (el.isConnected) fill(el, fn(Math.max(240, Math.floor(el.clientWidth))));
}
let dashResize = null;
window.addEventListener('resize', () => {
  clearTimeout(dashResize);
  dashResize = setTimeout(() => { if (S.route?.page === 'board' && tabOf() === 'dashboard') drawDash(); }, 150);
});
// One tooltip for every mark of the dashboard: on hover and on keyboard focus.
function dashTip(e, show) {
  const el = e.target.closest?.('.dash [data-tip]');
  let t = $('#dtip');
  if (!show || !el) return t && (t.hidden = true);
  if (!t) document.body.append(t = h('div', { id: 'dtip', class: 'dtip', role: 'tooltip' }));
  const [first, ...rest] = el.dataset.tip.split('\n');
  fill(t, h('b', {}, first), rest.map((l) => h('div', {}, l)));
  t.hidden = false;
  const r = el.getBoundingClientRect();
  const x = e.clientX ?? r.left + r.width / 2;
  const y = e.clientY ?? r.top;
  const tw = t.offsetWidth;
  t.style.left = `${Math.max(6, Math.min(window.innerWidth - tw - 6, x - tw / 2))}px`;
  t.style.top = `${Math.max(6, y - t.offsetHeight - 12)}px`;
}
document.addEventListener('pointermove', (e) => dashTip(e, true));
document.addEventListener('focusin', (e) => dashTip(e, true));
document.addEventListener('focusout', (e) => dashTip(e, false));
document.addEventListener('scroll', () => { const t = $('#dtip'); if (t) t.hidden = true; }, true);

// ----- the test drawer: one run, its counts and its output, live while it runs -----
// A row of the Tests tab opens it; the run is in the address (run, rs or ra).
// While the run goes the page asks for what the log gained about once a
// second (the offset it has read to), only while the drawer is open; a
// finished run is asked for once.
const RUN_LINES = 400;
const runKey = (q = S.route.q) => (q.get('run') ? `${q.get('run')}|${q.get('rs') || ''}|${q.get('ra') || ''}` : null);
function runRow(r) {
  const open = runKey() === `${r.name}|${r.rs || ''}|${r.ra || ''}`;
  return { class: `clickable${open ? ' sel' : ''}`, title: 'Show this run\'s output', onclick: (e) => { if (!e.target.closest('button, a, .expandable')) openRun(r); } };
}
function openRun(r) {
  S.lastRun = r;
  setParams({ run: r.name, rs: r.rs ? String(r.rs) : null, ra: r.ra ? String(r.ra) : null }, true);
  loadRun(true);
  if (tabOf() === 'tests') tabBody();
}
function closeRun() {
  setParams({ run: null, rs: null, ra: null }, true);
  loadRun();
  if (tabOf() === 'tests') tabBody();
}
async function loadRun(focus = false) {
  const key = S.route?.page === 'board' ? runKey() : null;
  clearTimeout(S.runTimer);
  if (!key) {
    S.run = null;
    return runDrawer();
  }
  if (S.run?.key !== key) {
    S.run = { key, data: null, lines: [], cut: false, offset: null, follow: true };
    runDrawer(focus);
  }
  const run = S.run;
  const q = new URLSearchParams({ name: S.route.q.get('run') });
  for (const [k, v] of [['started', S.route.q.get('rs')], ['at', S.route.q.get('ra')], ['from', run.offset]]) if (v !== null && v !== undefined && v !== '') q.set(k, v);
  let d;
  try {
    d = await api(`/api/b/${encodeURIComponent(S.route.name)}/run?${q}`);
  } catch (e) {
    d = { error: e.message };
  }
  if (S.run !== run) return; // closed or another run opened meanwhile
  if (d.error) {
    run.error = d.error;
  } else {
    run.error = null;
    const fresh = run.offset === null || d.reset;
    const got = d.text ? d.text.replace(/\n$/, '').split('\n') : [];
    run.lines = fresh ? got : run.lines.concat(got);
    run.cut = (fresh ? d.truncated : run.cut || d.truncated) || run.lines.length > RUN_LINES;
    if (run.lines.length > RUN_LINES) run.lines = run.lines.slice(-RUN_LINES);
    run.offset = d.offset;
    // a header said once is kept when a later answer knows less ("ended": the part is over, its result not written yet)
    run.data = d.state === 'ended' && run.data ? { ...run.data, ...Object.fromEntries(Object.entries(d).filter(([, v]) => v !== null)), state: 'ended' } : d;
  }
  runDrawer(focus);
  const st = run.data?.state;
  if (!run.error && st !== 'finished' && !run.data?.overwritten) S.runTimer = setTimeout(() => { if (S.run === run) loadRun(); }, st === 'ended' ? 2000 : 1000);
}
const runTitle = (d) => (d.ticket ? ['Tests of ', ticketTag(d.ticket)] : d.kind === 'fulltest' || !d.kind ? ['Full tests', d.milestone ? ` ${d.milestone}` : ''] : [d.name]);
function runDrawer(focus = false) {
  const root = $('#run-root');
  const run = S.run;
  if (!run) {
    delete root.dataset.key;
    return fill(root);
  }
  // Built once per run; later answers fill its parts, so the log keeps its scroll.
  if (root.dataset.key !== run.key) {
    root.dataset.key = run.key;
    const close = h('button', { class: 'iconbtn close', 'aria-label': 'Close test run', title: 'Close (Escape)', onclick: closeRun }, svg(ICON.x));
    const follow = h('button', { class: 'follow', 'aria-pressed': 'true', title: 'Keep the newest lines in sight', onclick: () => { S.run.follow = true; paintRun(true); } }, 'Follow');
    const log = h('pre', { class: 'runlog', tabindex: '0', 'aria-label': 'Test output' });
    log.addEventListener('scroll', () => {
      if (!S.run) return;
      const atEnd = log.scrollTop + log.clientHeight >= log.scrollHeight - 24;
      if (S.run.follow !== atEnd) {
        S.run.follow = atEnd;
        follow.setAttribute('aria-pressed', String(atEnd));
      }
    });
    fill(root, h('div', { class: 'scrim', onclick: closeRun }), h('aside', { class: 'drawer run-drawer', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Test run' },
      h('header', {}, h('div', { class: 'hrow' }, h('span', { class: 'id' }, S.route.q.get('run')), h('span', { class: 'rstate' }), close), h('div', { class: 'rhead' })),
      h('div', { class: 'runbody' }, h('div', { class: 'rcounts', role: 'status' }), h('div', { class: 'rfails' }),
        h('div', { class: 'rlogbar' }, h('h3', {}, 'Output'), h('span', { class: 'rnote muted small' }), follow), log)));
    if (focus) close.focus();
  }
  paintRun();
}
function paintRun(jump = false) {
  const root = $('#run-root');
  const run = S.run;
  if (!run || !root.childElementCount) return;
  const d = run.data;
  const log = $('.runlog', root);
  $('.follow', root).setAttribute('aria-pressed', String(run.follow));
  if (run.error && !d) {
    fill($('.rhead', root), h('p', { class: 'note' }, run.error));
    return;
  }
  if (!d) {
    fill($('.rhead', root), h('p', { class: 'note' }, 'Loading…'));
    return;
  }
  const going = d.state === 'running' || d.state === 'ended';
  fill($('.rstate', root), d.state === 'finished'
    ? h('span', { class: `st res-${d.result}` }, RESULT_WORDS[d.result] || d.result)
    : h('span', { class: 'st ag-working' }, h('i', { class: 'pulse' }), d.state === 'ended' ? 'ended, result not written yet' : 'running'));
  fill($('.rhead', root),
    h('h1', {}, runTitle(d)),
    h('div', { class: 'chips' },
      h('span', { class: 'tag' }, runKind({ kind: d.kind || 'test', part: d.part })),
      d.by ? h('span', { class: 'state' }, 'by ', d.by) : null,
      d.started ? h('span', { class: 'state' }, 'started ', dayClock(d.started)) : null,
      d.state === 'running' && d.started ? h('span', { class: 'state' }, 'running for ', since(d.started)) : null,
      !going && d.seconds !== null && d.seconds !== undefined ? h('span', { class: 'state' }, `${d.seconds} s`) : null,
      !going && d.part && d.exit !== null && d.exit !== undefined ? h('span', { class: 'state' }, `this part exited ${d.exit}`) : null),
    d.command ? h('code', { class: 'cmd rcmd' }, d.command) : h('p', { class: 'muted small' }, 'The command is not recorded for this run.'),
    run.error ? h('p', { class: 'note err' }, run.error) : null);
  const c = d.counts;
  fill($('.rcounts', root), c ? [
    h('span', { class: 'cnt ok' }, h('b', {}, c.passed), ' passed'),
    h('span', { class: `cnt${c.failed ? ' bad' : ''}` }, h('b', {}, c.failed), ' failed'),
    c.skipped ? h('span', { class: 'cnt' }, h('b', {}, c.skipped), ' skipped') : null,
    c.todo ? h('span', { class: 'cnt' }, h('b', {}, c.todo), ' todo') : null,
    h('span', { class: 'muted small' }, c.summary ? 'from the runner\'s summary' : going ? 'so far, from the output' : 'counted from the output',
      c.partial ? ' (its last 4 MB only)' : ''),
  ] : null);
  const fails = c?.failing || [];
  fill($('.rfails', root), fails.length ? [h('h3', {}, 'Failing'), h('ul', {}, fails.map((f) => h('li', {}, h('span', { class: 'fname' }, f.name), f.error ? h('span', { class: 'ferr' }, ` — ${f.error}`) : null)))] : null);
  fill($('.rnote', root), d.overwritten ? '' : [run.cut ? `the last ${run.lines.length} lines` : null, d.size ? `${(d.size / 1024).toFixed(d.size < 10240 ? 1 : 0)} KB` : null, d.log].filter(Boolean).join(' · '));
  if (d.overwritten) {
    log.textContent = 'This log was overwritten by a later run of the same name, so this run\'s output is gone.';
    log.classList.add('gone');
    return;
  }
  if (d.missing) {
    log.textContent = 'No log file for this run (runs/ was cleaned, or the run never wrote one).';
    log.classList.add('gone');
    return;
  }
  log.classList.remove('gone');
  const text = run.lines.join('\n') || (going ? 'No output yet.' : 'The run wrote no output.');
  if (log.textContent !== text) {
    const keep = log.scrollTop;
    log.textContent = text;
    if (!run.follow) log.scrollTop = keep;
  }
  // scrolled by hand off the end, Follow turns off; back at the end, on
  if (run.follow || jump) log.scrollTop = log.scrollHeight;
}

// ----- the agent drawer: what one agent did, from its transcript -----
function openAgent(id) {
  S.lastAgent = id;
  setParams({ agent: id, apane: null }, true);
  S.agent = null;
  loadAgent(true);
  if (tabOf() === 'agents') tabBody();
}
function closeAgent() {
  setParams({ agent: null, apane: null }, true);
  S.agent = null;
  agentDrawer();
  if (tabOf() === 'agents') tabBody();
  document.querySelector(`tr[data-agent="${CSS.escape(S.lastAgent || '')}"] .linkish`)?.focus();
}
async function loadAgent(focus = false) {
  const id = S.route.q.get('agent');
  if (!id || S.route.page !== 'board') {
    S.agent = null;
    return agentDrawer();
  }
  S.agentAt = Date.now();
  const was = S.agent && JSON.stringify({ ...S.agent, now: 0 });
  try {
    S.agent = await api(`/api/b/${encodeURIComponent(S.route.name)}/agent/${encodeURIComponent(id)}`);
  } catch (e) {
    S.agent = { error: e.message, agent: id };
  }
  // Drawn again only when something changed, so a click in it is not lost.
  if (focus || !was || was !== JSON.stringify({ ...S.agent, now: 0 }) || !$('#agent-root').childElementCount) agentDrawer(focus);
}
const clock = (t) => {
  if (!t) return '–';
  const d = new Date(t);
  return `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
};
const dayClock = (t) => {
  if (!t) return '–';
  const d = new Date(t);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${clock(t)}`;
};
const ticketTag = (id) => (id ? h('button', { class: 'idlink tick', title: `Open ticket ${id}`, onclick: () => openTicket(id) }, id) : h('span', { class: 'muted small', title: 'the ticket cannot be told from the dispatch times' }, '–'));
const mb = (n) => `${(n / 1048576).toFixed(n < 1048576 ? 2 : 1)} MB`;
function agentDrawer(focus = false) {
  const root = $('#agent-root');
  const id = S.route?.q.get('agent');
  if (!id || S.route.page !== 'board') return fill(root);
  const a = S.agent;
  const prev = $('.pane', root);
  const keep = prev && root.dataset.id === id ? prev.scrollTop : 0;
  root.dataset.id = id;
  const close = h('button', { class: 'iconbtn close', 'aria-label': 'Close agent', title: 'Close (Escape)', onclick: closeAgent }, svg(ICON.x));
  const head = h('header', {});
  const panel = h('aside', { class: 'drawer', role: 'dialog', 'aria-modal': 'true', 'aria-label': `Agent ${id}` }, head);
  fill(root, h('div', { class: 'scrim', onclick: closeAgent }), panel);
  if (!a || a.error) {
    add(head, h('div', { class: 'hrow' }, h('span', { class: 'id' }, id), close), h('p', { class: 'note' }, a ? a.error : 'Loading…'));
    if (focus) close.focus();
    return;
  }
  add(head,
    h('div', { class: 'hrow' }, roleBadge(a.role), h('span', { class: 'id' }, a.agent), statusEl(a), close),
    h('h1', {}, `${a.role[0].toUpperCase()}${a.role.slice(1)} ${a.agent.slice(0, 8)}`),
    h('div', { class: 'chips' },
      a.model ? h('span', { class: 'tag', title: a.modelId || a.model }, a.model) : null,
      h('span', { class: 'tag' }, `${a.calls} tool call${a.calls === 1 ? '' : 's'}`),
      h('span', { class: 'tag' }, `${a.dispatches} dispatch${a.dispatches === 1 ? '' : 'es'}`),
      a.firstAt ? h('span', { class: 'state' }, `first ${dayClock(a.firstAt)}`) : null,
      a.lastAt ? h('span', { class: 'state' }, 'last ', ago(a.lastAt)) : null,
      h('span', { class: 'state' }, 'context ', ctxEl(a.context, a.worked))),
  );
  // One tab per section; the open one is in the address (apane), as the ticket drawer's pane.
  const served = a.served || [];
  const tr_ = a.transcript;
  const noTr = h('p', { class: 'empty-s' }, 'No transcript found for this agent, so what it did cannot be shown.');
  const tabs = [
    { id: 'tickets', label: 'Tickets served', n: served.length, body: () => (served.length
      ? table([['Ticket', 'c-id'], ['Title', 'c-text'], ['Status'], ['First sent'], ['Tool calls', 'num'], ['Files changed', 'num']], served.map((s) => tr([
        [[h('button', { class: 'idlink', title: `Open ticket ${s.id}`, onclick: () => openTicket(s.id) }, s.id), s.id === a.ticket ? h('span', { class: 'nowtag' }, 'now') : null], 'c-id'],
        [s.title || '—', 'c-text'],
        [s.status || '—', 'nowrap'],
        [dayClock(s.first), 'mono nowrap'],
        [tr_ ? a.perTicket[s.id] || 0 : '–', 'num'],
        [a.files.filter((f) => f.tickets.includes(s.id)).length, 'num'],
      ], { class: s.id === a.ticket ? 'now' : null })))
      : h('p', { class: 'empty-s' }, a.role === 'analyst' ? 'An analyst is recorded on the board, not on a ticket.' : 'No ticket recorded.')) },
    { id: 'files', label: 'Files changed', n: a.files.length, body: () => (a.files.length
      ? [table([['File', 'c-where'], ['Ticket', 'c-id'], ['Where']], a.files.map((f) => tr([[where(f.path), 'c-where'], [f.tickets.map((id) => h('div', { class: 'tline' }, ticketTag(id))), 'c-id'], [f.landed.length === f.tickets.length ? 'landed' : f.landed.length ? 'landed, and in a branch' : 'in its branch', 'muted small nowrap']]))),
        h('p', { class: 'muted small' }, 'The files of the tickets it served: a landed ticket\'s as it landed, one in work or review as its branch differs from main.')]
      : h('p', { class: 'empty-s' }, 'No file changed on the tickets it served (a ticket not started, or cancelled, has none).')) },
    { id: 'agt', label: 'agt commands', n: tr_ ? a.agtTotal || 0 : null, body: () => (!tr_ ? noTr : a.agt.length
      ? [table([['Time'], ['Command', 'c-text'], ['Ticket', 'c-id']], a.agt.map((c) => tr([[clock(c.at), 'mono nowrap'], [expandable('code', 'cmd', c.command, c.full), 'c-text'], [ticketTag(c.ticket), 'c-id']]))),
        a.agtTotal > a.agt.length ? h('p', { class: 'muted small' }, `the latest ${a.agt.length} of ${a.agtTotal}`) : null]
      : h('p', { class: 'empty-s' }, 'No agt command run.')) },
    { id: 'calls', label: 'Latest tool calls', n: tr_ ? `${a.latest.length} of ${a.calls}` : null, body: () => (!tr_ ? noTr : a.latest.length
      ? table([['Time'], ['Tool'], ['What', 'c-text'], ['Ticket', 'c-id']], a.latest.map((c) => tr([[clock(c.at), 'mono nowrap'], [c.tool, 'nowrap'], [expandable('span', 'step', c.text || '—', c.full), 'c-text'], [ticketTag(c.ticket), 'c-id']])))
      : h('p', { class: 'empty-s' }, 'No tool call yet.')) },
  ];
  const open = tabs.some((t) => t.id === S.route.q.get('apane')) ? S.route.q.get('apane') : 'tickets';
  add(head, tr_ ? h('p', { class: 'muted small tnote' }, where(tr_.file), tr_.size !== null ? ` · ${mb(tr_.size)}` : null,
    tr_.truncated ? h('b', { class: 'warn' }, ` · only the last ${mb(tr_.cap)} were read: earlier work is not shown`) : null) : null,
  h('div', { class: 'dtabs', role: 'tablist' }, tabs.map((t) => h('button', {
    role: 'tab', 'aria-selected': String(t.id === open), onclick: () => { setParams({ apane: t.id === 'tickets' ? null : t.id }); agentDrawer(); },
  }, t.label, t.n === null ? null : h('small', {}, t.n)))));
  const body = h('div', { class: 'pane', role: 'tabpanel' }, tabs.find((t) => t.id === open).body());
  add(panel, h('div', { class: 'dbody' }, body));
  // on a narrow screen the open tab is scrolled into sight
  const sel = $('.dtabs [aria-selected="true"]', head);
  if (sel) sel.parentElement.scrollLeft = sel.offsetLeft - sel.parentElement.offsetLeft - 8;
  body.scrollTop = root.dataset.pane === open ? keep : 0;
  root.dataset.pane = open;
  if (focus) close.focus();
}
// While it is open, the agent drawer follows what the agent does (at most every 15 s).
function refreshAgent() {
  if (S.route?.q.get('agent') && Date.now() - (S.agentAt || 0) > 15000) loadAgent();
}

// ----- live stream (F88, F16) -----
// The server measures agents only for a page that shows them: the Agents
// tab or an agent's detail (agents=1); the stream is opened again when that
// changes.
function connect(name) {
  const agents = tabOf() === 'agents' || !!S.route.q.get('agent');
  if (S.es && S.es.name === name && S.es.agents === agents && S.es.demoKey === demoParam()) return;
  disconnect();
  const es = new EventSource(demoQ(`/api/b/${encodeURIComponent(name)}/events${agents ? '?agents=1' : ''}`));
  es.demoKey = demoParam();
  es.name = name;
  es.agents = agents;
  S.es = es;
  S.conn = null;
  es.addEventListener('hello', () => { S.conn = true; S.down = false; banner(); topBar(); });
  es.onerror = () => { S.conn = false; topBar(); checkDown(); };
  es.addEventListener('board', async (ev) => {
    let d = {};
    try { d = JSON.parse(ev.data); } catch {}
    S.error = d.error || null;
    if (R) {
      R.newer = true; // F39: said on the replay bar
      replayPaint(false);
    }
    await loadBoard();
    loadTabs([...openTab(), 'counts']);
    if (S.route.q.get('t')) loadTicket();
    if (tabOf() === 'flow') loadFlow();
    refreshAgent();
  });
  es.addEventListener('labels', () => {
    loadTabs([...(topOf() === 'control' ? openTab() : []), 'counts']);
    if (S.route.q.get('t')) loadTicket();
  });
  es.addEventListener('agents', () => { if (tabOf() === 'agents') loadTabs(['agents']); refreshAgent(); });
  es.addEventListener('foremen', (ev) => {
    try { S.foremen = JSON.parse(ev.data); } catch {}
    topBar();
  });
  es.addEventListener('tests', (ev) => {
    try { S.running = JSON.parse(ev.data); } catch {}
    if (S.board && !R) columns();
    topBar();
    if (tabOf() === 'tests') loadTabs(['tests']);
    if (tabOf() === 'tickets' && S.tabs.tickets) tabBody();
  });
  es.addEventListener('live', (ev) => {
    try { S.steps = JSON.parse(ev.data); } catch {}
    if (S.board && !R) columns();
    if ((tabOf() === 'agents' && S.tabs.agents) || (tabOf() === 'tickets' && S.tabs.tickets)) tabBody();
    if (S.ticket && !S.ticket.error) drawer();
    refreshAgent();
  });
}
function disconnect() {
  if (S.es) S.es.close();
  S.es = null;
  S.conn = null;
}
async function checkDown() {
  try {
    await fetch('/api/boards', { method: 'HEAD', cache: 'no-store' });
    S.down = false;
  } catch {
    S.down = true;
  }
  banner();
}

async function loadBoard() {
  try {
    const query = boardQuery();
    const name = S.route.name;
    const b = await api(`/api/b/${encodeURIComponent(name)}/board${query ? `?${query}` : ''}`);
    if (S.route.name !== name || boardQuery() !== query) return; // asked again since
    b.query = query;
    S.down = false;
    S.error = b.error || null;
    S.board = b.error ? null : b;
    S.steps = b.steps || {};
    S.running = b.running || [];
    S.foremen = b.foremen || null;
    topBar();
  } catch (e) {
    if (!e.status) S.down = true;
    else S.error = e.message;
  }
  banner();
  if (S.route.page === 'board') boardPage();
}

// ----- routing -----
let timer = null;
async function route() {
  const prev = S.route;
  S.route = readRoute();
  if (S.route.page === 'board' && S.route.q.get('tab') === 'control' && S.route.q.get('sub') === 'agents') setParams({ tab: 'agents', sub: null });
  if (S.route.page === 'board' && S.route.q.get('tab') === 'history') setParams({ tab: 'tickets' });
  S.pickerOpen = false;
  clearInterval(timer);
  clearTimeout(typing); // a search not sent yet belongs to the page left
  if (S.route.page === 'board') {
    const same = prev?.page === 'board' && prev.name === S.route.name;
    if (!same) {
      closeReplay(false);
      S.board = null;
      S.foremen = null;
      S.foremenOpen = false;
      S.error = null;
      S.tabs = {};
      fill($('#view'));
    }
    document.title = `${S.route.name} · agent-tickets`;
    connect(S.route.name);
    loadBoards().then(topBar);
    // the picker's badges stay fresh
    timer = setInterval(() => loadBoards().then((c) => c && topBar()), 5000);
    topBar();
    if (same) boardPage();
    if (!same || S.board?.query !== boardQuery()) await loadBoard();
    // The label tabs and Question show their counts on every tab.
    loadTabs([...openTab(), 'counts']);
    loadTicket();
    loadAgent();
    if (runKey() !== (S.run?.key || null)) loadRun();
  } else {
    closeReplay(false);
    disconnect();
    S.board = null;
    S.error = null;
    document.title = 'agent-tickets';
    fill($('#drawer-root'));
    fill($('#agent-root'));
    loadRun();
    topBar();
    await loadBoards();
    banner();
    homePage();
    // F6: the list refreshes by itself.
    timer = setInterval(async () => { if (await loadBoards()) { banner(); homePage(); } }, 3000);
  }
}
function render() {
  if (S.route.page === 'home') homePage();
  else { topBar(); boardPage(); }
}
// ----- demo mode (agt view --demo) -----
// The server shows synthetic boards held in memory; the owner sets each
// ticket's state in the Demo settings panel. The settings are kept in this
// browser and sent with every request (?demo=<base64url JSON>); the server
// computes every answer from the fixture and these settings, so every count
// and badge follows them.
// Assumption MVSA1Z: the demo settings are kept per browser under
// localStorage agt-view:demo:v1 ({ v: 1, boards: { <name>: { preset, set,
// add, del } } }); the panel is not kept in the address; a ticket's
// blocked_by is set to one ticket (or none) in the panel; choosing
// "blocked" with no blocker names the first other open ticket; choosing a
// situation other than "waits for owner: question" sets its open questions
// to 0 (open questions make the card wait for the owner).
const DEMO_KEY = 'agt-view:demo:v1';
const DEMO_FIRST = { backlog: 'backlog', todo: 'dod-stage', in_progress: 'working', review: 'reviewing', done: 'done', cancel: 'cancel' };
function demoGet() {
  try {
    const o = JSON.parse(localStorage.getItem(DEMO_KEY));
    return o && o.v === 1 && o.boards && typeof o.boards === 'object' ? o : { v: 1, boards: {} };
  } catch {
    return { v: 1, boards: {} };
  }
}
const b64url = (text) => btoa(String.fromCharCode(...new TextEncoder().encode(text))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
function demoParam() {
  if (!S.demo) return '';
  const o = demoGet();
  return Object.keys(o.boards).length ? b64url(JSON.stringify(o)) : '';
}
function demoQ(path) {
  const p = demoParam();
  return p ? `${path}${path.includes('?') ? '&' : '?'}demo=${p}` : path;
}
function demoSave(o) {
  for (const [k, v] of Object.entries(o.boards)) if (!v || !Object.keys(v).length) delete o.boards[k];
  try { localStorage.setItem(DEMO_KEY, JSON.stringify(o)); } catch {}
  demoChanged();
}
function demoEdit(board, fn) {
  const o = demoGet();
  o.boards[board] = o.boards[board] || {};
  fn(o.boards[board], o);
  demoSave(o);
}
// Every page follows a change at once, as the live viewer would show it.
async function demoChanged() {
  closeReplay();
  if (S.route.page === 'board') {
    connect(S.route.name);
    await loadBoard();
    loadTabs([...openTab(), 'counts']);
    loadTicket();
    loadAgent();
  }
  await loadBoards();
  topBar();
  if (S.route.page === 'home') homePage();
  demoPanel();
}
function demoBits() {
  if (!S.demo) return null;
  return [
    h('span', { class: 'badge demo', title: 'Demo mode: synthetic boards held in memory, not a real board' }, 'DEMO'),
    h('button', { class: 'linkbtn demobtn', 'aria-expanded': String(S.demoOpen), onclick: () => (S.demoOpen ? closeDemo() : openDemo()) }, 'Demo settings'),
  ];
}
function openDemo() {
  S.demoOpen = true;
  topBar();
  demoPanel(true);
}
function closeDemo() {
  S.demoOpen = false;
  fill($('#demo-root'));
  topBar();
  $('.demobtn')?.focus();
}
let demoSeq = 0;
async function demoPanel(focus = false) {
  const root = $('#demo-root');
  if (!S.demo || !S.demoOpen) return fill(root);
  const names = (S.boards?.boards || []).map((b) => b.name);
  const name = (S.route.page === 'board' ? S.route.name : null) || (names.includes(S.demoBoard) ? S.demoBoard : names[0]) || 'demo-shop';
  S.demoBoard = name;
  const mine = ++demoSeq;
  let d;
  try {
    d = await api(`/api/b/${encodeURIComponent(name)}/demo`);
  } catch (e) {
    d = { error: e.message };
  }
  if (mine !== demoSeq || !S.demoOpen) return;
  const prev = $('.pane', root);
  const keep = prev ? prev.scrollTop : 0;
  const close = h('button', { class: 'iconbtn close', 'aria-label': 'Close demo settings', title: 'Close (Escape)', onclick: closeDemo }, svg(ICON.x));
  const head = h('header', {}, h('div', { class: 'hrow' }, h('span', { class: 'badge demo small' }, 'DEMO'), h('h1', {}, 'Demo settings'), close));
  const panel = h('aside', { class: 'drawer demo-drawer', role: 'dialog', 'aria-label': 'Demo settings' }, head);
  fill(root, panel);
  if (d.error) {
    add(head, h('p', { class: 'note' }, d.error));
    return;
  }
  const edit = (fn) => demoEdit(name, fn);
  const boardSel = S.route.page === 'board' ? h('span', { class: 'mono' }, name)
    : h('select', { 'aria-label': 'Board', onchange: (e) => { S.demoBoard = e.target.value; demoPanel(); } }, names.map((n) => h('option', { value: n, selected: n === name }, n)));
  const title = h('input', { type: 'text', placeholder: 'Title of a new ticket', 'aria-label': 'Title of a new ticket' });
  const addBtn = h('button', { class: 'linkbtn', onclick: () => edit((b) => {
    const used = new Set(d.tickets.map((t) => t.id).concat((b.add || []).map((a) => a.id)));
    let n = 1;
    while (used.has(`26121590${String(n).padStart(4, '0')}`)) n++;
    b.add = [...(b.add || []), { id: `26121590${String(n).padStart(4, '0')}`, title: title.value.trim() || `Tiket demo baru ${n}` }];
  }) }, '+ Add ticket');
  add(head,
    h('p', { class: 'muted small tnote' }, 'Set the state of every ticket; every page follows at once. Kept in this browser only; nothing is written anywhere.'),
    h('div', { class: 'demo-global' },
      h('label', {}, 'Board ', boardSel),
      h('label', {}, 'Preset ', h('select', { onchange: (e) => edit((b) => { for (const k of Object.keys(b)) delete b[k]; if (e.target.value !== 'every') b.preset = e.target.value; }) }, d.presets.map(([k, l]) => h('option', { value: k, selected: k === d.preset }, l)))),
      h('button', { class: 'linkbtn', title: 'Back to the fixture of this board', onclick: () => edit((b) => { for (const k of Object.keys(b)) delete b[k]; }) }, 'Reset board'),
      h('button', { class: 'linkbtn', title: 'Back to the fixture of every board', onclick: () => { try { localStorage.removeItem(DEMO_KEY); } catch {} demoChanged(); } }, 'Reset all')),
    h('div', { class: 'demo-global' }, title, addBtn));
  const others = (t) => d.tickets.filter((x) => x.id !== t.id);
  const sel = (label, value, options, onchange) => h('label', {}, h('span', {}, label), h('select', { onchange: (e) => onchange(e.target.value) }, options.map(([v, l]) => h('option', { value: v, selected: v === value }, l))));
  const setT = (t, patch) => edit((b) => { b.set = b.set || {}; b.set[t.id] = { ...(b.set[t.id] || {}), ...patch }; });
  const situation = (t, v) => {
    const patch = { situation: v };
    if (v === 'blocked' && !t.blocked_by.length) {
      const first = others(t).find((x) => ['todo', 'in_progress', 'review'].includes(x.status));
      if (first) patch.blocked_by = [first.id];
    }
    if (v === 'owner:question') patch.questions = Math.max(1, t.questions);
    else if (t.questions) patch.questions = 0;
    setT(t, patch);
  };
  const rows = [];
  let lastStatus = null;
  for (const t of [...d.tickets].sort((a, b) => STATUSES.indexOf(a.status) - STATUSES.indexOf(b.status) || a.id.localeCompare(b.id))) {
    if (t.status !== lastStatus) rows.push(h('h3', { class: 'demo-st', style: `--c:var(--${t.status})` }, LABEL[t.status]));
    lastStatus = t.status;
    const open = ['todo', 'in_progress', 'review'].includes(t.status);
    rows.push(h('div', { class: 'demo-t', style: `--c:var(--${t.status})`, 'data-id': t.id },
      h('div', { class: 'demo-h' }, shortId(t.id),
        h('button', { class: 'linkish', title: 'Open the ticket', onclick: () => { if (S.route.page === 'board') openTicket(t.id); else go(href('board', name, { t: t.id })); } }, t.title),
        h('button', { class: 'linkbtn', title: 'Remove this ticket from the demo board', onclick: () => edit((b) => { if ((b.add || []).some((a) => a.id === t.id)) b.add = b.add.filter((a) => a.id !== t.id); else b.del = [...new Set([...(b.del || []), t.id])]; if (b.set) delete b.set[t.id]; }) }, 'Remove')),
      h('div', { class: 'demo-f' },
        sel('Status', t.status, STATUSES.map((s) => [s, LABEL[s]]), (v) => setT(t, { status: v, situation: DEMO_FIRST[v], questions: 0 })),
        d.situations[t.status].length > 1 ? sel('Situation', t.situation, d.situations[t.status], (v) => situation(t, v)) : null,
        open ? sel('Agent at work', t.agent, [['none', 'none'], ['worker', 'worker'], ['reviewer', 'reviewer']], (v) => setT(t, { agent: v })) : null,
        open && t.agent !== 'none' ? h('label', {}, h('span', {}, 'Step'), h('input', { type: 'text', value: t.step, placeholder: 'changes by itself', onchange: (e) => setT(t, { step: e.target.value }) })) : null,
        open ? h('label', { class: 'chk' }, h('input', { type: 'checkbox', checked: t.tests, onchange: (e) => setT(t, { tests: e.target.checked }) }), 'tests running') : null,
        open ? h('label', {}, h('span', {}, 'Open questions'), h('input', { type: 'number', min: 0, max: 9, value: t.questions, onchange: (e) => setT(t, { questions: Math.max(0, Math.min(9, Number(e.target.value) || 0)) }) })) : null,
        h('label', { class: 'chk' }, h('input', { type: 'checkbox', checked: t.light, onchange: (e) => setT(t, { light: e.target.checked }) }), 'light'),
        sel('Milestone', t.milestone || '', [['', 'none'], ...d.milestones.map((m) => [m.id, `${m.id} ${m.title}`])], (v) => setT(t, { milestone: v || null })),
        sel('Blocked by', t.blocked_by[0] || '', [['', 'none'], ...others(t).map((x) => [x.id, `${x.id} ${x.title}`])], (v) => setT(t, { blocked_by: v ? [v] : [] }))),
      h('div', { class: 'state' }, 'Card says: ', h('span', { class: `ph ${phClass(t.phase)}`, title: t.phaseTip || null }, t.phaseText))));
  }
  const body = h('div', { class: 'pane' }, rows);
  add(panel, h('div', { class: 'dbody' }, body));
  body.scrollTop = keep;
  if (focus) close.focus();
}

(async () => {
  try {
    const v = await (await fetch('/api/viewer', { cache: 'no-store' })).json();
    S.demo = !!v.demo;
  } catch {}
  route();
})();
