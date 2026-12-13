// Running test commands (chapter 6): every run has a time limit, its output
// goes to a file under the board's runs/, and a failed run names its
// failing tests and their errors (TEST-5).
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { die, shellQuote, tail } from './util.mjs';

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

export function runCommand(board, { cmd, cwd, name, env = testEnv(board) }) {
  fs.mkdirSync(board.runs, { recursive: true });
  const outFile = path.join(board.runs, `${name}.log`);
  const fd = fs.openSync(outFile, 'w');
  const t0 = Date.now();
  // TechDebt Planned process-groups: a test that leaves a server running is
  // killed with its group after the run, but a run that forks into a new
  // session survives it.
  const r = spawnSync('sh', ['-c', cmd], { cwd, env, stdio: ['ignore', fd, fd], timeout: limitMs(board), killSignal: 'SIGKILL', detached: true });
  fs.closeSync(fd);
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
