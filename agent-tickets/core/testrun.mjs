// Running test commands (chapter 6): every run has a time limit, its output
// goes to a file under the board's runs/, and a failed run names its
// failing tests and their errors (TEST-5).
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { die, shellQuote, tail } from './util.mjs';
import { caller } from './board.mjs';

export const limitMs = (board) => Math.min(board.settings.test_timeout_minutes * 60000, Number(process.env.AGT_TEST_TIMEOUT_SECONDS) * 1000 || Infinity);

// The project's tests are not the agent's: the role is left out of their
// environment, so a test suite that calls agt itself is not refused.
export function testEnv(board, extra = {}) {
  const env = { ...process.env, AGT_MAIN_TREE: board.root, ...extra };
  // NODE_TEST_CONTEXT would make a project's `node --test` report to a
  // parent test runner instead of exiting with its own result.
  for (const k of ['AGT_ROLE', 'AGT_AGENT', 'NODE_TEST_CONTEXT']) delete env[k];
  return env;
}

// Assumption YEGFBK: while a run is going, runs/<name>.running holds what
// it is (ticket or milestone, kind, part, command, the pid of the agt that
// runs it, who started it, when, its log) for the viewer (F28). It is
// removed when the run ends, also after a timeout; one left behind by an
// agt that was killed names a dead pid and is ignored by its readers.
export const MARK = '.running';

export function runCommand(board, { cmd, cwd, name, env = testEnv(board), meta = {} }) {
  fs.mkdirSync(board.runs, { recursive: true });
  const outFile = path.join(board.runs, `${name}.log`);
  const mark = path.join(board.runs, `${name}${MARK}`);
  const fd = fs.openSync(outFile, 'w');
  const t0 = Date.now();
  try {
    fs.writeFileSync(mark, JSON.stringify({ ...meta, command: cmd, pid: process.pid, by: caller(), started: t0, log: outFile }));
  } catch {}
  // TechDebt Planned process-groups: a test that leaves a server running is
  // killed with its group after the run, but a run that forks into a new
  // session survives it.
  let r;
  try {
    r = spawnSync('sh', ['-c', cmd], { cwd, env, stdio: ['ignore', fd, fd], timeout: limitMs(board), killSignal: 'SIGKILL', detached: true });
  } finally {
    fs.closeSync(fd);
    fs.rmSync(mark, { force: true });
  }
  if (r.pid) {
    try {
      process.kill(-r.pid, 'SIGKILL');
    } catch {}
  }
  const timedOut = r.error?.code === 'ETIMEDOUT' || (r.signal === 'SIGKILL' && Date.now() - t0 >= limitMs(board) - 50);
  const exit = timedOut ? 124 : r.status ?? 1;
  return { exit, timedOut, seconds: Math.round((Date.now() - t0) / 100) / 10, output: fs.readFileSync(outFile, 'utf8'), log: outFile, command: cmd };
}

// Failing tests by name, from TAP (node --test writing to a file), the spec
// reporters (✖), and jest/vitest (✕ ×). Each with the first line of its error.
export function failingTests(output) {
  const out = [];
  const seen = new Set();
  const lines = output.split('\n');
  lines.forEach((line, i) => {
    let m = line.match(/^\s*not ok \d+ - (.+?)(?:\s+#\s*(?:TODO|SKIP).*)?$/);
    if (m && /#\s*(TODO|SKIP)/i.test(line)) return;
    if (!m) m = line.match(/^\s*[✖✕×] (.+?)(?: \([\d.]+m?s\))?$/);
    if (!m || /^failing tests:?$/i.test(m[1])) return;
    const name = m[1].trim();
    if (seen.has(name)) return;
    seen.add(name);
    let error = '';
    for (const l of lines.slice(i + 1, i + 25)) {
      const em = l.match(/^\s+error: (.+)$/) || l.match(/^\s+(\w*Error\b.*)$/);
      if (em) {
        error = em[1].replace(/^['|>-]+\s*|'$/g, '').trim();
        break;
      }
      if (/^\s*(not )?ok \d+/.test(l)) break;
    }
    out.push({ name, error });
  });
  // A suite that failed because a test inside it failed is not a test of its own.
  return out.filter((f) => !/^\d+ subtests? failed$/.test(f.error));
}

// Counting a run's output line by line while it grows, for the viewer's
// test drawer: passed, failed, skipped and todo so far, and the failing
// tests (with the first line of their error) as failingTests names them,
// from TAP (`ok N - ...`, `not ok N - ...`, # SKIP, # TODO), the spec
// reporters (✔ ✖ ﹣) and jest/vitest (✓ ✕ ×). A suite is not a test: TAP
// marks it `type: 'suite'` after its line, the spec reporter opens it with
// ▶. The summary a runner prints at the end (`# pass 11`, `ℹ pass 11`,
// `Tests: 1 failed, 11 passed`) replaces the counts. `c` is a plain object
// kept by the caller between calls; feed it whole lines only.
export const newCount = () => ({ passed: 0, failed: 0, skipped: 0, todo: 0, failing: [], summary: null, last: null, pending: null, suites: [], failList: false });
const FAILING_MAX = 200;
export function countLines(c, lines) {
  for (const line of lines) {
    // the error of the failure named last (failingTests: within 25 lines, before the next test)
    if (c.pending) {
      const em = line.match(/^\s+error: (.+)$/) || line.match(/^\s+(\w*Error\b.*)$/);
      if (em) {
        const f = c.pending.f;
        f.error = em[1].replace(/^['|>-]+\s*|'$/g, '').trim();
        if (/^\d+ subtests? failed$/.test(f.error) && c.failing.includes(f)) c.failing.splice(c.failing.indexOf(f), 1);
        c.pending = null;
      } else if (/^\s*(not )?ok \d+/.test(line) || --c.pending.left <= 0) c.pending = null;
    }
    if (/^\s+type: 'suite'\s*$/.test(line) && c.last) {
      c[c.last.kind]--;
      if (c.last.f) {
        const i = c.failing.indexOf(c.last.f);
        if (i >= 0) c.failing.splice(i, 1);
        if (c.pending?.f === c.last.f) c.pending = null;
      }
      c.last = null;
      continue;
    }
    const sum = line.match(/^(?:#|ℹ) (tests|pass|fail|skipped|todo) (\d+)\s*$/);
    if (sum) {
      c.summary ||= {};
      c.summary[{ tests: 'tests', pass: 'passed', fail: 'failed', skipped: 'skipped', todo: 'todo' }[sum[1]]] = Number(sum[2]);
      continue;
    }
    const jest = line.match(/^Tests:\s+(.+total)\s*$/);
    if (jest) {
      c.summary = { passed: 0, failed: 0, skipped: 0, todo: 0 };
      for (const [, n, w] of jest[1].matchAll(/(\d+) (passed|failed|skipped|todo)/g)) c.summary[w] = Number(n);
      continue;
    }
    if (/failing tests:?\s*$/i.test(line)) c.failList = true;
    let m = line.match(/^\s*(not )?ok \d+ - (.+?)(\s+#\s*(TODO|SKIP)\b.*)?$/i);
    let kind;
    let name;
    if (m) {
      name = m[2].trim();
      kind = m[4] ? (m[4].toUpperCase() === 'SKIP' ? 'skipped' : 'todo') : m[1] ? 'failed' : 'passed';
    } else if ((m = line.match(/^(\s*)▶ (.+)$/))) {
      c.suites.push(m[2].trim());
      continue;
    } else if ((m = line.match(/^\s*([✔✓✖✕×﹣]) (.+?)(?: \([\d.]+m?s\))?(\s+#\s*(TODO|SKIP)\b.*)?$/))) {
      name = m[2].trim();
      if (c.failList) continue; // the spec reporter repeats the failures at the end
      const at = c.suites.lastIndexOf(name);
      if (at >= 0) {
        c.suites.splice(at, 1);
        continue;
      }
      kind = m[4] ? (m[4].toUpperCase() === 'SKIP' ? 'skipped' : 'todo') : m[1] === '﹣' ? 'skipped' : '✔✓'.includes(m[1]) ? 'passed' : 'failed';
    } else continue;
    c[kind]++;
    c.last = { kind };
    if (kind === 'failed' && !/^failing tests:?$/i.test(name)) {
      if (c.failing.length < FAILING_MAX && !c.failing.some((f) => f.name === name)) {
        const f = { name, error: '' };
        c.failing.push(f);
        c.last.f = f;
        c.pending = { f, left: 25 };
      }
    }
  }
  return c;
}
// What a count says: the runner's summary once it printed one.
export function countsOf(c) {
  const s = c.summary;
  const pick = (k) => (s && Number.isFinite(s[k]) ? s[k] : c[k]);
  return { passed: pick('passed'), failed: pick('failed'), skipped: pick('skipped'), todo: pick('todo'), summary: !!s, failing: c.failing.map((f) => ({ name: f.name, error: f.error })) };
}

// The runs going now: the markers of runs/ whose agt is alive. Only reads
// (a pid is asked with signal 0); for the viewer.
export function runningTests(runsDir) {
  let names = [];
  try {
    names = fs.readdirSync(runsDir).filter((n) => n.endsWith(MARK));
  } catch {
    return [];
  }
  const out = [];
  for (const n of names) {
    try {
      const m = JSON.parse(fs.readFileSync(path.join(runsDir, n), 'utf8'));
      if (!alive(m.pid)) continue;
      out.push({ ...m, name: n.slice(0, -MARK.length) });
    } catch {}
  }
  return out.sort((a, b) => (a.started || 0) - (b.started || 0));
}
// §123: the full run of a landing that completes a milestone, and whether
// it is going now (its marker names a live agt).
export const landFullRun = (id) => `land-${id}-fulltest`;
export function isRunning(runsDir, name) {
  try {
    return alive(JSON.parse(fs.readFileSync(path.join(runsDir, `${name}${MARK}`), 'utf8')).pid);
  } catch {
    return false;
  }
}
function alive(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch (e) {
    return e.code === 'EPERM';
  }
}

export function failureText(res, max = 10) {
  const failed = failingTests(res.output);
  const where = `LOG ${res.log}`;
  if (res.timedOut) return [`TIMEOUT the run was stopped at the time limit (test_timeout_minutes)`, tail(res.output, 10), where].filter(Boolean).join('\n');
  if (!failed.length) return [`no failing test could be named; last lines:`, tail(res.output, 15), where].join('\n');
  return [...failed.slice(0, max).map((f) => `FAILED ${f.name}${f.error ? ` — ${f.error}` : ''}`), ...(failed.length > max ? [`... and ${failed.length - max} more`] : []), where].join('\n');
}

// TEST-6: rerun only the failing tests. A project names how in
// rerun_failed_command with {pattern} (a regex of the test names); a
// command that is `node ... --test ...` is narrowed with --test-name-pattern.
// Assumption 7EAMN0: without either, the tool refuses and the worker runs the
// failing tests itself with `agt test <id> -- <command>`.
export function rerunCommand(board, command, names) {
  if (!names.length) die('the last run named no failing test to rerun');
  const pattern = names.map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|');
  const tmpl = board.settings.rerun_failed_command;
  if (tmpl) return tmpl.replaceAll('{pattern}', shellQuote(pattern));
  if (/^\s*node\s/.test(command) && /\s--test\b/.test(command)) return command.replace(/^\s*node\s/, `node --test-name-pattern=${shellQuote(pattern)} `);
  die(`cannot narrow \`${command}\` to its failing tests: set rerun_failed_command in settings.json (with {pattern}), or run them with \`agt test <id> -- <command>\``);
}
