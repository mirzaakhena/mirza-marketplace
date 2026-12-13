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
  const e = { ...process.env, AGT_CLAUDE_DIR: CLAUDE, GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@t', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@t', ...env };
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
  const o = r.k('new', title, '--todo', '--request', 'Baris baru ada di app.txt.');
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
  assert.match(by[ids.a].milestone, /^MS-\d{10}/);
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
  const next = q.k('next').out;
  const s2 = await startServer({ root: root2, port: 0, depth: 1 });
  try {
    const { body } = await getJson(s2.port, '/api/b/order/board');
    const by = Object.fromEntries(body.tickets.map((t) => [t.id, t]));
    // y blocks z, so it leads, as in agt next
    assert.ok(by[y].rank < by[x].rank);
    const lines = next.split('\n');
    assert.ok(lines.findIndex((l) => l.startsWith(`DOD ${y} `)) < lines.findIndex((l) => l.startsWith(`DOD ${x} `)), next);
    assert.equal(by[z].phaseText, `waits for ${y}`);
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
