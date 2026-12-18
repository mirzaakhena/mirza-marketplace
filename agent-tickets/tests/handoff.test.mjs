// agt handoff: pure functions, and the whole flow in a SEPARATE tmux server
// with a fake TUI standing in for claude (no real claude is started).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { NOT_OPTED_IN, hookReady, socketOf, tmuxEscape, parseMarker, screenState, keyPlan, looksLikeClaude, frontMatter, parseHandoff, breakerCount, breakerTripped, validPane, NEW_SESSION_LINE, HANDOFF_MAX_BYTES, BREAKER_MAX } from '../core/cmd-handoff.mjs';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const AGT = path.join(ROOT, 'bin', 'agt');

test('handoff: screenState reads busy / idle / unknown from a captured screen', () => {
  assert.equal(screenState('stuff\n✻ Working… (esc to interrupt)\n❯ '), 'busy');
  assert.equal(screenState('answer\n❯ \n'), 'idle');
  assert.equal(screenState('answer\n❯\u00a0 \n'), 'idle');
  assert.equal(screenState('old\n❯ /clear\n'), 'busy'); // text typed in the box
  assert.equal(screenState('❯ old\n\n❯ '), 'idle'); // only the last prompt line counts
  assert.equal(screenState('$ ls'), 'unknown');
  assert.equal(screenState(''), 'unknown');
});

test('handoff: keyPlan types the text, waits, then Enter; pane and command checks', () => {
  const plan = keyPlan('/clear');
  assert.deepEqual(plan.map((s) => Object.keys(s)[0]), ['literal', 'sleep', 'key']);
  assert.equal(plan[0].literal, '/clear');
  assert.equal(plan[2].key, 'Enter');
  assert.ok(!NEW_SESSION_LINE.includes('\n'));
  assert.ok(validPane('%12') && !validPane('main') && !validPane('') && !validPane('%1;ls'));
  assert.ok(looksLikeClaude('claude') && looksLikeClaude('node') && looksLikeClaude('2.1.352'));
  assert.ok(!looksLikeClaude('claude-wrapper') && !looksLikeClaude('python-node') && !looksLikeClaude('bunx'));
  assert.ok(!looksLikeClaude('sh') && !looksLikeClaude('zsh') && !looksLikeClaude(''));
});

test('handoff: front matter round trip and circuit breaker counting', () => {
  const text = frontMatter({ id: 'a-b', created: '2026-01-01T00:00:00.000Z', transcript: 'multi\nline  text' }) + 'body\nmore\n';
  const h = parseHandoff(text);
  assert.equal(h.fm.id, 'a-b');
  assert.equal(h.fm.transcript, 'multi line text');
  assert.equal(h.body, 'body\nmore\n');
  const now = Date.now();
  const min = (m) => now - m * 60000;
  assert.equal(breakerCount([min(5), min(30), min(61), NaN], now), 2);
  assert.equal(breakerTripped([min(5), min(30), min(59)], now), true);
  assert.equal(breakerTripped([min(5), min(30), min(90)], now), false);
  assert.equal(BREAKER_MAX, 3);
  assert.equal(HANDOFF_MAX_BYTES, 32768);
});

// ----- the flow, in a separate tmux server -----

const hasTmux = spawnSync('tmux', ['-V']).status === 0;

const FAKE_TUI = `
const fs = require('fs'), cp = require('child_process');
const [ctl, agt, proj] = process.argv.slice(2);
const log = (l) => fs.appendFileSync(ctl + '/received.log', Date.now() + ' ' + l + '\\n');
const busy = () => fs.existsSync(ctl + '/busy');
let buf = '', last = 0, shown = null, drawnBuf = null;
const draw = (force) => {
  const b = busy();
  if (!force && b === shown && buf === drawnBuf) return;
  shown = b; drawnBuf = buf;
  process.stdout.write('\\x1b[2J\\x1b[H' + (b ? 'Working... (esc to interrupt)\\n' : '') + '\\u276f ' + buf);
};
setInterval(() => draw(false), 100); draw(true);
process.stdin.setRawMode(true);
process.stdin.setEncoding('utf8');
// The slash picker: an Enter that arrives less than 150 ms after the last typed
// character is swallowed (the real picker eats an Enter typed with its text).
process.stdin.on('data', (chunk) => {
  for (const ch of chunk) {
    if (ch === '\\r' || ch === '\\n') {
      if (Date.now() - last < 150) { log('ENTER-SWALLOWED'); continue; }
      const line = buf; buf = '';
      submit(line);
    } else if (ch === '\\x15') { buf = ''; log('CLEARED-INPUT'); }
    else { buf += ch; last = Date.now(); }
  }
  draw(false);
});
function submit(line) {
  if (line === '/clear') {
    log('/clear');
    setTimeout(() => {
      cp.spawnSync(agt, ['session-start'], { cwd: proj, input: JSON.stringify({ source: 'clear', session_id: 'new-session-1', cwd: proj }), env: { ...process.env, AGT_VIEWER_PORT: 'off' } });
      log('HOOK');
      draw(true);
    }, Number(process.env.HOOK_DELAY || 1000));
    return;
  }
  log('LINE ' + line);
}
`;

function world({ projName = 'proj', hookDelay } = {}) {
  const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'agt-hf-')));
  const sock = path.join(dir, 's');
  const proj = path.join(dir, projName);
  const ctl = path.join(dir, 'ctl');
  fs.mkdirSync(proj);
  fs.mkdirSync(ctl);
  fs.writeFileSync(path.join(dir, 'tui.cjs'), FAKE_TUI);
  const env = { ...process.env, AGT_VIEWER_PORT: 'off', AGT_NO_NOTIFY: '1', AGT_CLAUDE_DIR: path.join(dir, 'claude'), GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@t', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@t' };
  for (const k of ['AGT_HANDOFF', 'TMUX', 'TMUX_PANE', 'AGT_ROLE', 'AGT_AGENT', 'CLAUDE_CODE_SESSION_ID', 'AGT_TRANSCRIPT_SCRIPT', 'CLAUDE_PLUGIN_ROOT', 'NODE_TEST_CONTEXT']) delete env[k];
  const sh = (cmd, args, o = {}) => spawnSync(cmd, args, { cwd: o.cwd || proj, encoding: 'utf8', input: o.input, env: { ...env, ...(o.env || {}) } });
  sh('git', ['init', '-q', '-b', 'main']);
  fs.writeFileSync(path.join(proj, 'a.txt'), 'x\n');
  sh('git', ['add', '-A']);
  sh('git', ['commit', '-qm', 'init']);
  assert.equal(sh(AGT, ['init']).status, 0);
  const tmux = (...a) => spawnSync('tmux', ['-S', sock, ...a], { encoding: 'utf8' });
  const pane = (cmd) => {
    const r = tmux('new-session', '-d', '-s', 't' + Math.random().toString(36).slice(2, 6), '-x', '200', '-y', '50', '-P', '-F', '#{pane_id}', cmd);
    assert.equal(r.status, 0, r.stderr);
    return r.stdout.trim();
  };
  const tui = () => pane(`${hookDelay ? `HOOK_DELAY=${hookDelay} ` : ''}node ${dir}/tui.cjs ${ctl} ${AGT} '${proj}'`);
  // run `agt handoff` as the foreman would from inside the pane
  const handoff = (paneId, args = [], o = {}) => {
    const TMUX = tmux('display-message', '-p', '-t', paneId, '#{socket_path},#{pid},0').stdout.trim();
    return sh(AGT, ['handoff', ...args], { ...o, env: { AGT_HANDOFF: '1', TMUX, TMUX_PANE: paneId, ...(o.env || {}) } });
  };
  const agt = (...a) => sh(AGT, a);
  const hdir = path.join(proj, '.agent-tickets', 'handoff');
  const received = () => (fs.existsSync(ctl + '/received.log') ? fs.readFileSync(ctl + '/received.log', 'utf8').trim().split('\n').filter(Boolean).map((l) => ({ t: Number(l.split(' ')[0]), text: l.slice(l.indexOf(' ') + 1) })) : []);
  const until = async (fn, ms = 30000) => {
    const t = Date.now();
    while (Date.now() - t < ms) {
      if (fn()) return true;
      await new Promise((r) => setTimeout(r, 100));
    }
    return false;
  };
  const jobLog = () => (fs.existsSync(path.join(hdir, 'job.log')) ? fs.readFileSync(path.join(hdir, 'job.log'), 'utf8') : '');
  const jobEnds = (n = 1) => (jobLog().match(/typed the fixed line; done|FAILED|consumed before typed|superseded:/g) || []).length >= n;
  const cleanup = () => {
    tmux('kill-server');
    fs.rmSync(dir, { recursive: true, force: true });
  };
  return { dir, proj, ctl, sh, tmux, pane, tui, handoff, agt, hdir, received, until, jobLog, jobEnds, cleanup };
}

test('handoff: the whole flow in tmux: /clear first, then only the fixed line after the ready marker; read archives; busy pane waits; view-mode recovered', { skip: !hasTmux && 'tmux is not installed' }, async () => {
  const w = world();
  try {
    const p = w.tui();
    fs.writeFileSync(path.join(w.ctl, 'busy'), '');
    assert.ok(await w.until(() => /esc to interrupt/.test(w.tmux('capture-pane', '-p', '-t', p).stdout)));
    w.tmux('copy-mode', '-t', p); // the pane is in a mode: every send-keys would fail
    const secret = 'SECRET-HANDOFF-CONTENT';
    const r = w.handoff(p, [], { input: `${secret}\nsecond line\n`, env: { CLAUDE_CODE_SESSION_ID: 'old-session' } });
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.match(r.stdout, /END YOUR TURN NOW/);
    assert.match(r.stdout, /WARN no transcript backup/);
    const pending = path.join(w.hdir, 'pending.md');
    const fm = parseHandoff(fs.readFileSync(pending, 'utf8'));
    assert.equal(fm.fm.from_session_id, 'old-session');
    assert.equal(fm.fm.pane, p);
    assert.match(fm.body, /SECRET-HANDOFF-CONTENT\nsecond line/);
    // a second handoff while one is pending is refused and names the ways out
    const again = w.handoff(p, ['more']);
    assert.notEqual(again.status, 0);
    assert.match(again.stderr, /agt handoff read/);
    assert.match(again.stderr, /agt handoff discard/);
    assert.match(again.stderr, /job\.log/);
    await new Promise((r2) => setTimeout(r2, 2500)); // busy: nothing typed yet
    assert.deepEqual(w.received(), []);
    fs.rmSync(path.join(w.ctl, 'busy'));
    assert.ok(await w.until(() => w.jobEnds()), `job did not end:\n${w.jobLog()}`);
    const rec = w.received();
    assert.deepEqual(rec.map((x) => x.text), ['/clear', 'HOOK', `LINE ${NEW_SESSION_LINE}`], w.jobLog());
    assert.ok(rec[2].t - rec[1].t >= 400, 'the line must come after the ready marker plus the safety delay');
    assert.ok(!rec.some((x) => x.text.includes(secret)), 'handoff content must never be typed');
    assert.match(fs.readFileSync(path.join(w.hdir, 'ready'), 'utf8').trim(), /^\S+ new-session-1$/);
    assert.ok(fs.existsSync(pending), 'pending stays until read');
    assert.match(w.jobLog(), /pane was in a mode; cancelled/);
    // the new session reads it: printed once, archived, marker gone
    const rd = w.agt('handoff', 'read');
    assert.equal(rd.status, 0);
    assert.match(rd.stdout, /^HANDOFF \S+ \(written \d+s ago/);
    assert.match(rd.stdout, /SECRET-HANDOFF-CONTENT\nsecond line/);
    assert.ok(!fs.existsSync(pending) && !fs.existsSync(path.join(w.hdir, 'ready')));
    assert.equal(fs.readdirSync(path.join(w.hdir, 'done')).length, 1);
    const rd2 = w.agt('handoff', 'read');
    assert.equal(rd2.status, 0);
    assert.equal(rd2.stdout.trim(), 'no pending handoff');
    // the folder keeps itself out of git
    assert.equal(w.sh('git', ['status', '--porcelain', '--', '.agent-tickets/handoff']).stdout.trim(), '');
  } finally {
    w.cleanup();
  }
});

test('handoff: a pane that runs a plain shell gets nothing typed; pending stays; discard clears it and failed ones do not count for the breaker', { skip: !hasTmux && 'tmux is not installed' }, async () => {
  const w = world();
  try {
    const p = w.pane('sh');
    const r = w.handoff(p, ['carry on']);
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.ok(await w.until(() => w.jobEnds()));
    const log = w.jobLog();
    assert.match(log, /FAILED: pane runs "(ba)?sh", not claude/);
    assert.ok(!/typed \/clear|typed the fixed/.test(log));
    assert.ok(!/clear/.test(w.tmux('capture-pane', '-p', '-t', p).stdout));
    assert.ok(fs.existsSync(path.join(w.hdir, 'pending.md')));
    assert.ok(!fs.existsSync(path.join(w.hdir, 'waiting')));
    const blocked = w.handoff(p, ['again']);
    assert.notEqual(blocked.status, 0);
    assert.match(blocked.stderr, /pending/);
    const d = w.agt('handoff', 'discard');
    assert.equal(d.status, 0);
    assert.match(d.stdout, /^DISCARDED handoff \S+; kept in .agent-tickets\/handoff\/failed\//);
    assert.equal(fs.readdirSync(path.join(w.hdir, 'failed')).length, 1);
    assert.ok(!fs.existsSync(path.join(w.hdir, 'pending.md')));
    assert.equal(w.agt('handoff', 'discard').stdout.trim(), 'no pending handoff');
    for (let i = 0; i < 4; i++) {
      assert.equal(w.handoff(p, [`n${i}`]).status, 0, `handoff ${i}`);
      assert.ok(await w.until(() => w.jobEnds(i + 2)));
      assert.equal(w.agt('handoff', 'discard').status, 0);
    }
  } finally {
    w.cleanup();
  }
});

test('handoff: refusals leave nothing behind (outside tmux, empty, too big, role, agents at work, circuit breaker)', { skip: !hasTmux && 'tmux is not installed' }, async () => {
  const w = world();
  try {
    const p = w.pane('sh');
    const none = () => assert.ok(!fs.existsSync(path.join(w.hdir, 'pending.md')));
    let r = w.agt('handoff', 'hello'); // no AGT_HANDOFF: the owner did not opt in
    assert.notEqual(r.status, 0);
    assert.equal(r.stderr.trim(), `agt: ${NOT_OPTED_IN}`);
    const q = w.handoff(p, ['hello'], { env: { AGT_HANDOFF: '' } });
    assert.match(q.stderr, /works only in a session the owner started with AGT_HANDOFF=1/);
    assert.ok(!fs.existsSync(path.join(w.hdir, 'job.log')) && !fs.existsSync(path.join(w.hdir, 'waiting')), 'nothing scheduled');
    none();
    r = w.sh(AGT, ['handoff', 'hello'], { env: { AGT_HANDOFF: '1' } }); // opted in, but no $TMUX_PANE
    assert.notEqual(r.status, 0);
    assert.match(r.stderr, /not inside a tmux pane/);
    none();
    r = w.handoff(p, [], { input: '  \n' });
    assert.match(r.stderr, /message is empty/);
    r = w.handoff(p, [], { input: 'x'.repeat(HANDOFF_MAX_BYTES + 1) });
    assert.match(r.stderr, /over the 32768 byte limit/);
    none();
    r = w.sh(AGT, ['handoff', 'hi'], { env: { AGT_ROLE: 'worker', AGT_AGENT: 'w1' } });
    assert.notEqual(r.status, 0);
    assert.match(r.stderr, /REFUSED/);
    // the circuit breaker: three archived handoffs within the hour
    fs.mkdirSync(path.join(w.hdir, 'done'), { recursive: true });
    const old = (min) => { for (let i = 0; i < 3; i++) fs.writeFileSync(path.join(w.hdir, 'done', `old${i}.md`), frontMatter({ id: `old${i}`, created: new Date(Date.now() - (min + i) * 60000).toISOString() }) + 'x\n'); };
    old(0);
    r = w.handoff(p, ['again']);
    assert.notEqual(r.status, 0);
    assert.match(r.stderr, /circuit breaker: 3 handoffs in the last hour/);
    none();
    r = w.handoff(p, ['--force', 'again']);
    assert.equal(r.status, 0, r.stderr);
    assert.ok(await w.until(() => w.jobEnds()));
    w.agt('handoff', 'discard');
    old(61); // older than the window: no longer counted
    assert.equal(w.handoff(p, ['later']).status, 0);
    assert.ok(await w.until(() => w.jobEnds(2)));
    w.agt('handoff', 'discard');
    // an agent at work
    const t = w.agt('new', 'Tiket', '--todo', '--request', 'Do it.', '--milestone', 'next').stdout.match(/CREATED (\S+)/)[1];
    assert.equal(w.agt('agent', t, 'worker', 'wx1').status, 0);
    r = w.handoff(p, ['hi']);
    assert.match(r.stderr, /still at work/);
    none();
  } finally {
    w.cleanup();
  }
});

test('handoff: the transcript backup is best effort: a script that works, fails, or is missing never blocks', { skip: !hasTmux && 'tmux is not installed' }, async () => {
  const w = world();
  try {
    const p = w.pane('sh');
    const script = (name, body) => {
      const f = path.join(w.dir, name);
      fs.writeFileSync(f, body);
      return f;
    };
    const ok = script('ok.py', 'import sys\nprint(f"Saved: transcripts/x.md (3 messages) {sys.argv[1]} {sys.argv[2]}")\n');
    const bad = script('bad.py', 'import sys\nsys.exit("No conversation to write yet")\n');
    const sid = { CLAUDE_CODE_SESSION_ID: 'sess-9' };
    const one = (env) => {
      const r = w.handoff(p, ['go'], { env });
      assert.equal(r.status, 0, r.stderr);
      const fm = parseHandoff(fs.readFileSync(path.join(w.hdir, 'pending.md'), 'utf8')).fm;
      w.agt('handoff', 'discard');
      return { out: r.stdout, fm };
    };
    let x = one({ ...sid, AGT_TRANSCRIPT_SCRIPT: ok });
    assert.match(x.out, /^Saved: transcripts\/x\.md \(3 messages\) sess-9 /m);
    assert.match(x.fm.transcript, /^Saved: /);
    x = one({ ...sid, AGT_TRANSCRIPT_SCRIPT: bad });
    assert.match(x.out, /^WARN no transcript backup: transcript\.py failed: No conversation to write yet/m);
    assert.match(x.fm.transcript, /^skipped/);
    x = one({ ...sid, AGT_TRANSCRIPT_SCRIPT: path.join(w.dir, 'missing.py') });
    assert.match(x.out, /^WARN no transcript backup/m); // the mir sibling or none: a warning either way, the handoff went on
    x = one({ AGT_TRANSCRIPT_SCRIPT: ok }); // no session id
    assert.match(x.out, /WARN no transcript backup: CLAUDE_CODE_SESSION_ID is not set/);
  } finally {
    w.cleanup();
  }
});

// ----- reviewer fixes: races, escaping, markers -----

const sleepMs = (ms) => new Promise((r) => setTimeout(r, ms));
const busyOn = async (w, p) => {
  fs.writeFileSync(path.join(w.ctl, 'busy'), '');
  assert.ok(await w.until(() => /esc to interrupt/.test(w.tmux('capture-pane', '-p', '-t', p).stdout)));
};
const waitingId = (w) => { try { return parseMarker(fs.readFileSync(path.join(w.hdir, 'waiting'), 'utf8')).id; } catch { return null; } };

test('handoff: pure helpers: socket path from $TMUX, # escaping, markers', () => {
  assert.equal(socketOf('/tmp/tmux-501/default,1234,0'), '/tmp/tmux-501/default');
  assert.equal(socketOf('/tmp/a,b/sock,1234,0'), '/tmp/a,b/sock');
  assert.equal(tmuxEscape('cd /x/a#{session_name}b #S'), 'cd /x/a##{session_name}b ##S');
  assert.deepEqual(parseMarker('abc\npid 42\nstarted x\n'), { id: 'abc', rest: '42' });
  assert.deepEqual(parseMarker('abc new-session-1\n'), { id: 'abc', rest: 'new-session-1' });
  assert.deepEqual(parseMarker(''), { id: '', rest: undefined });
});

test('handoff: hookReady writes the marker only for source clear, with a waiting job of the pending handoff', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'agt-hr-'));
  try {
    const board = { dir };
    const h = path.join(dir, 'handoff');
    fs.mkdirSync(h);
    const ready = path.join(h, 'ready');
    const put = (f, t) => fs.writeFileSync(path.join(h, f), t);
    put('pending.md', frontMatter({ id: 'H1', created: new Date().toISOString(), pane: '%7' }) + 'x\n');
    process.env.TMUX_PANE = '%7';
    hookReady(board, { source: 'clear', session_id: 's1' }); // no waiting job
    assert.ok(!fs.existsSync(ready), 'requires waiting');
    put('waiting', 'H0\npid 1\n');
    hookReady(board, { source: 'clear', session_id: 's1' }); // waiting belongs to another handoff
    assert.ok(!fs.existsSync(ready), 'waiting must carry the pending id');
    put('waiting', 'H1\npid 1\n');
    for (const source of ['startup', 'resume', 'compact', undefined]) hookReady(board, { source, session_id: 's1' });
    assert.ok(!fs.existsSync(ready), 'only source clear');
    hookReady(board, { source: 'clear', session_id: 's1' });
    assert.equal(fs.readFileSync(ready, 'utf8'), 'H1 s1\n');
    fs.rmSync(ready);
    process.env.TMUX_PANE = '%8'; // a /clear in another pane (another claude of the same repo)
    hookReady(board, { source: 'clear', session_id: 's9' });
    assert.ok(!fs.existsSync(ready), 'only the handoff\'s own pane');
    delete process.env.TMUX_PANE;
    hookReady(board, { source: 'clear', session_id: 's9' });
    assert.ok(!fs.existsSync(ready), 'no pane known: no marker');
    process.env.TMUX_PANE = '%7';
    fs.rmSync(path.join(h, 'pending.md'));
    hookReady(board, { source: 'clear', session_id: 's2' }); // nothing pending
    assert.ok(!fs.existsSync(ready));
  } finally {
    delete process.env.TMUX_PANE;
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('handoff: session-start prints the pending pointer on an empty board for a fresh session, not after a compact', () => {
  const w = world();
  try {
    const hook = (source) => w.sh(AGT, ['session-start'], { input: JSON.stringify({ source, session_id: 'n', cwd: w.proj }) }).stdout.trim();
    assert.equal(hook('clear'), ''); // empty board, nothing pending: silent as before
    fs.mkdirSync(w.hdir, { recursive: true });
    fs.writeFileSync(path.join(w.hdir, 'pending.md'), frontMatter({ id: 'H1', created: new Date().toISOString() }) + 'x\n');
    for (const source of ['clear', 'startup', 'resume']) assert.match(JSON.parse(hook(source)).hookSpecificOutput.additionalContext, /run `agt handoff read`/);
    assert.equal(hook('compact'), '');
  } finally {
    w.cleanup();
  }
});

test('handoff: a job superseded by discard types nothing, touches no marker and sends no failure', { skip: !hasTmux && 'tmux is not installed' }, async () => {
  const w = world();
  try {
    const p = w.tui();
    await busyOn(w, p);
    assert.equal(w.handoff(p, ['one']).status, 0);
    assert.ok(await w.until(() => waitingId(w)));
    assert.equal(w.agt('handoff', 'discard').status, 0);
    fs.writeFileSync(path.join(w.hdir, 'ready'), 'someone-else new\n'); // a marker that is not the job's
    fs.rmSync(path.join(w.ctl, 'busy'));
    assert.ok(await w.until(() => w.jobEnds()), w.jobLog());
    await sleepMs(1500);
    assert.deepEqual(w.received(), [], 'nothing may be typed');
    assert.match(w.jobLog(), /superseded: the handoff was discarded or replaced/);
    assert.ok(!/FAILED/.test(w.jobLog()));
    assert.equal(fs.readFileSync(path.join(w.hdir, 'ready'), 'utf8'), 'someone-else new\n', 'markers untouched');
  } finally {
    w.cleanup();
  }
});

test('handoff: two jobs (discard, then a new handoff): only the newer one types, once', { skip: !hasTmux && 'tmux is not installed' }, async () => {
  const w = world();
  try {
    const p = w.tui();
    await busyOn(w, p);
    assert.equal(w.handoff(p, ['one']).status, 0);
    const first = waitingId(w);
    assert.ok(first);
    w.agt('handoff', 'discard');
    assert.equal(w.handoff(p, ['two']).status, 0);
    assert.ok(await w.until(() => waitingId(w) && waitingId(w) !== first));
    await sleepMs(1500);
    fs.rmSync(path.join(w.ctl, 'busy'));
    assert.ok(await w.until(() => w.jobEnds(2)), w.jobLog());
    await sleepMs(1000);
    assert.deepEqual(w.received().map((x) => x.text), ['/clear', 'HOOK', `LINE ${NEW_SESSION_LINE}`], w.jobLog());
    assert.match(w.jobLog(), new RegExp(`\\[${first}\\] superseded`));
    assert.match(w.agt('handoff', 'read').stdout, /\ntwo\n?$/);
  } finally {
    w.cleanup();
  }
});

test('handoff: a ready marker of another handoff is ignored; the line waits for the job\'s own marker', { skip: !hasTmux && 'tmux is not installed' }, async () => {
  const w = world({ hookDelay: 2500 });
  try {
    const p = w.tui();
    assert.equal(w.handoff(p, ['go']).status, 0);
    assert.ok(await w.until(() => w.received().some((x) => x.text === '/clear')));
    fs.writeFileSync(path.join(w.hdir, 'ready'), 'some-old-handoff old-session\n');
    assert.ok(await w.until(() => w.jobEnds()), w.jobLog());
    assert.deepEqual(w.received().map((x) => x.text), ['/clear', 'HOOK', `LINE ${NEW_SESSION_LINE}`], w.jobLog());
  } finally {
    w.cleanup();
  }
});

for (const action of ['read', 'discard']) {
  test(`handoff: ${action} while the job waits for the new session ends it quietly: no line typed, no FAILED`, { skip: !hasTmux && 'tmux is not installed' }, async () => {
    const w = world({ hookDelay: 2500 });
    try {
      const p = w.tui();
      assert.equal(w.handoff(p, ['go']).status, 0);
      assert.ok(await w.until(() => w.received().some((x) => x.text === '/clear')));
      assert.equal(w.agt('handoff', action).status, 0);
      assert.ok(await w.until(() => w.jobEnds()), w.jobLog());
      await sleepMs(3000);
      assert.deepEqual(w.received().map((x) => x.text), ['/clear', 'HOOK']);
      assert.ok(!/FAILED/.test(w.jobLog()));
      assert.match(w.jobLog(), action === 'read' ? /consumed before typed/ : /superseded: the handoff was discarded/);
    } finally {
      w.cleanup();
    }
  });
}

test('handoff: a repo path with #{session_name} still schedules the job (## escaping), and the self-check stays quiet', { skip: !hasTmux && 'tmux is not installed' }, async () => {
  const w = world({ projName: 'a#{session_name}b' });
  try {
    const p = w.tui();
    const r = w.handoff(p, ['go']);
    assert.equal(r.status, 0, r.stderr);
    assert.ok(!/WARN the handoff job did not start/.test(r.stdout), r.stdout);
    assert.ok(await w.until(() => w.jobEnds()), 'job never ran');
    assert.deepEqual(w.received().map((x) => x.text), ['/clear', 'HOOK', `LINE ${NEW_SESSION_LINE}`], w.jobLog());
  } finally {
    w.cleanup();
  }
});

test('handoff: the slash picker eats an Enter typed with its text: the 250 ms gap is what makes /clear submit', { skip: !hasTmux && 'tmux is not installed' }, async () => {
  const w = world();
  try {
    const p = w.tui();
    assert.equal(w.handoff(p, ['go']).status, 0);
    assert.ok(await w.until(() => w.jobEnds()), w.jobLog());
    assert.ok(!w.received().some((x) => x.text === 'ENTER-SWALLOWED'));
    // the model itself: text and Enter in one go is swallowed
    w.tmux('send-keys', '-t', p, '-l', 'quick');
    w.tmux('send-keys', '-t', p, 'Enter');
    await sleepMs(600);
    assert.ok(w.received().some((x) => x.text === 'ENTER-SWALLOWED'), 'the fake picker must swallow a quick Enter');
  } finally {
    w.cleanup();
  }
});

test('handoff: failure after /clear says so in job.log; the pending handoff stays for `agt handoff read`', { skip: !hasTmux && 'tmux is not installed' }, async () => {
  const w = world({ hookDelay: 60000 }); // the hook never fires in time
  try {
    const p = w.tui();
    assert.equal(w.handoff(p, ['go'], { env: { AGT_HANDOFF_READY_TIMEOUT_MS: '1500' } }).status, 0);
    assert.ok(await w.until(() => w.jobEnds()), w.jobLog());
    assert.match(w.jobLog(), /FAILED: no ready marker 1\.5s after \/clear.*The session was cleared: the pane holds a blank session; run `agt handoff read` in that pane\./);
    assert.deepEqual(w.received().map((x) => x.text), ['/clear']); // the message line was never typed
    assert.ok(fs.existsSync(path.join(w.hdir, 'pending.md')));
    assert.ok(!fs.existsSync(path.join(w.hdir, 'waiting')));
  } finally {
    w.cleanup();
  }
});

for (const phase of ['/clear', 'line']) {
  test(`handoff: ownership lost during the gap before Enter (${phase}): the typed text is erased, Enter never pressed`, { skip: !hasTmux && 'tmux is not installed' }, async () => {
    const w = world({ hookDelay: 300 });
    try {
      const p = w.tui();
      const env = { AGT_HANDOFF_SUBMIT_DELAY_MS: '3000' };
      assert.equal(w.handoff(p, ['go'], { env }).status, 0);
      const onScreen = (t) => () => new RegExp(`❯ ${t}`).test(w.tmux('capture-pane', '-p', '-t', p).stdout);
      if (phase === 'line') {
        assert.ok(await w.until(() => w.received().some((x) => x.text === 'HOOK')), w.jobLog());
        assert.ok(await w.until(onScreen('You are the foreman')), 'the fixed line is typed in the box');
      } else assert.ok(await w.until(onScreen('/clear')), '/clear is typed in the box');
      assert.equal(w.agt('handoff', 'discard').status, 0); // during the gap
      assert.ok(await w.until(() => w.jobEnds()), w.jobLog());
      assert.match(w.jobLog(), /ownership lost before Enter; the typed text was erased/);
      assert.ok(!/FAILED/.test(w.jobLog()));
      assert.ok(w.received().some((x) => x.text === 'CLEARED-INPUT'));
      assert.ok(!w.received().some((x) => x.text.startsWith('LINE ')), 'nothing was submitted');
      if (phase === '/clear') assert.ok(!w.received().some((x) => x.text === '/clear'));
      assert.ok(!/❯ \S/.test(w.tmux('capture-pane', '-p', '-t', p).stdout), 'the input box is empty again');
    } finally {
      w.cleanup();
    }
  });
}
