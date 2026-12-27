// The work stage: start, test, redproof, submit, verdict, land, fulltest.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import * as B from './board.mjs';
import * as T from './ticket.mjs';
import * as L from './labels.mjs';
import { stateOf, blockers, active, groupBusy, landQueue, debtOwed } from './state.mjs';
import { ownTicket } from './roles.mjs';
import { review, seal, sealFast, needReviewer, recordStop } from './cmd-dod.mjs';
import { sinceGreen, fastNearing } from './cmd-board.mjs';
import { isWave, labelsIn } from './wave.mjs';
import { runCommand, failureText, failingTests, rerunCommand, testEnv, limitMs, landFullRun } from './testrun.mjs';
import { die, git, gitTry, run, parseArgs, tail, globHit, shellQuote } from './util.mjs';

const say = (...lines) => console.log(lines.filter((l) => l !== null && l !== undefined && l !== '').join('\n'));
const EXCLUDE_BOARD = `:(exclude)${B.BOARD_DIR}`;

// ----- git helpers -----

// The content under test, as git sees it, with the board left out.
export function fingerprint(cwd, rev = 'HEAD', env) {
  const ls = run('git', ['ls-tree', rev], { cwd, env });
  if (ls.code !== 0) die(`could not fingerprint ${rev}: ${ls.err}`);
  const tree = ls.out.split('\n').filter((l) => l && !l.endsWith(`\t${B.BOARD_DIR}`));
  const r = run('git', ['mktree'], { cwd, env, input: tree.join('\n') + '\n' });
  if (r.code !== 0) die(`could not fingerprint ${rev}: ${r.err}`);
  return r.out;
}

// REC-3: the content a run saw, as the same kind of fingerprint: the files
// in dir as they are now (uncommitted changes included; ignored files and
// the board left out), through a throwaway index. A directory that is not
// the top of a git work tree (a reviewer's copy) is read on its own. Clean,
// it gives the fingerprint of its HEAD; a changed file gives another.
export function contentPrint(dir) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'agt-print-'));
  try {
    const top = gitTry(dir, 'rev-parse', '--show-toplevel');
    let env;
    if (top.code === 0 && fs.realpathSync(top.out) === fs.realpathSync(dir)) {
      env = { ...process.env, GIT_INDEX_FILE: path.join(tmp, 'index') };
      const idx = gitTry(dir, 'rev-parse', '--path-format=absolute', '--git-path', 'index').out;
      if (idx && fs.existsSync(idx)) fs.copyFileSync(idx, env.GIT_INDEX_FILE);
    } else {
      env = { ...process.env, GIT_DIR: path.join(tmp, 'git'), GIT_WORK_TREE: dir };
      if (run('git', ['init', '-q'], { cwd: dir, env }).code !== 0) return null;
    }
    if (run('git', ['add', '-A', '--', '.', `:(exclude)${B.BOARD_DIR}`], { cwd: dir, env }).code !== 0) return null;
    const tree = run('git', ['write-tree'], { cwd: dir, env });
    return tree.code === 0 ? fingerprint(dir, tree.out, env) : null;
  } catch {
    return null;
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

const dirt = (wt) => gitTry(wt, 'status', '--porcelain').out;

export function changedFiles(board, rev) {
  return gitTry(board.root, 'diff', '--name-only', '--no-renames', `${board.settings.main_branch}...${rev}`, '--', '.', EXCLUDE_BOARD).out.split('\n').filter(Boolean);
}

export const sensitive = (board, files) => files.filter((f) => board.settings.sensitive_paths.some((g) => globHit(g, f)));

// A worktree that leaves the board out: the board lives in the main tree only.
function addWorktree(board, dir, args, ticketId) {
  fs.mkdirSync(path.dirname(dir), { recursive: true });
  if (fs.existsSync(dir)) removeWorktree(board, dir);
  git(board.root, 'worktree', 'add', '-q', ...args.slice(0, -1), dir, args.at(-1));
  if (gitTry(dir, 'sparse-checkout', 'set', '--no-cone', '/*', `!/${B.BOARD_DIR}/`).code !== 0) fs.rmSync(path.join(dir, B.BOARD_DIR), { recursive: true, force: true });
  const setup = board.settings.worktree_setup;
  if (setup) {
    const r = run('sh', ['-c', setup], { cwd: dir, env: testEnv(board, { AGT_TICKET: ticketId || '', AGT_WORKTREE: dir }) });
    if (r.code !== 0) return `worktree_setup failed (exit ${r.code}): ${tail(r.out + '\n' + r.err, 8)}`;
  }
  return null;
}

function removeWorktree(board, dir) {
  if (gitTry(board.root, 'worktree', 'remove', '--force', dir).code !== 0) fs.rmSync(dir, { recursive: true, force: true });
  gitTry(board.root, 'worktree', 'prune');
}

// ----- start (LIFE-T12) -----

export function start(argv) {
  const { pos } = parseArgs(argv);
  const board = B.openBoard();
  const main = board.settings.main_branch;
  B.withLock(board, 'board', () => {
    const t = B.get(board, pos[0]);
    if (t.status !== 'todo' || !t.fm.ready) die(`${t.id} is ${t.status === 'todo' ? (stateOf(board, t).fast ? `not sealed yet: agt propose ${t.id}` : 'not ready: its DoD is not agreed yet') : `in ${t.status}`}; only a ready ticket starts (LIFE-T12)`);
    if (stateOf(board, t).ownerWait) die(`${t.id} waits for the owner (agt questions)`);
    const waits = blockers(board, t);
    if (waits.length) die(`${t.id} waits for ${waits.join(', ')} to land first (blocked_by, AGT-10)`);
    const mate = board.settings.mode === 'fast' ? groupBusy(board, t) : null;
    if (mate) die(`${t.id} waits for the worker of its group, which is on ${mate.id}: agt next names it when that one is handed over (MODE-15)`);
    const busy = active(board).filter((x) => x.id !== t.id).length;
    if (busy >= board.settings.max_parallel) die(`${busy} pieces of work are running and max_parallel is ${board.settings.max_parallel} (AGT-11); start it when one ends`);
    if (!B.mainHead(board)) die(`the main branch "${main}" does not exist; set main_branch in settings.json`);
    const wt = path.join(board.wtRoot, t.id);
    const branch = B.branchOf(t.id);
    const exists = gitTry(board.root, 'rev-parse', '--verify', '--quiet', `refs/heads/${branch}`).code === 0;
    const failed = addWorktree(board, wt, exists ? [branch] : ['-b', branch, main], t.id);
    if (failed) {
      removeWorktree(board, wt);
      if (!exists) gitTry(board.root, 'branch', '-D', branch);
      die(`${failed}. The worktree was removed; ${t.id} stays ready in todo.`);
    }
    const moved = B.intoNextWave(board, t);
    B.save(board, t, 'in_progress');
    B.log(board, t.id, 'start', { branch, base: git(board.root, 'rev-parse', '--short', main) });
    say(`STARTED ${t.id}`, `WORKTREE ${wt}`, `BRANCH ${branch}`, moved);
  });
}

// ----- running the ticket's tests -----

// Specific tests (named at submit, TEST-1) then fast tests, each a part.
function runParts(board, t, cwd, parts, label) {
  const results = [];
  for (const p of parts) {
    const r = runCommand(board, { cmd: p.command, cwd, name: `${t.id}-${label}-${p.kind}`, env: testEnv(board, { AGT_TICKET: t.id, AGT_WORKTREE: cwd }), meta: { ticket: t.id, kind: label, part: p.kind } });
    results.push({ ...p, ...r, failed: failingTests(r.output).map((f) => f.name) });
    if (r.exit !== 0) break;
  }
  return results;
}

function partsOf(board, specific, { only } = {}) {
  const parts = [];
  if (only !== 'fast' && specific && specific !== 'none') parts.push({ kind: 'specific', command: specific });
  if (only !== 'specific' && board.settings.fast_test_command) parts.push({ kind: 'fast', command: board.settings.fast_test_command });
  return parts;
}

function report(board, results) {
  const out = [];
  for (const r of results) {
    out.push(`${r.exit === 0 ? 'PASS' : 'FAIL'} ${r.kind} \`${r.command}\` ${r.seconds}s${r.exit === 0 ? '' : ` exit ${r.exit}`}`);
    if (r.exit !== 0) out.push(failureText(r));
    // SET-5: fast tests stay under the project's time threshold.
    // Assumption P0FFJH: a fast run over the threshold still runs and counts;
    // the tool only reports it as SLOW, for the foreman to bring up.
    if (r.kind === 'fast' && r.seconds > board.settings.fast_test_threshold_seconds) out.push(`SLOW fast tests took ${r.seconds}s, over fast_test_threshold_seconds ${board.settings.fast_test_threshold_seconds} (SET-5): tell the foreman`);
    else if (r.kind === 'fast') {
      const near = fastNearing(board);
      if (near) out.push(near);
    }
  }
  return out;
}


const logRun = (board, t, kind, counts, results, fp) => B.log(board, t.id, 'test', {
  kind, counts, fingerprint: fp || null, exit: results.find((r) => r.exit !== 0)?.exit ?? 0,
  parts: results.map((r) => ({ kind: r.kind, command: r.command, exit: r.exit, seconds: r.seconds, failed: r.failed.slice(0, 50), log: r.log, ...(r.timedOut ? { timedOut: true } : {}) })),
});

// TEST-15: a run stopped at the time limit is recorded on the ticket, and
// the second one since the owner last decided stops the ticket: it waits
// for the owner and uses no room. The lines say so to whoever ran it.
// Assumption WK2N7D: TEST-15. As kerjaan2 counted every run of a ticket
// that timed out, so does agent-tickets: the worker's and the reviewer's
// agt test, agt submit, and the run at land (whoever ran it); the full
// tests are the milestone's, not a ticket's, and never count.
function noteTimeouts(board, t, results, kind) {
  const r = results.find((x) => x.timedOut);
  if (!r) return [];
  const minutes = +(limitMs(board) / 60000).toFixed(2);
  B.log(board, t.id, 'timeout', { minutes, command: r.command, run: kind });
  const s = stateOf(board, B.get(board, t.id));
  const stopNow = s.stopped?.kind === 'timeout' && s.stopped.at === B.readLog(board, t.id).length - 1;
  if (stopNow) B.withLock(board, 'board', () => recordStop(board, t.id, `Stopped: its tests reached the time limit twice (last \`${r.command}\`, ${minutes} min)`));
  const looksPassed = /^# fail 0\s*$/m.test(r.output) || /\b0 failed\b|\ball tests passed\b/i.test(r.output);
  return [
    `TESTS TIMED OUT: \`${r.command}\` reached test_timeout_minutes (${minutes} min) and was stopped, with every process it started.`,
    looksPassed
      ? 'Its output says the tests passed, yet the run did not end: something it started (a server, a timer, an open handle, a child process) keeps it alive. Close it in the tests.'
      : 'Find what waits: a test that reads input, a server or watcher never closed, a loop with no limit.',
    s.owner === 'stopped'
      ? `STOPPED ${t.id}: time ${s.timeouts} since the owner last decided; the ticket is stopped and waits for the owner${kind === 'land' ? ' (agt questions)' : '. Report: STOPPED — its tests reached the time limit twice.'}`
      : kind === 'land'
        ? `It is recorded on ${t.id}; its worker looks into it before the tests run again: a second time stops the ticket for the owner.`
        : `It is recorded on ${t.id}. Look into it yourself before you run the tests again: a second time stops the ticket for the owner.`,
  ];
}

// Assumption EQ6TEW: OPEN-28. Every test run is written in the ticket log;
// only the full run at submit and the run at land have counts:true, and only
// those are trusted (TEST-7, REV-14).
export function test(argv) {
  const { pos, opt } = parseArgs(argv, { values: ['tests', 'dir'], bools: ['specific', 'fast', 'failed'] });
  const board = B.openBoard();
  const t = B.get(board, pos[0]);
  const s = stateOf(board, t);
  const cwd = opt.dir ? path.resolve(opt.dir) : B.worktreeOf(board, t.id) || die(`${t.id} has no worktree; give --dir <path>`);
  let parts;
  let kind = 'test';
  if (pos.length > 1) parts = [{ kind: 'own', command: pos.length === 2 ? pos[1] : pos.slice(1).map(shellQuote).join(' ') }];
  else if (opt.failed) {
    // TEST-6: the caller's own last failed run, never another agent's
    // (a reviewer's sabotage run fails on purpose).
    const me = B.caller();
    const last = B.readLog(board, t.id).filter((e) => e.event === 'test' && e.exit !== 0 && e.by === me).at(-1) || die(`${t.id} has no failed run of yours (${me}) to narrow`);
    const p = last.parts.find((x) => x.exit !== 0);
    parts = [{ kind: `rerun-${p.kind}`, command: rerunCommand(board, p.command, p.failed) }];
    kind = 'rerun';
  } else {
    const specific = opt.tests || s.specific;
    if (opt.specific && !specific) die('no specific tests are named yet: --tests "<command>"');
    parts = partsOf(board, specific, { only: opt.specific ? 'specific' : opt.fast ? 'fast' : null });
  }
  if (!parts.length) die('nothing to run: no specific tests named (--tests) and no fast_test_command in settings.json');
  const results = runParts(board, t, cwd, parts, kind);
  logRun(board, t, kind, false, results, contentPrint(cwd));
  say(...report(board, results), `NOT COUNTED: only the run at submit counts (TEST-7)`, ...noteTimeouts(board, t, results, kind));
  if (results.some((r) => r.exit !== 0)) process.exitCode = 1;
}

// ----- red-proof (REV-18) -----

// Assumption 5Z5MF0: the worker records its red-proof with agt redproof; it is
// due when the files changed on the branch match sensitive_paths, and one
// recorded since the ticket started counts.

export function redproof(argv) {
  const { pos } = parseArgs(argv);
  const board = B.openBoard();
  const text = T.oneLine(pos.slice(1).join(' ')) || die('usage: agt redproof <id> "<each guard broken on purpose, and the test that went red>"');
  B.withLock(board, 'board', () => {
    const t = B.get(board, pos[0]);
    ownTicket(board, t);
    if (stateOf(board, t).fast) die(`${t.id} is a fast ticket and needs none: agt submit ${t.id} (MODE-5)`);
    if (t.status !== 'in_progress') die(`${t.id} is in ${t.status}; red-proof is given before submit`);
    B.log(board, t.id, 'redproof', { text });
    say(`REDPROOF ${t.id} recorded`);
  });
}

// REV-24: documentation is a README, or a text document under the repo's
// docs/ folder. Not .mdx (it runs) and not .txt (lists of requirements).
const DOC = /(^|\/)README(\.(md|markdown|rst|adoc))?$|^docs\/.+\.(md|markdown|rst|adoc)$/i;

// REV-24: land sent a passed ticket back for a conflict in documentation
// only, and head is git's own merge of what would have landed and main,
// with hand changes in the conflicted files only, each still a plain file
// that holds something of the ticket's. Anything else is reviewed as before.
function docsOnlyMerge(board, wt, s, head) {
  const files = s.landBack?.files || [];
  const from = s.landBack?.tip;
  if (!files.length || !files.every((f) => DOC.test(f)) || !from) return false;
  if (gitTry(wt, 'merge-base', '--is-ancestor', from, head).code !== 0) return false;
  const main = gitTry(wt, 'merge-base', head, board.settings.main_branch).out;
  // main was not merged in: the conflict is still there.
  if (!main || main === gitTry(wt, 'merge-base', from, board.settings.main_branch).out) return false;
  // git's own merge is made in a throwaway worktree (git 2.38's merge-tree
  // --write-tree is not on every machine), with no recorded resolution
  // (rerere) replayed into it.
  const tmp = path.join(board.runs, `docs-merge-${path.basename(wt)}`);
  const own = ['-c', 'core.quotepath=false', '-c', 'rerere.enabled=false', '-c', 'rerere.autoupdate=false'];
  removeWorktree(board, tmp);
  try {
    if (gitTry(board.root, 'worktree', 'add', '-q', '--detach', tmp, from).code !== 0) return false;
    gitTry(tmp, ...own, '-c', 'user.name=agent-tickets', '-c', 'user.email=agent-tickets@localhost', 'merge', '--no-ff', '--no-commit', '-q', main);
    const unmerged = gitTry(tmp, ...own, 'diff', '--name-only', '--diff-filter=U');
    const conflicted = unmerged.out.split('\n').filter(Boolean);
    if (unmerged.code !== 0 || !conflicted.every((f) => DOC.test(f))) return false;
    if (gitTry(tmp, 'add', '-A').code !== 0) return false;
    const merged = gitTry(tmp, 'write-tree');
    if (merged.code !== 0) return false;
    // --ignore-submodules=none: no setting may hide a moved submodule.
    const diff = gitTry(wt, ...own, 'diff', '--raw', '--no-renames', '--ignore-submodules=none', merged.out, head, '--', '.', EXCLUDE_BOARD);
    if (diff.code !== 0) return false;
    const plain = diff.out.split('\n').filter(Boolean).every((line) => {
      const [meta, file] = line.split('\t');
      const [was, is] = meta.slice(1).split(' ');
      return conflicted.includes(file) && was === '100644' && is === '100644';
    });
    // A conflicted file left as one side has it lost the other side's text;
    // one still holding conflict markers was never resolved.
    const blob = (rev, f) => gitTry(wt, 'rev-parse', `${rev}:${f}`).out;
    return plain && conflicted.every((f) => blob(head, f) !== blob(main, f) && blob(head, f) !== blob(from, f)
      && !/^(<{7}|>{7})( |$)/m.test(gitTry(wt, 'cat-file', 'blob', `${head}:${f}`).out));
  } finally {
    removeWorktree(board, tmp);
  }
}

// ----- submit (LIFE-T14, LIFE-T18, DOD-25, TEST-3) -----

export function submit(argv) {
  const { pos, opt } = parseArgs(argv, { values: ['tests'] });
  const board = B.openBoard();
  let t = B.get(board, pos[0]);
  ownTicket(board, t);
  let s = stateOf(board, t);
  if (t.status !== 'in_progress') die(`${t.id} is in ${t.status}; submit hands over a ticket in in_progress`);
  if (s.ownerWait) die(`${t.id} waits for the owner (${s.ownerWait}); it is handed over after the answer${s.fast ? '' : ' (DOD-18)'}`);
  const wt = B.worktreeOf(board, t.id) || die(`${t.id} has no worktree`);
  const d = dirt(wt);
  if (d) die(`the worktree holds uncommitted or untracked files; commit them on the branch, or add run output to .gitignore:\n${tail(d, 12)}`);
  const head = git(wt, 'rev-parse', 'HEAD');
  if (head === git(board.root, 'merge-base', board.settings.main_branch, head)) die(`${t.id}: nothing is committed on its branch yet`);
  // DOD-25: the tool refuses a hand-over whose contract changed without
  // the owner's amend.
  const print = T.sealPrint(t);
  if (!s.seal) die(`${t.id} has no seal on record; its DoD was never agreed`);
  if (print !== s.seal && !s.amendOpen) die(`REFUSED ${t.id}: the ticket contract changed after the seal (${s.seal} → ${print}) without the owner's amend. Restore it, or the foreman brings the change to the owner (agt amend) (DOD-25)`);
  // 333KEH: an amended DoD is agreed by the reviewer before the work goes on.
  if (s.amendOpen && s.dodReviewed) die(`${t.id} was amended by the owner: propose the amended DoD first (agt propose ${t.id}); where it has a reviewer, the reviewer agrees it before the work is handed over (DOD-21, DOD-23)`);
  if (!T.section(t, 'Handoff')) die(`no Handoff: agt write ${t.id} Handoff "<what changed, and what must not break>" (TKT-11)`);
  // Assumption R2JQ0V: the worker names the ticket's specific tests at submit
  // (--tests "<command>", or none); the command is kept in the ticket log and
  // used again at later submits and at land.
  const specific = opt.tests || s.specific || die('name the specific tests of this ticket: --tests "<command>" (or --tests none) (TEST-1)');
  if (opt.tests && opt.tests !== s.specific) B.log(board, t.id, 'tests', { command: opt.tests });
  // REV-18, REV-20: the change itself decides whether red-proof is due; never
  // on a fast ticket (MODE-5).
  const files = changedFiles(board, head);
  const hot = sensitive(board, files);
  if (hot.length && !s.fast && s.redproofAt < s.startAt) die(`${t.id} touches sensitive paths (${hot.slice(0, 5).join(', ')}): prove each guard can go red first, then agt redproof ${t.id} "<guards broken, tests red>" (REV-18)`);
  const parts = partsOf(board, specific);
  // MODE-8: with no reviewer the tests decide, so there is a test to run.
  if (!parts.length && s.fast) die(`${t.id} names no test, and its test decides: name one with --tests "<command>" (MODE-8)`);
  const results = parts.length ? runParts(board, t, wt, parts, 'submit') : [];
  const fp = fingerprint(wt);
  logRun(board, t, 'submit', true, results, fp);
  const out = report(board, results);
  if (results.some((r) => r.exit !== 0)) {
    const late = noteTimeouts(board, t, results, 'submit');
    say(...out, `NOT SUBMITTED ${t.id}: ${late.length ? 'nothing was handed over' : `fix, commit, and submit again; rerun only the failing tests meanwhile (agt test ${t.id} --failed)`}`, ...late,
      late.length ? null : fastStuck(board, t));
    process.exitCode = 1;
    return;
  }
  B.withLock(board, 'board', () => {
    t = B.get(board, t.id);
    s = stateOf(board, t);
    if (s.amendOpen) s.fast ? sealFast(board, t) : seal(board, t, 'amend');
    delete t.sections['Pause note']; // the job it spoke of is handed over (AGT-56)
    if (!s.reviewed) {
      // LIFE-T18, DOD-28: without a reviewer the tests decide, and the ticket is passed at once.
      t.fm.passed = true;
      review(t, `Passed on its tests${s.fast ? ' (fast mode)' : `, no reviewer${s.quick ? ` (${s.quick} mode)` : ''}`}, at ${head.slice(0, 7)}`, results.map((r) => `${r.kind}: \`${r.command}\` green`));
      B.save(board, t, 'review');
      B.log(board, t.id, 'submit', { commit: head, files: files.length, passed: true });
      return say(...out, `SUBMITTED ${t.id} at ${head.slice(0, 7)}`, s.fast ? `PASSED ${t.id}: its tests are green; the foreman lands it` : `PASSED ${t.id}: no reviewer, its tests decide (DOD-28); the foreman lands it`);
    }
    if (!s.amendOpen && s.afterLandBack && s.backKind === 'conflict' && docsOnlyMerge(board, wt, s, head)) {
      t.fm.passed = true;
      review(t, `Passed again at ${head.slice(0, 7)}: land's conflict was in documentation only (REV-24)`, results.map((r) => `${r.kind}: \`${r.command}\` green`));
      B.save(board, t, 'review');
      B.log(board, t.id, 'submit', { commit: head, files: files.length, passed: true, docsConflict: true });
      return say(...out, `SUBMITTED ${t.id} at ${head.slice(0, 7)}`, `PASSED ${t.id}: the conflict was in documentation only, no new review (REV-24); the foreman lands it`);
    }
    B.save(board, t, 'review');
    B.log(board, t.id, 'submit', { commit: head, files: files.length });
    say(...out, `SUBMITTED ${t.id} at ${head.slice(0, 7)}`, 'Commit nothing more on the branch: what is not handed over is never passed (REV-22)', `REVIEW ${t.id}: waits for its reviewer${hot.length ? ` (sensitive paths: sabotage check, REV-19)` : ''}`);
  });
}

// MODE-8: said to the worker itself, the moment it is true.
function fastStuck(board, t) {
  const s = stateOf(board, t);
  return s.fast && s.stuck ? `${s.stuckWhy === 'the same failure three times' ? 'SAME FAILURE THREE TIMES' : 'SIX FAILED HAND-OVERS'} on ${t.id}: stop here. Commit what you have, report NOT-DONE with what fails, and end (MODE-8)` : null;
}

// ----- verdict (LIFE-T15, LIFE-T16, LIFE-T17, REV-1, REV-13) -----

const GROUNDS = /^(done-when:\d+|out-of-scope|regression|claude-md|dod)$/;
// MODE-9: two more, only while the backend is a mock.
const PROTOTYPE_GROUNDS = /^(visibility|rule-in-mock)$/;

export function verdict(argv) {
  const { pos, all, opt } = parseArgs(argv, { values: ['note', 'grounds'] });
  const board = B.openBoard();
  const result = pos[1];
  if (!['pass', 'reject'].includes(result)) die('usage: agt verdict <id> pass|reject --note "<evidence>" [--note ...] [--grounds done-when:2,out-of-scope,regression,claude-md]');
  const notes = (all.note || []).map(T.oneLine).filter(Boolean);
  if (!notes.length) die('a verdict carries its evidence: --note "<what you ran and saw>" (REV-8)');
  const grounds = String(opt.grounds || '').split(',').map((g) => g.trim()).filter(Boolean);
  B.withLock(board, 'board', () => {
    const t = B.get(board, pos[0]);
    const s = stateOf(board, t);
    needReviewer(board, t, s);
    if (t.status !== 'review' || t.fm.passed || s.ownerWait) die(`${t.id} waits for no verdict (${t.status}${t.fm.passed ? ', passed' : ''}${s.ownerWait ? `, owner:${s.ownerWait}` : ''})`);
    if (result === 'reject') {
      // REV-1: only the DoD is grounds for rejection.
      const prototype = board.settings.prototype && board.settings.mode !== 'safe';
      if (!grounds.length || grounds.some((g) => !GROUNDS.test(g) && !(prototype && PROTOTYPE_GROUNDS.test(g)))) die(`a rejection cites the DoD (REV-1): --grounds with one or more of done-when:<n>, out-of-scope, regression, claude-md (and dod, for a raised light ticket)${prototype ? '; visibility, rule-in-mock (a prototype, MODE-9)' : ''}`);
      const n = (T.section(t, 'Done when').match(/^\s*[-*] \[[ xX]\]/gm) || []).length;
      for (const g of grounds) if (/^done-when:/.test(g) && (Number(g.split(':')[1]) < 1 || Number(g.split(':')[1]) > n)) die(`Done when has ${n} lines; ${g} is not one of them`);
      if (grounds.includes('dod') && !s.raised) die('dod is grounds only for a ticket raised at land (its DoD was never agreed by a reviewer)');
    }
    const wt = B.worktreeOf(board, t.id) || die(`${t.id} has no worktree`);
    // REV-12: the review changes nothing; REV-13: its own commits add labels only.
    const d = dirt(wt);
    if (d) die(`the worktree changed during the review; restore it, or commit only label comments:\n${tail(d, 8)}`);
    let head = git(wt, 'rev-parse', 'HEAD');
    // REV-22: commits after the hand-over that add more than labels were never
    // handed over. Nothing passes on them: a pass sends the ticket back to be
    // handed over again. A rejection sends it back anyway, so it is recorded,
    // at the commit handed over: the next round judges every commit since.
    const unhanded = s.submitted && head !== s.submitted ? L.nonLabelChanges(wt, s.submitted, head) : [];
    if (unhanded.length && result === 'pass') {
      B.save(board, t, 'in_progress');
      B.log(board, t.id, 'resubmit', { since: s.submitted, commit: head });
      process.exitCode = 3;
      return say(`NO VERDICT ${t.id}: its branch changed after it was handed over beyond label comments (REV-13, REV-22):`, ...unhanded.slice(0, 8),
        `BACK ${t.id} in_progress: its worker ${s.worker || ''} hands it over again (agt next: WORK), then the review goes on; this round is not counted. Report that, and end.`);
    }
    if (unhanded.length) head = s.submitted;
    const round = s.rounds + 1;
    if (result === 'pass') {
      t.fm.passed = true;
      review(t, `Round ${round} at ${head.slice(0, 7)}: passed`, notes);
      B.save(board, t);
      B.log(board, t.id, 'verdict', { result, round, commit: head, notes });
      return say(`PASSED ${t.id} round ${round}: the foreman lands it`);
    }
    review(t, `Round ${round} at ${head.slice(0, 7)}: rejected (${grounds.join(', ')})`, notes);
    B.log(board, t.id, 'verdict', { result, round, commit: head, grounds, notes });
    const after = stateOf(board, t);
    const note = unhanded.length ? `NOTE ${t.id}: its branch also has commits that were never handed over; they are judged only after the next submit (REV-22)` : null;
    if (after.ownerWait) {
      B.save(board, t);
      return say(note, after.owner === 'raised-dod'
        ? `OWNER ${t.id} raised-dod: the DoD of this ticket raised at land is disputed; the owner keeps it or amends it`
        : `OWNER ${t.id} rejections: rejected twice; the owner chooses retry-same, retry-new or accept (REV-4, REV-21)`);
    }
    B.save(board, t, 'in_progress');
    say(`REJECTED ${t.id} round ${round} (${after.rejections}/2): back in in_progress for its worker ${s.worker || ''}`.trim(),
      note);
  });
}

// ----- land (LIFE-T19, LIFE-T20, LIFE-T21, LIFE-8, LIFE-9) -----

// Assumption TF14KQ: OPEN-18. Work that goes back to its worker (a rejection,
// a failed land, an amend) goes back to in_progress, for the same worker.
function landBack(board, t, why, extra = {}) {
  B.withLock(board, 'board', () => {
    const fresh = B.get(board, t.id);
    B.save(board, fresh, 'in_progress');
    B.log(board, t.id, 'land-back', { why, ...extra });
  });
  process.exitCode = 3;
}

const hold = (msg) => {
  say(`HOLD ${msg}`);
  process.exitCode = 4;
};

// Assumption YQDTWG: land tests the merged content in a temporary worktree
// (main merged into the ticket's branch, detached), then merges the branch
// into main in the main tree only when git's merge there gives exactly the
// content that was tested. The board's changes go into the same commit.
// A ticket sent back by land is resubmitted, and a reviewed ticket then
// gets a new review round, which is not a rejection.
export function land(argv) {
  const { pos } = parseArgs(argv);
  const board = B.openBoard();
  const main = board.settings.main_branch;
  let reached = null;
  let full = null;
  B.withLock(board, 'land', () => {
    const q = landQueue(board);
    const named = pos[0] ? B.get(board, pos[0]) : null;
    if (named && named.status === 'review' && named.fm.passed && debtOwed(board, named, stateOf(board, named))) return hold(`${named.id}: accepted as is, its TechDebt Shortcut labels are not on its branch yet; its worker writes them first (agt next: DEBT)`);
    if (!q.length) return say('NOTHING to land');
    const front = q[0].t;
    const t = named || front;
    if (t.status === 'done') return say(`${t.id} has already landed`);
    if (t.status !== 'review' || !t.fm.passed) die(`${t.id} is in ${t.status}${t.status === 'review' ? ', not passed' : ''}; only a passed ticket lands (TKT-16)`);
    if (t.id !== front.id) {
      say(`WAITING ${t.id}: ${front.id} is first in the land queue (LIFE-8)`);
      process.exitCode = 5;
      return;
    }
    const s = stateOf(board, t);
    if (!s.sealOk && !s.amendOpen) return hold(`${t.id}: its contract changed after the seal without the owner's amend (DOD-25)`);
    if (gitTry(board.root, 'symbolic-ref', '--short', 'HEAD').out !== main) return hold(`the main tree is not on ${main}`);
    const busy = B.gitBusy(board.root);
    if (busy) return hold(busy);
    const mainDirt = gitTry(board.root, 'status', '--porcelain', '--untracked-files=no', '--', '.', EXCLUDE_BOARD).out;
    if (mainDirt) return hold(`the main tree has changes outside the board; commit or stash them first:\n${tail(mainDirt, 6)}`);
    const branch = B.branchOf(t.id);
    const tip = gitTry(board.root, 'rev-parse', '--verify', '--quiet', branch).out || die(`${t.id} has no branch ${branch}`);
    // TNRCT4: after an accept, the worker's commit of debt labels lands too.
    const labelsOnly = s.accepted && s.judged && tip !== s.judged && !L.nonLabelChanges(board.root, s.judged, tip).length;
    if (s.judged && tip !== s.judged && !labelsOnly) {
      landBack(board, t, `its branch changed after it ${s.accepted ? 'was accepted' : 'passed'} (${s.judged.slice(0, 7)} → ${tip.slice(0, 7)})`, { kind: s.accepted ? 'changed-after-accept' : 'changed', since: s.judged });
      return say(`BACK ${t.id}: its branch changed after it passed; nothing lands that was not judged. Its worker submits again`);
    }
    // DOD-29, LIFE-T21: the files really changed decide whether a light ticket gets a reviewer.
    const files = changedFiles(board, tip);
    const hot = sensitive(board, files);
    // MODE-5: without a reviewer, sensitive paths raise any ticket; the number
    // of files raises a light one only. Nothing raises a fast ticket.
    if (!s.reviewed && !s.fast && !s.everRaised && !s.removed && (hot.length || (t.fm.light && files.length > board.settings.light_max_files))) {
      const why = hot.length ? `it touches sensitive paths (${hot.slice(0, 3).join(', ')})` : `it changes ${files.length} files, over light_max_files ${board.settings.light_max_files}`;
      B.withLock(board, 'board', () => {
        const fresh = B.get(board, t.id);
        fresh.fm.passed = false;
        review(fresh, `Raised at land: ${why}; a reviewer judges the DoD and the result together (DOD-29)`);
        B.save(board, fresh);
        B.log(board, t.id, 'raise', { why, files: files.length });
      });
      say(`RAISED ${t.id}: ${why}; it stays in review and gets a reviewer, who judges the DoD and the result together (DOD-29)`);
      process.exitCode = 3;
      return;
    }
    // LIFE-9: specific and fast tests on exactly the merged content.
    const tmp = path.join(board.runs, `land-${t.id}`);
    const setupFailed = addWorktree(board, tmp, ['--detach', tip], t.id);
    if (setupFailed) {
      removeWorktree(board, tmp);
      return hold(`${t.id}: ${setupFailed}`);
    }
    let tested;
    let ran = '';
    try {
      if (gitTry(tmp, 'merge-base', '--is-ancestor', main, 'HEAD').code !== 0) {
        const m = gitTry(tmp, '-c', 'user.name=agent-tickets', '-c', 'user.email=agent-tickets@localhost', 'merge', '--no-edit', '-q', main);
        if (m.code !== 0) {
          const conflicts = gitTry(tmp, 'diff', '--name-only', '--diff-filter=U').out.split('\n').filter(Boolean);
          gitTry(tmp, 'merge', '--abort');
          landBack(board, t, 'conflict', { kind: 'conflict', conflict: true, files: conflicts, since: s.judged, tip });
          return say(`BACK ${t.id} conflict with ${main} in ${conflicts.join(', ') || '(see git)'}: its worker ${s.worker || ''} merges ${main} into its branch, resolves, and submits again (LIFE-T20)`);
        }
      }
      tested = fingerprint(tmp);
      const counted = B.readLog(board, t.id).filter((e) => e.event === 'test' && e.counts).at(-1);
      const parts = partsOf(board, s.specific);
      // Assumption 3D3MCS: LIFE-9, TEST-4. Land does not run the specific and
      // fast tests again when the last counted run (at submit, or an earlier
      // land) passed the same commands on content with the same fingerprint:
      // the git tree of every tracked file but the board, so the merged
      // content is byte for byte the content that run tested. Untracked and
      // ignored files (installed dependencies) are not part of it. Any other
      // difference (main moved, a reviewer's label commit) runs them.
      const same = counted && counted.exit === 0 && counted.fingerprint === tested && JSON.stringify(counted.parts.map((p) => p.command)) === JSON.stringify(parts.map((p) => p.command));
      if (same) ran = 'tests carried from the counted run on byte-identical content';
      else if (parts.length) {
        const results = runParts(board, t, tmp, parts, 'land');
        logRun(board, t, 'land', true, results, tested);
        if (results.some((r) => r.exit !== 0)) {
          const late = noteTimeouts(board, t, results, 'land');
          landBack(board, t, 'red', { kind: 'red', files: [], since: s.judged });
          return say(...report(board, results), `BACK ${t.id}: the tests are red on the merged content; its worker ${s.worker || ''} fixes it (LIFE-T20)`, ...late);
        }
        ran = results.map((r) => `${r.kind} green`).join(', ');
      }
      // Assumption J4YR8C: §123, TEST-8, LIFE-T19. The landing of a
      // milestone's last open ticket runs the full tests on the merged
      // content, in this same copy and under the land lock, before the
      // ticket is recorded done; meanwhile the run's marker
      // (runs/land-<id>-fulltest.running) says "landing · full tests
      // running". Green or red, the ticket then lands (red: bugs, TEST-10,
      // TEST-14); a run cut short (timeout) is not recorded, so agt next
      // says FULLTESTS as when no run happened.
      const ms = B.milestones(board).find((x) => x.id === t.fm.milestone);
      const completes = ms && ms.tickets.every((x) => x.id === t.id || x.status === 'done');
      // MODE-12: a wave runs them once, after its sweep.
      if (completes && board.settings.full_test_command && !isWave(board, ms)) {
        full = runCommand(board, { cmd: board.settings.full_test_command, cwd: tmp, name: landFullRun(t.id), meta: { milestone: ms.id, kind: 'fulltest', landing: t.id } });
      }
    } finally {
      removeWorktree(board, tmp);
    }
    // MODE-14: a wave's report names the assumptions and release debts its tickets brought in.
    const added = board.settings.mode === 'fast' ? labelsIn(board, `${main}...${tip}`) : { assumptions: [], debts: [] };
    // AQ1K08: the merge into main and its commit run under the board lock,
    // so no board commit runs in the main tree meanwhile.
    let before;
    const refused = B.withLock(board, 'board', () => {
      before = git(board.root, 'rev-parse', 'HEAD');
      const m = gitTry(board.root, 'merge', '--no-ff', '--no-commit', branch);
      const abort = () => gitTry(board.root, 'merge', '--abort');
      if (m.code !== 0) {
        abort();
        return `git refused the merge into ${main}: ${tail(m.err || m.out, 3)}`;
      }
      if (fingerprint(board.root, git(board.root, 'write-tree')) !== tested) {
        abort();
        return `the merge into ${main} would not be the content that was tested; run agt land again`;
      }
      try {
        const fresh = B.get(board, t.id);
        B.save(board, fresh, 'done');
        B.log(board, t.id, 'land', { files, ...(full ? { fulltests: { exit: full.timedOut ? 'timeout' : full.exit, seconds: full.seconds } } : {}) });
        B.boardLog(board, 'land', { id: t.id, milestone: fresh.fm.milestone, files, ...(added.assumptions.length ? { assumptions: added.assumptions } : {}), ...(added.debts.length ? { debts: added.debts } : {}) });
        git(board.root, 'add', '-A', '--', B.BOARD_DIR);
        const c = gitTry(board.root, 'commit', '-q', '-m', `agt land ${t.id}: ${t.title}`);
        if (c.code !== 0) throw new Error(c.err || c.out);
      } catch (e) {
        gitTry(board.root, 'reset', '-q', '--', B.BOARD_DIR);
        abort();
        const fresh = B.get(board, t.id);
        fresh.fm.passed = true;
        B.save(board, fresh, 'review');
        return `the land commit failed and was taken back: ${tail(e.message, 3)}`;
      }
      return null;
    });
    if (refused) return hold(refused);
    const hash = git(board.root, 'rev-parse', '--short', 'HEAD');
    const wt = B.worktreeOf(board, t.id);
    if (wt) removeWorktree(board, wt);
    gitTry(board.root, 'branch', '-D', branch);
    const out = [`LANDED ${t.id} at ${hash} (${files.length} files${ran ? `; ${ran}` : ''})`];
    // LBL-23, AGT-F11: business assumptions that entered main are reported.
    const ms = B.milestones(board).find((x) => x.id === t.fm.milestone);
    const wave = ms && isWave(board, ms);
    // A ticket that landed in a closed wave is in no report any more.
    for (const a of labelsIn(board, before, 'HEAD').assumptions) out.push(`ASSUMPTION ${a.id} ${a.file}: ${a.text} — ${wave && !ms.passed ? 'it goes into the report of the wave (MODE-14)' : 'report it to the owner (LBL-23)'}`);
    if (ms?.reached && wave) out.push(ms.passed ? null : `WAVE-LANDED ${ms.id}: every ticket of the wave is in main; agt next says what closes it`);
    else if (ms?.reached) {
      reached = ms.id;
      out.push(`MILESTONE-REACHED ${ms.id}: every ticket is done; ${full ? 'its full tests ran on the merged content before it landed' : 'full tests run now'}, then the milestone gate (MIL-12, TEST-8, §123)`);
      if (full?.timedOut) out.push(failureText(full), `FULLTESTS ${ms.id}: the full run was cut short; run agt fulltest ${ms.id}`);
      else if (full) {
        const head = git(board.root, 'rev-parse', 'HEAD');
        B.boardLog(board, 'fulltest', { milestone: ms.id, commit: head.slice(0, 12), exit: full.exit, seconds: full.seconds, log: full.log });
        out.push(...fullLines(full, head, ms.id));
      }
    }
    say(...out);
  }, 3 * 3600 * 1000);
  // TEST-8: without a full_test_command the landing runs none (§123).
  if (reached && !full && !board.settings.full_test_command) say(`FULLTESTS ${reached}: settings.json has no full_test_command; set it, then agt fulltest ${reached}`);
}

// ----- fulltest (TEST-8..13, LIFE-T24) -----

export function fulltest(argv) {
  const { pos, opt } = parseArgs(argv, { bools: ['since'] });
  const board = B.openBoard();
  if (opt.since) {
    const since = sinceGreen(board);
    return say(...since.map((e) => `LANDED ${e.id} ${e.t} ${(e.files || []).join(' ')}`), `SINCE-GREEN ${since.length}`);
  }
  if (!board.settings.full_test_command) die('settings.json has no full_test_command');
  const ms = pos[0] || B.milestones(board).find((m) => m.reached && !m.passed)?.id || null;
  const r = runFull(board, ms);
  say(...r.lines);
  if (r.exit !== 0) process.exitCode = 1;
}

// One full run on the head of main, in a temporary copy, recorded on the
// board log (TEST-8, TEST-13); the lines say what follows.
export function runFull(board, ms) {
  const cmd = board.settings.full_test_command;
  const head = B.mainHead(board) || die(`no branch ${board.settings.main_branch}`);
  const tmp = path.join(board.runs, 'fulltest');
  const failed = addWorktree(board, tmp, ['--detach', head]);
  if (failed) {
    removeWorktree(board, tmp);
    die(failed);
  }
  let r;
  try {
    r = runCommand(board, { cmd, cwd: tmp, name: 'fulltest', meta: { milestone: ms || null, kind: 'fulltest' } });
  } finally {
    removeWorktree(board, tmp);
  }
  B.boardLog(board, 'fulltest', { milestone: ms || undefined, commit: head.slice(0, 12), exit: r.exit, seconds: r.seconds, log: r.log });
  return { lines: fullLines(r, head, ms, { cur: ms ? null : B.currentMilestone(board)?.id, fast: board.settings.mode === 'fast', wave: B.milestones(board).some((m) => m.id === ms && isWave(board, m)) }), exit: r.exit };
}

// MIL-18 (§124): the bug tickets of a run at a gate go into that
// milestone; of a run between gates, into the milestone in progress (where
// the tickets that landed belong); with none in progress, into backlog, and
// the foreman offers the owner a milestone.
function fullLines(r, head, ms, { cur = null, wave = false, fast = false } = {}) {
  const out = [`FULLTESTS ${r.exit === 0 ? 'PASS' : 'FAIL'} at ${head.slice(0, 7)} ${r.seconds}s${ms ? ` milestone ${ms}` : ''}`];
  // MODE-12: the errors of a wave go, with what is broken on the screen, to the agent that tries it.
  if (wave) return [...out, r.exit === 0 ? null : failureText(r, 30), `NEXT agt next: the wave is tried from the screen${r.exit === 0 ? '' : '; that agent writes one bug ticket per error, in the next wave'}`];
  if (fast && !ms) return [...out, r.exit === 0 ? null : failureText(r, 30), r.exit === 0 ? null : 'BUGS the analyst writes one bug ticket per error (job bugs), in the next wave (--milestone next)'];
  const where = ms ? `, in milestone ${ms}` : cur ? `, in milestone ${cur} (the milestone in progress)` : ', into backlog: no milestone is in progress, so the foreman offers the owner one (MIL-8)';
  if (r.exit !== 0) out.push(failureText(r, 30), `BUGS the analyst writes one bug ticket per error, with the failing command and its output as How to reproduce${where} (TEST-10, MIL-10, MIL-18)`);
  else if (ms) out.push(`GATE ${ms}: the foreman opens the milestone gate with the owner (agt milestone show ${ms})`);
  return out;
}
