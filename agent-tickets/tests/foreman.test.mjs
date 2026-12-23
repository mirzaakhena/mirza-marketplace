// agt foreman: starts claude once in tmux with AGT_HANDOFF=1 (a fake claude, a separate tmux server).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { validSession, varsToUnset, launchCommand, repoSession } from '../core/cmd-foreman.mjs';

const AGT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'bin', 'agt');
const hasTmux = spawnSync('tmux', ['-V']).status === 0;

test('foreman: session names and the launch command', () => {
  assert.ok(validSession('foreman') && validSession('a_b-1') && !validSession('') && !validSession('a b') && !validSession('a;b') && !validSession('a.b'));
  assert.deepEqual(varsToUnset({ CLAUDE_CODE_FOO: '1', HOME: '/h' }), ['CLAUDECODE', 'CLAUDE_CODE_CHILD_SESSION', 'CLAUDE_CODE_ENTRYPOINT', 'CLAUDE_CODE_FOO', 'CLAUDE_CODE_SESSION_ID']);
  assert.equal(launchCommand('/bin/claude', ['--model', 'a b'], {}), "env -u CLAUDECODE -u CLAUDE_CODE_CHILD_SESSION -u CLAUDE_CODE_ENTRYPOINT -u CLAUDE_CODE_SESSION_ID AGT_HANDOFF=1 /bin/claude --model 'a b'");
});

test('foreman: the default session is named after the repo folder', () => {
  const s = (o = {}) => new Map(Object.entries(o));
  assert.equal(repoSession('/w/nukitu', s()), 'nukitu');
  assert.equal(repoSession('/w/my.app v2', s()), 'my-app-v2');
  assert.equal(repoSession('/w/...', s()), 'foreman');
  assert.equal(repoSession('/w/nukitu', s({ nukitu: '/w/nukitu' })), 'nukitu');
  assert.equal(repoSession('/w/nukitu', s({ foreman: '/w/nukitu' })), 'foreman'); // started before this rule
  assert.equal(repoSession('/w/other', s({ foreman: '/w/nukitu' })), 'other');
  assert.equal(repoSession('/x/app', s({ app: '/w/app' })), 'app-2');
  assert.equal(repoSession('/x/app', s({ app: '/w/app', 'app-2': '/x/app' })), 'app-2');
  assert.equal(repoSession('/x/app', s({ 'app-2': '/x/app' })), 'app-2'); // the first one is gone: still this repo's
});

test('foreman: creates the session once with AGT_HANDOFF=1, drops CLAUDE_CODE_*, passes flags; a second call starts no second claude', { skip: !hasTmux && 'tmux is not installed' }, async () => {
  const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'agt-fm-')));
  const sock = path.join(dir, 's');
  const proj = path.join(dir, 'proj');
  const bin = path.join(dir, 'bin');
  const rec = path.join(dir, 'rec');
  fs.mkdirSync(proj); fs.mkdirSync(bin); fs.mkdirSync(rec);
  fs.writeFileSync(path.join(bin, 'claude'), `#!/bin/sh\nd=${rec}/$(ls ${rec} | wc -l | tr -d ' ')\nenv > $d.env\nprintf '%s\\n' "$@" > $d.args\npwd > $d.pwd\nsleep 60\n`, { mode: 0o755 });
  const env = { ...process.env, PATH: `${bin}:${process.env.PATH}`, AGT_TMUX_SOCKET: sock, AGT_VIEWER_PORT: 'off', CLAUDE_CODE_CHILD_SESSION: '1', CLAUDECODE: '1', CLAUDE_CODE_SESSION_ID: 'x', GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@t', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@t' };
  for (const k of ['TMUX', 'TMUX_PANE', 'AGT_HANDOFF', 'AGT_ROLE', 'NODE_TEST_CONTEXT']) delete env[k];
  const sh = (cmd, args, e = {}) => spawnSync(cmd, args, { cwd: proj, encoding: 'utf8', env: { ...env, ...e } });
  try {
    sh('git', ['init', '-q', '-b', 'main']);
    fs.writeFileSync(path.join(proj, 'a'), 'x');
    sh('git', ['add', '-A']); sh('git', ['commit', '-qm', 'i']);
    // a git repo without a board: starts, with the NOBOARD line
    let r = sh(AGT, ['foreman', '--session', 'nob', '--', '--x']);
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /^NOBOARD no \.agent-tickets board here yet: the foreman will set it up with you \(agt init\)\nSTARTED tmux session nob in /);
    for (let i = 0; i < 100 && !fs.existsSync(`${rec}/0.env`); i++) await new Promise((x) => setTimeout(x, 100));
    assert.match(fs.readFileSync(`${rec}/0.env`, 'utf8'), /^AGT_HANDOFF=1$/m);
    assert.equal(fs.readFileSync(`${rec}/0.pwd`, 'utf8').trim(), proj);
    assert.match(sh(AGT, ['foreman', '--session', 'nob']).stdout, /^NOBOARD .*\nEXISTS tmux session nob/); // also when it already exists
    spawnSync('tmux', ['-S', sock, 'kill-session', '-t', 'nob']);
    for (const f of fs.readdirSync(rec)) fs.rmSync(path.join(rec, f));
    assert.equal(sh(AGT, ['init']).status, 0);
    assert.notEqual(sh(AGT, ['foreman', '--session', 'a b']).status, 0);
    r = sh(AGT, ['foreman', '--', '--model', 'sonnet']);
    assert.equal(r.status, 0, r.stderr);
    assert.doesNotMatch(r.stdout, /NOBOARD/);
    assert.match(r.stdout, /^STARTED tmux session proj in .*attach with: tmux -S .* attach -t =proj/);
    const up = async () => { for (let i = 0; i < 100 && fs.readdirSync(rec).length < 3; i++) await new Promise((x) => setTimeout(x, 100)); };
    await up();
    assert.equal(fs.readFileSync(`${rec}/0.args`, 'utf8'), '--model\nsonnet\n');
    const e = fs.readFileSync(`${rec}/0.env`, 'utf8');
    assert.match(e, /^AGT_HANDOFF=1$/m);
    assert.doesNotMatch(e, /^CLAUDE_CODE_CHILD_SESSION=|^CLAUDECODE=|^CLAUDE_CODE_SESSION_ID=/m);
    assert.equal(fs.readFileSync(`${rec}/0.pwd`, 'utf8').trim(), proj);
    // second call: exists, nothing started; inside tmux it prints the switch hint
    r = sh(AGT, ['foreman']);
    assert.match(r.stdout, /^EXISTS tmux session proj/);
    r = sh(AGT, ['foreman'], { TMUX: `${sock},1,0` });
    assert.match(r.stdout, /switch-client -t =proj/);
    await new Promise((x) => setTimeout(x, 800));
    assert.equal(fs.readdirSync(rec).filter((f) => f.endsWith('.env')).length, 1, 'only one claude was started');
    // another name is another session
    assert.equal(sh(AGT, ['foreman', '--session', 'second']).status, 0);
  } finally {
    spawnSync('tmux', ['-S', sock, 'kill-server']);
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('foreman: outside a git repository it refuses with one line naming git init, starts nothing, runs no git init', { skip: !hasTmux && 'tmux is not installed' }, () => {
  const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'agt-fm2-')));
  const sock = path.join(dir, 's');
  try {
    const r = spawnSync(AGT, ['foreman'], { cwd: dir, encoding: 'utf8', env: { ...process.env, AGT_TMUX_SOCKET: sock, GIT_CEILING_DIRECTORIES: path.dirname(dir) } });
    assert.notEqual(r.status, 0);
    assert.equal(r.stderr.trim(), 'agt: this folder is not a git repository: agent-tickets works on git branches. Run git init -b main here first (agt never does it for you), then agt foreman again');
    assert.equal(r.stdout, '');
    assert.ok(!fs.existsSync(path.join(dir, '.git')), 'no git init was run');
    assert.ok(!fs.existsSync(sock) || spawnSync('tmux', ['-S', sock, 'ls']).status !== 0, 'no tmux session');
  } finally {
    spawnSync('tmux', ['-S', sock, 'kill-server']);
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
