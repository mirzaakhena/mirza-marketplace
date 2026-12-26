// The read-only viewer (agt view): its server is started on a free port
// against throwaway boards under a throwaway folder and asked over HTTP.
import { test, after, before } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { startServer } from '../viewer/server.mjs';
import { rowsCount, measureCount, keptCount, contextOf } from '../viewer/tabs.mjs';
import { PER, COLUMN, pageOf, boardPage, depsPart, countsPart, ticketsPage, labelsPage, questionsPage, agentsPage } from '../viewer/paging.mjs';
import { walks, lastTurn } from '../viewer/transcript.mjs';
import { workedMs } from '../core/context.mjs';
import { stagesOf, dodTime, pauseWins, rateOf } from '../viewer/dashboard.mjs';

const AGT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'bin', 'agt');
const made = [];
after(() => { for (const d of made) fs.rmSync(d, { recursive: true, force: true }); });
const tmpdir = (p) => {
  const d = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), p)));
  made.push(d);
  return d;
};
const CLAUDE = tmpdir('agt-claude-');
process.env.AGT_CLAUDE_DIR = CLAUDE; // no real transcripts are read

function sh(cwd, cmd, args, { env = {} } = {}) {
  const e = { ...process.env, AGT_VIEWER_PORT: 'off', AGT_CLAUDE_DIR: CLAUDE, GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@t', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@t', ...env };
  for (const k of ['AGT_ROLE', 'AGT_AGENT', 'CLAUDE_SESSION_ID', 'CLAUDE_CODE_SESSION_ID', 'NODE_TEST_CONTEXT']) if (!(k in env)) delete e[k];
  const r = spawnSync(cmd, args, { cwd, encoding: 'utf8', env: e });
  return { code: r.status, out: (r.stdout || '') + (r.stderr || '') };
}

// A repo with a board, in a folder of the root the viewer scans.
function repo(root, name) {
  const dir = path.join(root, name);
  fs.mkdirSync(dir);
  const git = (...a) => sh(dir, 'git', a);
  git('init', '-q', '-b', 'main');
  fs.writeFileSync(path.join(dir, 'app.txt'), 'one\n');
  git('add', '-A');
  git('commit', '-qm', 'init');
  const k = (...a) => {
    const o = typeof a.at(-1) === 'object' ? a.pop() : {};
    const env = o.role ? { AGT_ROLE: o.role, AGT_AGENT: o.agent || `${o.role[0]}1` } : {};
    return sh(dir, AGT, a, { env });
  };
  assert.equal(k('init', '--fast', 'true', '--full', 'true').code, 0);
  return { dir, git, k };
}
const W = { role: 'worker', agent: 'w1' };
const R = { role: 'reviewer', agent: 'r1' };
const idOf = (out) => out.match(/CREATED (\S+)/)[1];
function todo(r, title) {
  const o = r.k('new', title, '--todo', '--milestone', 'next', '--request', 'Baris baru ada di app.txt.');
  assert.equal(o.code, 0, o.out);
  return idOf(o.out);
}
function started(r, id) {
  r.k('agent', id, 'worker', 'w1');
  assert.equal(r.k('propose', id, '--done-when', '- [ ] app.txt punya baris baru\n- [x] check tetap hijau', '--out-of-scope', 'Tidak ada', W).code, 0);
  r.k('agent', id, 'reviewer', 'r1');
  assert.match(r.k('dod-verdict', id, 'agree', '--note', 'pas', R).out, /READY/);
  assert.equal(r.k('start', id).code, 0);
}

// Every file under a folder with its size and modification time.
function files(dir) {
  const out = [];
  const walk = (d) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) walk(p);
      else {
        const s = fs.statSync(p);
        out.push(`${path.relative(dir, p)} ${s.size} ${s.mtimeMs}`);
      }
    }
  };
  walk(dir);
  return out.sort().join('\n');
}

function ask(port, p, method = 'GET') {
  return new Promise((resolve, reject) => {
    const req = http.request({ host: '127.0.0.1', port, path: p, method }, (res) => {
      let body = '';
      res.setEncoding('utf8');
      res.on('data', (c) => { body += c; });
      res.on('end', () => resolve({ code: res.statusCode, type: res.headers['content-type'], body }));
    });
    req.on('error', reject);
    req.end();
  });
}
const getJson = async (port, p) => {
  const r = await ask(port, p);
  return { code: r.code, body: JSON.parse(r.body) };
};

let root;
let r;
let srv;
let ids;
before(async () => {
  root = tmpdir('agt-view-');
  r = repo(root, 'shop');
  const a = todo(r, 'Masih tahap DoD');
  const b = todo(r, 'Sedang dikerjakan');
  started(r, b);
  r.k('agent', b, 'worker', 'w1'); // the foreman resumes the worker: at work
  const c = idOf(r.k('new', 'Ide saja', '--background', 'nanti').out);
  ids = { a, b, c };
  // a second board whose settings cannot be read
  const bad = path.join(root, 'broken', '.agent-tickets');
  fs.mkdirSync(bad, { recursive: true });
  fs.writeFileSync(path.join(bad, 'settings.json'), '{ not json');
  srv = await startServer({ root, port: 0, depth: 1 });
});
after(() => srv?.close());

test('VIEW: the boards under the root with per-status counts, at work, and a board that cannot be read', async () => {
  const { code, body } = await getJson(srv.port, '/api/boards');
  assert.equal(code, 200);
  assert.equal(body.root, root);
  const shop = body.boards.find((x) => x.name === 'shop');
  assert.deepEqual(shop.counts, { backlog: 1, todo: 1, in_progress: 1, review: 0, done: 0, cancel: 0 });
  assert.equal(shop.atWork, 1);
  assert.equal(shop.needYou, 0);
  const broken = body.boards.find((x) => x.name === 'broken');
  assert.match(broken.error, /settings\.json cannot be read/);
});

test('VIEW: a board\'s tickets carry phase, phase words, milestone, Done when squares and the agent at work', async () => {
  const { code, body } = await getJson(srv.port, '/api/b/shop/board');
  assert.equal(code, 200);
  const by = Object.fromEntries(body.tickets.map((t) => [t.id, t]));
  assert.equal(by[ids.a].phase, 'dod-stage');
  assert.equal(by[ids.a].phaseText, 'DoD stage');
  assert.match(by[ids.a].milestone, /^MS-\d{12}$/);
  assert.equal(by[ids.b].status, 'in_progress');
  assert.equal(by[ids.b].phase, 'working');
  // YDP4RV: the squares say whether the DoD was met, not the boxes ticked
  assert.deepEqual(by[ids.b].checks, [false, false]);
  assert.equal(by[ids.b].met, false);
  assert.equal(by[ids.b].working.role, 'worker');
  assert.equal(by[ids.b].working.agent, 'w1');
  assert.equal(by[ids.c].status, 'backlog');
  assert.equal(by[ids.c].milestone, null);
  assert.ok(body.milestones.some((m) => m.id === by[ids.a].milestone && m.current));
  // the drawer's data: sections, the log, the seal
  const t = await getJson(srv.port, `/api/b/shop/ticket/${ids.b}`);
  assert.equal(t.code, 200);
  assert.equal(t.body.sections.Request, 'Baris baru ada di app.txt.');
  assert.equal(t.body.sealed, true);
  assert.ok(t.body.log.some((e) => e.event === 'start'));
  assert.equal((await ask(srv.port, '/api/b/shop/ticket/999999999999')).code, 404);
  assert.equal((await ask(srv.port, '/api/b/nope/board')).code, 404);
});

test('VIEW: todo in agt next order, a blocked ticket names its blocker, cancelled tickets counted and out of the order', async () => {
  const root2 = tmpdir('agt-view2-');
  const q = repo(root2, 'order');
  const x = todo(q, 'X');
  const y = todo(q, 'Y');
  const z = idOf(q.k('new', 'Z', '--todo', '--request', 'Butuh Y.', '--milestone', 'current', '--blocked-by', y).out);
  const gone = todo(q, 'Gone');
  assert.equal(q.k('cancel', gone, '--words', 'tidak jadi').code, 0);
  // a later milestone: its ticket blocks two, yet the earlier milestone leads (§120)
  const later = q.k('milestone', 'new', '--title', 'Nanti').out.match(/MILESTONE-CREATED (\S+)/)[1];
  const w = idOf(q.k('new', 'W', '--todo', '--request', 'Nanti.', '--milestone', later).out);
  for (const n of ['V1', 'V2']) q.k('new', n, '--todo', '--request', 'Butuh W.', '--milestone', later, '--blocked-by', w);
  const next = q.k('next').out;
  const s2 = await startServer({ root: root2, port: 0, depth: 1 });
  try {
    const { body } = await getJson(s2.port, '/api/b/order/board');
    const by = Object.fromEntries(body.tickets.map((t) => [t.id, t]));
    // y blocks z, so it leads, as in agt next
    assert.ok(by[y].rank < by[x].rank);
    const lines = next.split('\n');
    assert.ok(lines.findIndex((l) => l.startsWith(`DOD ${y} `)) < lines.findIndex((l) => l.startsWith(`DOD ${x} `)), next);
    assert.ok(by[w].rank > by[x].rank && by[w].rank > by[z].rank, 'the earlier milestone leads');
    assert.ok(lines.findIndex((l) => l.startsWith(`DOD ${x} `)) < lines.findIndex((l) => l.startsWith(`DOD ${w} `)), next);
    assert.equal(by[z].phaseText, `waits for ${y}`);
    assert.deepEqual([by[z].blockedBy, by[y].blockedBy], [[y], []]);
    assert.equal(by[gone].status, 'cancel');
    assert.equal(by[gone].rank, null);
    assert.equal(by[gone].phaseText, 'cancelled');
    const { body: boards } = await getJson(s2.port, '/api/boards');
    assert.equal(boards.boards[0].counts.cancel, 1);
    const t = await getJson(s2.port, `/api/b/order/ticket/${gone}`);
    assert.ok(t.body.log.some((e) => e.event === 'cancelled' && e.words === 'tidak jadi'));
  } finally {
    s2.close();
  }
});

test('VIEW: read-only: anything but GET and HEAD is refused and no file under the board changes', async () => {
  const before_ = files(path.join(r.dir, '.agent-tickets'));
  for (const m of ['POST', 'PUT', 'DELETE', 'PATCH']) {
    const res = await ask(srv.port, '/api/b/shop/board', m);
    assert.equal(res.code, 405, m);
  }
  for (const p of ['/', '/b/shop', '/api/boards', '/api/b/shop/board', `/api/b/shop/ticket/${ids.a}`, `/api/b/shop/ticket/${ids.b}`]) assert.equal((await ask(srv.port, p)).code, 200, p);
  assert.equal((await ask(srv.port, '/api/boards', 'HEAD')).code, 200);
  assert.equal(files(path.join(r.dir, '.agent-tickets')), before_);
});

test('VIEW: the page and its assets are served; every page is the same file', async () => {
  for (const p of ['/', '/b/shop']) {
    const res = await ask(srv.port, p);
    assert.match(res.type, /text\/html/);
    assert.match(res.body, /<script src="\/assets\/app\.js">/);
  }
  assert.match((await ask(srv.port, '/assets/app.js')).type, /javascript/);
  assert.match((await ask(srv.port, '/assets/style.css')).type, /text\/css/);
  assert.equal((await ask(srv.port, '/assets/../server.mjs')).code, 404);
});

test('VIEW: the live stream tells the page when the board changed', async () => {
  const got = await new Promise((resolve, reject) => {
    let text = '';
    let changed = false;
    const timer = setTimeout(() => { req.destroy(); reject(new Error(`no board event in 8s: ${text}`)); }, 8000);
    const req = http.get({ host: '127.0.0.1', port: srv.port, path: '/api/b/shop/events' }, (res) => {
      assert.match(res.headers['content-type'], /text\/event-stream/);
      res.setEncoding('utf8');
      res.on('data', (c) => {
        text += c;
        if (!changed && text.includes('event: hello')) {
          changed = true;
          // wait past the first look, then change the board
          setTimeout(() => todo(r, 'Tiket baru'), 1200);
        }
        if (text.includes('event: board')) {
          clearTimeout(timer);
          req.destroy();
          resolve(text);
        }
      });
    });
    req.on('error', () => {});
  });
  assert.match(got, /event: board\ndata: \{"error":null\}/);
  const { body } = await getJson(srv.port, '/api/b/shop/board');
  assert.ok(body.tickets.some((t) => t.title === 'Tiket baru'));
});

test('VIEW: agt view is refused to no role and checks its options', () => {
  let o = sh(r.dir, AGT, ['view', '--port', 'x'], { env: { AGT_ROLE: 'worker', AGT_AGENT: 'w1' } });
  assert.equal(o.code, 1);
  assert.doesNotMatch(o.out, /REFUSED/);
  assert.match(o.out, /--port must be a number/);
  o = sh(r.dir, AGT, ['view', '--depth', '9']);
  assert.match(o.out, /--depth must be 1 to 3/);
  o = sh(r.dir, AGT, ['view', '--root', path.join(root, 'none')]);
  assert.match(o.out, /is not a folder/);
});

// Label fixtures are written as c('...') so this file itself holds no label.
const c = (text) => `// ${text}`;

test('VIEW §126: questions from questions/: waiting with their detail, answered and not yet a ticket, then history; the drawer shows the text a ticket points at', async () => {
  const root7 = tmpdir('agt-view7-');
  const q = repo(root7, 'ask');
  const nw = (text, detail) => q.k('question', 'new', text, '--detail', detail).out.match(/QUESTION (\w{6})/)[1];
  const waitId = nw('Perlukah mode gelap?', 'Contoh: kasir malam.\n- A. ya\n- B. tidak');
  const laterId = nw('Perlukah ekspor PDF?', 'Contoh: akuntan.');
  assert.match(q.k('answer', laterId, 'perlu, nanti').out, /OFFER/);
  const noneId = nw('Perlukah suara?', '');
  q.k('answer', noneId, 'tidak');
  assert.equal(q.k('question', 'ticket', noneId, 'none', '--words', 'tidak').code, 0);
  const t = todo(q, 'Menunggu jawaban');
  q.k('agent', t, 'worker', 'w1');
  const holdId = q.k('question', 'new', 'Warna apa?', '--ticket', t, '--detail', 'Contoh: tombol bayar.', W).out.match(/question (\w{6})/)[1];
  const s7 = await startServer({ root: root7, port: 0, depth: 1 });
  try {
    let Q = (await getJson(s7.port, '/api/b/ask/questions')).body.rows;
    assert.deepEqual(Q.map((x) => [x.copyId, x.status, x.status === 'answered' ? null : x.group]).sort(), [
      [holdId, 'open', 'holds'], [waitId, 'open', 'waiting'], [laterId, 'to-ticket', 'toTicket'], [noneId, 'answered', null],
    ].sort());
    const w = Q.find((x) => x.copyId === waitId);
    assert.match(w.detail, /kasir malam/);
    assert.match(Q.find((x) => x.copyId === laterId).answer, /perlu, nanti/);
    assert.match(Q.find((x) => x.copyId === noneId).answer, /no ticket needed/);
    const card = (await getJson(s7.port, '/api/boards')).body.boards[0];
    assert.deepEqual([card.needYou, card.toReview], [2, 0]);
    const d = (await getJson(s7.port, `/api/b/ask/ticket/${t}`)).body;
    assert.equal(d.questionList[0].text, `${holdId}: Warna apa?`);
    assert.ok(d.questionList[0].sub.includes('Contoh: tombol bayar.'));
    // the answer shows without a restart
    assert.equal(q.k('answer', holdId, 'hijau').code, 0);
    Q = (await getJson(s7.port, '/api/b/ask/questions')).body.rows;
    assert.equal(Q.find((x) => x.copyId === holdId).status, 'answered');
  } finally {
    await s7.close();
  }
});

test('VIEW: the tabs: tickets as a table with durations, label rows per kind, questions by the ids of agt questions, agents', async () => {
  const root3 = tmpdir('agt-view3-');
  const q = repo(root3, 'tabs');
  const WX = { role: 'worker', agent: 'wx1' };
  const RX = { role: 'reviewer', agent: 'rx1' };
  // a ticket that lands after a DoD return and one rejection
  const id = todo(q, 'Mendarat');
  q.k('agent', id, 'worker', 'wx1');
  const dw = '- [ ] app.txt punya baris baru\n- [ ] check tetap hijau';
  assert.equal(q.k('propose', id, '--done-when', dw, '--out-of-scope', 'Tidak ada', WX).code, 0);
  q.k('agent', id, 'reviewer', 'rx1');
  assert.equal(q.k('dod-verdict', id, 'return', '--note', 'kurang jelas', RX).code, 0);
  q.k('agent', id, 'worker', 'wx1');
  assert.equal(q.k('propose', id, '--done-when', dw, '--out-of-scope', 'Tidak ada', WX).code, 0);
  q.k('agent', id, 'reviewer', 'rx1');
  assert.match(q.k('dod-verdict', id, 'agree', '--note', 'pas', RX).out, /READY/);
  assert.equal(q.k('start', id).code, 0);
  const wt = path.join(q.dir, '.agent-tickets', 'worktrees', id);
  const commitWt = (text) => {
    fs.writeFileSync(path.join(wt, 'app.txt'), text);
    sh(wt, 'git', ['add', '-A']);
    sh(wt, 'git', ['commit', '-qm', 'edit']);
  };
  q.k('agent', id, 'worker', 'wx1');
  commitWt('one\ntwo\n');
  q.k('write', id, 'Handoff', 'Baris dua ditambah.', WX);
  let o = q.k('submit', id, '--tests', 'true', WX);
  assert.equal(o.code, 0, o.out);
  q.k('agent', id, 'reviewer', 'rx1');
  assert.match(q.k('verdict', id, 'reject', '--note', 'baris salah', '--grounds', 'done-when:1', RX).out, /REJECTED/);
  q.k('agent', id, 'worker', 'wx1');
  commitWt('one\ntwo\nthree\n');
  assert.equal(q.k('submit', id, WX).code, 0);
  q.k('agent', id, 'reviewer', 'rx1');
  assert.match(q.k('verdict', id, 'pass', '--note', '1: ok', '--note', '2: ok', RX).out, /PASSED/);
  o = q.k('land', id);
  assert.match(o.out, /LANDED/, o.out);
  // a ticket at work with an open question, and one more in its DoD stage
  const busy = todo(q, 'Sedang ditanya');
  q.k('agent', busy, 'worker', 'wx2', '--session', 's');
  assert.equal(q.k('question', 'new', 'Pakai koma atau titik?', '--ticket', busy, { role: 'worker', agent: 'wx2' }).code, 0);
  assert.equal(q.k('question', 'new', 'Boleh kosong?', '--ticket', busy, { role: 'worker', agent: 'wx2' }).code, 0);
  const ms = q.k('show', busy).out.match(/MS-\d{12}/)[0];
  // labels in the main tree, one naming the landed ticket
  const ids6 = Array.from({ length: 4 }, () => q.k('label-id').out.trim());
  assert.equal(new Set(ids6).size, 4);
  const [g, a, rc, d] = ids6;
  fs.writeFileSync(path.join(q.dir, 'src.js'), [
    c(`Gap ${g}: apa yang terjadi bila jumlah nol? (${id})`),
    c(`Assumption ${a}: kategori diurutkan menurut kemunculan.`),
    c(`Recommendation ${rc}: pakai satu berkas data saja (:${a}).`),
    c(`Decision ${d} (Gap): mata uang apa? => Rupiah saja. owner, 2026-12-13`),
    c('TechDebt Planned database: data masih di berkas JSON.'),
    c(`TechDebt Shortcut ${ms}: tanpa validasi tanggal (${busy}).`),
    c(`TechDebt Shortcut ${ms}: tanpa cache.`),
    'module.exports = 1;', ''].join('\n'));
  // §126: a Gap asked in a ticket is one question under its label's id
  assert.equal(q.k('question', 'new', 'Nol boleh?', '--ticket', busy, '--gap', g, { role: 'worker', agent: 'wx2' }).code, 0);
  // agt questions lists the items by id; the owner answers by id (§121)
  const listed = q.k('questions').out;
  const idOf = (text) => listed.split('\n').find((l) => l.includes(text)).split(': ')[0];
  const komaId = idOf('Pakai koma');
  const kosongId = idOf('Boleh kosong?');
  assert.match(komaId, /^[0-9A-Z]{6}$/);
  assert.match(kosongId, /^[0-9A-Z]{6}$/);
  assert.equal(idOf('Nol boleh?'), g);
  assert.match(q.k('answer', idOf('Boleh kosong?'), 'boleh').out, /ANSWERED/);
  assert.match(q.k('answer', idOf(`Recommendation ${rc}`), 'setuju').out, /ANSWERED/);
  // a transcript for wx2 so its context is measured (100000 of the default 1000000 tokens)
  const tdir = path.join(CLAUDE, 'projects', 'p', 's', 'subagents');
  fs.mkdirSync(tdir, { recursive: true });
  fs.writeFileSync(path.join(tdir, 'agent-wx2.jsonl'), `${JSON.stringify({ type: 'assistant', timestamp: new Date().toISOString(), message: { content: [{ type: 'tool_use', name: 'Bash', input: { description: 'Run the tests' } }], usage: { input_tokens: 10, cache_creation_input_tokens: 99990, cache_read_input_tokens: 0 } } })}\n`);

  const s3 = await startServer({ root: root3, port: 0, depth: 1 });
  try {
    const before_ = files(path.join(q.dir, '.agent-tickets'));
    // Tickets: every ticket, in the Board's order (todo before done), with what its log adds
    const h = (await getJson(s3.port, '/api/b/tabs/tickets')).body.rows;
    assert.deepEqual(h.map((x) => [x.id, x.status]), [[busy, 'todo'], [id, 'done']]);
    const landed = h[1];
    assert.ok(landed.took >= 0 && landed.landed >= landed.started && landed.started >= landed.createdAt, JSON.stringify(landed));
    assert.equal(landed.rejected, 1);
    assert.equal(landed.landBacks, 0);
    assert.equal(landed.dodReturned, 1);
    assert.match(landed.milestone, /^MS-\d{12}$/);
    assert.equal(h[0].phaseText, 'waits for owner: question');
    assert.equal(h[0].started, null);
    assert.equal(h[0].took, null);
    assert.equal(h[0].questions, 2);
    // the same card fields as the board's tickets
    const boardT = (await getJson(s3.port, '/api/b/tabs/board')).body.tickets;
    for (const k of Object.keys(boardT[0])) assert.ok(k in h[0], `ticket row key ${k}`);
    // Labels, one row per label with kind, file:line, status, tickets
    const L = (await getJson(s3.port, '/api/b/tabs/labels')).body.rows;
    const by = (k) => L.filter((l) => l.kind === k);
    assert.deepEqual(['TechDebt', 'Gap', 'Decision', 'Assumption', 'Recommendation'].map((k) => by(k).length), [3, 1, 1, 1, 1]);
    assert.equal(by('Gap')[0].at, 'src.js:1');
    assert.equal(by('Gap')[0].id, g);
    assert.deepEqual(by('Gap')[0].tickets, [id]);
    assert.equal(by('Gap')[0].status, 'queue');
    assert.ok(L.every((l) => !('n' in l)), 'no numbers (§121)');
    assert.deepEqual(by('Assumption')[0].refs, ['src.js:3']);
    assert.equal(by('Recommendation')[0].status, 'answered');
    assert.equal(by('Recommendation')[0].words, 'setuju');
    assert.equal(by('Decision')[0].origin, 'Gap');
    assert.equal(by('Decision')[0].question, 'mata uang apa?');
    assert.match(by('Decision')[0].decision, /^Rupiah saja/);
    const planned = by('TechDebt').find((l) => l.debt === 'Planned');
    const shortcut = by('TechDebt').find((l) => l.debt === 'Shortcut');
    assert.equal(planned.layer, 'database');
    assert.equal(shortcut.milestone, ms);
    assert.equal(shortcut.status, 'due');
    assert.deepEqual(shortcut.tickets, [busy]);
    // the drawer lists the labels that name the ticket
    const t = (await getJson(s3.port, `/api/b/tabs/ticket/${id}`)).body;
    assert.deepEqual(t.labels.map((l) => `${l.kind} ${l.at}`), ['Gap src.js:1']);
    // Question: the open items in the order and with the ids of agt questions, then the answered
    const Q = (await getJson(s3.port, '/api/b/tabs/questions')).body.rows;
    const open = Q.filter((x) => x.status === 'open');
    const qout = q.k('questions').out;
    const isItem = (l) => l && !/^(HOLDS WORK|TO REVIEW|TOTAL|Name each)/.test(l);
    const stillListed = qout.split('\n').filter(isItem);
    assert.deepEqual(open.map((x) => x.copyId), stillListed.map((l) => l.split(': ')[0]));
    assert.ok(Q.every((x) => !('n' in x)), 'no numbers (§121)');
    // PG5BBP: the groups of agt questions, row by row
    const holdsOut = qout.split(/^TO REVIEW/m)[0].split('\n').filter(isItem);
    assert.deepEqual(open.filter((x) => x.group === 'holds').map((x) => x.copyId), holdsOut.map((l) => l.split(': ')[0]));
    assert.ok(open.every((x) => (x.group === 'review') === ['label', 'gate'].includes(x.kind)));
    assert.ok(open.some((x) => x.kind === 'question' && x.ticket === busy && x.text.includes('Pakai koma')));
    assert.ok(open.some((x) => x.kind === 'label' && x.label === a));
    // the columns, as structured fields
    const qa = open.find((x) => x.label === a);
    assert.deepEqual([qa.name, qa.where, qa.item], [`Assumption ${a}`, 'src.js:2', 'kategori diurutkan menurut kemunculan.']);
    const qq = open.find((x) => x.text.includes('Pakai koma'));
    assert.deepEqual([qq.name, qq.where, qq.item, qq.ticket, qq.q], [komaId, null, 'Pakai koma atau titik?', busy, 1]);
    // §126: the Gap and its question are one row, naming both
    assert.ok(!open.some((x) => x.kind === 'label' && x.label === g));
    const qg = open.find((x) => x.gap === g);
    assert.deepEqual([qg.kind, qg.ticket, qg.where, qg.item], ['question', busy, 'src.js:1', 'Nol boleh?']);
    // 9JBJQT: one copied identifier per row
    assert.deepEqual([qa.copyId, qq.copyId, qg.copyId], [a, komaId, g]);
    const ans = Q.find((x) => x.text.includes('Boleh kosong?'));
    assert.equal(ans.status, 'answered');
    assert.match(ans.answer, /boleh/);
    assert.equal(ans.copyId, kosongId);
    assert.equal(Q.filter((x) => x.text.includes('Boleh kosong?')).length, 1, 'the ticket entry that points at it is no second row');
    assert.ok(Q.some((x) => x.kind === 'label' && x.label === rc && x.status === 'answered'));
    // Home's "need you": the open items of agt questions that hold work; the owner-queue labels are toReview
    const card = (await getJson(s3.port, '/api/boards')).body.boards.find((x) => x.name === 'tabs');
    assert.equal(card.needYou, holdsOut.length);
    assert.equal(card.toReview, open.filter((x) => ['label', 'gate'].includes(x.kind)).length);
    assert.ok(card.toReview >= 1 && card.needYou + card.toReview === stillListed.length);
    assert.equal(qq.title, 'Sedang ditanya');
    // Agents: role, ticket, status, context
    const A = (await getJson(s3.port, '/api/b/tabs/agents')).body.rows;
    const ag = (x) => A.find((r) => r.agent === x);
    assert.equal(ag('wx1').role, 'worker');
    assert.equal(ag('wx1').ticket, id);
    assert.equal(ag('wx1').status, 'idle');
    assert.equal(ag('rx1').role, 'reviewer');
    assert.equal(ag('rx1').status, 'retired'); // its only ticket landed
    assert.equal(ag('wx2').ticket, busy);
    assert.equal(ag('wx2').status, 'idle'); // its ticket waits for the owner's answer
    assert.equal(ag('wx2').context.pct, 10);
    assert.equal(ag('wx2').context.retire, false);
    // §125: tokens against the role's own maximum, idle minutes and the cold marker
    const c2 = ag('wx2').context;
    assert.deepEqual([c2.tokens, c2.max, c2.limit, c2.over, c2.cold], [100000, 130000, 13, false, false]);
    assert.ok(c2.idle >= 0 && c2.idle < 5);
    assert.equal(ag('wx2').step.step, 'Run the tests');
    assert.equal(ag('rx1').context, null); // no transcript, nothing kept
    // files changed of an agent: a landed ticket's from its land event
    const dx = (await getJson(s3.port, '/api/b/tabs/agent/wx1')).body;
    assert.deepEqual(dx.files, [{ path: 'app.txt', tickets: [id], landed: [id] }]);
    // read-only: nothing on the board changed
    assert.equal(files(path.join(q.dir, '.agent-tickets')), before_);
    // a Shortcut the owner accepted for good at its milestone's gate is "accepted", the other "overdue"
    fs.appendFileSync(path.join(q.dir, '.agent-tickets', 'log', 'board.jsonl'), `${JSON.stringify({ t: '2026-12-13 10:00:00', event: 'gate-passed', id: ms, words: 'lolos', accepted: [`src.js:7 TechDebt Shortcut ${ms}: tanpa cache.`] })}\n`);
    const L2 = (await getJson(s3.port, '/api/b/tabs/labels')).body.rows.filter((l) => l.debt === 'Shortcut');
    assert.deepEqual(L2.map((l) => [l.at, l.status]), [['src.js:6', 'overdue'], ['src.js:7', 'accepted']]);
    // §126: once answered, the asked Gap is still one row, answered, under its label id
    assert.match(q.k('answer', idOf('Nol boleh?'), 'tidak').out, new RegExp(`ANSWERED question ${g}`));
    const Q2 = (await getJson(s3.port, '/api/b/tabs/questions')).body.rows.filter((x) => x.gap === g || x.label === g);
    assert.deepEqual(Q2.map((x) => [x.kind, x.status, x.where, x.copyId]), [['question', 'answered', 'src.js:1', g]]);
    const gp = (await getJson(s3.port, '/api/b/tabs/questions')).body.rows.find((x) => x.kind === 'gate' && x.milestone === ms);
    assert.equal(gp.copyId, ms);
  } finally {
    await s3.close();
  }
});

test('VIEW: an agent\'s detail: tickets served in dispatch order, files changed, agt commands, latest calls tagged by ticket; role filter', async () => {
  const root4 = tmpdir('agt-view4-');
  const q = repo(root4, 'agents');
  const t1 = todo(q, 'Pertama');
  const t2 = todo(q, 'Kedua');
  // The worker wz1 is sent to t2 at 11:00 after t1 at 10:00 (written into the
  // logs as the foreman's agt agent would, at chosen times); a reviewer and
  // an analyst too.
  const log = (id, e) => fs.appendFileSync(path.join(q.dir, '.agent-tickets', 'log', `${id}.jsonl`), `${JSON.stringify(e)}\n`);
  log(t2, { t: '2026-12-01 11:00:00', event: 'agent', role: 'worker', agent: 'wz1', session: 'sz', by: 'foreman' });
  log(t1, { t: '2026-12-01 10:00:00', event: 'agent', role: 'worker', agent: 'wz1', session: 'sz', by: 'foreman' });
  log(t1, { t: '2026-12-01 10:20:00', event: 'agent', role: 'reviewer', agent: 'rz1', session: 'sz', by: 'foreman' });
  log(t1, { t: '2026-12-01 10:30:00', event: 'agent', role: 'worker', agent: 'wz1', session: 'sz', by: 'foreman' });
  log('board', { t: '2026-12-01 09:00:00', event: 'agent', role: 'analyst', agent: 'az1', session: 'sz', by: 'foreman' });
  // its transcript: what a Claude Code subagent transcript holds
  const wt = (id, f) => path.join(q.dir, '.agent-tickets', 'worktrees', id, f);
  const at = (hms) => new Date(`2026-12-01T${hms}`).toISOString();
  const use = (hms, name, input) => JSON.stringify({ type: 'assistant', timestamp: at(hms), message: { role: 'assistant', content: [{ type: 'text', text: 'ok' }, { type: 'tool_use', id: `t${hms}`, name, input }], usage: { input_tokens: 10, cache_creation_input_tokens: 0, cache_read_input_tokens: 50000 } } });
  const lines = [
    JSON.stringify({ type: 'user', timestamp: at('09:59:48'), message: { role: 'user', content: `Ticket ${t1}. DoD stage.` } }),
    use('09:59:50', 'Read', { file_path: path.join(q.dir, 'app.txt') }), // before any dispatch: untagged
    use('10:00:05', 'Bash', { command: `agt brief ${t1} --role worker`, description: 'brief' }),
    use('10:31:00', 'Edit', { file_path: wt(t1, 'src/a.js'), old_string: 'a', new_string: 'b' }),
    use('10:32:00', 'Edit', { file_path: wt(t1, 'src/a.js'), old_string: 'b', new_string: 'c' }),
    use('10:33:00', 'MultiEdit', { file_path: path.join(q.dir, 'README.md'), edits: [{}, {}, {}] }),
    use('10:34:00', 'Bash', { command: `cd ${wt(t1, '')} && npm test\nagt submit ${t1} --tests "node --test"` }),
    use('11:00:03', 'Grep', { pattern: 'TODO', path: 'src' }),
    use('11:01:00', 'Write', { file_path: wt(t2, 'src/b.js'), content: 'x' }),
    use('11:02:00', 'Agent', { subagent_type: 'Explore', description: 'find the parser' }),
    use('11:03:00', 'SendMessage', { to: 'foreman', message: 'done' }),
    ...Array.from({ length: 30 }, (_, i) => use(`11:10:${pad2(i)}`, 'Read', { file_path: wt(t2, `src/f${i}.js`) })),
    use('11:20:00', 'Bash', { command: `agt write ${t2} Handoff "Selesai."` }),
  ];
  const tdir = path.join(CLAUDE, 'projects', 'p4', 'sz', 'subagents');
  fs.mkdirSync(tdir, { recursive: true });
  const tfile = path.join(tdir, 'agent-wz1.jsonl');
  fs.writeFileSync(tfile, `${lines.join('\n')}\n`);
  const s4 = await startServer({ root: root4, port: 0, depth: 1 });
  try {
    const before_ = files(path.join(q.dir, '.agent-tickets'));
    // role filter: the rows carry their role, and ?role= keeps one
    const all = (await getJson(s4.port, '/api/b/agents/agents')).body.rows;
    assert.deepEqual(all.map((a) => a.role).sort(), ['analyst', 'reviewer', 'worker']);
    const workers = (await getJson(s4.port, '/api/b/agents/agents?role=worker')).body.rows;
    assert.deepEqual(workers.map((a) => a.agent), ['wz1']);
    assert.deepEqual((await getJson(s4.port, '/api/b/agents/agents?role=analyst')).body.rows.map((a) => a.agent), ['az1']);
    // every ticket served, in the order of the first dispatch, the current one named
    const w = workers[0];
    assert.deepEqual(w.served.map((s) => [s.id, s.title]), [[t1, 'Pertama'], [t2, 'Kedua']]);
    assert.equal(w.ticket, t2);
    // the detail
    const d = (await getJson(s4.port, '/api/b/agents/agent/wz1')).body;
    assert.equal(d.role, 'worker');
    assert.equal(d.calls, lines.length - 1);
    assert.equal(d.firstAt, new Date(at('09:59:48')).getTime());
    assert.equal(d.lastAt, new Date(at('11:20:00')).getTime());
    assert.equal(d.transcript.truncated, false);
    assert.equal(d.context.tokens, 50010);
    assert.deepEqual(d.files, []); // its tickets are not started: no branch, nothing landed
    assert.deepEqual(d.agt.map((c) => [c.command, c.ticket]), [
      [`agt write ${t2} Handoff "Selesai."`, t2], [`agt submit ${t1} --tests "node --test"`, t1], [`agt brief ${t1} --role worker`, t1]]);
    assert.equal(d.latest.length, 30);
    assert.equal(d.latest[0].tool, 'Bash');
    assert.equal(d.latest[1].text, 'src/f29.js');
    assert.equal(d.latest[1].ticket, t2);
    const old = (await getJson(s4.port, '/api/b/agents/agent/wz1')).body; // read again from the cache: the same
    assert.deepEqual(old.latest, d.latest);
    assert.deepEqual(d.perTicket, { [t1]: 5, [t2]: lines.length - 2 - 5 }); // the first Read is untagged
    // a line appended to the transcript is read on the next ask
    fs.appendFileSync(tfile, `${use('11:30:00', 'Glob', { pattern: '**/*.md' })}\n`);
    const d2 = (await getJson(s4.port, '/api/b/agents/agent/wz1')).body;
    assert.equal(d2.calls, lines.length);
    assert.deepEqual([d2.latest[0].tool, d2.latest[0].text, d2.latest[0].ticket], ['Glob', '"**/*.md"', t2]);
    const tools = Object.fromEntries(d2.latest.map((c) => [c.tool, c.text]));
    assert.equal(tools.Bash, `agt write ${t2} Handoff "Selesai."`);
    assert.equal((await getJson(s4.port, '/api/b/agents/agent/nobody')).code, 404);
    // an agent without a transcript still has its detail
    const r = (await getJson(s4.port, '/api/b/agents/agent/rz1')).body;
    assert.equal(r.transcript, null);
    assert.deepEqual(r.served.map((s) => s.id), [t1]);
    // read-only: nothing on the board changed
    assert.equal(files(path.join(q.dir, '.agent-tickets')), before_);
  } finally {
    await s4.close();
  }
});
const pad2 = (n) => String(n).padStart(2, '0');

// A page on the stream for a while; resolves with what it was told.
function follow(port, p, ms) {
  return new Promise((resolve) => {
    let text = '';
    const req = http.get({ host: '127.0.0.1', port, path: p }, (res) => {
      res.setEncoding('utf8');
      res.on('data', (c) => { text += c; });
    });
    req.on('error', () => {});
    setTimeout(() => { req.destroy(); resolve(text); }, ms);
  });
}
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

test('VIEW: light on the machine: agents only for a page that shows them, measured again only when the transcript changed; files of a ticket in work from its branch', async () => {
  const root5 = tmpdir('agt-view5-');
  const q = repo(root5, 'light');
  const t1 = todo(q, 'Dikerjakan');
  started(q, t1);
  q.k('agent', t1, 'worker', 'wl1', '--session', 'sl');
  q.k('agent', '-', 'analyst', 'al1'); // no transcript anywhere
  const tdir = path.join(CLAUDE, 'projects', 'p5', 'sl', 'subagents');
  fs.mkdirSync(tdir, { recursive: true });
  const tfile = path.join(tdir, 'agent-wl1.jsonl');
  const turn = (tokens) => `${JSON.stringify({ type: 'assistant', timestamp: new Date().toISOString(), message: { content: [{ type: 'tool_use', name: 'Bash', input: { description: 'Build' } }], usage: { input_tokens: tokens, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 } } })}\n`;
  fs.writeFileSync(tfile, turn(20000));
  const s5 = await startServer({ root: root5, port: 0, depth: 1, every: { agents: 100, labels: 100 } });
  try {
    // a page that does not show agents: nothing about agents is computed
    let n = rowsCount.n;
    await follow(s5.port, '/api/b/light/events', 1500);
    assert.equal(rowsCount.n, n);
    // a page on the Agents tab: they are compared while it is open
    await follow(s5.port, '/api/b/light/events?agents=1', 1500);
    assert.ok(rowsCount.n > n, 'agents compared while asked for');
    // once it is gone (another page stays, not on Agents), it stops
    const other = follow(s5.port, '/api/b/light/events', 2500);
    await wait(300);
    n = rowsCount.n;
    await wait(1500);
    assert.equal(rowsCount.n, n);
    await other;
    // measured once per change of the transcript (stat first)
    await getJson(s5.port, '/api/b/light/agents');
    let m = measureCount.n;
    const w1 = (await getJson(s5.port, '/api/b/light/agents')).body.rows.find((a) => a.agent === 'wl1');
    assert.equal(measureCount.n, m);
    assert.equal(w1.context.tokens, 20000);
    fs.appendFileSync(tfile, turn(30000));
    const w2 = (await getJson(s5.port, '/api/b/light/agents')).body.rows.find((a) => a.agent === 'wl1');
    assert.equal(measureCount.n, m + 1);
    assert.equal(w2.context.tokens, 30000);
    // an agent without a transcript does not make the server walk ~/.claude/projects again and again
    const walked = walks.count;
    for (let i = 0; i < 3; i++) await getJson(s5.port, '/api/b/light/agent/al1');
    assert.ok(walks.count - walked <= 1, `walked ${walks.count - walked} times`);
    // files changed of a ticket in work: its branch against main, again after a new commit
    const wt = path.join(q.dir, '.agent-tickets', 'worktrees', t1);
    const commitWt = (f) => {
      fs.mkdirSync(path.dirname(path.join(wt, f)), { recursive: true });
      fs.writeFileSync(path.join(wt, f), 'x\n');
      sh(wt, 'git', ['add', '-A']);
      sh(wt, 'git', ['commit', '-qm', f]);
    };
    commitWt('src/a.js');
    let d = (await getJson(s5.port, '/api/b/light/agent/wl1')).body;
    assert.deepEqual(d.files, [{ path: 'src/a.js', tickets: [t1], landed: [] }]);
    commitWt('src/b.js');
    d = (await getJson(s5.port, '/api/b/light/agent/wl1')).body;
    assert.deepEqual(d.files.map((f) => f.path), ['src/a.js', 'src/b.js']);
  } finally {
    await s5.close();
  }
});

test('VIEW: an agent\'s model from its transcript (latest named, short); Review entries with their time, older date-only entries timed from the log', async () => {
  const root6 = tmpdir('agt-view6-');
  const q = repo(root6, 'model');
  const t1 = todo(q, 'Model');
  started(q, t1);
  q.k('agent', t1, 'worker', 'wm1', '--session', 'sm');
  const tdir = path.join(CLAUDE, 'projects', 'p6', 'sm', 'subagents');
  fs.mkdirSync(tdir, { recursive: true });
  const rec = (model, extra = {}) => JSON.stringify({ type: 'assistant', timestamp: new Date().toISOString(), message: { model, content: [{ type: 'tool_use', name: 'Bash', input: { description: 'Build' } }], usage: { input_tokens: 10, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 } }, ...extra });
  fs.writeFileSync(path.join(tdir, 'agent-wm1.jsonl'), [rec('claude-sonnet-4-5-20250929'), rec('claude-opus-5-5'), rec('<synthetic>'), ''].join('\n'));
  // the Review entry agt wrote has its time; an older one, date only, is put next to it
  const file = q.k('show', t1, '--path').out.trim();
  const text = fs.readFileSync(file, 'utf8');
  const written = text.match(/^- (\d{4}-\d{2}-\d{2}) (\d{2}:\d{2}) DoD agreed$/m);
  assert.ok(written, text);
  const logT = fs.readFileSync(path.join(q.dir, '.agent-tickets', 'log', `${t1}.jsonl`), 'utf8').trim().split('\n').map(JSON.parse).find((e) => e.event === 'dod-verdict').t;
  fs.writeFileSync(file, text.replace(written[0], `- ${written[1]} DoD agreed`));
  const s6 = await startServer({ root: root6, port: 0, depth: 1 });
  try {
    const row = (await getJson(s6.port, '/api/b/model/agents')).body.rows.find((a) => a.agent === 'wm1');
    assert.equal(row.model, 'Opus 5.5');
    assert.equal(row.modelId, 'claude-opus-5-5');
    const d = (await getJson(s6.port, '/api/b/model/agent/wm1')).body;
    assert.equal(d.model, 'Opus 5.5');
    // no transcript: no model
    assert.equal((await getJson(s6.port, '/api/b/model/agents')).body.rows.find((a) => a.agent === 'w1').model, null);
    const t = (await getJson(s6.port, `/api/b/model/ticket/${t1}`)).body;
    assert.match(t.sections.Review, new RegExp(`^- ${written[1]} ${logT.slice(11, 16)} DoD agreed$`, 'm'));
  } finally {
    await s6.close();
  }
  const { modelName } = await import('../viewer/transcript.mjs');
  assert.deepEqual(['claude-haiku-4-5-20251001', 'claude-3-5-sonnet-20241022', 'claude-fable-1', 'gpt-x'].map(modelName), ['Haiku 4.5', 'Sonnet 3.5', 'Fable 1', 'gpt-x']);
});

test('VIEW: the replay\'s history: every log line in order, the columns a ticket went through, read-only', async () => {
  const root5 = tmpdir('agt-view5-');
  const q = repo(root5, 'replay');
  const id = todo(q, 'Diputar ulang');
  started(q, id);
  const wt = path.join(q.dir, '.agent-tickets', 'worktrees', id);
  const commitWt = (text) => {
    fs.writeFileSync(path.join(wt, 'app.txt'), text);
    sh(wt, 'git', ['add', '-A']);
    sh(wt, 'git', ['commit', '-qm', 'edit']);
  };
  q.k('agent', id, 'worker', 'w1');
  commitWt('one\ntwo\n');
  q.k('write', id, 'Handoff', 'Baris dua ditambah.', W);
  let o = q.k('submit', id, '--tests', 'true', W);
  assert.equal(o.code, 0, o.out);
  q.k('agent', id, 'reviewer', 'r1');
  assert.match(q.k('verdict', id, 'reject', '--note', 'baris salah', '--grounds', 'done-when:1', R).out, /REJECTED/);
  q.k('agent', id, 'worker', 'w1');
  commitWt('one\ntwo\nthree\n');
  assert.equal(q.k('submit', id, W).code, 0);
  q.k('agent', id, 'reviewer', 'r1');
  assert.match(q.k('verdict', id, 'pass', '--note', '1: ok', '--note', '2: ok', R).out, /PASSED/);
  o = q.k('land', id);
  assert.match(o.out, /LANDED/, o.out);
  const idea = idOf(q.k('new', 'Ide saja').out);
  const s5 = await startServer({ root: root5, port: 0, depth: 1 });
  try {
    const before_ = files(path.join(q.dir, '.agent-tickets'));
    const { code, body } = await getJson(s5.port, '/api/b/replay/replay');
    assert.equal(code, 200);
    // every line of the ticket's log, in its order, oldest first overall
    const log = fs.readFileSync(path.join(q.dir, '.agent-tickets', 'log', `${id}.jsonl`), 'utf8').trim().split('\n').map(JSON.parse);
    assert.deepEqual(body.events.filter((e) => e.ticket === id).map((e) => e.event), log.map((e) => e.event));
    assert.ok(body.events.every((e, i) => i === 0 || body.events[i - 1].at <= e.at));
    assert.ok(body.events.every((e) => !('session' in e)));
    assert.ok(body.events.some((e) => e.ticket === null && e.event === 'milestone'), 'the board log\'s milestone line is in');
    assert.equal(body.end, Math.max(...body.events.map((e) => e.at)));
    // the columns the ticket went through, each at the line that moved it
    const t = body.tickets.find((x) => x.id === id);
    assert.deepEqual(t.steps.map((s) => `${s.status}:${s.event}`), ['todo:created', 'in_progress:start', 'review:submit', 'in_progress:verdict', 'review:submit', 'done:land']);
    assert.ok(t.steps.every((s, i) => i === 0 || t.steps[i - 1].at <= s.at));
    assert.equal(t.status, 'done');
    assert.deepEqual(body.tickets.find((x) => x.id === idea).steps.map((s) => s.status), ['backlog']);
    // asked again with nothing changed: the same history; nothing under the board changed
    const again = await getJson(s5.port, '/api/b/replay/replay');
    assert.deepEqual(again.body.tickets, body.tickets);
    assert.equal(files(path.join(q.dir, '.agent-tickets')), before_);
    assert.equal((await ask(s5.port, '/api/b/replay/replay', 'POST')).code, 405);
  } finally {
    await s5.close();
  }
});

test('VIEW Flow tab: the diagram read from docs/alur-tiket.html with its markers; a ticket walked through DoD, work, a rejection, review, pass and land gives its boxes in order; read-only; the demo answers alike', async () => {
  const rootF = tmpdir('agt-viewflow-');
  const q = repo(rootF, 'flow');
  const id = todo(q, 'Jalurnya digambar');
  started(q, id);
  const wt = path.join(q.dir, '.agent-tickets', 'worktrees', id);
  const commitWt = (text) => {
    fs.writeFileSync(path.join(wt, 'app.txt'), text);
    sh(wt, 'git', ['add', '-A']);
    sh(wt, 'git', ['commit', '-qm', 'edit']);
  };
  q.k('agent', id, 'worker', 'w1');
  commitWt('one\ntwo\n');
  q.k('write', id, 'Handoff', 'Baris dua ditambah.', W);
  assert.equal(q.k('submit', id, '--tests', 'true', W).code, 0);
  q.k('agent', id, 'reviewer', 'r1');
  assert.match(q.k('verdict', id, 'reject', '--note', 'baris salah', '--grounds', 'done-when:1', R).out, /REJECTED/);
  q.k('agent', id, 'worker', 'w1');
  commitWt('one\ntwo\nthree\n');
  assert.equal(q.k('submit', id, W).code, 0);
  q.k('agent', id, 'reviewer', 'r1');
  assert.match(q.k('verdict', id, 'pass', '--note', '1: ok', '--note', '2: ok', R).out, /PASSED/);
  assert.match(q.k('land', id).out, /LANDED/);
  const idea = idOf(q.k('new', 'Ide saja').out);
  const sF = await startServer({ root: rootF, port: 0, depth: 1 });
  let sD;
  try {
    const before_ = files(path.join(q.dir, '.agent-tickets'));
    // the diagram: one source, its boxes and arrows marked for the page
    const doc = await getJson(sF.port, '/api/flow');
    assert.equal(doc.code, 200);
    const html = fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'docs', 'alur-tiket.html'), 'utf8');
    assert.ok(html.includes(doc.body.svg), 'the svg is the document\'s own');
    for (const n of ['start', 'start-todo', 'backlog', 'blocked', 'dod-stage', 'owner-question-dod', 'prerequisite', 'dod-proposed', 'owner-dod', 'ready', 'split', 'working', 'owner-gap', 'stopped-work', 'reviewing', 'owner-rejections', 'stopped-review', 'owner-raised-dod', 'passed', 'done', 'gate', 'cancel']) {
      assert.match(doc.body.svg, new RegExp(`data-node="${n}"`), n);
    }
    assert.ok(doc.body.edges.includes('reviewing->working') && doc.body.edges.includes('passed->done'));
    assert.ok(doc.body.legend.length === 3 && doc.body.notes.length >= 3 && doc.body.title);
    assert.match(doc.body.css, /^\.flowdoc /m);
    // the ticket's path
    const { code, body } = await getJson(sF.port, `/api/b/flow/flow/${id}`);
    assert.equal(code, 200);
    const moved = body.steps.filter((s, i) => i === 0 || s.node !== body.steps[i - 1].node);
    // §124: born in todo, from the second start
    assert.equal(body.steps[0].edge, 'start-todo->dod-stage');
    assert.deepEqual(moved.map((s) => s.node), ['dod-stage', 'dod-proposed', 'ready', 'working', 'reviewing', 'working', 'reviewing', 'passed', 'landing', 'done']);
    assert.equal(body.current, 'done');
    // §123: it was its milestone's last ticket, so it went through the full tests' box
    assert.ok(body.steps.some((s) => s.edge === 'passed->landing') && body.steps.some((s) => s.edge === 'landing->done' && /full tests green/.test(s.words)));
    assert.ok(body.steps.some((s) => s.edge === 'reviewing->working' && /Rejected/.test(s.words)));
    assert.ok(body.steps.every((s) => !s.edge || doc.body.edges.includes(s.edge)), 'every arrow named is drawn');
    assert.ok(body.steps.every((s, i) => i === 0 || body.steps[i - 1].t <= s.t));
    assert.deepEqual((await getJson(sF.port, `/api/b/flow/flow/${idea}`)).body.steps.map((s) => s.node), ['backlog']);
    assert.equal((await getJson(sF.port, '/api/b/flow/flow/000000000000')).code, 404);
    // asked again: the same; nothing under the board changed; only GET and HEAD
    assert.deepEqual((await getJson(sF.port, `/api/b/flow/flow/${id}`)).body.steps, body.steps);
    assert.equal(files(path.join(q.dir, '.agent-tickets')), before_);
    assert.equal((await ask(sF.port, `/api/b/flow/flow/${id}`, 'POST')).code, 405);
    assert.equal((await ask(sF.port, '/api/flow', 'HEAD')).code, 200);
    // the demo: the same keys, and every ticket ends where its card says
    sD = await startServer({ port: 0, demo: true });
    assert.equal((await getJson(sD.port, '/api/flow')).body.svg, doc.body.svg);
    const st = (await getJson(sD.port, '/api/b/demo-shop/board')).body;
    for (const t of st.tickets) {
      const f = (await getJson(sD.port, `/api/b/demo-shop/flow/${t.id}`)).body;
      assert.deepEqual(Object.keys(f).sort(), Object.keys(body).sort(), t.id);
      assert.ok(!f.steps.some((s) => s.event === 'now'), `${t.id} (${t.phase}) ends where its log leads`);
    }
    // LIFE-T27: a cancelled ticket ends in the Cancel box, by its status's arrow
    for (const t of st.tickets.filter((x) => x.status === 'cancel')) {
      const last = (await getJson(sD.port, `/api/b/demo-shop/flow/${t.id}`)).body.steps.at(-1);
      assert.equal(last.node, 'cancel');
      assert.match(last.edge, /^(todo|in_progress|review)->cancel$/);
      assert.ok(doc.body.edges.includes(last.edge));
    }
    const rej = st.tickets.find((t) => t.phase === 'owner:rejections');
    assert.equal((await getJson(sD.port, `/api/b/demo-shop/flow/${rej.id}`)).body.current, 'owner-rejections');
    // §123: the demo's landing ticket waits on the full tests' box, and says so on its card
    const lt = (await getJson(sD.port, '/api/b/demo-quiet/board')).body.tickets.find((t) => t.phase === 'landing:fulltests');
    assert.equal(lt.phaseText, 'landing · full tests running');
    assert.equal((await getJson(sD.port, `/api/b/demo-quiet/flow/${lt.id}`)).body.current, 'landing');
  } finally {
    await sF.close();
    await sD?.close();
  }
});

test('VIEW Tests tab (F28): runs going now from the markers of runs/ (a dead pid ignored), the latest finished from the ticket logs and the board log; a tests event when the markers change', async () => {
  const root7 = tmpdir('agt-view7-');
  const q = repo(root7, 'runs');
  const id = todo(q, 'Diuji');
  started(q, id);
  const wt = path.join(q.dir, '.agent-tickets', 'worktrees', id);
  fs.writeFileSync(path.join(wt, 'app.txt'), 'one\ntwo\n');
  sh(wt, 'git', ['add', '-A']);
  sh(wt, 'git', ['commit', '-qm', 'edit']);
  q.k('write', id, 'Handoff', 'Baris dua.', W);
  assert.equal(q.k('test', id, '--', 'sh', '-c', 'echo "not ok 1 - baris dua ada"; exit 1', W).code, 1);
  assert.equal(q.k('submit', id, '--tests', 'true', W).code, 0);
  assert.match(q.k('fulltest').out, /FULLTESTS PASS/);
  const runs = path.join(q.dir, '.agent-tickets', 'runs');
  assert.deepEqual(fs.readdirSync(runs).filter((n) => n.endsWith('.running')), [], 'no marker left after the runs');
  const dead = spawnSync('true').pid;
  fs.writeFileSync(path.join(runs, `${id}-test-fast.running`), JSON.stringify({ ticket: id, kind: 'test', part: 'fast', command: 'npm test', pid: process.pid, by: 'worker:w1', started: Date.now() - 5000 }));
  fs.writeFileSync(path.join(runs, 'fulltest.running'), JSON.stringify({ milestone: null, kind: 'fulltest', command: 'x', pid: dead, started: Date.now() }));
  const s7 = await startServer({ root: root7, port: 0, depth: 1 });
  try {
    const before_ = files(path.join(q.dir, '.agent-tickets'));
    const { code, body } = await getJson(s7.port, '/api/b/runs/tests');
    assert.equal(code, 200);
    assert.deepEqual(body.running.map((x) => [x.ticket, x.kind, x.part, x.command, x.by]), [[id, 'test', 'fast', 'npm test', 'worker:w1']]);
    const f = body.finished;
    const full = f.find((x) => x.kind === 'fulltest');
    assert.equal(full.result, 'pass');
    assert.equal(full.ticket, null);
    assert.match(full.log, /runs\/fulltest\.log$/);
    const failed = f.find((x) => x.kind === 'test');
    assert.equal(failed.ticket, id);
    assert.equal(failed.result, 'fail');
    assert.deepEqual(failed.failed, ['baris dua ada']);
    assert.equal(failed.commands[0].part, 'own');
    assert.equal(failed.by, 'worker:w1');
    const sub = f.find((x) => x.kind === 'submit');
    assert.equal(sub.result, 'pass');
    assert.ok(sub.counts);
    assert.ok(f.every((x, i) => i === 0 || f[i - 1].at >= x.at), 'newest first');
    // the board carries the runs going now, for the cards
    const b = (await getJson(s7.port, '/api/b/runs/board')).body;
    assert.deepEqual(b.running.map((x) => x.ticket), [id]);
    // a page on the stream is told when a run ends
    const told = follow(s7.port, '/api/b/runs/events', 2600);
    await wait(500);
    fs.rmSync(path.join(runs, `${id}-test-fast.running`));
    assert.match(await told, /event: tests\ndata: \[\]/);
    fs.rmSync(path.join(runs, 'fulltest.running'));
    // read-only: nothing else under the board changed (the markers were the test's own)
    assert.equal(files(path.join(q.dir, '.agent-tickets')).split('\n').filter((l) => !l.includes('.running')).join('\n'), before_.split('\n').filter((l) => !l.includes('.running')).join('\n'));
  } finally {
    await s7.close();
  }
});

test('VIEW test drawer: a run going is read on from the page\'s offset with its counts; a finished run gives its final log; an overwritten log is said; only runs/ logs of the board, by name; read-only; the demo answers alike', async () => {
  const root8 = tmpdir('agt-view8-');
  const q = repo(root8, 'drawer');
  const id = todo(q, 'Laci tes');
  started(q, id);
  assert.equal(q.k('test', id, '--', 'sh', '-c', 'echo "ok 1 - satu"; echo "not ok 2 - dua"; echo "  ---"; echo "  error: \'boom\'"; echo "  ..."; exit 1', W).code, 1);
  const runs = path.join(q.dir, '.agent-tickets', 'runs');
  const S0 = Date.now() - 3000;
  const live = `${id}-test-fast`;
  fs.writeFileSync(path.join(runs, `${live}.running`), JSON.stringify({ ticket: id, kind: 'test', part: 'fast', command: 'node --test', pid: process.pid, by: 'worker:w1', started: S0, log: path.join(runs, `${live}.log`) }));
  fs.writeFileSync(path.join(runs, `${live}.log`), 'TAP version 13\nok 1 - pertama\nok 2 - ked');
  const s8 = await startServer({ root: root8, port: 0, depth: 1 });
  try {
    const before_ = files(path.join(q.dir, '.agent-tickets'));
    const tests = (await getJson(s8.port, '/api/b/drawer/tests')).body;
    const row = tests.finished.find((x) => x.ticket === id);
    assert.equal(row.run, `${id}-test-own`);
    assert.equal(row.commands[0].run, `${id}-test-own`);
    assert.equal(tests.running[0].name, live);
    // a run going: whole lines only, then only what was added after the offset
    const a = (await getJson(s8.port, `/api/b/drawer/run?name=${live}&started=${S0}`)).body;
    assert.equal(a.state, 'running');
    assert.deepEqual([a.ticket, a.kind, a.part, a.command, a.by, a.started], [id, 'test', 'fast', 'node --test', 'worker:w1', S0]);
    assert.equal(a.text, 'TAP version 13\nok 1 - pertama\n');
    assert.equal(a.offset, Buffer.byteLength(a.text));
    assert.deepEqual([a.counts.passed, a.counts.failed], [1, 0]);
    assert.equal(files(path.join(q.dir, '.agent-tickets')), before_, 'read-only');
    fs.appendFileSync(path.join(runs, `${live}.log`), 'ua\nnot ok 3 - ketiga\n  ---\n  error: \'expected 1\'\n  ...\nok 4 - empat # SKIP\n');
    const b = (await getJson(s8.port, `/api/b/drawer/run?name=${live}&started=${S0}&from=${a.offset}`)).body;
    assert.equal(b.text, 'ok 2 - kedua\nnot ok 3 - ketiga\n  ---\n  error: \'expected 1\'\n  ...\nok 4 - empat # SKIP\n');
    assert.equal(b.reset, false);
    assert.deepEqual([b.counts.passed, b.counts.failed, b.counts.skipped], [2, 1, 1]);
    assert.deepEqual(b.counts.failing, [{ name: 'ketiga', error: 'expected 1' }]);
    const c = (await getJson(s8.port, `/api/b/drawer/run?name=${live}&started=${S0}&from=${b.offset}`)).body;
    assert.equal(c.text, '');
    assert.equal(c.counts.passed, 2);
    // an offset past the end (the log written anew) gives the log from its start again
    assert.equal((await getJson(s8.port, `/api/b/drawer/run?name=${live}&started=${S0}&from=999999`)).body.reset, true);
    // the marker gone and no row written yet: ended, the log readable to its end
    fs.rmSync(path.join(runs, `${live}.running`));
    const e = (await getJson(s8.port, `/api/b/drawer/run?name=${live}&started=${S0}`)).body;
    assert.equal(e.state, 'ended');
    assert.match(e.text, /ok 4 - empat/);
    // a finished run: its final log and counts, its result
    const f = (await getJson(s8.port, `/api/b/drawer/run?name=${row.run}&at=${row.at}`)).body;
    assert.deepEqual([f.state, f.result, f.part, f.exit, f.overwritten], ['finished', 'fail', 'own', 1, false]);
    assert.match(f.text, /not ok 2 - dua/);
    assert.deepEqual([f.counts.passed, f.counts.failed], [1, 1]);
    assert.deepEqual(f.counts.failing, [{ name: 'dua', error: 'boom' }]);
    // only a run of this board, by the name of its log in runs/
    for (const bad of ['..%2Fsettings.json', '%2Fetc%2Fpasswd', '.running', '', 'a%2F..%2F..%2Fx']) assert.equal((await ask(s8.port, `/api/b/drawer/run?name=${bad}`)).code, 400, bad);
    assert.equal((await ask(s8.port, '/api/b/drawer/run?name=settings')).code, 404);
    assert.equal((await ask(s8.port, `/api/b/drawer/run?name=${row.run}&at=1`)).code, 404);
    assert.equal(files(path.join(q.dir, '.agent-tickets')).split('\n').filter((l) => !l.includes(live)).join('\n'), before_.split('\n').filter((l) => !l.includes(live)).join('\n'), 'read-only');
    // a later run wrote the same log: said, not shown
    const t = (Date.now() + 60000) / 1000;
    fs.utimesSync(path.join(runs, `${row.run}.log`), t, t);
    const o = (await getJson(s8.port, `/api/b/drawer/run?name=${row.run}&at=${row.at}`)).body;
    assert.equal(o.overwritten, true);
    assert.equal(o.text, '');
    // the demo: a run going grows by itself, a finished run has a short log; the keys of a real answer
    const d = await startServer({ demo: true, port: 0 });
    try {
      const dt = (await getJson(d.port, '/api/b/demo-shop/tests')).body;
      for (const k of keys(row)) assert.ok(k in dt.finished[0], `finished row key ${k}`);
      const r0 = dt.running[0];
      const x = (await getJson(d.port, `/api/b/demo-shop/run?name=${r0.name}&started=${r0.started}`)).body;
      assert.deepEqual(keys(x), keys(a));
      assert.equal(x.state, 'running');
      assert.ok(x.text.length > 0 && x.counts.passed > 0);
      const y = (await getJson(d.port, `/api/b/demo-shop/run?name=${r0.name}&started=${r0.started}&from=${x.offset}`)).body;
      assert.ok(y.offset >= x.offset || y.reset);
      const fr = dt.finished.find((z) => z.result === 'fail' && z.ticket);
      const z = (await getJson(d.port, `/api/b/demo-shop/run?name=${fr.run}&at=${fr.at}`)).body;
      assert.deepEqual(keys(z), keys(f));
      assert.equal(z.state, 'finished');
      assert.ok(z.overwritten || z.counts.failed > 0);
      assert.equal((await ask(d.port, '/api/b/demo-shop/run?name=..%2Fx')).code, 400);
    } finally {
      await d.close();
    }
  } finally {
    await s8.close();
  }
});

test('VIEW LAN (F93): --lan parsed; the host check answers under 127.0.0.1 and localhost, refuses other names, and with --lan takes this machine\'s own addresses', async () => {
  const { viewArgs, hostAllowed, lanAddresses } = await import('../viewer/server.mjs');
  assert.equal(viewArgs([]).lan, false);
  assert.deepEqual(viewArgs(['--lan', '--port', '0', '--root', '/x']), { root: '/x', port: 0, depth: 1, lan: true, demo: false });
  assert.throws(() => viewArgs(['--lan=yes', 'extra']), /no argument/);
  assert.ok(hostAllowed('127.0.0.1:4380', false));
  assert.ok(hostAllowed('localhost:1', true));
  assert.ok(!hostAllowed('evil.example:4380', false));
  assert.ok(!hostAllowed('evil.example:4380', true));
  assert.ok(!hostAllowed('', false));
  for (const a of lanAddresses()) {
    assert.ok(hostAllowed(`${a}:4380`, true), a);
    assert.ok(!hostAllowed(`${a}:4380`, false), a);
  }
  assert.ok(hostAllowed(`${os.hostname()}:4380`, true));
  // a page under another name is refused by a running viewer
  const r403 = await new Promise((resolve, reject) => {
    const req = http.get({ host: '127.0.0.1', port: srv.port, path: '/api/boards', headers: { host: 'rebind.example' } }, (res) => { res.resume(); resolve(res.statusCode); });
    req.on('error', reject);
  });
  assert.equal(r403, 403);
  assert.equal((await getJson(srv.port, '/api/viewer')).body.viewer, 'agent-tickets');
});

// ----- demo mode (agt view --demo) -----
const keys = (o) => Object.keys(o).sort();
const demoQ = (o) => `demo=${Buffer.from(JSON.stringify(o)).toString('base64url')}`;

test('VIEW DEMO: --demo parsed; boards held in memory with every status and every situation; the answers have the keys of a real board\'s', async () => {
  const { viewArgs } = await import('../viewer/server.mjs');
  assert.equal(viewArgs(['--demo', '--port', '0']).demo, true);
  assert.throws(() => viewArgs(['--demo', '--root', '/x']), /no --root or --depth/);
  const d = await startServer({ demo: true, port: 0 });
  try {
    const boards = (await getJson(d.port, '/api/boards')).body;
    assert.equal(boards.demo, true);
    const shop = boards.boards.find((b) => b.name === 'demo-shop');
    for (const st of ['backlog', 'todo', 'in_progress', 'review', 'done', 'cancel']) assert.ok(shop.counts[st] > 0, st);
    const real = (await getJson(srv.port, '/api/boards')).body.boards.find((b) => b.name === 'shop');
    assert.deepEqual(keys(shop), keys(real));
    const board = (await getJson(d.port, '/api/b/demo-shop/board')).body;
    const realBoard = (await getJson(srv.port, '/api/b/shop/board')).body;
    for (const k of keys(realBoard)) assert.ok(k in board, `board key ${k}`);
    for (const t of board.tickets) assert.deepEqual(keys(t), keys(realBoard.tickets[0]), t.id);
    const phases = new Set(board.tickets.map((t) => t.phase));
    for (const ph of ['dod-stage', 'dod-proposed', 'ready', 'blocked', 'owner:question', 'owner:dod', 'stopped:prerequisite', 'stopped:split', 'working', 'rejected:1', 'land-back', 'amended', 'amended:dod-proposed', 'owner:stopped', 'reviewing', 'owner:rejections', 'passed', 'passed:accepted', 'raised', 'land-back-review', 'owner:raised-dod']) assert.ok(phases.has(ph), ph);
    // a ticket back in work after a rejection reads as reworked, its last rejection in the tooltip
    const rw = board.tickets.find((t) => t.phase === 'rejected:1');
    assert.equal(rw.phaseText, 'reworking · rejected 1×');
    assert.equal(rw.phaseTip, 'Rejected in round 1 on Done when 2: Done when 2: tes untuk masukan kosong tidak ada');
    assert.ok(board.tickets.some((t) => t.working?.role === 'worker') && board.tickets.some((t) => t.working?.role === 'reviewer'));
    assert.equal(shop.atWork, board.tickets.filter((t) => t.working).length);
    assert.ok(board.running.length > 0 && Object.keys(board.steps).length === shop.atWork);
    assert.equal(board.milestones.filter((m) => m.current).length, 1);
    // a ticket's drawer
    const tid = board.tickets.find((t) => t.status === 'in_progress').id;
    const t = (await getJson(d.port, `/api/b/demo-shop/ticket/${tid}`)).body;
    const rt = (await getJson(srv.port, `/api/b/shop/ticket/${ids.b}`)).body;
    for (const k of keys(rt)) assert.ok(k in t, `ticket key ${k}`);
    assert.ok(t.log.some((e) => e.event === 'start'));
    // the tabs
    const labels = (await getJson(d.port, '/api/b/demo-shop/labels')).body.rows;
    for (const st of ['planned', 'due', 'overdue', 'accepted', 'later', 'queue', 'answered', 'decided']) assert.ok(labels.some((l) => l.status === st), st);
    for (const k of ['TechDebt', 'Gap', 'Decision', 'Assumption', 'Recommendation']) assert.ok(labels.some((l) => l.kind === k), k);
    const questions = (await getJson(d.port, '/api/b/demo-shop/questions')).body.rows;
    assert.equal(questions.filter((q) => q.status === 'open' && q.group === 'holds').length, shop.needYou);
    assert.equal(questions.filter((q) => q.status === 'open' && q.group === 'review').length, shop.toReview);
    assert.ok(shop.needYou > 0 && shop.toReview > 0, 'the demo shows both groups');
    // 23JXDZ: demo-quiet's first milestone is reached and its gate waits: one "to review" row
    const gate = (await getJson(d.port, '/api/b/demo-quiet/questions')).body.rows.find((x) => x.kind === 'gate' && x.status === 'open');
    assert.equal(gate.group, 'review');
    assert.equal(gate.name, 'Versi pertama (MS-261205090001)');
    assert.match(gate.item, /all tickets done; the gate waits for you\. Full tests: green · Debts due: 0 unpaid · Manual checks: 0 not reviewed\./);
    assert.ok(questions.some((x) => x.kind === 'gate' && x.status === 'answered'), 'a gate passed is answered');
    for (const on of ['dod', 'rejections', 'stopped', 'raised-dod']) {
      const c = questions.find((x) => x.status === 'open' && x.on === on);
      assert.ok(c && c.item.startsWith(`${c.title} (${c.ticket}): `) && /Choose: /.test(c.item) && c.cmd.includes('agt '), on);
    }
    assert.ok(questions.every((q) => !('n' in q) && q.copyId), 'named by id, no numbers (§121)');
    const agents = (await getJson(d.port, '/api/b/demo-shop/agents')).body.rows;
    for (const st of ['working', 'idle', 'retired']) assert.ok(agents.some((a) => a.status === st), st);
    for (const role of ['analyst', 'worker', 'reviewer']) assert.ok(agents.some((a) => a.role === role), role);
    assert.ok(agents.some((a) => a.context?.retire) && agents.every((a) => a.model));
    const agent = (await getJson(d.port, `/api/b/demo-shop/agent/${agents[0].agent}`)).body;
    for (const k of ['files', 'agt', 'latest', 'perTicket', 'transcript', 'calls']) assert.ok(k in agent, k);
    const tests = (await getJson(d.port, '/api/b/demo-shop/tests')).body;
    for (const res of ['pass', 'fail', 'timeout']) assert.ok(tests.finished.some((x) => x.result === res), res);
    // Tickets: every ticket, status by status in the Board's order, with the keys of a real board's rows
    const trows = (await getJson(d.port, '/api/b/demo-shop/tickets')).body.rows;
    const realRows = (await getJson(srv.port, '/api/b/shop/tickets')).body.rows;
    assert.equal(trows.length, board.tickets.length);
    for (const x of trows) assert.deepEqual(keys(x), keys(realRows[0]), x.id);
    const STS = ['backlog', 'todo', 'in_progress', 'review', 'done', 'cancel'];
    assert.deepEqual(trows.map((x) => STS.indexOf(x.status)), [...trows.map((x) => STS.indexOf(x.status))].sort((a, b) => a - b));
    const done = trows.filter((x) => x.status === 'done');
    assert.equal(done.length, shop.counts.done);
    assert.ok(done.every((x, i) => !i || done[i - 1].landed >= x.landed) && done.every((x) => x.took > 0));
    assert.ok(trows.some((x) => x.rejected) && trows.some((x) => x.landBacks) && trows.some((x) => x.dodReturned));
    const cur = board.milestones.find((m) => m.current).id;
    const todoRows = trows.filter((x) => x.status === 'todo');
    const firstOther = todoRows.findIndex((x) => x.milestone !== cur);
    assert.ok(firstOther < 0 || todoRows.slice(firstOther).every((x) => x.milestone !== cur), 'todo: the milestone in progress first');
    // Question: the columns as structured fields, with the keys a real board gives
    for (const x of questions) assert.ok(['name', 'where', 'item', 'copyId'].every((k) => k in x), JSON.stringify(x));
    // 9JBJQT: the copied identifier per kind, as on a real board
    for (const x of questions) {
      const want = x.gap || x.label || (x.kind === 'gate' ? x.milestone : x.kind === 'choice' ? x.ticket : `${x.ticket} Q${x.q}`);
      assert.ok(want && x.copyId === want, JSON.stringify(x));
    }
    assert.ok(['label', 'choice', 'gate', 'question'].every((k) => questions.some((x) => x.kind === k)));
    const gapQ = questions.find((x) => x.status === 'open' && x.gap === 'R4TQ8N');
    assert.ok(gapQ && gapQ.where === 'src/returns/policy.js:14' && !questions.some((x) => x.label === 'R4TQ8N'), 'the asked Gap is one item');
    assert.equal(gapQ.copyId, 'R4TQ8N');
    const rhist = (await getJson(srv.port, '/api/b/shop/replay')).body;
    const replay = (await getJson(d.port, '/api/b/demo-shop/replay')).body;
    assert.deepEqual(keys(replay), keys(rhist));
    assert.ok(replay.tickets.every((x) => x.steps.at(-1).status === x.status && x.steps.at(-1).event !== 'untracked'), 'every demo log ends where its ticket is');
    // the write methods are refused
    for (const m of ['POST', 'PUT', 'DELETE']) assert.equal((await ask(d.port, '/api/b/demo-shop/board', m)).code, 405, m);
    assert.equal((await ask(d.port, '/api/b/nope/board')).code, 404);
    assert.match((await ask(d.port, '/b/demo-shop')).body, /demo-root/);
  } finally {
    await d.close();
  }
});

test('VIEW DEMO: the settings sent with a request change a ticket\'s column and every derived count', async () => {
  const d = await startServer({ demo: true, port: 0 });
  try {
    const before_ = (await getJson(d.port, '/api/b/demo-shop/board')).body;
    const cards = (await getJson(d.port, '/api/boards')).body.boards.find((b) => b.name === 'demo-shop');
    const t = before_.tickets.find((x) => x.status === 'todo' && x.phase === 'dod-stage' && !x.working);
    const ov = { v: 1, boards: { 'demo-shop': { set: { [t.id]: { status: 'review', situation: 'owner:rejections', agent: 'none' } }, add: [{ id: '261215900001', title: 'Baru' }] } } };
    const after_ = (await getJson(d.port, `/api/b/demo-shop/board?${demoQ(ov)}`)).body;
    const moved = after_.tickets.find((x) => x.id === t.id);
    assert.equal(moved.status, 'review');
    assert.equal(moved.phase, 'owner:rejections');
    assert.equal(moved.lamp, 'owner');
    assert.ok(after_.tickets.some((x) => x.id === '261215900001' && x.status === 'todo'));
    const c2 = (await getJson(d.port, `/api/boards?${demoQ(ov)}`)).body.boards.find((b) => b.name === 'demo-shop');
    assert.equal(c2.counts.todo, cards.counts.todo);
    assert.equal(c2.counts.review, cards.counts.review + 1);
    assert.equal(c2.needYou, cards.needYou + 1);
    const q = (await getJson(d.port, `/api/b/demo-shop/questions?${demoQ(ov)}`)).body.rows;
    assert.ok(q.some((r) => r.status === 'open' && r.ticket === t.id && r.kind === 'choice'));
    const tl = (await getJson(d.port, `/api/b/demo-shop/ticket/${t.id}?${demoQ(ov)}`)).body;
    assert.equal(tl.log.filter((e) => e.event === 'verdict' && e.result === 'reject').length, 2);
    // an agent at work and tests running are counted where the page counts them
    const ov2 = { v: 1, boards: { 'demo-shop': { set: { [t.id]: { agent: 'worker', tests: true } } } } };
    const b2 = (await getJson(d.port, `/api/b/demo-shop/board?${demoQ(ov2)}`)).body;
    assert.equal(b2.tickets.find((x) => x.id === t.id).working.role, 'worker');
    assert.ok(b2.running.some((r) => r.ticket === t.id));
    assert.equal((await getJson(d.port, `/api/boards?${demoQ(ov2)}`)).body.boards.find((b) => b.name === 'demo-shop').atWork, cards.atWork + 1);
    // presets; a bad setting is left out
    const quiet = (await getJson(d.port, `/api/boards?${demoQ({ v: 1, boards: { 'demo-shop': { preset: 'quiet' } } })}`)).body.boards.find((b) => b.name === 'demo-shop');
    assert.equal(quiet.atWork, 0);
    assert.equal(quiet.counts.in_progress + quiet.counts.review, 0);
    const owner = (await getJson(d.port, `/api/boards?${demoQ({ v: 1, boards: { 'demo-shop': { preset: 'owner' } } })}`)).body.boards.find((b) => b.name === 'demo-shop');
    assert.ok(owner.needYou > cards.needYou);
    assert.equal((await getJson(d.port, '/api/boards?demo=not-json')).body.boards.find((b) => b.name === 'demo-shop').atWork, cards.atWork);
  } finally {
    await d.close();
  }
});

test('VIEW DEMO: every situation of every status gets a ticket log that agt\'s own state code reads as that situation', async () => {
  const { demoLogs, SITUATIONS } = await import('../viewer/demo.mjs');
  const { stateOf, phase } = await import('../core/state.mjs');
  const all = [];
  for (const [status, list] of Object.entries(SITUATIONS)) for (const situation of list) for (const agent of ['none', 'worker', 'reviewer']) all.push({ status, situation, agent, light: situation.includes('raised') });
  const add = all.map((_, i) => ({ id: `2612159${String(i).padStart(5, '0')}`, title: 'x' }));
  const set = Object.fromEntries(all.map((p, i) => [add[i].id, p]));
  let n = 0;
  for (const ov of [{}, { v: 1, boards: { 'demo-shop': { add, set } } }]) {
    for (const x of demoLogs('demo-shop', ov, Date.now())) {
      const s = x.spec;
      if (s.blocked_by.length) continue; // blocked is read from other tickets
      const qs = new Map();
      for (const e of x.log) if (e.event === 'question') qs.set(e.n, 'open');
      for (const e of x.log) if (e.event === 'answer') qs.set(e.n, 'answered');
      const t = { id: s.id, status: s.status, fm: { light: s.light, ready: s.situation === 'ready', passed: s.status === 'review' && s.situation.startsWith('passed'), blocked_by: [] }, sections: { Questions: [...qs].map(([k, v]) => `- Q${k} [${v}] q`).join('\n') } };
      const st = stateOf({}, t, x.log);
      assert.equal(phase(t, st), x.phase, `${s.id} ${s.status} ${s.situation}`);
      const holds = !['ready'].includes(s.situation) && !s.situation.startsWith('passed');
      if (holds && ['todo', 'in_progress', 'review'].includes(s.status) && s.agent === (st.actor === 'worker' || st.actor === 'reviewer' ? st.actor : 'x')) assert.equal(st.working, true, `${s.id} ${s.situation} at work`);
      if (s.agent === 'none') assert.equal(st.working, false, `${s.id} ${s.situation} not at work`);
      n++;
    }
  }
  assert.ok(n > 100);
});

test('VIEW DEMO: agt view --demo touches no file: its folder stays empty; the live stream moves the agents\' steps', async () => {
  const cwd = tmpdir('agt-demo-');
  const { spawn } = await import('node:child_process');
  const claude = tmpdir('agt-demo-claude-');
  const p = spawn(AGT, ['view', '--demo', '--port', '0'], { cwd, env: { ...process.env, AGT_CLAUDE_DIR: claude, AGT_VIEWER_PORT: 'off' } });
  try {
    const port = await new Promise((resolve, reject) => {
      let out = '';
      const timer = setTimeout(() => reject(new Error(`no VIEW line: ${out}`)), 8000);
      p.stdout.on('data', (c) => {
        out += c;
        const m = out.match(/VIEW http:\/\/127\.0\.0\.1:(\d+)\//);
        if (m && out.includes('DEMO')) { clearTimeout(timer); resolve(Number(m[1])); }
      });
    });
    for (const x of ['/', '/b/demo-shop', '/api/boards', '/api/b/demo-shop/board', '/api/b/demo-quiet/board', '/api/b/demo-shop/agents', '/api/b/demo-shop/replay', '/api/b/demo-shop/demo']) assert.equal((await ask(port, x)).code, 200, x);
    assert.equal((await ask(port, '/api/boards', 'POST')).code, 405);
    assert.deepEqual(fs.readdirSync(cwd), []);
    assert.deepEqual(fs.readdirSync(claude), []);
  } finally {
    p.kill();
  }
  const d = await startServer({ demo: true, port: 0, every: { demo: 150 } });
  try {
    const text = await new Promise((resolve, reject) => {
      let got = '';
      const timer = setTimeout(() => { req.destroy(); reject(new Error(`no live event: ${got}`)); }, 8000);
      const req = http.get({ host: '127.0.0.1', port: d.port, path: '/api/b/demo-shop/events' }, (res) => {
        res.setEncoding('utf8');
        res.on('data', (c) => {
          got += c;
          if (got.includes('event: live')) { clearTimeout(timer); req.destroy(); resolve(got); }
        });
      });
      req.on('error', () => {});
    });
    assert.match(text, /event: hello/);
    assert.match(text, /event: live\ndata: \{"\d{12}":\{"step":/);
  } finally {
    await d.close();
  }
});

test('VIEW Dashboard: counts and medians from the ticket logs (a rejection, a land-back), milestones, workers, fast runs; cached by the board; read-only; the demo answers the same keys', async () => {
  const root = tmpdir('agt-viewdash-');
  const q = repo(root, 'dash');
  const commitWt = (id, text) => {
    const wt = path.join(q.dir, '.agent-tickets', 'worktrees', id);
    fs.writeFileSync(path.join(wt, 'app.txt'), text);
    sh(wt, 'git', ['add', '-A']);
    sh(wt, 'git', ['commit', '-qm', 'edit']);
  };
  const a = todo(q, 'Ditolak sekali');
  const b = todo(q, 'Dikirim balik');
  started(q, a);
  started(q, b);
  // a: rejected once, then passed and landed
  q.k('agent', a, 'worker', 'w1');
  commitWt(a, 'one\nA\n');
  q.k('write', a, 'Handoff', 'Baris A.', W);
  assert.equal(q.k('submit', a, '--tests', 'true', W).code, 0);
  q.k('agent', a, 'reviewer', 'r1');
  assert.match(q.k('verdict', a, 'reject', '--note', 'baris salah', '--grounds', 'done-when:1', R).out, /REJECTED/);
  q.k('agent', a, 'worker', 'w1');
  commitWt(a, 'one\nAA\n');
  assert.equal(q.k('submit', a, W).code, 0);
  q.k('agent', a, 'reviewer', 'r1');
  assert.match(q.k('verdict', a, 'pass', '--note', '1: ok', '--note', '2: ok', R).out, /PASSED/);
  // b: passed on the same line; once a landed, its land is sent back
  q.k('agent', b, 'worker', 'w1');
  commitWt(b, 'one\nB\n');
  q.k('write', b, 'Handoff', 'Baris B.', W);
  assert.equal(q.k('submit', b, '--tests', 'true', W).code, 0);
  q.k('agent', b, 'reviewer', 'r1');
  assert.match(q.k('verdict', b, 'pass', '--note', '1: ok', '--note', '2: ok', R).out, /PASSED/);
  assert.match(q.k('land', a).out, /LANDED/);
  q.k('land', b);
  const logB = fs.readFileSync(path.join(q.dir, '.agent-tickets', 'log', `${b}.jsonl`), 'utf8').trim().split('\n').map(JSON.parse);
  assert.ok(logB.some((e) => e.event === 'land-back'), 'b was sent back by land');
  const s = await startServer({ root, port: 0, depth: 1 });
  try {
    const before_ = files(path.join(q.dir, '.agent-tickets'));
    const { code, body: d } = await getJson(s.port, '/api/b/dash/dashboard');
    assert.equal(code, 200);
    assert.equal(d.summary.landed, 1);
    assert.equal(d.summary.landed24h, 1);
    assert.deepEqual([d.rate.day.landed, d.rate.all.landed, d.rate.day.perHour], [1, 1, null], 'seconds of work give no rate');
    assert.equal(d.summary.reviewed, 1);
    assert.equal(d.summary.firstPass, 0, 'a was rejected once');
    assert.equal(d.summary.landBacks, 1);
    assert.equal(d.summary.landBackTickets, 1);
    assert.equal(d.summary.dodCount, 2);
    assert.equal(d.summary.open, 1);
    // nothing holds work; a's milestone is reached and its gate waits: one to review (23JXDZ)
    assert.deepEqual([d.summary.waiting, d.summary.toReview, d.waiting], [0, 1, []]);
    assert.deepEqual(d.rejections.map((x) => x.n), [0, 1, 0, 0]);
    assert.deepEqual(d.dodReturns.map((x) => x.n), [2, 0, 0]);
    const la = d.landed[0];
    assert.equal(la.id, a);
    assert.equal(la.rejected, 1);
    assert.equal(d.summary.cycleMedian, la.cycle);
    const logA = fs.readFileSync(path.join(q.dir, '.agent-tickets', 'log', `${a}.jsonl`), 'utf8').trim().split('\n').map(JSON.parse);
    const t = (ev) => new Date(logA.filter((e) => e.event === ev).at(-1).t.replace(' ', 'T')).getTime();
    assert.equal(la.cycle, t('land') - new Date(logA.find((e) => e.event === 'start').t.replace(' ', 'T')).getTime());
    // the stages of a add up to its time from its worker taking it up to landing:
    // the wait in todo before the worker is recorded is not counted
    const total = Object.values(la.stages).reduce((n, x) => n + x, 0);
    assert.equal(total, t('land') - new Date(logA.find((e) => e.event === 'agent' && e.role === 'worker').t.replace(' ', 'T')).getTime());
    assert.deepEqual(d.stages.keys, ['dod', 'ready', 'work', 'review', 'land']);
    assert.equal(d.stages.n, 1);
    const m = d.milestones[0];
    assert.equal(d.milestones.reduce((n, x) => n + x.done + x.open, 0), 2);
    assert.equal(d.milestones.reduce((n, x) => n + x.done, 0), 1);
    assert.equal(d.agents.workers, 1);
    assert.equal(d.agents.tickets, 2);
    assert.equal(d.agents.perWorker, 2);
    assert.equal(d.settings.fastThreshold, 60);
    assert.ok(d.fast.length >= 1 && d.fast.every((r) => typeof r.seconds === 'number' && r.at > 0));
    // asked again with nothing changed: the same; nothing under the board changed; only GET and HEAD
    assert.deepEqual({ ...(await getJson(s.port, '/api/b/dash/dashboard')).body, now: 0 }, { ...d, now: 0 });
    assert.equal(files(path.join(q.dir, '.agent-tickets')), before_);
    assert.equal((await ask(s.port, '/api/b/dash/dashboard', 'POST')).code, 405);
    // the demo answers the same keys
    const demo = await startServer({ demo: true, port: 0 });
    try {
      const dd = (await getJson(demo.port, '/api/b/demo-shop/dashboard')).body;
      const keys = (o) => Object.keys(o).sort();
      assert.deepEqual(keys(dd), keys(d));
      for (const k of ['summary', 'stages', 'agents', 'settings', 'rate']) assert.deepEqual(keys(dd[k]), keys(d[k]), k);
      assert.deepEqual(keys(dd.landed[0]), keys(la));
      assert.deepEqual(keys(dd.milestones[0]), keys(m));
      assert.ok(dd.summary.landed > 0 && dd.summary.landBacks > 0 && dd.fast.length > 0);
      // Waiting for you: what holds work, up to three by ticket title, and the labels to review
      assert.ok(dd.summary.waiting > 3 && dd.summary.toReview > 0 && dd.waiting.length === 3);
      assert.ok(dd.waiting.every((x) => x.title && x.ticket && x.id && !('n' in x)));
      const qrows = (await getJson(demo.port, '/api/b/demo-shop/questions')).body.rows.filter((x) => x.status === 'open' && x.group === 'holds');
      assert.deepEqual(dd.waiting.map((x) => x.id), qrows.slice(0, 3).map((x) => x.copyId), 'the tile names the items by their ids');
    } finally {
      await demo.close();
    }
  } finally {
    await s.close();
  }
});

test('CW3CBH dashboard: tickets per hour counts the hours agents were working, not the nights', () => {
  const at = (hm, day = 26) => `2026-12-${day} ${hm}:00`;
  const T = (hm, day) => new Date(at(hm, day).replace(' ', 'T')).getTime();
  const w = (hm, day) => ({ t: at(hm, day), event: 'test', by: 'worker:w1' });
  // two tickets side by side, 20:00 to 21:00; a night; 08:00 to 08:30
  const a = [{ t: at('12:00', 25), event: 'created', by: 'analyst:x' }, { t: at('20:00', 25), event: 'agent', role: 'worker' }, w('20:25', 25), { t: at('20:50', 25), event: 'land' }];
  const b = [w('20:10', 25), w('20:40', 25), w('21:00', 25), w('08:00'), w('08:20'), { t: at('08:30'), event: 'land' }];
  const lands = [T('20:50', 25), T('08:30')];
  const now = T('09:00');
  assert.deepEqual(rateOf([a, b], lands, -Infinity, now), { landed: 2, work: 90 * 60000, perHour: 1.3 });
  // a window starts inside the work: only the part in it counts
  assert.deepEqual(rateOf([a, b], lands, T('20:30', 25), now), { landed: 2, work: 60 * 60000, perHour: 2 });
  // too little work for a figure
  assert.deepEqual(rateOf([a, b], lands, T('08:10'), now), { landed: 1, work: 20 * 60000, perHour: null });
  assert.deepEqual(rateOf([], [], -Infinity, now), { landed: 0, work: 0, perHour: null });
});

test('BM8ZNA AGT-57 dashboard stages: the wait for a worker and a ticket\'s pause are not counted', () => {
  const at = (m) => `2026-12-15 08:${String(m).padStart(2, '0')}:00`;
  const min = 60000;
  const log = [
    { t: at(0), event: 'moved', from: 'backlog', to: 'todo' },
    { t: at(10), event: 'agent', role: 'worker', agent: 'w1' }, // 10 min waiting for a worker
    { t: at(11), event: 'paused', role: 'worker', agent: 'w1' }, // a first board pause, in the DoD stage
    { t: at(13), event: 'answer', n: 1 }, // the owner answers while paused: the pause goes on
    { t: at(16), event: 'agent', role: 'worker', agent: 'w1' },
    { t: at(17), event: 'propose', by: 'worker:w1' },
    { t: at(18), event: 'seal', via: 'reviewer' },
    { t: at(19), event: 'start' },
    { t: at(20), event: 'agent', role: 'worker', agent: 'w1' },
    { t: at(25), event: 'paused', role: 'worker', agent: 'w1' }, // its worker ended at the second pause
    { t: at(40), event: 'agent', role: 'worker', agent: 'w1' }, // sent again after the resume at 38
    { t: at(45), event: 'submit', by: 'worker:w1', passed: true },
    { t: at(47), event: 'land' },
  ];
  const board = [
    { t: at(11), event: 'pause', words: 'stop' }, { t: at(15), event: 'resume', words: 'go' },
    { t: at(24), event: 'pause', words: 'stop' }, { t: at(38), event: 'resume', words: 'go' },
  ];
  const wins = pauseWins(board);
  // DoD stage: 10-11 and 15-18; work: 19-25 and 38-45; ready 18-19; land 45-47
  assert.deepEqual(stagesOf(log, wins), { dod: 4 * min, ready: 1 * min, work: 13 * min, review: 0, land: 2 * min });
  assert.equal(dodTime(log, wins), 4 * min, 'from the worker taking it up to the seal, without the pause');
  // without the board's windows a pause counts nothing away
  assert.equal(stagesOf(log).dod, 8 * min);
});

test('§125: an agent at work is never cold, whatever its transcript mtime says (the same rule as core measure)', () => {
  const board = { settings: { context_window: 1000000, worker_context_max: 150000, reviewer_context_max: 150000, analyst_context_max: 150000, cache_safe_idle_minutes: 55, cold_retire_min_tokens: 60000 } };
  const now = Date.now();
  const wrote = now - 70 * 60000; // 70 minutes without a write
  const idle = contextOf(board, 'worker', 90000, wrote, now);
  assert.deepEqual([idle.idle, idle.cold, idle.over, idle.retire], [70, true, false, true]);
  const busy = contextOf(board, 'worker', 90000, wrote, now, true);
  assert.deepEqual([busy.idle, busy.cold, busy.over, busy.retire], [70, false, false, false]);
  // over its token maximum it still retires after the job
  const big = contextOf(board, 'worker', 155000, wrote, now, true);
  assert.deepEqual([big.cold, big.over, big.retire], [false, true, true]);
});

test('7QX4MB: a retired agent keeps its context reading and is neither cold nor to be retired', () => {
  const board = { settings: { context_window: 1000000, worker_context_max: 150000, reviewer_context_max: 150000, analyst_context_max: 150000, cache_safe_idle_minutes: 55, cold_retire_min_tokens: 60000 } };
  const now = Date.now();
  const c = contextOf(board, 'worker', 412000, now - 5 * 3600000, now, false, true);
  assert.deepEqual([c.tokens, c.pct, c.over, c.cold, c.retire, c.past], [412000, 41.2, true, false, false, true]);
  assert.equal(contextOf(board, 'worker', 412000, now - 5 * 3600000, now).retire, true);
});

test('7QX4MB: after a compaction the viewer has no current reading, so nothing says to retire', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'agt-compact-'));
  const file = path.join(dir, 'agent-c1.jsonl');
  const turn = (n) => JSON.stringify({ type: 'assistant', message: { model: 'claude-sonnet-5-5', usage: { input_tokens: n } } });
  const mark = JSON.stringify({ type: 'system', subtype: 'compact_boundary' });
  try {
    fs.writeFileSync(file, `${turn(300000)}\n${mark}\n`);
    assert.deepEqual(lastTurn(file), { tokens: null, model: 'claude-sonnet-5-5' });
    fs.appendFileSync(file, `${turn(40000)}\n`);
    assert.equal(lastTurn(file).tokens, 40000);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('the Agents table drops only a plain export or cd from a step, never a command', () => {
  const src = fs.readFileSync(new URL('../viewer/web/app.js', import.meta.url), 'utf8');
  const code = src.slice(src.indexOf('const PLAIN = '), src.indexOf('const modelEl = '));
  const brief = new Function(`${code}; return briefStep;`)();
  assert.equal(brief('export AGT_ROLE=worker; cd /a/b-4 && npm run typecheck'), 'npm run typecheck');
  assert.equal(brief('export X=1 rm -rf build; echo ok'), 'export X=1 rm -rf build; echo ok');
  assert.equal(brief('cd /a rm -rf build; echo ok'), 'cd /a rm -rf build; echo ok');
  assert.equal(brief('export X=$(rm -rf build); echo ok'), 'export X=$(rm -rf build); echo ok');
  assert.equal(brief('cd /a || rm -rf b && echo ok'), 'cd /a || rm -rf b && echo ok');
});

test('D4W8KN: time at work counts the gaps inside a job, not the idle time before a resume', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'agt-worked-'));
  const file = path.join(dir, 'agent-t1.jsonl');
  const at = (min, type, content) => `${JSON.stringify({ type, timestamp: new Date(Date.UTC(2026, 11, 17, 0, min)).toISOString(), message: { content } })}\n`;
  const result = [{ type: 'tool_result' }];
  try {
    fs.writeFileSync(file, at(0, 'user', 'Ticket 1') + at(2, 'assistant', []) + at(17, 'user', result) + at(20, 'assistant', []));
    assert.equal(workedMs(file), 20 * 60000);
    const resumed = at(200, 'user', 'again') + at(201, 'attachment', null) + at(205, 'assistant', []);
    fs.appendFileSync(file, resumed.slice(0, 40)); // a line still being written
    assert.equal(workedMs(file), 20 * 60000);
    fs.appendFileSync(file, resumed.slice(40));
    assert.equal(workedMs(file), 25 * 60000);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('VIEW Dependencies tab: only open tickets (Todo, In progress, Review) are boxes, arrows run from blocker to waiting ticket, blockers in Backlog or Cancel are named, a ring ends', async () => {
  await import('../viewer/web/deps.js');
  const { layout, chainOf, wrap } = globalThis.AgtDeps;
  const t = (id, blockedBy = [], status = 'todo') => ({ id, status, blockedBy });
  const g = layout([t('a'), t('b', ['a'], 'in_progress'), t('c', ['a', 'b', 'w', 'd'], 'review'), t('w', [], 'backlog'), t('d', [], 'done'), t('e', ['w']), t('f', [], 'review')]);
  assert.deepEqual(g.wires.map((w) => `${w.from}>${w.to}`).sort(), ['a>b', 'a>c', 'b>c']);
  const by = Object.fromEntries(g.boxes.map((b) => [b.id, b]));
  assert.deepEqual(Object.keys(by).sort(), ['a', 'b', 'c', 'e', 'f']);
  // every ticket waiting for no open ticket stands in the top row
  assert.deepEqual([by.e.y, by.f.y], [by.a.y, by.a.y]);
  assert.ok(by.a.y < by.b.y && by.b.y < by.c.y);
  assert.deepEqual(g.wires.filter((w) => w.implied).map((w) => `${w.from}>${w.to}`), ['a>c']);
  assert.deepEqual(by.c.outside, ['w']);
  assert.deepEqual([by.e.outside, by.f.outside], [['w'], []]);
  assert.deepEqual([...chainOf(g.boxes, 'b').before, ...chainOf(g.boxes, 'b').after], ['a', 'c']);
  assert.equal(layout([t('a', ['b']), t('b', ['a'])]).boxes.length, 2);
  // a ticket with no arrow stands beside the top box, not past the widest row
  const near = layout([t('a'), t('b', ['a']), t('c', ['a']), t('d', ['a']), t('z')]);
  const pos = Object.fromEntries(near.boxes.map((x) => [x.id, x]));
  assert.ok(pos.z.x > pos.a.x + pos.a.w && pos.z.x <= pos.d.x, 'z stands above the right side of the wide row');
  assert.equal(near.width, Math.max(...near.boxes.map((x) => x.x + x.w)) + pos.b.x);
  assert.ok(wrap('satu dua tiga empat lima enam tujuh delapan', 10, 2).every((l) => l.length <= 10));
  assert.equal((await ask(srv.port, '/assets/deps.js')).code, 200);
});

const sp = (o = {}) => new URLSearchParams(o);
const many = (n, f) => Array.from({ length: n }, (_, i) => f(i));

test('VIEW paging: a page of rows, its number clamped to the pages there are, per kept within its bounds', () => {
  const rows = many(120, (i) => i);
  assert.deepEqual({ ...pageOf(rows, sp()), rows: 0 }, { rows: 0, page: 1, pages: 3, per: PER, found: 120 });
  assert.deepEqual(pageOf(rows, sp({ page: '3' })).rows, rows.slice(100));
  assert.equal(pageOf(rows, sp({ page: '99' })).page, 3);
  for (const bad of ['0', '-1', 'x', '1.5', '']) assert.equal(pageOf(rows, sp({ page: bad, per: bad })).rows.length, PER, bad);
  assert.equal(pageOf(rows, sp({ per: '100000' })).per, 200);
  assert.deepEqual({ ...pageOf([], sp({ page: '4' })) }, { rows: [], page: 1, pages: 1, per: PER, found: 0 });
});

test('VIEW paging: the Board answers the first cards of a column and the counts of all; more, search and cards=0; Dependencies keeps every open ticket', () => {
  const t = (id, status, more = {}) => ({ id, status, title: `Tiket ${id}`, milestone: null, blockedBy: [], working: null, landed: null, rank: null, ...more });
  const tickets = [
    ...many(100, (i) => t(`d${String(i).padStart(3, '0')}`, 'done', { landed: i })),
    ...many(40, (i) => t(`o${String(i).padStart(3, '0')}`, 'todo', { rank: i, blockedBy: i ? [] : ['d001', 'b000'], working: i === 3 ? { role: 'worker' } : null })),
    t('b000', 'backlog'), t('b001', 'backlog'),
  ];
  const st = { name: 'x', milestones: [], tickets, steps: {} };
  const b = boardPage(st, sp());
  const of = (x, s) => x.tickets.filter((y) => y.status === s).map((y) => y.id);
  assert.deepEqual([b.total, b.atWork, b.counts.done, b.counts.todo, b.counts.review], [142, 1, 100, 40, 0]);
  assert.deepEqual([of(b, 'done').length, of(b, 'todo').length], [COLUMN, COLUMN]);
  assert.equal(of(b, 'done')[0], 'd099', 'newest landed first');
  const m = boardPage(st, sp({ more: 'done:60,nope:3,todo:x' }));
  assert.deepEqual([of(m, 'done').length, of(m, 'todo').length], [60, COLUMN]);
  const q = boardPage(st, sp({ q: 'D001' }));
  assert.deepEqual([q.tickets.map((y) => y.id), q.counts.done, q.counts.todo, q.total], [['d001'], 1, 0, 142], 'found though it is past the first cards');
  const none = boardPage(st, sp({ cards: '0' }));
  assert.deepEqual([none.tickets, none.counts.done, none.atWork], [[], 100, 1]);
  const d = depsPart(st).tickets.map((y) => y.id);
  assert.equal(d.length, 41);
  assert.ok(d.includes('b000') && !d.includes('d001') && !d.includes('b001'));
});

test('VIEW paging: Tickets, labels and questions: filters, search and sort are over every row, then cut; what waits for the owner is never cut', () => {
  const T = many(130, (i) => ({ id: `t${i}`, title: i === 129 ? 'Jarum' : 'Jerami', type: 'task', status: i < 120 ? 'done' : 'todo', phaseText: 'x', rejected: i % 2, landBacks: 0 }));
  const all = ticketsPage(T, sp({ page: '3' }));
  assert.deepEqual([all.rows.length, all.total, all.all, all.counts.done], [30, 130, 130, 120]);
  assert.deepEqual(ticketsPage(T, sp({ q: 'jarum' })).rows.map((x) => x.id), ['t129']);
  const f = ticketsPage(T, sp({ st: 'todo', rej: '1' }));
  assert.deepEqual([f.total, f.all, f.counts.done, f.counts.todo], [5, 65, 60, 5]);

  const L = many(90, (i) => ({ kind: i < 80 ? 'Gap' : 'Decision', id: `L${i}`, status: i === 79 ? 'queue' : 'decided', at: `a.js:${90 - i}`, text: 'x', refs: [], tickets: [] }));
  const g = labelsPage(L, sp({ kind: 'Gap' }));
  assert.deepEqual([g.rows.length, g.total, g.pages, g.rows[0].id, g.rows[1].id], [PER, 80, 2, 'L79', 'L78'], 'the queue first, then by place, line numbers as numbers');
  assert.equal(L[0].id, 'L0', 'the kept rows are not reordered');

  const Q = [
    ...many(60, (i) => ({ copyId: `h${i}`, status: 'open', group: 'holds', item: 'a' })), ...many(60, (i) => ({ copyId: `w${i}`, status: 'open', group: 'waiting', item: 'a' })),
    { copyId: 'tt', status: 'to-ticket', group: 'holds', item: 'a' },
    ...many(70, (i) => ({ copyId: `r${i}`, status: 'open', group: 'review', item: 'a' })), ...many(70, (i) => ({ copyId: `d${i}`, status: 'answered', item: 'a', answer: i === 69 ? 'jarum' : 'b' })),
  ];
  const p = questionsPage(Q, sp({ rpage: '2' }));
  const n = (c) => p.rows.filter((r) => r.copyId.startsWith(c)).length;
  assert.deepEqual([n('h'), n('w'), n('tt'), n('r'), n('d')], [60, 60, 1, 20, PER]);
  assert.deepEqual([p.review.page, p.done.page, p.counts], [2, 1, { holds: 60, waiting: 60, toTicket: 1, review: 70, done: 70 }]);
  assert.deepEqual(questionsPage(Q, sp({ q: 'jarum' })).rows.map((r) => r.copyId), ['d69']);
  // the search reads the words the page shows, a text with or without its backticks
  const W_ = [{ copyId: 'g', kind: 'gate', status: 'open', group: 'review', item: 'x' }, { copyId: 't', kind: 'question', status: 'to-ticket', item: 'variabel (kolom `bounds`, isi)' }, { copyId: 'l', kind: 'label', name: 'Assumption ABC123', status: 'open', group: 'review', item: 'y' }, { copyId: 'c', kind: 'choice', status: 'answered', item: 'z' }];
  for (const [q, id] of [['milestone gate', 'g'], ['ticket question', 't'], ['no ticket yet', 't'], ['assumption label', 'l'], ['your choice', 'c'], ['kolom bounds,', 't'], ['kolom `bounds`,', 't']]) assert.deepEqual(questionsPage(W_, sp({ q })).rows.map((r) => r.copyId), [id], q);
  assert.equal(labelsPage([{ ...L[0], text: 'kolom `bounds` ada' }], sp({ q: 'kolom bounds ada' })).found, 1);
  assert.deepEqual(countsPart(L, Q), { labels: { Gap: 80, Decision: 10 }, questions: p.counts });
});

test('VIEW paging: Agents: only the rows of the page are measured, unless a filter, a sort or the search needs more', () => {
  const A = many(200, (i) => ({ agent: `a${i}`, role: i % 2 ? 'worker' : 'reviewer', status: i < 10 ? 'idle' : 'retired', since: 1000 - i, served: [{ id: `t${i}`, title: 'x' }] }));
  let seen = [];
  let whole_ = 0;
  const measure = (a, worked) => { seen.push(a.agent); if (worked) whole_++; const i = Number(a.agent.slice(1)); return { ...a, model: i === 150 ? 'Opus' : 'Sonnet', context: i === 5 ? null : { pct: i, retire: i < 3 } }; };
  const ask_ = (o) => { seen = []; whole_ = 0; return agentsPage(A, sp(o), measure); };
  let r_ = ask_({});
  assert.deepEqual([r_.rows.length, new Set(seen).size, whole_, r_.counts.worker, r_.total], [PER, PER, PER, 100, 200]);
  r_ = ask_({ hideretired: '1' });
  assert.deepEqual([r_.rows.map((a) => a.agent).join(), new Set(seen).size], ['a3,a4,a5,a6,a7,a8,a9', 10], 'to retire is hidden with the retired; only idle agents are measured');
  assert.equal(ask_({ hideidle: '1' }).total, 193);
  r_ = ask_({ asort: 'context' });
  assert.deepEqual([r_.rows[0].agent, new Set(seen).size, whole_], ['a199', 200, PER], 'sorted over every agent, the dearest reading for the page only');
  assert.equal(ask_({ asort: 'context', adir: 'asc', page: '4' }).rows.at(-1).agent, 'a5', 'no value: last either way');
  assert.deepEqual(ask_({ q: 'opus' }).rows.map((a) => a.agent), ['a150']);
  assert.equal(ask_({ role: 'worker', asort: 'since', adir: 'asc' }).rows[0].agent, 'a199');
});

test('VIEW paging over HTTP: the board, the demo and the kept rows; labels and questions are computed once until the board changes', async () => {
  const b = (await getJson(srv.port, '/api/b/shop/tickets?per=1&page=2')).body;
  const { counts, total } = (await getJson(srv.port, '/api/b/shop/board')).body;
  assert.ok(total >= 3);
  assert.deepEqual([b.rows.length, b.page, b.pages, b.total], [1, 2, total, total]);
  assert.equal((await getJson(srv.port, `/api/b/shop/board?q=${ids.c}`)).body.tickets.length, 1);
  assert.equal((await getJson(srv.port, '/api/b/shop/deps')).body.tickets.length, counts.todo + counts.in_progress + counts.review);
  await getJson(srv.port, '/api/b/shop/counts');
  const n = keptCount.n;
  for (const p of ['counts', 'questions', 'labels?kind=Gap', 'counts']) assert.equal((await getJson(srv.port, `/api/b/shop/${p}`)).code, 200, p);
  assert.equal(keptCount.n, n);
  const d = await startServer({ demo: true, port: 0 });
  try {
    const keys = (o) => Object.keys(o).sort();
    for (const p of ['board', 'tickets', 'deps', 'counts', 'labels', 'questions', 'agents']) assert.deepEqual(keys((await getJson(d.port, `/api/b/demo-shop/${p}`)).body).filter((k) => k !== 'demo'), keys((await getJson(srv.port, `/api/b/shop/${p}`)).body), p);
    assert.equal((await getJson(d.port, '/api/b/demo-shop/agents?per=2&page=2')).body.rows.length, 2);
  } finally {
    await d.close();
  }
});

test('VIEW foremen: the live sessions that dispatched on the board, with their context against the limits; two at once; an ended or a chatting session is none; without the session list, by the transcript', async () => {
  const root = tmpdir('agt-viewfm-');
  const q = repo(root, 'fm');
  const t1 = todo(q, 'Satu');
  const as = (s) => ({ env: { CLAUDE_CODE_SESSION_ID: s } });
  const dispatch = (s, a) => assert.equal(sh(q.dir, AGT, ['agent', t1, 'worker', a, '--session', s], as(s)).code, 0);
  const say = (s, tokens) => fs.writeFileSync(path.join(CLAUDE, 'projects', 'pfm', `${s}.jsonl`), `${JSON.stringify({ type: 'assistant', message: { model: 'claude-sonnet-5-6', usage: { input_tokens: tokens } } })}\n`);
  fs.mkdirSync(path.join(CLAUDE, 'projects', 'pfm'), { recursive: true });
  const list = path.join(CLAUDE, 'sessions');
  fs.mkdirSync(list, { recursive: true });
  const live = (pid, s) => fs.writeFileSync(path.join(list, `${s}.json`), JSON.stringify({ pid, sessionId: s }));
  const dead = spawnSync('true').pid;
  dispatch('fm-old', 'wa');
  dispatch('fm-one', 'wb');
  for (const [s, n] of [['fm-old', 1000], ['fm-one', 163000], ['fm-chat', 5000], ['fm-two', 260000]]) say(s, n);
  live(dead, 'fm-old');
  live(process.pid, 'fm-one');
  live(process.pid, 'fm-chat'); // in the same folder, never dispatched
  const s = await startServer({ root, port: 0, depth: 1, every: { live: 100 } });
  try {
    const get = async () => (await getJson(s.port, '/api/b/fm/board?cards=0')).body.foremen;
    const before_ = files(path.join(q.dir, '.agent-tickets'));
    let f = await get();
    assert.deepEqual(f.map((x) => [x.session, x.tokens, x.level, x.soft, x.hard, x.dispatches]), [['fm-one', 163000, 'soft', 150000, 250000, 1]]);
    assert.equal(files(path.join(q.dir, '.agent-tickets')), before_, 'read-only');
    say('fm-one', 90000);
    assert.equal((await get())[0].level, 'ok');
    // the page is told when a context grows
    const ev = follow(s.port, '/api/b/fm/events', 2500);
    await wait(1200);
    say('fm-one', 91000);
    assert.match(String(await ev), /event: foremen\ndata: \[\{"session":"fm-one","tokens":91000/);
    // a second session dispatches while the first is alive
    live(process.pid, 'fm-two');
    dispatch('fm-two', 'wc');
    f = await get();
    assert.deepEqual(f.map((x) => [x.session, x.level]).sort(), [['fm-one', 'ok'], ['fm-two', 'hard']]);
    // no list of sessions: alive while the transcript was written in the last hour
    fs.rmSync(list, { recursive: true });
    const long = new Date(Date.now() - 2 * 3600000);
    for (const x of ['fm-old', 'fm-one']) fs.utimesSync(path.join(CLAUDE, 'projects', 'pfm', `${x}.jsonl`), long, long);
    assert.deepEqual((await get()).map((x) => x.session), ['fm-two']);
  } finally {
    await s.close();
  }
  const d = await startServer({ demo: true, port: 0 });
  try {
    const [a, b] = await Promise.all(['demo-shop', 'demo-quiet'].map(async (n) => (await getJson(d.port, `/api/b/${n}/board`)).body.foremen));
    assert.deepEqual([a.length, a[0].level, b.length], [1, 'soft', 2]);
    assert.deepEqual(Object.keys(a[0]).sort(), ['at', 'dispatches', 'hard', 'level', 'model', 'session', 'soft', 'tokens', 'window']);
  } finally {
    await d.close();
  }
});
