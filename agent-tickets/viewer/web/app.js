// The agent-tickets viewer page. Read-only: it asks /api/... and draws.
// Everything open is in the address (F94): /b/<board>?tab=board&t=<ticket>
// &pane=contract&q=<search>&hide=<statuses>&all=1 (hide=- shows every
// column; without hide, cancel is hidden); Home is /?tab=archived.
'use strict';

const STATUSES = ['backlog', 'todo', 'in_progress', 'review', 'done', 'cancel'];
const LABEL = { backlog: 'Backlog', todo: 'Todo', in_progress: 'In progress', review: 'Review', done: 'Done', cancel: 'Cancel' };
// Cancelled tickets stay out of sight until asked for, as in kerjaan2's viewer.
const HIDDEN_BY_DEFAULT = ['cancel'];
// Board tabs: only Board now; label tabs, agents and tests come later.
const BOARD_TABS = [{ id: 'board', label: 'Board' }];
const DONE_CAP = 60;
const ARCHIVE_KEY = 'agt-view:archived';
const ID_RE = /\b\d{12}(?:-\d+)?\b/g;

const $ = (sel, root = document) => root.querySelector(sel);
const S = { route: null, boards: null, boardsKey: '', board: null, steps: {}, ticket: null, es: null, conn: null, error: null, down: false, pickerOpen: false };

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
function readRoute() {
  const parts = location.pathname.split('/').filter(Boolean).map(decodeURIComponent);
  const q = new URLSearchParams(location.search);
  if (parts[0] === 'b' && parts[1]) return { page: 'board', name: parts[1], q };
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
  const s = q.toString();
  history[push ? 'pushState' : 'replaceState'](null, '', location.pathname + (s ? `?${s}` : ''));
  S.route = readRoute();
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
  const r = await fetch(path, { cache: 'no-store' });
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
  if (S.route.page !== 'board') return;
  add(crumb, h('span', { class: 'sep' }, '/'), picker());
  const tab = S.route.q.get('tab') || 'board';
  add(top, h('nav', { class: 'tabs', 'aria-label': 'Board views' }, BOARD_TABS.map((t) => h('a', { href: href('board', S.route.name, { tab: t.id === 'board' ? null : t.id }), 'data-nav': '', 'aria-current': t.id === tab ? 'page' : null }, t.label))));
  add(top, h('span', { class: 'spacer' }));
  const c = S.conn === true ? 'on' : S.conn === false ? 'off' : '';
  add(top, h('span', { class: `conn ${c}`, title: c === 'on' ? 'Live: changes appear as they happen' : 'Not connected: changes do not appear until the stream is back' }, h('i'), c === 'on' ? 'live' : c === 'off' ? 'offline' : 'connecting'));
}
const workBadge = (n, small) => (n ? h('span', { class: `badge work${small ? ' small' : ''}`, title: `${n} ticket(s) with an agent at work` }, h('i', { class: 'pulse' }), `${n} at work`) : null);
const needBadge = (n, small) => (n ? h('span', { class: `badge need${small ? ' small' : ''}`, title: `${n} ticket(s) waiting for you` }, `${n} need you`) : null);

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
    add(wrap, h('div', { class: 'menu', role: 'menu' }, others.map((b) => h('a', { role: 'menuitem', href: href('board', b.name, { tab }), 'data-nav': '', onclick: () => { S.pickerOpen = false; } }, h('span', { class: 'name' }, b.name), workBadge(b.atWork, true), needBadge(b.needYou, true)))));
  }
  return wrap;
}
document.addEventListener('click', (e) => {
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
    h('div', { class: 'head' }, h('a', { class: 'title', href: href('board', p.name), 'data-nav': '' }, p.name), workBadge(p.atWork), needBadge(p.needYou)),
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
function filtered() {
  const q = (S.route.q.get('q') || '').trim().toLowerCase();
  const all = S.board?.tickets || [];
  return q ? all.filter((t) => t.title.toLowerCase().includes(q) || t.id.includes(q)) : all;
}
// hide=<statuses> once a pill was clicked ("-" for none); before that, the default.
const hidden = () => new Set(S.route.q.has('hide') ? S.route.q.get('hide').split(',').filter((x) => x && x !== '-') : HIDDEN_BY_DEFAULT);

function boardPage() {
  const view = $('#view');
  view.className = 'fill';
  if (!S.board) return fill(view, h('p', { class: 'note' }, S.error ? '' : 'Loading…'));
  if (!$('.boardpage', view)) {
    const search = h('input', { type: 'search', placeholder: 'Search title or id…', 'aria-label': 'Search tickets by title or id', value: S.route.q.get('q') || '', oninput: (e) => { setParams({ q: e.target.value.trim() }); columns(); } });
    fill(view, h('div', { class: 'boardpage' }, h('div', { class: 'toolbar' }, search, h('div', { class: 'pills', id: 'pills' })), h('div', { class: 'columns', id: 'columns' })));
  }
  columns();
}

function columns() {
  const hide = hidden();
  const ts = filtered();
  const by = Object.fromEntries(STATUSES.map((s) => [s, ts.filter((t) => t.status === s)]));
  // F32: one pill per status; a click hides or shows its column.
  fill($('#pills'), h('span', { class: 'lbl' }, 'Columns'), STATUSES.map((s) => h('button', {
    class: 'pill', style: `--c:var(--${s})`, 'aria-pressed': String(!hide.has(s)), title: `${hide.has(s) ? 'Show' : 'Hide'} ${LABEL[s]}`,
    onclick: () => { hide.has(s) ? hide.delete(s) : hide.add(s); setParams({ hide: [...hide].join(',') || '-' }); columns(); },
  }, h('i'), LABEL[s], h('b', {}, by[s].length))));
  const cols = STATUSES.filter((s) => !hide.has(s)).map((s) => {
    const list = h('div', { class: 'list' });
    const items = by[s];
    if (!items.length) add(list, h('div', { class: 'none' }, 'nothing here'));
    else if (s === 'todo') add(list, todoGroups(items));
    else if (s === 'done') {
      // F20: newest landed first, capped.
      const sorted = [...items].sort((a, b) => (b.landed || 0) - (a.landed || 0) || b.id.localeCompare(a.id));
      const all = S.route.q.get('all') === '1';
      add(list, sorted.slice(0, all ? undefined : DONE_CAP).map(card));
      if (!all && sorted.length > DONE_CAP) add(list, h('button', { class: 'linkbtn more', onclick: () => { setParams({ all: '1' }); columns(); } }, `Show ${sorted.length - DONE_CAP} more`));
    } else if (s === 'cancel') add(list, [...items].sort((a, b) => (b.last || 0) - (a.last || 0) || b.id.localeCompare(a.id)).map(card));
    else add(list, [...items].sort((a, b) => a.id.localeCompare(b.id)).map(card));
    return h('section', { class: 'col', style: `--c:var(--${s})`, 'aria-label': LABEL[s] }, h('h2', {}, LABEL[s], h('span', { class: 'n' }, items.length)), list);
  });
  const el = $('#columns');
  const scroll = [...el.querySelectorAll('.list')].map((l) => l.scrollTop);
  fill(el, ...cols);
  [...el.querySelectorAll('.list')].forEach((l, i) => { l.scrollTop = scroll[i] || 0; });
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
// Done when: one square per line, filled once the ticket met its DoD (YDP4RV).
const dwWords = (t) => `${t.checks.length} line${t.checks.length > 1 ? 's' : ''}${t.met ? ', met' : ', not met yet'}`;
const checksEl = (t) => (t.checks.length ? h('span', { class: 'checks', title: `Done when: ${dwWords(t)}` }, t.checks.map((c) => h('i', { class: c ? 'on' : '' })), h('span', {}, `${t.checks.length}`)) : null);
const phClass = (ph) => (ph.startsWith('owner:') ? 'owner' : /^(rejected|land-back|stopped)/.test(ph) ? 'bad' : '');

function liveEl(t, step) {
  if (!t.working) return null;
  return h('div', { class: 'live' },
    h('span', { class: 'who' }, h('i', { class: 'pulse' }), `${t.working.role} at work`, t.working.since ? [' · ', since(t.working.since)] : null),
    step ? h('span', { class: 'step', title: step.step }, step.step) : null);
}

function card(t) {
  const open = S.route.q.get('t') === t.id;
  const step = S.steps[t.id];
  const c = h('button', { class: `card${open ? ' open' : ''}${t.ownerWait ? ' needs' : ''}`, 'data-id': t.id, onclick: () => openTicket(t.id) },
    h('span', { class: 'row' }, shortId(t.id), h('span', {}, t.type)),
    h('span', { class: 'title' }, t.title),
    t.checks.length || t.questions ? h('span', { class: 'marks' }, checksEl(t), t.questions ? h('span', { class: 'qbadge' }, `? ${t.questions} question${t.questions > 1 ? 's' : ''}`) : null) : null,
    t.status === 'done' || t.status === 'backlog' || t.status === 'cancel'
      ? h('span', { class: 'state' }, t.status === 'done' && t.landed ? ['landed ', ago(t.landed)] : null, t.status === 'cancel' && t.last ? ['cancelled ', ago(t.last)] : null, t.light ? h('span', { class: 'tag' }, 'light') : null, t.milestone ? h('span', { class: 'ms' }, t.milestone) : null)
      : h('span', { class: 'state' }, h('span', { class: `ph ${phClass(t.phase)}` }, t.phaseText), t.light ? h('span', { class: 'tag' }, 'light') : null, t.milestone ? h('span', { class: 'ms' }, t.milestone) : null),
    liveEl(t, step),
    t.status === 'review' ? h('span', { class: 'lamps' }, [['review', 'in review'], ['owner', 'waits for owner'], ['land', 'passed, ready to land']].map(([k, l]) => h('span', { class: t.lamp === k ? `on ${k}` : '' }, h('i'), l))) : null);
  return c;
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
  if (e.key === 'Escape' && S.pickerOpen) {
    S.pickerOpen = false;
    topBar();
  } else if (e.key === 'Escape' && S.route?.q.get('t')) closeTicket();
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
    h('div', { class: 'hrow' }, h('span', { class: 'id' }, t.id), copy, h('span', { class: 'spill', style: `--c:var(--${t.status})` }, LABEL[t.status]), close),
    h('h1', {}, t.title),
    h('div', { class: 'chips' }, h('span', { class: 'tag' }, t.type), t.light ? h('span', { class: 'tag' }, 'light') : null, t.milestone ? h('span', { class: 'tag mono' }, msName(t.milestone)) : null,
      !['done', 'backlog', 'cancel'].includes(t.status) ? h('span', { class: `state` }, h('span', { class: `ph ${phClass(t.phase)}` }, t.phaseText)) : null,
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
    // TODO(labels): the code labels that name this ticket come in a later step.
    sec('Labels', ICON.tag, h('p', { class: 'todo-note' }, 'Code labels for this ticket come in a later step.')),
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
    case 'propose': return { title: e.amended ? 'Amended DoD proposed' : e.light ? 'DoD proposed (light: sealed at once)' : 'DoD proposed' };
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
    case 'submit': return { title: e.passed ? 'Handed over; passed at once (no reviewer)' : 'Handed over', tone: e.passed ? 'good' : null, d: [`commit ${sh(e.commit)}${e.files !== undefined ? ` · ${e.files} file(s)` : ''}`] };
    case 'redproof': return { title: 'Red-proof recorded', d: [e.text] };
    case 'verdict': return e.result === 'pass'
      ? { title: `Passed, round ${e.round}`, tone: 'good', d: [`at ${sh(e.commit)}`, ...notes] }
      : { title: `Rejected, round ${e.round}`, tone: 'bad', d: [(e.grounds || []).length ? `grounds ${e.grounds.join(', ')}` : null, ...notes] };
    case 'raise': return { title: 'Raised: it gets a reviewer', tone: 'warn', d: [e.why] };
    case 'land-back': return { title: 'Sent back by land', tone: 'bad', d: [e.kind ? `kind ${e.kind}` : null, e.why] };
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

// ----- live stream (F88, F16) -----
function connect(name) {
  if (S.es && S.es.name === name) return;
  disconnect();
  const es = new EventSource(`/api/b/${encodeURIComponent(name)}/events`);
  es.name = name;
  S.es = es;
  S.conn = null;
  es.addEventListener('hello', () => { S.conn = true; S.down = false; banner(); topBar(); });
  es.onerror = () => { S.conn = false; topBar(); checkDown(); };
  es.addEventListener('board', async (ev) => {
    let d = {};
    try { d = JSON.parse(ev.data); } catch {}
    S.error = d.error || null;
    await loadBoard();
    if (S.route.q.get('t')) loadTicket();
  });
  es.addEventListener('live', (ev) => {
    try { S.steps = JSON.parse(ev.data); } catch {}
    if (S.board) columns();
    if (S.ticket && !S.ticket.error) drawer();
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
    const b = await api(`/api/b/${encodeURIComponent(S.route.name)}/board`);
    S.down = false;
    S.error = b.error || null;
    S.board = b.error ? null : b;
    S.steps = b.steps || {};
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
  S.pickerOpen = false;
  clearInterval(timer);
  if (S.route.page === 'board') {
    const same = prev?.page === 'board' && prev.name === S.route.name;
    if (!same) {
      S.board = null;
      S.error = null;
      fill($('#view'));
    }
    document.title = `${S.route.name} · agent-tickets`;
    connect(S.route.name);
    loadBoards().then(topBar);
    // the picker's badges stay fresh
    timer = setInterval(() => loadBoards().then((c) => c && topBar()), 5000);
    topBar();
    if (!same) await loadBoard();
    else boardPage();
    loadTicket();
  } else {
    disconnect();
    S.board = null;
    S.error = null;
    document.title = 'agent-tickets';
    fill($('#drawer-root'));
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
route();
