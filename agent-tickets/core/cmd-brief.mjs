// `agt brief`: the instructions of one agent for the job in front of it now
// (§108). The blocks of roles/<role>.md are chosen by tags read from the
// board, never from the foreman's words: a subagent reads only what applies.
import fs from 'node:fs';
import path from 'node:path';
import { sensitive, changedFiles } from './cmd-work.mjs';
import * as B from './board.mjs';
import * as T from './ticket.mjs';
import { ofTicket as questionsOf } from './questions.mjs';
import { stateOf, phaseWord, reviewStage, cancelledBlockers, workMode, dodMode, debtOwed } from './state.mjs';
import { ownTicket } from './roles.mjs';
import { waveHead, waveState, oldWork, noteForemanBrief } from './wave.mjs';
import { currentSession } from './cmd-workers.mjs';
import { die, parseArgs, gitTry } from './util.mjs';

// Every tag a brief can select, per role. A block of roles/<role>.md is
// printed when one of its tags is selected.
export const STAGES = {
  worker: { dod: ['first', 'returned', 'answered', 'amended'], work: ['started', 'rejected', 'new-worker', 'land-back', 'changed', 'amended', 'returned', 'amended-agreed', 'answered', 'stopped', 'resubmit'], debt: [null] },
  reviewer: { dod: [null], 'dod-amended': [null], work: [null, 'later-round'], 'land-back': [null], 'changed-after-pass': [null], 'changed-after-accept': [null], raised: [null] },
};
export const JOBS = ['tickets', 'notes', 'amend', 'split', 'prerequisite', 'bugs', 'lessons', 'reexamine'];
// MODE-10: the analyst's jobs in a wave; and the jobs whose whole text is modes/fast.md's there.
export const WAVE_JOBS = ['wave', 'sweep', 'try'];
const FAST_WORK = ['started', 'next', 'land-back', 'changed', 'amended', 'amended-agreed', 'answered', 'stopped'];
// What a fast foreman reads beside its own text, only while there is such work (MODE-3).
const FAST_OLD = ['old-tickets', 'old-milestones'];

// fast: the ticket's (worker) or the board's (analyst) mode is fast.
export function briefTags(role, stage, mode, fast = false) {
  if (fast) return ['always', 'fast'];
  if (role === 'foreman') return ['always', 'unless-fast'];
  if (role === 'analyst') return ['always', 'unless-fast', `job:${stage}`];
  return ['always', 'unless-fast', `stage:${stage}`, ...(mode ? [`${stage}:${mode}`] : [])];
}

// The tags of modes/fast.md for the same job.
export const fastTags = (role, stage, mode) => [role, `${role}:${stage}`, ...(mode ? [`${role}:${stage}:${mode}`] : [])];

// Every brief agt can print: [role, stage or job, mode, tags].
export function briefCombos() {
  const out = JOBS.map((j) => ['analyst', j, null, briefTags('analyst', j)]);
  for (const [role, stages] of Object.entries(STAGES))
    for (const [stage, modes] of Object.entries(stages))
      for (const mode of modes) out.push([role, stage, mode, briefTags(role, stage, mode)]);
  out.push(['foreman', 'board', null, briefTags('foreman')]);
  for (const x of ['board', ...FAST_OLD]) out.push(['foreman', x, null, briefTags('foreman', x, null, true), true]);
  for (const j of [...JOBS, ...WAVE_JOBS]) out.push(['analyst', j, null, briefTags('analyst', j, null, true), true]);
  for (const mode of FAST_WORK) out.push(['worker', 'work', mode, briefTags('worker', 'work', mode, true), true]);
  return out;
}

export function roleText(role, tags, vars, root = B.PLUGIN_ROOT) {
  const out = [];
  let on = false;
  for (const line of fs.readFileSync(path.join(root, 'roles', `${role}.md`), 'utf8').split('\n')) {
    const m = line.match(/^@@ (.+)$/);
    if (m) {
      on = m[1].split(',').map((x) => x.trim()).some((tag) => tags.includes(tag));
      continue;
    }
    // Code labels in the role files stay there; the agent does not need them.
    // The foreman of balanced and safe always read its own, so it keeps them.
    if (on && (role === 'foreman' || !/^\s*<!--.*-->\s*$/.test(line))) out.push(line);
  }
  return out.join('\n').replace(/\{(\w+)\}/g, (all, k) => (k in vars && vars[k] != null ? vars[k] : all)).replace(/\n{3,}/g, '\n\n').trim();
}

const body = (t) => fs.readFileSync(t.file, 'utf8').replace(/^---\n[\s\S]*?\n---\n/, '').trim();
// Assumption N3K598: §117. A ticket's Background may point to shared context in
// the board's notes (`.agent-tickets/notes/<subject>.md`); the worktree has no
// board, so the brief names each note the ticket points to with its full path.
const notesOf = (board, t) => [...new Set([...body(t).matchAll(/\.agent-tickets\/notes\/[A-Za-z0-9._\/-]+\.md/g)].map((m) => m[0]))]
  .map((rel) => { const abs = path.join(board.root, rel); return `${fs.existsSync(abs) ? 'READ FIRST' : 'MISSING NOTE'} ${abs}`; });
// §119: a worker reads what the workers of its related tickets handed over.
// Assumption MH6XVV: the related tickets are those either side names in
// `related`; only those in review or done with a Handoff are named.
const handoffsOf = (board, t) => B.loadAll(board, ['review', 'done'])
  .filter((o) => o.id !== t.id && (t.fm.related.includes(o.id) || o.fm.related.includes(t.id)) && T.section(o, 'Handoff'))
  .map((o) => o.id);
// AGT-56: the pause note is the next worker's, printed near the top of its
// brief and left out of the ticket text every brief prints.
const withoutPauseNote = (text) => text.replace(/^## Pause note\n[\s\S]*?(?=^## |(?![\s\S]))/m, '').trim();
// MODE-6: a fast brief leaves out the sections that hold nothing.
const withoutEmpty = (text) => text.split(/^(?=## )/m).filter((x) => !/^## [^\n]*\s*$/.test(x)).join('').trim();
const ticketPart = (board, t, role) => {
  const n = notesOf(board, t);
  const h = role === 'worker' ? handoffsOf(board, t) : [];
  const q = questionsOf(board, t);
  const text = stateOf(board, t).fast ? withoutEmpty(withoutPauseNote(body(t))) : withoutPauseNote(body(t));
  return `\n## The ticket — ${t.id} ${t.title}\n\n${n.length ? `${n.join('\n')}\n(the ticket's Background points to these notes: read them before the ticket)\n\n` : ''}${h.length ? `READ THE HANDOFF OF ${h.join(' ')} before you start (agt show <id>; related tickets)\n\n` : ''}${text}${q ? `\n\n## The questions this ticket points at (from .agent-tickets/questions/)\n\n${q}` : ''}`;
};
const nothing = (t, s, role, why = '') => die(`${t.id} is in ${t.status} (${phaseWord(t, s)})${why}; there is nothing for a ${role} to do on it now. Change nothing, report that, and end.`, 6);

// The DoD stage follows the board; from the seal on, the ticket keeps what it
// was sealed with, and a change that touches sensitive paths is judged safe.
function modeFor(board, s, role, stage, wt) {
  if (s.fast) return 'fast';
  // On a fast board only a ticket under full review has a DoD stage left.
  if (stage === 'dod' && role === 'worker') return board.settings.mode === 'fast' ? 'safe' : board.settings.mode;
  if (!s.quick) return 'safe';
  if (role === 'reviewer' && wt && sensitive(board, changedFiles(board, gitTry(wt, 'rev-parse', 'HEAD').out)).length) return 'safe';
  return s.quick;
}

// The part of modes/*.md that says what is a risk, printed alone after an amend.
export const RISK_TAG = 'worker:risk';

// MODE-9: the text for a project whose backend is still a mock. It follows the
// board's mode, not the ticket's: a named risk deepens the work on what
// outlives the mock, never on the mock itself.
const prototypeText = (board, role, stage, vars, fast) => (!fast && board.settings.prototype && board.settings.mode !== 'safe' ? roleText('../modes/prototype', [role, `${role}:${stage}`], vars) : '');
// MIL-19: the current stage, for the analyst, who decides what is a ticket now.
const stageLine = (board) => (board.settings.current_stage ? `The product's current stage: ${T.oneLine(board.settings.current_stage)}` : null);

// MODE-6: the foreman's own instructions, for the board's mode.
function foremanBrief(board) {
  const st = board.settings;
  const fast = st.mode === 'fast';
  const old = oldWork(board);
  const vars = { language: st.language, root: board.root };
  const parts = [roleText('foreman', briefTags('foreman', 'board', null, fast), vars)];
  if (fast) parts.push(roleText('../modes/fast', ['foreman', ...(old.tickets.length ? ['foreman:old-tickets'] : []), ...(old.milestones.length ? ['foreman:old-milestones'] : [])], vars));
  console.log(`# agt brief — foreman — ${st.mode} mode`);
  console.log(`Board: ${board.dir} · project language: ${st.language}`);
  if (old.tickets.length) console.log(`Begun under another mode: ${old.tickets.map((t) => t.id).join(' ')}`);
  console.log(`\n${parts.filter(Boolean).join('\n\n')}`);
  noteForemanBrief(board, currentSession());
}

export function brief(argv) {
  const { pos, opt } = parseArgs(argv, { values: ['role', 'job'] });
  const board = B.openBoard();
  const st = board.settings;
  const role = opt.role || process.env.AGT_ROLE;
  if (!['worker', 'reviewer', 'analyst', 'foreman'].includes(role)) die('usage: agt brief <id> --role worker|reviewer   |   agt brief [<id>] --role analyst --job <job>   |   agt brief --role foreman');
  if (process.env.AGT_ROLE && process.env.AGT_ROLE !== role) die(`you are a ${process.env.AGT_ROLE}; the ${role}'s brief is not yours. Nothing was changed.`, 6);
  if (role === 'foreman') return foremanBrief(board);
  const tests = `Tests: fast \`${st.fast_test_command || '(none)'}\`; full \`${st.full_test_command || '(none)'}\` (run on main, at milestones)`;

  if (role === 'analyst') {
    const job = opt.job;
    const fast = st.mode === 'fast';
    if (!JOBS.includes(job) && !(fast && WAVE_JOBS.includes(job))) die(`which job? --job ${[...JOBS, ...(fast ? WAVE_JOBS : [])].join('|')} (the foreman's brief names it)`);
    // The jobs of a wave may name it: the open one, or nothing.
    const named = fast && WAVE_JOBS.includes(job) && B.MS_ID.test(pos[0] || '') ? pos.shift() : null;
    if (named && named !== waveState(board).wave?.id) die(`the open wave is ${waveState(board).wave?.id || 'none'}, not ${named}`);
    const t = pos[0] ? B.get(board, pos[0]) : null;
    // MODE-8: a fast ticket is never too big to begin and waits for nothing it can build.
    if (fast && ['split', 'prerequisite'].includes(job) && !(t ? [t] : oldWork(board).tickets).some((x) => !B.CLOSED.includes(x.status) && !stateOf(board, x).fast && stateOf(board, x).stop)) die(`there is no ${job} job on a fast board: ${job === 'split' ? 'another part of the work is a ticket of its own (job tickets)' : 'a worker builds what is missing inside its own ticket'}. Change nothing, report that, and end.`, 6);
    if (t && job === 'split') {
      const s = stateOf(board, t);
      // Stopped as too big, or not taken up yet: split up front on the owner's word (LIFE-T6).
      const untouched = t.status === 'todo' && !t.fm.ready && !s.stop && !s.proposed && !s.working && !s.ownerWait;
      if (s.stop?.kind !== 'split' && !untouched) nothing(t, s, 'analyst', ', neither stopped as too big nor untouched in todo');
    }
    if (job === 'reexamine') {
      if (!t) die('agt brief <id> --role analyst --job reexamine: name the waiting ticket');
      if (!cancelledBlockers(board, t).length) nothing(t, stateOf(board, t), 'analyst', ', with no cancelled ticket in its blocked_by');
    }
    console.log(`# agt brief — analyst — job: ${job}${t ? ` — ${t.id} "${t.title}"` : ''}`);
    console.log(`Board: ${board.dir} · project language: ${st.language}`);
    if (stageLine(board)) console.log(stageLine(board));
    if (fast) console.log(waveHead(board));
    const vars = { language: st.language, root: board.root };
    console.log('\n' + roleText('analyst', briefTags('analyst', job, null, fast), vars));
    if (fast) console.log('\n' + roleText('../modes/fast', fastTags('analyst', job), vars));
    if (t) console.log(ticketPart(board, t));
    if (t && job === 'reexamine') for (const c of cancelledBlockers(board, t)) console.log(`\n## Cancelled blocker — ${c.id}: the owner said "${c.words}"`);
    return;
  }

  const t = B.get(board, pos[0]);
  const s = stateOf(board, t);
  ownTicket(board, t);
  if (role === 'reviewer' && s.fast) die(`${t.id} is a fast ticket: nobody reviews it, its test decides. Change nothing, report that, and end.`, 6);
  const wt = B.worktreeOf(board, t.id);
  let stage;
  let mode = null;
  let since = null;
  const extra = [];
  if (role === 'worker') {
    if (t.status === 'review' && t.fm.passed && s.accepted && debtOwed(board, t, s)) {
      stage = 'debt';
      extra.push(`Unmet Done when lines, accepted as is by the owner: ${(s.accepted.unmet || []).join(', ')}`);
    } else if (s.actor !== 'worker') nothing(t, s, 'worker', s.actor ? `, waiting for the ${s.actor}` : '');
    else if (t.status === 'todo' && s.fast) nothing(t, s, 'worker', ', not sealed yet: the foreman seals it (agt next: SEAL)');
    else if (t.status === 'todo') {
      stage = 'dod';
      mode = dodMode(board, t, s);
    } else {
      stage = 'work';
      const w = workMode(board, t, s);
      mode = w.mode;
      if (w.why) extra.push(`Why you are here: ${w.why}`);
    }
  } else {
    if (s.actor !== 'reviewer') nothing(t, s, 'reviewer', s.actor ? `, waiting for the ${s.actor}` : '');
    const rs = reviewStage(board, t, s);
    stage = rs.stage;
    if (stage === 'work' && rs.since) mode = 'later-round';
    since = rs.since ? String(rs.since).slice(0, 12) : null;
    extra.push(`Round ${rs.round}`);
    if (stage === 'dod' && T.sizeNote(t)) extra.push(T.sizeNote(t));
    const ex = `-- . ':(exclude)${B.BOARD_DIR}'`;
    if (wt && since) extra.push(`The change to judge: git -C ${wt} log -p${stage === 'land-back' ? ' --cc' : ''} ${since}..HEAD ${ex}`);
    else if (wt && stage !== 'dod-amended') extra.push(`The change to judge: git -C ${wt} diff ${st.main_branch}...HEAD ${ex}`);
  }
  if (stage !== 'dod' && !wt) die(`${t.id} has no worktree; the ${role} cannot work it. Change nothing, report that, and end.`, 6);

  console.log(`# agt brief — ${role} — ${t.id} "${t.title}"`);
  console.log(`Stage: ${stage}${mode ? ` · mode: ${mode}` : ''} · status ${t.status} · milestone ${t.fm.milestone || '-'}${t.fm.light && !s.fast ? ' · light' : ''} · project language: ${st.language}`);
  console.log(wt
    ? `Worktree: ${wt}   (branch ${B.branchOf(t.id)}; the main tree ${board.root} is not yours to change)`
    : `No worktree: DoD stage, read the main tree ${board.root}, run things in a scratch copy.`);
  console.log(`${s.fast ? tests.replace('at milestones', 'once per wave') : tests}${s.specific ? `; this ticket's specific tests \`${s.specific}\`` : role === 'worker' ? '; the specific tests are the ones you name at submit' : ''}`);
  for (const l of extra) console.log(l);
  if (role === 'worker') {
    // AGT-56: whoever takes this job up, the same worker or a new one.
    const note = T.section(t, 'Pause note');
    if (note) console.log(`\nPAUSE NOTE, left by the worker that stopped here; check it against ${wt ? 'the worktree' : 'the ticket'}:\n${note}`);
    if (stage === 'work' && (gitTry(wt, 'log', '--oneline', `${st.main_branch}..HEAD`).out || gitTry(wt, '--no-optional-locks', 'status', '--porcelain').out))
      console.log(`\nThe worktree already holds work. If you did not do it (you replace another worker), read \`git -C ${wt} log ${st.main_branch}..HEAD\` and \`git -C ${wt} status\` first, and build on it.`);
  }
  const vars = { id: t.id, language: st.language, root: board.root, wt: wt || board.root, milestone: t.fm.milestone || '<milestone>', since: since || st.main_branch };
  console.log('\n' + roleText(role, briefTags(role, stage, mode, s.fast), vars));
  // MODE-15: a worker that comes from another ticket is told what that means.
  const me = process.env.AGT_AGENT || s.worker;
  const goesOn = role === 'worker' && s.fast && mode === 'started' && !!me && B.loadAll(board, ['in_progress', 'review', 'done']).some((o) => o.id !== t.id && stateOf(board, o).worker === me);
  // MODE-6: only the text of the mode that holds for this ticket is printed.
  const checked = modeFor(board, s, role, stage, wt);
  const level = roleText(`../modes/${checked}`, s.fast ? fastTags(role, stage, goesOn ? 'next' : mode) : [role, `${role}:${stage}`], vars);
  if (level) console.log(`\n${level}`);
  const proto = prototypeText(board, role, stage, vars, s.fast);
  if (proto) console.log(`\n${proto}`);
  // MODE-7: an amend asks for the risk again, so its worker gets the list of risks too.
  if (role === 'worker' && stage === 'work' && s.amendOpen && st.mode === 'balanced' && !t.fm.light && !s.full && !s.everRaised)
    for (const m of [st.mode, ...(st.prototype ? ['prototype'] : [])]) console.log(`\n${roleText(`../modes/${m}`, [RISK_TAG], vars)}`);
  console.log(ticketPart(board, t, role));
}
