// Every test builds a throwaway git repository with a board and drives the
// real CLI against it. Nothing in this checkout is changed.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const AGT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'bin', 'agt');
const made = [];
after(() => { for (const d of made) fs.rmSync(d, { recursive: true, force: true }); });
const tmpdir = (p) => {
  const d = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), p)));
  made.push(d);
  return d;
};
const CLAUDE = tmpdir('agt-claude-'); // no real transcripts are read

function sh(cwd, cmd, args, { input, env = {} } = {}) {
  const e = { ...process.env, AGT_CLAUDE_DIR: CLAUDE, GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@t', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@t', ...env };
  for (const k of ['AGT_ROLE', 'AGT_AGENT', 'CLAUDE_SESSION_ID', 'CLAUDE_CODE_SESSION_ID', 'NODE_TEST_CONTEXT']) if (!(k in env)) delete e[k];
  const r = spawnSync(cmd, args, { cwd, encoding: 'utf8', input, env: e });
  return { code: r.status, out: (r.stdout || '') + (r.stderr || '') };
}

// A repo whose fast tests fail when app.txt contains BROKEN.
function repo(settings = {}) {
  const dir = tmpdir('agt-');
  const git = (...a) => sh(dir, 'git', a);
  git('init', '-q', '-b', 'main');
  fs.writeFileSync(path.join(dir, 'app.txt'), 'one\ntwo\nthree\n');
  fs.writeFileSync(path.join(dir, 'check.js'), "const fs=require('fs');process.exit(fs.readFileSync('app.txt','utf8').includes('BROKEN')?1:0)\n");
  fs.writeFileSync(path.join(dir, 't.test.mjs'), "import test from 'node:test';import assert from 'node:assert';import fs from 'node:fs';\ntest('stays whole', () => assert.ok(!fs.readFileSync('app.txt','utf8').includes('BROKEN'), 'app.txt is broken'));\ntest('always fine', () => {});\n");
  git('add', '-A');
  git('commit', '-qm', 'init');
  const k = (...a) => {
    const o = typeof a.at(-1) === 'object' ? a.pop() : {};
    const env = o.role ? { AGT_ROLE: o.role, AGT_AGENT: o.agent || `${o.role[0]}1` } : {};
    return sh(o.cwd || dir, AGT, a, { input: o.input, env: { ...env, ...(o.env || {}) } });
  };
  assert.equal(k('init', '--fast', 'node check.js', '--full', 'node --test t.test.mjs').code, 0);
  const f = path.join(dir, '.agent-tickets', 'settings.json');
  fs.writeFileSync(f, JSON.stringify({ ...JSON.parse(fs.readFileSync(f, 'utf8')), ...settings }, null, 2));
  return { dir, git, k };
}

// Label fixtures are written as c('...') so this file itself holds no label.
const c = (text, mark = '//') => `${mark} ${text}`;
const W = { role: 'worker', agent: 'w1' };
const R = { role: 'reviewer', agent: 'r1' };
const idOf = (out) => out.match(/CREATED (\S+)/)[1];
const phase = (r, id) => r.k('ls', '--all').out.split('\n').find((l) => l.startsWith(id + ' '))?.split(' ').slice(1, 3).join(' ');
const ticketFile = (r, id) => r.k('show', id, '--path').out.trim();
const wtOf = (r, id) => path.join(r.dir, '.agent-tickets', 'worktrees', id);

function todo(r, title = 'Tambah baris', extra = []) {
  const o = r.k('new', title, '--todo', '--request', 'Baris baru ada di app.txt.', ...extra);
  assert.equal(o.code, 0, o.out);
  return idOf(o.out);
}

function ready(r, id, { light = false, worker = W } = {}) {
  r.k('agent', id, 'worker', worker.agent);
  let o = r.k('propose', id, '--done-when', '- [ ] app.txt punya baris baru\n- [ ] check.js tetap hijau', '--out-of-scope', 'Tidak mengubah check.js', worker);
  assert.equal(o.code, 0, o.out);
  if (light) return assert.match(o.out, /READY/);
  r.k('agent', id, 'reviewer', 'r1');
  o = r.k('dod-verdict', id, 'agree', '--note', 'pas dengan Request', R);
  assert.match(o.out, /SEALED .*\nREADY/);
}

function started(r, id, opts) {
  ready(r, id, opts);
  const o = r.k('start', id);
  assert.equal(o.code, 0, o.out);
  return wtOf(r, id);
}

function commit(wt, file, text) {
  fs.writeFileSync(path.join(wt, file), text);
  sh(wt, 'git', ['add', '-A']);
  sh(wt, 'git', ['commit', '-qm', `edit ${file}`]);
}

function submitted(r, id, { file = 'app.txt', text = 'one\ntwo\nthree\nfour\n', opts } = {}) {
  const wt = started(r, id, opts);
  const w = opts?.worker || W;
  commit(wt, file, text);
  r.k('write', id, 'Handoff', 'Baris empat ditambah; check.js tidak berubah.', w);
  const o = r.k('submit', id, '--tests', 'node --test t.test.mjs', w);
  assert.equal(o.code, 0, o.out);
  return wt;
}

function passed(r, id, opts) {
  const wt = submitted(r, id, opts);
  const o = r.k('verdict', id, 'pass', '--note', '1: cat app.txt menunjukkan four', '--note', '2: node check.js exit 0', R);
  assert.match(o.out, /PASSED/);
  return wt;
}

// ----- LIFE-T1, LIFE-T2, MIL-5..8 -----

test('LIFE-T1/T2: backlog needs only a title; todo needs Request and gets the next milestone', () => {
  const r = repo();
  const id = idOf(r.k('new', 'Celetukan', '--background', 'cuma ide').out);
  assert.equal(phase(r, id), 'backlog backlog');
  let o = r.k('move', id, 'todo', { role: 'analyst' });
  assert.equal(o.code, 1);
  assert.match(o.out, /Request is empty/);
  assert.equal(r.k('write', id, 'Request', 'Ide itu jadi nyata.', { role: 'analyst' }).code, 0);
  o = r.k('move', id, 'todo', { role: 'analyst' });
  assert.match(o.out, /MOVED \S+ todo MS-\d{10}/);
  const ms1 = o.out.match(/MS-\d{10}/)[0];
  assert.match(fs.readFileSync(ticketFile(r, id), 'utf8'), new RegExp(`milestone: ${ms1}`));
  // a bug needs How to reproduce
  o = r.k('new', 'Bug', '--type', 'bug', '--todo', '--request', 'x', { role: 'analyst' });
  assert.match(o.out, /How to reproduce/);
  // MIL-8: without the owner naming one, the next milestone (created when none)
  const id2 = todo(r, 'Kedua');
  const ms2 = fs.readFileSync(ticketFile(r, id2), 'utf8').match(/milestone: (\S+)/)[1];
  assert.notEqual(ms2, ms1);
  // MIL-7: the current one only when named
  const id3 = todo(r, 'Ketiga', ['--milestone', 'current']);
  assert.match(fs.readFileSync(ticketFile(r, id3), 'utf8'), new RegExp(`milestone: ${ms1}`));
  // MIL-11: moved any time
  assert.match(r.k('milestone', 'set', id3, ms2, { role: 'analyst' }).out, new RegExp(`SET ${id3} milestone=${ms2}`));
  assert.match(r.k('status').out, new RegExp(`MILESTONE ${ms1} current`));
});

// ----- LIFE-T3, LIFE-T4, OWN numbering -----

test('LIFE-T3/T4: DoD worker dispatched, question waits for the owner, numbered answer resumes it', () => {
  const r = repo();
  const id = todo(r);
  assert.match(r.k('next').out, new RegExp(`^DOD ${id} new$`, 'm'));
  r.k('agent', id, 'worker', 'w1');
  assert.match(r.k('next').out, new RegExp(`WAIT ${id} worker w1\nBUSY`));
  let o = r.k('ask', id, 'Warna apa yang dipakai?', W);
  assert.match(o.out, /ASKED \S+ Q1/);
  assert.match(r.k('next').out, new RegExp(`OWNER ${id} question`));
  assert.equal(r.k('propose', id, '--done-when', '- [ ] x', '--out-of-scope', 'y', W).code, 1);
  o = r.k('questions');
  assert.match(o.out, new RegExp(`^1\\. ${id} Q1 \\[DoD stage\\] Warna apa yang dipakai\\?`, 'm'));
  const id2 = todo(r, 'Lain');
  r.k('agent', id2, 'worker', 'w2');
  r.k('ask', id2, 'Pertanyaan kedua', { role: 'worker', agent: 'w2' });
  assert.match(r.k('questions').out, new RegExp(`^2\\. ${id2} Q1`, 'm'));
  // the worker cannot answer; the foreman records the owner's words by number
  assert.equal(r.k('answer', '1', 'biru', W).code, 6);
  o = r.k('answer', '1', 'biru saja');
  assert.match(o.out, new RegExp(`ANSWERED ${id} Q1`));
  assert.match(fs.readFileSync(ticketFile(r, id), 'utf8'), /- Q1 \[answered\] Warna apa yang dipakai\?\n {2}→ "biru saja" \(owner, /);
  assert.match(r.k('questions').out, /^2\. /m); // numbers are kept, never reused
  assert.match(r.k('next').out, new RegExp(`DOD ${id} resume w1`));
});

// ----- LIFE-T5, LIFE-T6 -----

test('LIFE-T5: a prerequisite stop needs file:line, shows PREREQ, and blocked_by clears it', () => {
  const r = repo();
  const id = todo(r);
  r.k('agent', id, 'worker', 'w1');
  assert.match(r.k('stop', id, '--prerequisite', 'tabel user', W).out, /--at <file:line>/);
  assert.match(r.k('stop', id, '--prerequisite', 'tabel user', '--at', 'app.txt:2', W).out, /STOPPED \S+ prerequisite/);
  assert.match(r.k('next').out, new RegExp(`PREREQ ${id}: tabel user \\(app.txt:2\\)`));
  const pre = todo(r, 'Prasyarat');
  r.k('set', id, `blocked_by=${pre}`, { role: 'analyst' });
  assert.equal(phase(r, id), 'todo blocked');
  assert.match(r.k('propose', id, '--done-when', '- [ ] x', '--out-of-scope', 'y', W).out, /waits for/);
  // the prerequisite is worked first
  assert.match(r.k('next').out.split('\n')[0], new RegExp(`DOD ${pre}`));
});

test('LIFE-T6: a split request; the analyst splits into todo tickets in the same milestone', () => {
  const r = repo();
  const id = todo(r);
  r.k('agent', id, 'worker', 'w1');
  r.k('stop', id, '--split', 'dua pekerjaan', W);
  assert.match(r.k('next').out, new RegExp(`SPLIT ${id}: dua pekerjaan`));
  const o = r.k('split', id, 'Bagian dua', 'Bagian dua jadi.', { role: 'analyst' });
  assert.match(o.out, new RegExp(`SPLIT ${id} into \\S+`));
  const part = o.out.match(/into (\S+)/)[1];
  const ms = (x) => fs.readFileSync(ticketFile(r, x), 'utf8').match(/milestone: (\S+)/)[1];
  assert.equal(ms(part), ms(id));
  assert.match(fs.readFileSync(ticketFile(r, part), 'utf8'), new RegExp(`related: \\[${id}\\]`));
  assert.equal(phase(r, id), 'todo dod-stage');
  // AGT-40: the related ticket's worker is used again
  assert.match(r.k('next').out, new RegExp(`DOD ${part} reuse w1 from ${id}`));
});

// ----- LIFE-T7..T11, DOD-21, DOD-32 -----

test('LIFE-T7..T10: proposed DoD, two returns go to the owner, the owner agrees and it is sealed', () => {
  const r = repo();
  const id = todo(r);
  r.k('agent', id, 'worker', 'w1');
  assert.match(r.k('propose', id, '--done-when', 'tanpa centang', '--out-of-scope', 'x', W).out, /lines to tick/);
  const prop = () => r.k('propose', id, '--done-when', '- [ ] app.txt punya baris baru', '--out-of-scope', 'x', W);
  assert.match(prop().out, /PROPOSED/);
  assert.match(r.k('next').out, new RegExp(`REVIEW ${id} dod new`));
  assert.match(r.k('dod-verdict', id, 'return', '--note', 'terlalu kosong', R).out, /no reviewer is recorded/);
  r.k('agent', id, 'reviewer', 'r1');
  assert.match(r.k('dod-verdict', id, 'return', '--note', 'terlalu kosong', R).out, /RETURNED \S+ 1\/2/);
  assert.match(r.k('next').out, new RegExp(`DOD ${id} resume w1`));
  prop();
  assert.match(r.k('dod-verdict', id, 'return', '--note', 'masih kosong', R).out, /OWNER \S+ dod/);
  assert.match(r.k('next').out, new RegExp(`OWNER ${id} dod`));
  assert.match(r.k('questions').out, /DoD not agreed after two round trips/);
  // OPEN-26: retry gives two more round trips
  assert.match(r.k('owner', id, 'retry', '--words', 'perjelas baris satu').out, /RETRY/);
  assert.match(r.k('next').out, new RegExp(`DOD ${id} resume w1`));
  prop();
  assert.match(r.k('dod-verdict', id, 'return', '--note', 'lagi', R).out, /RETURNED \S+ 1\/2/);
  prop();
  assert.match(r.k('dod-verdict', id, 'return', '--note', 'lagi', R).out, /OWNER \S+ dod/);
  assert.equal(r.k('owner', id, 'agree', '--words', 'sudah cukup', W).code, 6);
  const o = r.k('owner', id, 'agree', '--words', 'sudah cukup');
  assert.match(o.out, /SEALED \S+ [0-9a-f]{16}\nREADY/);
  assert.match(fs.readFileSync(ticketFile(r, id), 'utf8'), /^ready: true$/m);
  assert.match(r.k('history', id).out, /seal print=[0-9a-f]{16} via=owner/);
});

test('LIFE-T10 then T11: agree seals; a light ticket is sealed as soon as its DoD is written', () => {
  const r = repo();
  const id = todo(r);
  ready(r, id);
  assert.match(r.k('show', id, '--state').out, /SEAL [0-9a-f]{16} intact/);
  const light = todo(r, 'Ganti warna', ['--light']);
  ready(r, light, { light: true });
  assert.equal(phase(r, light), 'todo ready');
  assert.match(r.k('history', light).out, /seal print=\S+ via=light/);
});

// ----- LIFE-T12 -----

test('LIFE-T12: start needs ready, blocked_by done and room under max_parallel; the worktree leaves the board out', () => {
  const r = repo({ max_parallel: 1 });
  const a = todo(r, 'A');
  assert.match(r.k('start', a).out, /not ready/);
  const b = todo(r, 'B');
  ready(r, b, { worker: { role: 'worker', agent: 'w2' } });
  r.k('set', b, `blocked_by=${a}`, { role: 'analyst' });
  assert.match(r.k('start', b).out, new RegExp(`waits for ${a}`));
  const wt = started(r, a);
  assert.ok(fs.existsSync(path.join(wt, 'app.txt')));
  assert.ok(!fs.existsSync(path.join(wt, '.agent-tickets')));
  assert.equal(phase(r, a), 'in_progress working');
  const c = todo(r, 'C');
  ready(r, c, { worker: { role: 'worker', agent: 'w3' } });
  assert.match(r.k('start', c).out, /max_parallel is 1/);
  assert.match(r.k('next').out, new RegExp(`WORK ${a} resume w1 started`));
  assert.doesNotMatch(r.k('next').out, /START/);
});

// ----- LIFE-T13, LIFE-T14 -----

test('LIFE-T13: in the work stage only a Gap waits for the owner; submit is refused meanwhile', () => {
  const r = repo();
  const id = todo(r);
  const wt = started(r, id);
  assert.match(r.k('ask', id, 'boleh?', W).out, /only a Gap about money, data or access/);
  assert.match(r.k('ask', id, 'refund dua kali?', '--gap', 'K7M2QX', W).out, /ASKED \S+ Q1/);
  assert.match(r.k('next').out, new RegExp(`OWNER ${id} question`));
  commit(wt, 'app.txt', 'one\nfour\n');
  r.k('write', id, 'Handoff', 'x', W);
  assert.match(r.k('submit', id, '--tests', 'none', W).out, /waits for the owner/);
  r.k('answer', id, 'Q1', 'tidak boleh');
  assert.match(r.k('next').out, new RegExp(`WORK ${id} resume w1 owner answered`));
});

test('LIFE-T14: submit needs a clean worktree, a Handoff, an unchanged contract; failing tests are named', () => {
  const r = repo();
  const id = todo(r);
  const wt = started(r, id);
  fs.writeFileSync(path.join(wt, 'app.txt'), 'BROKEN\n');
  assert.match(r.k('submit', id, '--tests', 'node --test t.test.mjs', W).out, /uncommitted/);
  sh(wt, 'git', ['commit', '-qam', 'break']);
  assert.match(r.k('submit', id, '--tests', 'node --test t.test.mjs', W).out, /no Handoff/);
  r.k('write', id, 'Handoff', 'x', W);
  let o = r.k('submit', id, '--tests', 'node --test t.test.mjs', W);
  assert.equal(o.code, 1);
  assert.match(o.out, /FAIL specific `node --test t.test.mjs`/);
  assert.match(o.out, /FAILED stays whole — app.txt is broken/);
  assert.match(o.out, /LOG \S+\.log/);
  // TEST-6: rerun only the failing test
  o = r.k('test', id, '--failed', W);
  assert.match(o.out, /FAIL rerun-specific `node --test-name-pattern='stays whole' --test t.test.mjs`/);
  assert.match(o.out, /NOT COUNTED/);
  assert.match(r.k('history', id).out, /test kind=rerun counts=false/);
  // DOD-25: the contract edited by hand is refused
  const f = ticketFile(r, id);
  fs.writeFileSync(f, fs.readFileSync(f, 'utf8').replace('Tidak mengubah check.js', 'Boleh mengubah apa saja'));
  commit(wt, 'app.txt', 'one\nfour\n');
  o = r.k('submit', id, W);
  assert.match(o.out, /REFUSED \S+: the ticket contract changed after the seal/);
  fs.writeFileSync(f, fs.readFileSync(f, 'utf8').replace('Boleh mengubah apa saja', 'Tidak mengubah check.js'));
  o = r.k('submit', id, W); // the specific tests named before are kept
  assert.match(o.out, /PASS specific `node --test t.test.mjs`[\s\S]*PASS fast `node check.js`[\s\S]*SUBMITTED[\s\S]*REVIEW/);
  assert.match(r.k('show', id, '--state').out, /COUNTED-RUN submit PASS \S+ \S+ content [0-9a-f]{40}/);
});

test('REV-18: touching sensitive paths needs a red-proof before submit', () => {
  const r = repo({ sensitive_paths: ['pay/'] });
  const id = todo(r);
  const wt = started(r, id);
  fs.mkdirSync(path.join(wt, 'pay'));
  commit(wt, 'pay/fee.js', 'module.exports = 1;\n');
  r.k('write', id, 'Handoff', 'fee', W);
  assert.match(r.k('submit', id, '--tests', 'none', W).out, /touches sensitive paths \(pay\/fee.js\)/);
  assert.match(r.k('redproof', id, 'fee dipatahkan, t.test merah', W).out, /REDPROOF/);
  assert.match(r.k('submit', id, W).out, /SUBMITTED[\s\S]*sabotage check/);
});

// ----- LIFE-T15..T18, REV-1, REV-4, REV-21, REV-13 -----

test('LIFE-T15/T16: rejections cite the DoD; the second goes to the owner; retry-same returns it', () => {
  const r = repo();
  const id = todo(r);
  const wt = submitted(r, id);
  assert.match(r.k('verdict', id, 'reject', '--note', 'jelek', R).out, /cites the DoD/);
  assert.match(r.k('verdict', id, 'reject', '--note', 'x', '--grounds', 'done-when:9', R).out, /Done when has 2 lines/);
  assert.match(r.k('verdict', id, 'reject', '--note', 'x', '--grounds', 'gaya', R).out, /cites the DoD/);
  let o = r.k('verdict', id, 'reject', '--note', 'baris tidak ada', '--grounds', 'done-when:1', R);
  assert.match(o.out, /REJECTED \S+ round 1 \(1\/2\): back in in_progress for its worker w1/);
  assert.equal(phase(r, id), 'in_progress rejected:1');
  assert.match(r.k('next').out, new RegExp(`WORK ${id} resume w1 rejected`));
  commit(wt, 'app.txt', 'one\ntwo\nthree\nfour\nfive\n');
  assert.match(r.k('submit', id, W).out, /SUBMITTED/);
  assert.match(r.k('next').out, new RegExp(`REVIEW ${id} work round 2 resume r1`));
  o = r.k('verdict', id, 'reject', '--note', 'masih salah', '--grounds', 'done-when:2,regression', R);
  assert.match(o.out, /OWNER \S+ rejections/);
  assert.equal(phase(r, id), 'review owner:rejections');
  assert.match(fs.readFileSync(ticketFile(r, id), 'utf8'), /Round 2 at [0-9a-f]{7}: rejected \(done-when:2, regression\)\n {2}- masih salah/);
  assert.match(r.k('questions').out, /rejected twice \(REV-4\)/);
  assert.match(r.k('owner', id, 'agree', '--words', 'x').out, /choose retry-same \| retry-new \| accept/);
  o = r.k('owner', id, 'retry-same', '--words', 'coba lagi');
  assert.match(o.out, /BACK \S+ in_progress: the same worker w1/);
  assert.equal(phase(r, id), 'in_progress working');
});

test('REV-21 b/c: retry-new asks for a new worker; accept passes it and records the unmet lines as debt', () => {
  const r = repo();
  const id = todo(r);
  const wt = submitted(r, id);
  const rej = (g) => r.k('verdict', id, 'reject', '--note', 'kurang', '--grounds', g, R);
  rej('done-when:1');
  commit(wt, 'app.txt', 'one\nfour\nfive\n');
  r.k('submit', id, W);
  rej('done-when:2');
  r.k('owner', id, 'retry-new', '--words', 'ganti pekerja');
  assert.match(r.k('next').out, new RegExp(`WORK ${id} new owner chose`));
  r.k('agent', id, 'worker', 'w9');
  commit(wt, 'app.txt', 'one\nfour\nsix\n');
  r.k('submit', id, { role: 'worker', agent: 'w9' });
  rej('done-when:1');
  commit(wt, 'app.txt', 'one\nfour\nseven\n');
  r.k('submit', id, { role: 'worker', agent: 'w9' });
  rej('done-when:2');
  const o = r.k('owner', id, 'accept', '--words', 'terima saja');
  assert.match(o.out, /PASSED \S+: accepted as is[\s\S]*DEBT \S+ Done when 2/);
  assert.match(r.k('labels').out, new RegExp(`DEBT-UNLABELLED ${id} Done when 2`));
  assert.match(r.k('land').out, /LANDED/);
});

test('REV-13: a reviewer commit may add label comments only', () => {
  const r = repo();
  const id = todo(r);
  const wt = submitted(r, id, { file: 'code.js', text: 'const a = 1;\n' });
  commit(wt, 'code.js', 'const a = 1;\n// TechDebt Planned cache: belum ada cache untuk a.\n');
  assert.match(r.k('verdict', id, 'pass', '--note', 'ok', R).out, /PASSED/);
  const id2 = todo(r, 'Dua');
  const wt2 = submitted(r, id2, { file: 'code2.js', text: 'const b = 1;\n', opts: { worker: { role: 'worker', agent: 'w1' } } });
  commit(wt2, 'code2.js', 'const b = 2;\n');
  const o = r.k('verdict', id2, 'pass', '--note', 'ok', R);
  assert.match(o.out, /beyond label comments \(REV-13\)[\s\S]*removed "const b = 1;"/);
});

test('LIFE-T17/T19: pass then land; the board goes into the land commit; land follows the queue', () => {
  const r = repo();
  const a = todo(r, 'A');
  const b = todo(r, 'B', ['--milestone', 'current']);
  passed(r, a);
  passed(r, b, { file: 'other.txt', text: 'x\n' });
  assert.match(r.k('next').out, new RegExp(`LAND ${a} \\(then ${b}\\)`));
  assert.equal(r.k('land', b).code, 5);
  let o = r.k('land');
  assert.match(o.out, new RegExp(`LANDED ${a} at [0-9a-f]+ \\(1 files; tests carried`));
  assert.equal(phase(r, a), 'done done');
  assert.ok(!fs.existsSync(wtOf(r, a)));
  assert.equal(r.git('branch', '--list', `agt/${a}`).out.trim(), '');
  assert.equal(r.git('status', '--porcelain').out.trim(), '');
  assert.match(r.git('show', '--stat', '--format=%s', '-m', '--first-parent', 'HEAD').out, /agt land [\s\S]*\.agent-tickets\/done\//);
  // b now lands on top of a: main moved, so the merged content is tested again
  o = r.k('land', b);
  assert.match(o.out, /LANDED[\s\S]*specific green, fast green[\s\S]*MILESTONE-REACHED/);
});

test('LIFE-T18: a light ticket passes on its tests without a reviewer and lands', () => {
  const r = repo();
  const id = todo(r, 'Ganti teks', ['--light']);
  const wt = started(r, id, { light: true });
  commit(wt, 'app.txt', 'satu\n');
  r.k('write', id, 'Handoff', 'teks', W);
  const o = r.k('submit', id, '--tests', 'none', W);
  assert.match(o.out, /PASSED \S+: no reviewer, its tests decide/);
  assert.equal(phase(r, id), 'review passed');
  assert.match(r.k('land').out, /LANDED/);
});

// ----- LIFE-T20, LIFE-T21 -----

test('LIFE-T20: a land conflict or red tests send the ticket back to the same worker', () => {
  const r = repo();
  const a = todo(r, 'A');
  const b = todo(r, 'B', ['--milestone', 'current']);
  passed(r, a, { text: 'one\nAAA\n' });
  const wtb = passed(r, b, { text: 'one\nBBB\n' });
  assert.match(r.k('land').out, /LANDED/);
  let o = r.k('land');
  assert.equal(o.code, 3);
  assert.match(o.out, new RegExp(`BACK ${b} conflict with main in app.txt: its worker w1 merges main`));
  assert.equal(phase(r, b), 'in_progress land-back');
  assert.match(r.k('next').out, new RegExp(`WORK ${b} resume w1 land sent it back`));
  // the worker merges main itself, resolves, and submits again: a new review round
  sh(wtb, 'git', ['merge', 'main']);
  commit(wtb, 'app.txt', 'one\nAAA\nBBB\n');
  assert.match(r.k('submit', b, W).out, /REVIEW/);
  r.k('verdict', b, 'pass', '--note', 'ok', R);
  assert.match(r.k('land').out, /LANDED/);
  // red on the merged content
  const c = todo(r, 'C');
  const d = todo(r, 'D', ['--milestone', 'current']);
  passed(r, c, { file: 'c.txt', text: 'c\n' });
  passed(r, d, { file: 'd.txt', text: 'd\n' });
  r.git('rm', '-q', 'check.js'); // main changes outside agt: the fast tests can no longer run
  r.git('commit', '-qm', 'drop check');
  r.k('land');
  o = r.k('land');
  assert.equal(o.code, 3);
  assert.match(o.out, new RegExp(`FAIL fast[\\s\\S]*BACK ${d}: the tests are red on the merged content`));
});

test('LIFE-T21: a light ticket over light_max_files or on sensitive paths is raised at land', () => {
  const r = repo({ light_max_files: 1 });
  const id = todo(r, 'Teks', ['--light']);
  const wt = started(r, id, { light: true });
  fs.writeFileSync(path.join(wt, 'a.txt'), 'a\n');
  commit(wt, 'b.txt', 'b\n');
  r.k('write', id, 'Handoff', 'dua berkas', W);
  r.k('submit', id, '--tests', 'none', W);
  let o = r.k('land');
  assert.equal(o.code, 3);
  assert.match(o.out, /RAISED \S+: it changes 2 files, over light_max_files 1/);
  assert.equal(phase(r, id), 'review raised');
  assert.match(r.k('next').out, new RegExp(`REVIEW ${id} raised: judge DoD and result together new`));
  r.k('agent', id, 'reviewer', 'r1');
  // OPEN-21: the reviewer disputes the DoD; the owner keeps it
  assert.match(r.k('verdict', id, 'reject', '--note', 'DoD terlalu kosong', '--grounds', 'dod', R).out, /OWNER \S+ raised-dod/);
  assert.match(r.k('owner', id, 'keep', '--words', 'cukup').out, /KEEP/);
  assert.match(r.k('verdict', id, 'pass', '--note', 'ok', R).out, /PASSED/);
  o = r.k('land');
  assert.match(o.out, /LANDED/);
});

// ----- LIFE-T22, DOD-23..25 -----

test('LIFE-T22: sealed sections are refused until the owner amends; the ticket goes back to its worker', () => {
  const r = repo();
  const id = todo(r);
  const wt = submitted(r, id);
  assert.match(r.k('write', id, 'Request', 'Lain', { role: 'analyst' }).out, /analyst writes tickets in backlog and todo|sealed/);
  assert.match(r.k('write', id, 'Done when', '- [ ] lain', W).out, /is sealed/);
  assert.equal(r.k('amend', id, '--words', 'tambah baris lima', W).code, 6);
  let o = r.k('amend', id, '--words', 'tambah baris lima juga');
  assert.match(o.out, /AMENDED[\s\S]*BACK \S+ in_progress to its worker w1; the seal is taken again at submit/);
  assert.match(fs.readFileSync(ticketFile(r, id), 'utf8'), /\[amend\] Owner amended the contract: "tambah baris lima juga"/);
  assert.match(r.k('next').out, new RegExp(`WORK ${id} resume w1 amended by the owner`));
  assert.match(r.k('write', id, 'Done when', '- [ ] app.txt punya baris lima', W).out, /WROTE/);
  commit(wt, 'app.txt', 'one\nfour\nfive\n');
  o = r.k('submit', id, W);
  assert.match(o.out, /SUBMITTED/);
  assert.match(r.k('history', id).out, /seal print=\S+ via=amend/);
  assert.match(r.k('write', id, 'Done when', '- [ ] lagi', W).out, /is sealed/);
  // a ticket in todo loses ready, and is sealed again at agreement
  const t2 = todo(r, 'Dua');
  ready(r, t2, { worker: { role: 'worker', agent: 'w2' } });
  r.k('amend', t2, '--words', 'ubah');
  assert.equal(phase(r, t2), 'todo dod-stage');
});

// ----- LIFE-T23, LIFE-T24, LIFE-T25, MIL-12..14, TEST-8..13 -----

test('LIFE-T23..T25: business assumptions reported at land; full tests at the milestone, then the gate', () => {
  const r = repo();
  const id = todo(r);
  passed(r, id, { file: 'rule.js', text: c('Assumption P4KM2Z: diskon hanya untuk member.') + '\nmodule.exports = 1;\n' });
  let o = r.k('land');
  assert.match(o.out, /ASSUMPTION P4KM2Z rule.js: Assumption P4KM2Z: diskon hanya untuk member\. — report it to the owner/);
  const ms = o.out.match(/MILESTONE-REACHED (MS-\d+)/)[1];
  assert.match(r.k('next').out, new RegExp(`FULLTESTS ${ms}`));
  assert.match(r.k('milestone', 'pass', ms, '--words', 'lolos').out, /full tests have not passed/);
  o = r.k('fulltest');
  assert.match(o.out, new RegExp(`FULLTESTS PASS at [0-9a-f]{7} \\S+s milestone ${ms}\nGATE ${ms}`));
  assert.match(r.k('next').out, new RegExp(`GATE ${ms}`));
  assert.match(r.k('milestone', 'show', ms).out, /FULLTESTS PASS/);
  assert.match(r.k('milestone', 'pass', ms, '--words', 'lolos').out, /GATE-PASSED/);
  assert.match(r.k('next').out, /^IDLE$/m);
  // full tests failing name the error; a bug ticket goes into the milestone
  const id2 = todo(r, 'Rusak');
  passed(r, id2, { file: 'app.txt', text: 'one\n', opts: { worker: { role: 'worker', agent: 'w2' } } });
  r.k('land');
  fs.writeFileSync(path.join(r.dir, 'app.txt'), 'BROKEN\n');
  r.git('commit', '-qam', 'break main');
  const ms2 = r.k('milestone', 'ls').out.match(/MILESTONE (MS-\d+) reached(?! gate-passed)/)[1];
  o = r.k('fulltest', ms2);
  assert.equal(o.code, 1);
  assert.match(o.out, /FULLTESTS FAIL[\s\S]*FAILED stays whole — app.txt is broken[\s\S]*BUGS the analyst writes one bug ticket per error/);
  assert.match(r.k('next').out, new RegExp(`BUGS ${ms2}`));
  r.k('new', 'Full test gagal', '--type', 'bug', '--todo', '--request', 'stays whole hijau lagi', '--repro', '1. node --test t.test.mjs\n2. stays whole gagal', '--milestone', ms2, { role: 'analyst' });
  assert.doesNotMatch(r.k('next').out, /BUGS/);
});

test('TEST-9: between milestones next offers full tests with the count landed since the last green run', () => {
  const r = repo();
  const a = todo(r, 'A');
  todo(r, 'B', ['--milestone', 'current']);
  passed(r, a);
  r.k('land');
  assert.match(r.k('next').out, /OFFER-FULLTESTS 1 ticket\(s\) landed since the last green full run/);
  assert.match(r.k('fulltest', '--since').out, new RegExp(`LANDED ${a} .* app.txt\nSINCE-GREEN 1`));
  r.k('fulltest');
  assert.doesNotMatch(r.k('next').out, /OFFER-FULLTESTS/);
});

// ----- DOD-30 -----

test('DOD-30: only the owner removes a reviewer; the ticket then passes on its tests', () => {
  const r = repo();
  const id = todo(r);
  submitted(r, id);
  assert.equal(r.k('remove-reviewer', id, '--words', 'x', R).code, 6);
  assert.match(r.k('remove-reviewer', id, '--words', 'tidak perlu review').out, /REVIEWER-REMOVED[\s\S]*PASSED/);
  assert.equal(phase(r, id), 'review passed');
});

// ----- roles (AGT-27..33) -----

test('AGT-33: the tool refuses commands outside a role, and tickets of another agent', () => {
  const r = repo();
  const id = todo(r);
  assert.equal(r.k('land', W).code, 6);
  assert.match(r.k('start', id, { role: 'analyst' }).out, /REFUSED `agt start` is not the analyst's to run/);
  assert.match(r.k('write', id, 'Request', 'x', W).out, /the worker does not write Request/);
  assert.equal(r.k('verdict', id, 'pass', '--note', 'x', W).code, 6);
  r.k('agent', id, 'worker', 'w1');
  assert.match(r.k('propose', id, '--done-when', '- [ ] x', '--out-of-scope', 'y', { role: 'worker', agent: 'w2' }).out, /belongs to worker w1, not to you \(w2\)/);
  assert.equal(r.k('milestone', 'new', W).code, 6);
  assert.equal(r.k('milestone', 'ls', W).code, 0);
  r.k('agent', id, 'reviewer', 'r1');
  assert.match(r.k('agent', id, 'reviewer', 'r2').out, /already has reviewer r1/);
  assert.match(r.k('agent', id, 'reviewer', 'r2', '--retire').out, /RECORDED reviewer r2/);
});

test('guard: subagents get their role in Bash, and are denied git surgery and edits outside their worktree', () => {
  const r = repo();
  const id = todo(r);
  const wt = started(r, id);
  const g = (inp) => {
    const o = sh(r.dir, AGT, ['guard'], { input: JSON.stringify({ cwd: r.dir, ...inp }) });
    return o.out.trim() ? JSON.parse(o.out).hookSpecificOutput : null;
  };
  const worker = { agent_id: 'w1', agent_type: 'agent-tickets:worker' };
  assert.equal(g({ tool_name: 'Bash', tool_input: { command: 'git push' } }), null); // the foreman
  for (const c of ['git push origin x', 'git switch main', 'cd x && git checkout main', 'git rebase main', 'git reset --hard HEAD~1', 'git commit --amend -m x', 'git branch -D agt/1', 'git -C /x worktree remove y']) {
    assert.equal(g({ ...worker, tool_name: 'Bash', tool_input: { command: c } })?.permissionDecision, 'deny', c);
  }
  const ok = g({ ...worker, tool_name: 'Bash', tool_input: { command: 'git merge main && git checkout -- app.txt' } });
  assert.equal(ok.updatedInput.command, 'export AGT_ROLE=worker AGT_AGENT=w1; git merge main && git checkout -- app.txt');
  const edit = (p, who = worker) => g({ ...who, tool_name: 'Edit', tool_input: { file_path: p } });
  assert.equal(edit(path.join(wt, 'app.txt')), null);
  assert.equal(edit(path.join(r.dir, 'app.txt')).permissionDecision, 'deny');
  assert.match(edit(path.join(r.dir, '.agent-tickets', 'todo', 'x.md')).permissionDecisionReason, /AGT-28/);
  assert.equal(edit('/tmp/elsewhere/scratch.js'), null);
  assert.equal(edit(path.join(wt, 'app.txt'), { agent_id: 'w2', agent_type: 'worker' }).permissionDecision, 'deny');
  assert.equal(edit(path.join(r.dir, '.agent-tickets', 'lessons.md'), { agent_id: 'a1', agent_type: 'agent-tickets:analyst' }), null);
  assert.equal(edit(path.join(r.dir, 'docs.md'), { agent_id: 'a1', agent_type: 'agent-tickets:analyst' }), null);
  assert.equal(edit(path.join(wt, 'app.txt'), { agent_id: 'a1', agent_type: 'agent-tickets:analyst' }).permissionDecision, 'deny');
  assert.equal(edit(path.join(r.dir, '.agent-tickets', 'notes', 'checkout.md'), { agent_id: 'a1', agent_type: 'agent-tickets:analyst' }), null);
  assert.equal(edit(path.join(r.dir, '.agent-tickets', 'notes', 'checkout.md')).permissionDecision, 'deny');
  // Another plugin's agent of the same name is not ours to guard.
  assert.equal(g({ agent_id: 'k1', agent_type: 'kerjaan2:worker', tool_name: 'Bash', tool_input: { command: 'git push' } }), null);
});

test('agent --hook: an Agent call naming a ticket is recorded; a SendMessage resumes the same agent', () => {
  const r = repo();
  const id = todo(r);
  const hook = (inp) => sh(r.dir, AGT, ['agent', '--hook'], { input: JSON.stringify({ cwd: r.dir, session_id: 's1', ...inp }) });
  let o = hook({ tool_name: 'Agent', tool_input: { subagent_type: 'agent-tickets:worker', prompt: `Ticket ${id}: write the DoD.` }, tool_response: { agentId: 'aw1', status: 'async_launched' } });
  assert.match(o.out, new RegExp(`RECORDED worker aw1 on ${id}`));
  assert.match(r.k('history', id).out, /agent role=worker agent=aw1 session=s1/);
  r.k('ask', id, 'apa?', { role: 'worker', agent: 'aw1' });
  r.k('answer', id, 'Q1', 'ini');
  assert.match(r.k('next').out, new RegExp(`DOD ${id} resume aw1`));
  o = hook({ tool_name: 'SendMessage', tool_input: { to: 'aw1', message: 'The owner answered Q1.' } });
  assert.match(o.out, /RECORDED worker aw1/);
  assert.match(r.k('next').out, new RegExp(`WAIT ${id} worker aw1`));
  assert.equal(hook({ tool_name: 'Agent', tool_input: { subagent_type: 'general-purpose', prompt: 'x' }, tool_response: 'agentId: zz9999' }).out, '');
});

test('labels read the working tree they run in: a ticket worktree sees its own labels', () => {
  const r = repo();
  const id = todo(r);
  const wt = started(r, id);
  fs.writeFileSync(path.join(wt, 'x.js'), c('Gap K7M2QX siapa yang boleh menghapus?') + '\n');
  assert.match(r.k('labels', { cwd: wt }).out, /MALFORMED x\.js:1/);
  assert.doesNotMatch(r.k('labels').out, /MALFORMED/);
});

test('labels and label-id work in a repo without a board', () => {
  const dir = tmpdir('agt-nb-');
  sh(dir, 'git', ['init', '-q']);
  fs.writeFileSync(path.join(dir, 'x.py'), c('Gap K7M2QX: siapa yang boleh menghapus?', '#') + '\n');
  assert.match(sh(dir, AGT, ['labels']).out, /QUEUE Gap K7M2QX x\.py:1/);
  assert.match(sh(dir, AGT, ['label-id']).out, /^[0-9A-HJKMNP-TV-Z]{6}\n$/);
});

// ----- labels (LBL-4..14, LBL-17) -----

test('labels: forms, duplicates, dangling references, the owner queue and debts due; label-id', () => {
  const r = repo();
  fs.writeFileSync(path.join(r.dir, 'a.js'), [
    c('Gap ABC123: refund dua kali?'),
    c('Decision QQQ234 (Assumption): harga termasuk pajak => ya. owner, 2026-12-13'),
    c('Recommendation RRR345: pakai cache (:ABC123)'),
    c('TechDebt Shortcut MS-2612131200: query lambat'),
    c('TechDebt Planned lapis-http: belum ada HTTP'),
    c('TechDebt besok saja'),
    c('Gap ABC123: dobel'),
    c('Assumption ZZZ999: lihat (:NXPE12)', '#'),
    'const Gap = 1; // biasa',
  ].join('\n') + '\n');
  fs.writeFileSync(path.join(r.dir, 'README.md'), '`Gap <id>: <pertanyaan>` hanya contoh\n');
  r.git('add', '-A');
  const o = r.k('labels');
  assert.equal(o.code, 1);
  assert.match(o.out, /^MALFORMED a\.js:6 TechDebt besok saja$/m);
  assert.match(o.out, /^DUPLICATE ABC123 at a\.js:1, a\.js:7$/m);
  assert.match(o.out, /^DANGLING \(:NXPE12\) at a\.js:8$/m);
  assert.doesNotMatch(o.out, /QQQ234/); // decided: not in the queue, not a duplicate
  assert.match(o.out, /^QUEUE Recommendation RRR345 a\.js:3/m);
  assert.match(o.out, /^QUEUE Assumption ZZZ999 a\.js:8/m);
  assert.match(o.out, /^DUE MS-2612131200 a\.js:4 TechDebt Shortcut MS-2612131200: query lambat$/m);
  assert.doesNotMatch(o.out, /README/);
  assert.match(r.k('labels', '--due', 'MS-0000000000').out, /^(?!.*DUE)/m);
  // the owner queue joins the numbered questions; a label answer leaves the queue
  const q = r.k('questions').out;
  const n = q.match(/^(\d+)\. Recommendation RRR345/m)[1];
  assert.match(r.k('answer', n, 'setuju pakai cache').out, /ANSWERED label RRR345/);
  assert.match(r.k('labels').out, /^ANSWERED Recommendation RRR345 a\.js:3: owner said "setuju pakai cache"/m);
  assert.doesNotMatch(r.k('questions').out, /RRR345/);
  const id = r.k('label-id').out.trim();
  assert.match(id, /^[0-9A-HJKMNP-TV-Z]{6}$/);
});

// ----- context (AGT-45..48) -----

test('context: measured from the last turn of a fake transcript; next retires an agent over the limit', () => {
  const r = repo({ context_window: 1000, context_limit: 60 });
  const dir = path.join(CLAUDE, 'projects', '-x-proj', 'sess1', 'subagents');
  fs.mkdirSync(dir, { recursive: true });
  const turn = (inp, cr, cc) => JSON.stringify({ type: 'assistant', message: { role: 'assistant', usage: { input_tokens: inp, cache_read_input_tokens: cr, cache_creation_input_tokens: cc, output_tokens: 50 } } });
  fs.writeFileSync(path.join(dir, 'agent-wsmall.jsonl'), [turn(10, 100, 0), turn(5, 300, 45)].join('\n') + '\n');
  fs.writeFileSync(path.join(dir, 'agent-wbig.jsonl'), [turn(100, 500, 100)].join('\n') + '\n');
  let o = r.k('context', 'wsmall');
  assert.equal(o.code, 0);
  assert.match(o.out, /^CONTEXT wsmall 35% \(350\/1000 tokens, limit 60%\) OK\nTRANSCRIPT \S+agent-wsmall\.jsonl\n$/);
  o = r.k('context', 'wbig');
  assert.equal(o.code, 3);
  assert.match(o.out, /CONTEXT wbig 70% .* RETIRE/);
  assert.equal(r.k('context', 'nobody').code, 2);
  const id = todo(r);
  r.k('agent', id, 'worker', 'wbig');
  r.k('agent', id, 'worker', 'wbig'); // recorded, then
  r.k('ask', id, 'apa?', { role: 'worker', agent: 'wbig' });
  r.k('answer', id, 'Q1', 'itu');
  o = r.k('next');
  assert.match(o.out, /RETIRE worker wbig: context 70% is over context_limit 60%/);
  assert.match(o.out, new RegExp(`DOD ${id} new \\(retired wbig\\)`));
});

// ----- lessons (REC-5..8) -----

test('lessons: workers add, the limit is checked, next asks the analyst to tidy', () => {
  const r = repo({ lessons_limit: 1 });
  assert.match(r.k('lessons', 'add', 'Tes yang membuka server harus menutupnya.', W).out, /ADDED lesson 1/);
  assert.equal(r.k('lessons', 'add', 'x', R).code, 6);
  assert.match(r.k('lessons', 'add', 'Jangan menebak port.', W).out, /LESSONS-FULL 2\/1/);
  assert.equal(r.k('lessons', 'check').code, 1);
  assert.match(r.k('lessons').out, /^1\. Tes yang membuka server harus menutupnya\.$/m);
  assert.match(r.k('next').out, /LESSONS-FULL 2\/1: ask the analyst to tidy/);
});

test('help: every command explains itself', () => {
  const r = repo();
  const list = r.k('help').out;
  for (const c of ['init', 'new', 'next', 'land', 'guard', 'context', 'questions', 'propose', 'dod-verdict', 'verdict', 'owner', 'amend']) {
    assert.match(list, new RegExp(`^${c} `, 'm'));
    assert.match(r.k(c, '--help').out, /^agt .*\nWho: /);
  }
});
