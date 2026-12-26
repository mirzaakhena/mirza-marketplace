// `agt view`: read-only pages for every agent-tickets board under one folder
// (F86, F87). One process, no dependencies, GET and HEAD only: it never takes
// a lock and never writes.
import http from 'node:http';
import os from 'node:os';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { parseArgs, run, AgtError } from '../core/util.mjs';
import { scanProjects, isBoard, MAX_DEPTH, boardSignature, boardState, liveSteps, ticketDetail, projectCard, boardHistory, ticketRows } from './snapshot.mjs';
import { labelRows, questionRows, agentsOf, agentDetail, hasScan, ownerCount, runningOf, finishedRuns, runAnswer, runQuery, RUN_NAME } from './tabs.mjs';
import { dashboard, agentsPart, ownerPart } from './dashboard.mjs';
import { boardPage, depsPart, countsPart, ticketsPage, labelsPage, questionsPage, agentsPage } from './paging.mjs';
import { foremenOf } from './foreman.mjs';
import { flowDoc, ticketFlow } from './flow.mjs';
import { demoAnswer, demoSteps, decodeOverrides, BOARD_NAMES } from './demo.mjs';

// kerjaan2's viewer answers on 4322; this one on its own port, so both can run.
export const DEFAULT_PORT = 4380;
const WEB = path.join(path.dirname(fileURLToPath(import.meta.url)), 'web');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8' };
const hash = (s) => createHash('sha1').update(s).digest('hex');

// Assumption 7Y16ZN: the viewer must not weigh on the machine. Code labels
// are compared every 30 s, and agents every 15 s and only while a page
// shows the Agents tab or an agent's detail, each with up to a third more
// at random so boards are not looked at in the same moment. `every` is
// for the tests.
// Assumption XM6Y17: the step an agent at work is on (the tail of its
// transcript) and the foremen's context are read every 5 s, with up to a fifth more at random; the
// board itself and the test-run markers of runs/ (a folder listing and a
// few small files) are looked at every second.
const EVERY = { labels: 30000, agents: 15000, live: 5000 };
const later = (ms, share = 1 / 3) => Date.now() + ms * (1 + Math.random() * share);

// F93: the names this machine is reached by. A page of another site that
// made a name of its own point here (DNS rebinding) arrives under that name
// and is refused, with --lan as without (kerjaan2's host check).
export function hostAllowed(header, lan) {
  const name = String(header || '').toLowerCase().replace(/:\d+$/, '');
  if (['127.0.0.1', 'localhost', '[::1]'].includes(name)) return true;
  if (!lan || !name) return false;
  const mine = os.hostname().toLowerCase();
  const names = new Set([mine, mine.replace(/\.local$/, ''), `${mine.replace(/\.local$/, '')}.local`]);
  for (const list of Object.values(os.networkInterfaces())) for (const a of list || []) names.add(a.family === 'IPv6' ? `[${a.address.toLowerCase()}]` : a.address);
  return names.has(name);
}
export function lanAddresses() {
  const out = [];
  for (const list of Object.values(os.networkInterfaces())) for (const a of list || []) if (a.family === 'IPv4' && !a.internal) out.push(a.address);
  return out;
}

// demo: the synthetic boards of demo.mjs, held in memory; no folder is
// looked at, nothing is read or written but the page's own files.
export function startServer({ root, port = DEFAULT_PORT, depth = 1, lan = false, every = {}, demo = false } = {}) {
  every = { ...EVERY, ...every };
  // The demo's clock: the tickets' times are counted back from it.
  const T0 = Math.floor(Date.now() / 60000) * 60000;
  root = demo ? null : fs.realpathSync(path.resolve(root));
  const send = (res, code, body, type = 'application/json; charset=utf-8', extra = {}) => {
    res.writeHead(code, { 'content-type': type, 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', ...extra });
    res.end(body);
  };
  const json = (res, value, code = 200) => send(res, code, JSON.stringify(value));

  // A board already found is looked for again only when it is gone; the
  // list of boards always searches.
  const known = new Map();
  const scan = () => {
    const all = scanProjects(root, depth);
    known.clear();
    for (const p of all) known.set(p.name, p);
    return all;
  };
  const project = (name) => {
    const hit = known.get(name);
    if (hit && isBoard(hit.dir)) return hit;
    return scan().find((p) => p.name === name) || null;
  };

  // The board's state is computed again only when a board file changed.
  const cache = new Map(); // name -> { sig, state }
  function state(p) {
    const sig = boardSignature(p);
    const hit = cache.get(p.name);
    const st = hit && hit.sig === sig ? hit.state : boardState(p);
    cache.set(p.name, { sig, state: st });
    return st;
  }
  const withLive = (st, p) => ({ ...st, now: Date.now(), steps: liveSteps(st), running: runningOf(p), foremen: foremenOf(p) });
  // Finished test runs, read again only when a board file changed.
  const runsCache = new Map();
  function finishedOf(p) {
    const sig = boardSignature(p);
    const hit = runsCache.get(p.name);
    if (hit && hit.sig === sig) return hit.rows;
    const rows = finishedRuns(p);
    runsCache.set(p.name, { sig, rows });
    return rows;
  }
  // The Tickets tab's rows (the board's cards with what their logs add),
  // too, are computed again only when a board file changed.
  const ticketsCache = new Map();
  function ticketsOf(p) {
    const sig = boardSignature(p);
    const hit = ticketsCache.get(p.name);
    if (hit && hit.sig === sig) return hit.rows;
    const rows = ticketRows(p, state(p));
    ticketsCache.set(p.name, { sig, rows });
    return rows;
  }
  // The Dashboard: computed again only when a board file changed; the
  // workers' context (it grows without the board changing) is read fresh,
  // only when a page asks.
  const dashCache = new Map();
  function dashboardOfBoard(p) {
    const sig = boardSignature(p);
    const hit = dashCache.get(p.name);
    const { data: d, agentStats } = hit && hit.sig === sig ? hit.made : dashboard(p, state(p));
    dashCache.set(p.name, { sig, made: { data: d, agentStats } });
    // What waits for the owner follows the label scan, not only the board.
    const o = ownerPart(questionRows(p));
    const { rows, measure } = agentsOf(p, state(p));
    return { ...d, now: Date.now(), summary: { ...d.summary, ...o.summary }, waiting: o.waiting, agents: agentsPart(rows, agentStats, measure) };
  }
  // The replay's whole history (F34): read only when a page asks for it,
  // and again only when a board file changed.
  const replayCache = new Map();
  function replayOf(p) {
    const sig = boardSignature(p);
    const hit = replayCache.get(p.name);
    if (hit && hit.sig === sig) return { ...hit.data, now: Date.now() };
    const data = boardHistory(p);
    replayCache.set(p.name, { sig, data });
    return data;
  }
  // The Flow tab's path of one ticket: computed again only when a board
  // file changed (its blockers' logs and the board log are board files).
  const flowCache = new Map();
  function flowOf(p, id) {
    const sig = boardSignature(p);
    const key = `${p.name}|${id}`;
    const hit = flowCache.get(key);
    if (hit && hit.sig === sig) return hit.data && { ...hit.data, now: Date.now() };
    const data = ticketFlow(p, id);
    if (flowCache.size > 50) flowCache.delete(flowCache.keys().next().value);
    flowCache.set(key, { sig, data });
    return data;
  }
  // A board's card for Home and the picker, computed again only when a
  // board file changed; "need you" from the kept label scan (ownerCount).
  const cards = new Map();
  function cardOf(p) {
    let card;
    try {
      const sig = boardSignature(p);
      const hit = cards.get(p.name);
      card = hit && hit.sig === sig ? hit.card : projectCard(p);
      cards.set(p.name, { sig, card });
      if (!card.error) {
        const o = ownerCount(p);
        card = { ...card, needYou: o.holds, toReview: o.review };
      }
    } catch (e) {
      card = { name: p.name, path: p.path, error: String(e.message || e) };
    }
    return card;
  }

  // F88: one watch per board, however many pages follow it. Once a second it
  // looks and tells every page when the board, or what an agent does, changed.
  // A board that cannot be read is a state like any other.
  const watches = new Map();
  function look(name, w) {
    let sig = 'unreadable';
    let error = null;
    let steps = null;
    let running = null;
    let foremen = null;
    try {
      const p = project(name);
      if (!p) throw new Error(`no board named "${name}" under ${root}`);
      sig = hash(boardSignature(p));
      running = runningOf(p);
      if (Date.now() >= w.liveDue) {
        w.liveDue = later(every.live, 1 / 5);
        steps = liveSteps(state(p));
        foremen = foremenOf(p);
      }
    } catch (e) {
      error = String(e.message || e);
    }
    const say = (text) => { for (const res of w.pages) res.write(text); };
    if (sig !== w.board) {
      if (w.board !== undefined) say(`event: board\ndata: ${JSON.stringify({ error })}\n\n`);
      w.board = sig;
    }
    // Code labels change without the board changing: once a page asked for
    // them, they are compared now and then (EVERY.labels); agents only while
    // a page shows them (EVERY.agents).
    try {
      const p = project(name);
      if (p && hasScan(p) && Date.now() >= w.labelsDue) {
        w.labelsDue = later(every.labels);
        const l = hash(JSON.stringify(labelRows(p)));
        if (l !== w.labels) {
          if (w.labels !== undefined) say(`event: labels\ndata: {}\n\n`);
          w.labels = l;
        }
      }
      const wantAgents = [...w.pages].some((res) => res.wantAgents);
      if (!wantAgents) w.agents = undefined;
      if (p && wantAgents && Date.now() >= w.agentsDue) {
        w.agentsDue = later(every.agents);
        // A retired agent's transcript no longer grows: it is not read here.
        const { rows, measure } = agentsOf(p, state(p));
        const a = hash(JSON.stringify(rows.map((x) => (x.status === 'retired' ? x : measure(x, false))).map((x) => ({ ...x, step: x.status === 'working' ? null : x.step }))));
        if (a !== w.agents) {
          if (w.agents !== undefined) say(`event: agents\ndata: {}\n\n`);
          w.agents = a;
        }
      }
    } catch {}
    if (steps) {
      const s = hash(JSON.stringify(steps));
      if (s !== w.live) {
        if (w.live !== undefined) say(`event: live\ndata: ${JSON.stringify(steps)}\n\n`);
        w.live = s;
      }
    }
    if (foremen) {
      const f = hash(JSON.stringify(foremen));
      if (f !== w.foremen) {
        if (w.foremen !== undefined) say(`event: foremen\ndata: ${JSON.stringify(foremen)}\n\n`);
        w.foremen = f;
      }
    }
    if (running) {
      const r = hash(JSON.stringify(running));
      if (r !== w.tests) {
        if (w.tests !== undefined) say(`event: tests\ndata: ${JSON.stringify(running)}\n\n`);
        w.tests = r;
      }
    }
    if (++w.beat % 20 === 0) say(': still here\n\n');
  }
  function events(req, res, name, wantAgents) {
    res.writeHead(200, { 'content-type': 'text/event-stream; charset=utf-8', 'cache-control': 'no-store', connection: 'keep-alive' });
    if (req.method === 'HEAD') return res.end();
    res.write('retry: 2000\n\nevent: hello\ndata: {}\n\n');
    let w = watches.get(name);
    if (!w) {
      w = { pages: new Set(), board: undefined, live: undefined, foremen: undefined, tests: undefined, labels: undefined, agents: undefined, beat: 0, labelsDue: 0, agentsDue: 0, liveDue: 0 };
      look(name, w); // where things stand now; only what changes after is said
      w.timer = setInterval(() => look(name, w), 1000);
      watches.set(name, w);
    }
    res.wantAgents = wantAgents;
    if (wantAgents) w.agentsDue = 0; // compared at the next look
    w.pages.add(res);
    res.on('close', () => {
      w.pages.delete(res);
      if (w.pages.size) return;
      clearInterval(w.timer);
      if (watches.get(name) === w) watches.delete(name);
    });
  }

  // The demo's live stream: what an agent at work does changes every few
  // seconds (computed from the page's settings, sent in the address); the
  // page's clocks tick by themselves. One light timer per page.
  function demoEvents(req, res, name, query) {
    res.writeHead(200, { 'content-type': 'text/event-stream; charset=utf-8', 'cache-control': 'no-store', connection: 'keep-alive' });
    if (req.method === 'HEAD') return res.end();
    res.write('retry: 2000\n\nevent: hello\ndata: {}\n\n');
    const ov = decodeOverrides(query.get('demo'));
    let beat = 0;
    let last = '';
    const timer = setInterval(() => {
      const steps = JSON.stringify(demoSteps(name, ov, T0));
      if (steps !== last) res.write(`event: live\ndata: ${steps}\n\n`);
      last = steps;
      if (++beat % 4 === 0) res.write(': still here\n\n');
    }, every.demo || 6000);
    last = JSON.stringify(demoSteps(name, ov, T0));
    demoPages.add(timer);
    res.on('close', () => { clearInterval(timer); demoPages.delete(timer); });
  }
  const demoPages = new Set();

  function asset(res, rel) {
    const file = path.normalize(path.join(WEB, rel));
    if (!file.startsWith(WEB + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) return send(res, 404, 'not found', 'text/plain; charset=utf-8');
    send(res, 200, fs.readFileSync(file), TYPES[path.extname(file)] || 'application/octet-stream');
  }

  const server = http.createServer((req, res) => {
    try {
      if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 405, 'the viewer only reads', 'text/plain; charset=utf-8', { allow: 'GET, HEAD' });
      if (!hostAllowed(req.headers.host, lan)) return send(res, 403, lan ? 'this viewer answers under this machine\'s own addresses and name only: open it by the address it printed when it started' : 'this viewer answers on 127.0.0.1 only; start it with --lan to reach it from another device', 'text/plain; charset=utf-8');
      const url = new URL(req.url, 'http://x');
      let parts;
      try {
        parts = url.pathname.split('/').filter(Boolean).map(decodeURIComponent);
      } catch {
        return send(res, 400, 'bad address', 'text/plain; charset=utf-8');
      }
      if (parts[0] === 'assets') return asset(res, parts.slice(1).join('/'));
      // The Flow tab's diagram, read from docs/alur-tiket.html (demo or not).
      if (parts[0] === 'api' && parts[1] === 'flow' && parts.length === 2) return json(res, flowDoc());
      // F98: the same data the page uses.
      if (parts[0] === 'api' && demo) {
        if (parts[1] === 'b' && parts[3] === 'events' && parts.length === 4 && BOARD_NAMES.includes(parts[2])) return demoEvents(req, res, parts[2], url.searchParams);
        const a = demoAnswer(parts, url.searchParams, { T0, info: { pid: process.pid, root, depth, lan } });
        return json(res, a.body, a.code);
      }
      if (parts[0] === 'api') {
        // What answers here, for the SessionStart hook that reuses a running viewer (F91).
        if (parts[1] === 'viewer' && parts.length === 2) return json(res, { viewer: 'agent-tickets', pid: process.pid, root, depth, lan });
        if (parts[1] === 'boards' && parts.length === 2) return json(res, { root, depth, boards: scan().map(cardOf) });
        if (parts[1] === 'b' && parts[2]) {
          const p = project(parts[2]);
          if (!p) return json(res, { error: `no board named "${parts[2]}" under ${root}` }, 404);
          if (parts[3] === 'board' && parts.length === 4) {
            // A board that cannot be read is a state of the board, said in the answer (F4, F18).
            try {
              return json(res, boardPage(withLive(state(p), p), url.searchParams));
            } catch (e) {
              return json(res, { name: p.name, path: p.path, error: String(e.message || e) });
            }
          }
          // agents=1: the page shows the Agents tab or an agent's detail.
          if (parts[3] === 'events' && parts.length === 4) return events(req, res, p.name, url.searchParams.get('agents') === '1');
          if (parts[3] === 'ticket' && parts.length === 5) {
            const t = ticketDetail(p, parts[4]);
            if (!t) return json(res, { error: `no ticket ${parts[4]}` }, 404);
            // The code labels that name this ticket (the same scan as the label tabs).
            let labels = [];
            try {
              labels = labelRows(p).filter((l) => l.tickets.includes(t.id));
            } catch {}
            return json(res, { ...t, labels });
          }
          // The Flow tab: the boxes of the diagram one ticket went through.
          if (parts[3] === 'flow' && parts.length === 5) {
            const f = flowOf(p, parts[4]);
            if (!f) return json(res, { error: `no ticket ${parts[4]}` }, 404);
            return json(res, f);
          }
          // What one agent did, read from its transcript.
          if (parts[3] === 'agent' && parts.length === 5) {
            const d = agentDetail(p, state(p), parts[4]);
            if (!d) return json(res, { error: `no agent ${parts[4]} on this board` }, 404);
            return json(res, { ...d, now: Date.now() });
          }
          // The test drawer (asked about once a second, only while a page shows
          // it and the run goes): one run's head, counts and log from the
          // page's offset. The run is named, never its path.
          if (parts[3] === 'run' && parts.length === 4) {
            const q = runQuery(url.searchParams);
            if (!RUN_NAME.test(q.name)) return json(res, { error: 'name a test run of this board (the name of its log in runs/)' }, 400);
            const a = runAnswer(p, runningOf(p), finishedOf(p), q);
            if (!a) return json(res, { error: `no test run ${q.name} on this board` }, 404);
            return json(res, a);
          }
          if (parts.length === 4 && ['tickets', 'deps', 'counts', 'replay', 'labels', 'questions', 'agents', 'tests', 'dashboard'].includes(parts[3])) {
            try {
              if (parts[3] === 'dashboard') return json(res, dashboardOfBoard(p));
              if (parts[3] === 'tickets') return json(res, ticketsPage(ticketsOf(p), url.searchParams));
              if (parts[3] === 'deps') return json(res, depsPart(state(p)));
              if (parts[3] === 'counts') return json(res, countsPart(labelRows(p), questionRows(p)));
              if (parts[3] === 'replay') return json(res, replayOf(p));
              if (parts[3] === 'labels') return json(res, labelsPage(labelRows(p), url.searchParams));
              if (parts[3] === 'questions') return json(res, questionsPage(questionRows(p), url.searchParams));
              if (parts[3] === 'tests') return json(res, { running: runningOf(p), finished: finishedOf(p), now: Date.now() });
              const { rows, measure } = agentsOf(p, state(p));
              return json(res, { ...agentsPage(rows, url.searchParams, measure), now: Date.now() });
            } catch (e) {
              return json(res, { error: String(e.message || e) });
            }
          }
        }
        return json(res, { error: 'no such address' }, 404);
      }
      // Every page is the same file; the script reads the address (F94).
      if (parts.length === 0 || (parts[0] === 'b' && parts.length === 2)) return send(res, 200, fs.readFileSync(path.join(WEB, 'index.html')), TYPES['.html']);
      send(res, 404, 'not found', 'text/plain; charset=utf-8');
    } catch (e) {
      // A board that cannot be read is said, not hidden: the page shows it.
      json(res, { error: String(e.message || e) }, 500);
    }
  });

  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, lan ? '0.0.0.0' : '127.0.0.1', () => {
      const at = server.address().port;
      resolve({
        server, port: at, root, depth, lan, demo, url: `http://127.0.0.1:${at}/`,
        close: () => new Promise((r) => { for (const w of watches.values()) clearInterval(w.timer); watches.clear(); for (const t of demoPages) clearInterval(t); demoPages.clear(); server.closeAllConnections?.(); server.close(() => r()); }),
      });
    });
  });
}

const usage = `agt view [--root <folder>] [--port ${DEFAULT_PORT}] [--depth 1-${MAX_DEPTH}] [--lan] [--demo]`;

// The options of agt view; throws AgtError on a bad one.
export function viewArgs(argv) {
  const { pos, opt } = parseArgs(argv, { values: ['root', 'port', 'depth'], bools: ['lan', 'demo'] });
  if (pos.length) throw new AgtError(`view takes no argument ("${pos[0]}"): ${usage}`);
  if (opt.port !== undefined && (!/^\d{1,5}$/.test(String(opt.port)) || Number(opt.port) > 65535)) throw new AgtError(`--port must be a number from 0 to 65535, not "${opt.port}"`);
  const port = opt.port === undefined ? DEFAULT_PORT : Number(opt.port);
  if (opt.depth !== undefined && !new RegExp(`^[1-${MAX_DEPTH}]$`).test(String(opt.depth))) throw new AgtError(`--depth must be 1 to ${MAX_DEPTH} (how many levels under the folder are searched for boards), not "${opt.depth}"`);
  const depth = opt.depth === undefined ? 1 : Number(opt.depth);
  if (opt.demo && (opt.root || opt.depth !== undefined)) throw new AgtError('--demo shows synthetic boards held in memory: it takes no --root or --depth');
  return { root: opt.root || null, port, depth, lan: !!opt.lan, demo: !!opt.demo };
}

// The command. It runs as long as the server does; errors are said, not thrown.
export async function view(argv) {
  try {
    const { port, depth, lan, demo, ...o } = viewArgs(argv);
    if (demo) {
      let s;
      try {
        s = await startServer({ port, lan, demo: true });
      } catch (e) {
        if (e.code === 'EADDRINUSE') throw new AgtError(`port ${port} is taken (a viewer may already be running: open http://127.0.0.1:${port}/). Choose another with --port.`);
        throw e;
      }
      console.log(`VIEW ${s.url}`);
      console.log(`DEMO boards held in memory: ${BOARD_NAMES.join(', ')}. No board on disk is read or written; Demo settings on the page change each ticket's state.`);
      if (lan) for (const a of lanAddresses()) console.log(`on your network: http://${a}:${s.port}/`);
      console.log('Read-only. Ctrl-C stops it.');
      return;
    }
    // With no folder named: the folder this repo sits in, so its neighbours show too.
    let root = o.root;
    if (!root) {
      const r = run('git', ['rev-parse', '--path-format=absolute', '--git-common-dir'], { cwd: process.cwd() });
      root = r.code === 0 ? path.dirname(path.dirname(r.out)) : process.cwd();
    }
    if (!fs.existsSync(root) || !fs.statSync(root).isDirectory()) throw new AgtError(`${root} is not a folder`);
    let s;
    try {
      s = await startServer({ root, port, depth, lan });
    } catch (e) {
      if (e.code === 'EADDRINUSE') throw new AgtError(`port ${port} is taken (a viewer may already be running: open http://127.0.0.1:${port}/). Choose another with --port.`);
      throw e;
    }
    const found = scanProjects(s.root, depth);
    console.log(`VIEW ${s.url}`);
    console.log(`BOARDS under ${s.root}${depth > 1 ? ` (${depth} levels down)` : ''}: ${found.length ? found.map((p) => (p.path.includes(path.sep) ? `${p.name} (${p.path})` : p.name)).join(', ') : 'none yet (a board appears as soon as `agt init` makes one)'}`);
    if (lan) {
      for (const a of lanAddresses()) console.log(`on your network: http://${a}:${s.port}/`);
      console.log('WARNING: --lan has no password. Anyone on this network can read every ticket, every agent command and the output of test runs, which may contain secrets. It answers under the addresses above and this machine\'s name only.');
    }
    console.log('Read-only. Ctrl-C stops it.');
  } catch (e) {
    if (!(e instanceof AgtError)) throw e;
    console.error(`agt: ${e.message}`);
    process.exitCode = e.code;
  }
}
