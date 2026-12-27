// `agt next`: the foreman's driver. One action per line, the rows of the
// foreman's reaction table (AGT-F*) the tool can see on the board.
import { gitTry } from './util.mjs';
import { nonLabelChanges } from './labels.mjs';
import * as B from './board.mjs';
import { refOf } from './questions.mjs';
import { stateOf, pausedBoard, active, landQueue, blockers, cancelledBlockers, debtOwed, reviewStage, workMode, nextOrder, dodMode, cancelledHow, sameGroup, groupBusy, GROUP_MAX } from './state.mjs';
import { measure, measureForeman, growthText, ctxText, tok } from './context.mjs';
import { workerIndex, ticketTag, ctxOf, isFree, foreignSession, currentSession } from './cmd-workers.mjs';
import { lessonLines, sinceGreen } from './cmd-board.mjs';
import { waveState, waveLines, isWave, briefDue } from './wave.mjs';

export function next() {
  console.log(nextLines(B.openBoard()).join('\n'));
}

// The lines of agt next, for the command and the SessionStart hook.
// who: the caller's session ({ session, transcript }, from a hook); with
// none, Claude Code's CLAUDE_CODE_SESSION_ID of the foreman's own shell.
export function nextLines(board, who = {}) {
  const lim = board.settings.max_parallel;
  const tickets = B.loadAll(board, ['todo', 'in_progress', 'review']);
  const st = new Map(tickets.map((t) => [t.id, stateOf(board, t)]));
  const lines = [];
  const waits = [];
  const measured = new Map();
  // Assumption W6K3RB (§125): an agent at work (a WAIT line) is never cold.
  const atWork = new Set([...st.values()].filter((s) => s.working && s[s.actor]).map((s) => s[s.actor]));
  const measureOf = (agent, role = null, sameTicket = false) => {
    const key = `${role || ''}:${agent}:${sameTicket ? 's' : ''}`;
    if (!measured.has(key)) measured.set(key, measure(board, agent, undefined, role, Date.now(), atWork.has(agent), sameTicket));
    return measured.get(key);
  };
  // §125: the model a new agent of the role is dispatched with (settings
  // models); the foreman passes it as the Agent tool's `model`.
  // An agent at work is not interrupted (AGT-47); its line says how big it is
  // and when it will retire at the next check.
  const atWorkInfo = (role, agent) => {
    const m = agent ? measureOf(agent, role) : null;
    if (!m) return '';
    return ` (${ctxText(m)}${m.retire ? '; retires at the next check' : ''})`;
  };
  const modelFor = (role) => ` model=${board.settings.models[role]}`;
  // Workers already named on a line of this pass: one idle worker is not
  // suggested for two tickets at once (§119).
  const suggested = new Map();
  // AGT-45, AGT-47: an agent about to be used again is measured first.
  const session = currentSession(who);
  const sessionOfAgent = (agent, role) => {
    let found = null;
    for (const s of st.values()) if (s[role] === agent) found = s.agentSession[role];
    return found;
  };
  const assign = (agent, role, id) => {
    if (!agent) return `new${modelFor(role)}`;
    // Assumption 2PQ7ZB: an agent of an earlier foreman session cannot be resumed.
    if (foreignSession(sessionOfAgent(agent, role), session)) return `new (previous ${role} ${agent} is from an earlier foreman session and cannot be resumed; record the new one with --retire)${modelFor(role)}`;
    // Assumption T4L9WE: the agent recorded on a ticket comes back to that ticket (worker, reviewer): cold alone does not retire it.
    const m = measureOf(agent, role, role !== 'analyst');
    if (m?.retire) {
      lines.push(`RETIRE ${role} ${agent}: ${m.why}; send a new agent`);
      return `new (retired ${agent})${modelFor(role)}`;
    }
    if (role === 'worker') suggested.set(agent, id);
    return `resume ${agent}${m ? ` (${ctxText(m)})` : ''}`;
  };
  // AGT-40, AGT-42, AGT-43 (§119): a line that needs a new worker takes an
  // idle worker of a related ticket, under the context limit; with none, it
  // says new and lists at most two idle workers with what they served, and
  // the foreman chooses. how: the line's word for the worker ('new', or
  // 'new (retired X)'); idle: the suffix that goes at the end of the line.
  // Assumption 7G07PJ: §119. A WORK line that needs a new worker (the owner's
  // retry-new, a retired worker) is chosen the same way as a DOD line; a
  // worker already recorded on the ticket itself is never a candidate. A
  // worker resumed for its own ticket on an earlier line of the same pass
  // counts as suggested: a related ticket then says new, naming where that
  // worker goes. An over-limit related worker gets no RETIRE line: it is
  // simply not chosen.
  const fastBoard = board.settings.mode === 'fast';
  const wave = fastBoard ? waveState(board) : null;
  let index = null;
  const related = (t) => new Set(B.loadAll(board).filter((o) => o.id !== t.id && (t.fm.related.includes(o.id) || o.fm.related.includes(t.id))).map((o) => o.id));
  // MODE-15: the last worker of the ticket's group goes on with this ticket,
  // unless something speaks for a new one. held: it is not free yet.
  const groupWorker = (t, how) => {
    const mates = new Set(B.loadAll(board).filter((o) => sameGroup(t, o)).map((o) => o.id));
    // A ticket that has had a worker of its own, and needs another, gets a new one.
    if (!mates.size || B.readLog(board, t.id).some((e) => e.event === 'agent' && e.role === 'worker')) return { how, idle: null };
    if (!index) index = workerIndex(board, measureOf, session);
    const w = index.find((x) => x.tickets.some((o) => mates.has(o.id)));
    if (!w) return { how, idle: null };
    const from = w.tickets.find((o) => mates.has(o.id));
    const served = w.tickets.filter((o) => o.fm.milestone === t.fm.milestone);
    const stoppedAt = served.find((o) => (o.status !== 'done' && stateOf(board, o).owner === 'stopped' && stateOf(board, o).worker === w.agent)
      || B.readLog(board, o.id).some((e) => ['released', 'ended'].includes(e.event) && e.agent === w.agent));
    const why = stoppedAt ? `it stopped on ${stoppedAt.id}`
      : served.length >= GROUP_MAX ? `it has had ${GROUP_MAX} tickets of the wave`
        : w.foreign ? 'it is from an earlier foreman session'
          : w.m && w.m.tokens > board.settings.fast_worker_context_max ? `its context, ${tok(w.m.tokens)}, is over fast_worker_context_max ${tok(board.settings.fast_worker_context_max)}`
            : w.retired ? w.m?.why || 'it is retired' : null;
    if (why) return { how: `${how} (not ${w.agent}: ${why})`, idle: null };
    const on = w.busyOn || suggested.get(w.agent);
    if (on) return { held: `its worker ${w.agent} is on ${on} and goes on with this one after it` };
    suggested.set(w.agent, t.id);
    return { how: `resume ${w.agent} after ${from.id}${w.m ? ` (${ctxText(w.m)})` : ''}`, idle: null };
  };
  const newWorker = (t, how) => {
    // MODE-15: a fast ticket takes the worker of its group, else a new one.
    if (fastBoard || st.get(t.id).fast) return groupWorker(t, how);
    if (!index) index = workerIndex(board, measureOf, session);
    const rel = related(t);
    const others = index.filter((w) => !w.tickets.some((x) => x.id === t.id));
    const relWorkers = others.filter((w) => w.tickets.some((x) => rel.has(x.id)));
    const pick = relWorkers.find((w) => isFree(w) && !suggested.has(w.agent));
    if (pick) {
      suggested.set(pick.agent, t.id);
      return { how: `reuse ${pick.agent} from ${pick.tickets.find((x) => rel.has(x.id)).id}${pick.m ? ` (${ctxText(pick.m)})` : ''}`, idle: '' };
    }
    const busy = relWorkers.find((w) => w.busyOn);
    const taken = relWorkers.find((w) => isFree(w) && suggested.has(w.agent));
    if (busy) how += ` (related worker ${busy.agent} is busy on ${busy.busyOn}; or wait for it, AGT-43)`;
    else if (taken) how += ` (related worker ${taken.agent} goes to ${suggested.get(taken.agent)} now; or wait for it, AGT-43)`;
    const idle = others.filter((w) => isFree(w) && !suggested.has(w.agent)).slice(0, 2).map((w) => ({ w, n: Math.min(3, w.tickets.length) }));
    return { how, idle };
  };
  // The idle suffix, cut so the whole line stays near 200 characters.
  const withIdle = (line, idle) => {
    if (!idle || !idle.length) return line;
    const text = () => ` | idle: ${idle.map(({ w, n }) => `${w.agent} [${w.tickets.slice(0, n).map(ticketTag).join(', ')}] ${ctxOf(w)}${w.m?.cold ? ' cold' : ''}`).join(', ')}`;
    while ((line + text()).length > 200) {
      const most = idle.reduce((a, b) => (b.n > a.n ? b : a));
      if (most.n > 1) most.n--;
      else if (idle.length > 1) idle.pop();
      else break;
    }
    return line + text();
  };
  // Assumption C5Z5PT: §119, AGT-43. A ticket that comes back to its worker
  // (rejected, sent back by land) while that worker is at work on another
  // ticket, or was already named on an earlier line of this pass, is not
  // given a plain resume: the line names where the worker is, and the
  // foreman waits for it or sends a new one.
  const busyOn = (agent) => {
    if (!index) index = workerIndex(board, measureOf, session);
    return index.find((w) => w.agent === agent)?.busyOn || null;
  };
  const sorted = [...tickets].sort(nextOrder(tickets));

  // AGT-45g: over its context limit the foreman is going home: agt next
  // holds back what would give it another shift. Over the soft limit, DoD
  // work fills the free room while a worker still has an in_progress ticket,
  // and a land sent back is finished; over the hard limit, nothing goes out.
  const fm = process.env.AGT_ROLE ? null : measureForeman(board, who);
  const over = fm && fm.level !== 'ok' ? fm.level : null;
  const awaited = tickets.some((t) => t.status === 'in_progress' && st.get(t.id).actor === 'worker' && st.get(t.id).working);
  const unlanded = new Set(tickets.filter((t) => t.status !== 'todo').map((t) => t.id));
  const dodGoesOn = (t, s) => {
    if (!over) return true;
    if (over === 'hard') return false;
    // A DoD this session began is finished, but an owner's answer that comes
    // after the last in_progress ticket does not start a new round.
    if (s.worker && !foreignSession(s.agentSession.worker, session) && (awaited || dodMode(board, t, s) !== 'answered')) return true;
    // A new one is written against main: not beside work that is not in it yet.
    return awaited && ![...related(t)].some((id) => unlanded.has(id));
  };
  // MODE-8: of the fast tickets in conflict over the same file, the one sent
  // back first goes first; the others merge main once it is in. The order is
  // by time and id, and a ticket that stopped or is stuck is left out, so one
  // of them can always go on.
  const landsFirst = (t, s) => {
    if (!s.backFiles.length) return null;
    const key = (x, y) => `${y.backAt} ${x.id}`;
    for (const o of sorted) {
      const os = st.get(o.id);
      if (o.id === t.id || o.status === 'todo' || !os.afterLandBack || os.ownerWait || os.stuck || key(o, os) > key(t, s)) continue;
      const file = os.backFiles.find((f) => s.backFiles.includes(f));
      if (file) return { id: o.id, file };
    }
    return null;
  };
  const landBackGoesOn = (on) => !over || (over === 'soft' && on);

  // AGT-F7..F10: owner items first; the blocking ones lead (OWN-8). A
  // question about a cancelled blocker is put wherever its ticket stands,
  // backlog too (AGT-F21).
  const backlog = B.loadAll(board, ['backlog']);
  for (const t of backlog) st.set(t.id, stateOf(board, t));
  for (const t of [...sorted, ...backlog]) {
    const s = st.get(t.id);
    if (s.actor !== 'owner' && !cancelledBlockers(board, t).some((c) => c.asked && c.answer === null)) continue;
    const what = {
      question: `${s.openQuestions.length} open question(s): ${s.openQuestions.map((q) => `Q${q.n}${refOf(q) ? ` (question ${refOf(q)})` : ''}`).join(' ')}`,
      dod: 'DoD not agreed after two round trips (DOD-32): agree | retry, or amend',
      rejections: `rejected twice (REV-4): retry-same | retry-new | accept; a retry-new worker runs on ${board.settings.models.worker} unless you send it with model=${board.settings.models.worker_escalated} (models.worker_escalated), which is for a logic mistake the reviewers reported, not a mechanical rule`,
      'raised-dod': 'reviewer disputes the DoD of this ticket raised at land: keep, or amend',
      stopped: `stopped (${s.stopped?.why}): retry-same | retry-new, or amend (TEST-15, LIFE-T26)${s.fast ? '; the other tickets and the wave go on without it (MODE-13)' : ''}`,
    }[s.ownerWait];
    lines.push(`OWNER ${t.id} ${s.ownerWait}: ${what} (agt questions)`);
  }
  // AGT-F13: land, in queue order (LIFE-8).
  const q = landQueue(board);
  if (q.length && q[0].s.landing) waits.push(`WAIT ${q[0].t.id} landing: full tests running before it is recorded done (§123)`);
  else if (q.length) lines.push(`LAND ${q[0].t.id}${q.length > 1 ? ` (then ${q.slice(1).map((x) => x.t.id).join(' ')})` : ''}`);
  // MODE-15: what land sent back comes before a worker's next ticket.
  const back = (t) => fastBoard && t.status === 'in_progress' && !!st.get(t.id).landBack;
  for (const t of [...sorted.filter(back), ...sorted.filter((x) => !back(x))]) {
    const s = st.get(t.id);
    // TNRCT4: accepted as is, its debt labels come before it lands.
    if (t.status === 'review' && t.fm.passed && s.accepted && debtOwed(board, t, s)) {
      if (s.sent('worker') && !s.paused) waits.push(`WAIT ${t.id} worker ${s.worker}${atWorkInfo('worker', s.worker)}`);
      else lines.push(`DEBT ${t.id} ${assign(s.worker, 'worker', t.id)}: accepted as is; its worker writes TechDebt Shortcut ${t.fm.milestone} labels naming ${t.id} for Done when ${s.accepted.unmet.join(',')}, label lines only, in one commit; then it lands (REV-21 c)${movedSinceSubmit(board, t, s) ? '. Its branch has commits never handed over: unless the worker takes them back in that commit, land sends it back for one more review (REV-22)' : ''}`);
      continue;
    }
    // AGT-44: a worker going round the same failure is replaced, even while
    // it is still at work on it.
    if (t.status === 'in_progress' && s.stuck && !s.ownerWait) {
      if (over) {
        if (s.working) waits.push(`WAIT ${t.id} worker ${s.worker} (stuck: ${s.failedSubmits} failed submits in a row; stop it or let it report, a new worker is the next session's)`);
        continue;
      }
      if (s.fast) {
        lines.push(`STUCK ${t.id} worker ${s.worker || '-'}: ${s.stuckWhy}; ${s.working ? 'when it reports NOT-DONE (or stop it)' : 'do not resume it'}: agt stop ${t.id} --stopped "<what fails>"; no new worker, the other tickets go on (MODE-13)`);
        continue;
      }
      lines.push(`STUCK ${t.id} worker ${s.worker || '-'}: ${s.failedSubmits} failed submits in a row${s.sameFailure ? ' on the same failing tests' : ''}; when it reports (or stop it), dispatch a new worker and record it (AGT-44)`);
      continue;
    }
    if (s.working) {
      // REV-22: a reviewer that ended without a verdict would be waited for forever.
      const moved = t.status === 'review' && !pausedBoard(board) && movedSinceSubmit(board, t, s)
        ? ' (its branch changed after the hand-over; if the reviewer has already ended without a verdict, resume it to record one: a reject is recorded, a pass sends the ticket back to its worker to submit again)'
        : '';
      waits.push(`WAIT ${t.id} ${s.actor} ${s[s.actor]}${atWorkInfo(s.actor, s[s.actor])}${moved}`);
      continue;
    }
    if (s.actor === 'reviewer') {
      // AGT-38: one reviewer per ticket, the same one every round.
      const rs = reviewStage(board, t, s);
      if (t.status === 'todo' ? !dodGoesOn(t, s) : !landBackGoesOn(s.afterLandBack && !s.raised)) continue;
      const stage = rs.stage === 'dod' ? 'dod'
        : rs.stage === 'dod-amended' ? 'dod amended: judge the amended DoD against the Request'
          : rs.stage === 'raised' ? 'raised: judge DoD and result together'
            : rs.stage === 'work' ? `work round ${rs.round}`
              : backStage(rs);
      lines.push(`REVIEW ${t.id} ${stage} ${assign(s.reviewer, 'reviewer')}${endedAgain(board, t, s, s.reviewer)}`);
    } else if (s.actor === 'worker' && t.status === 'in_progress') {
      const { mode } = workMode(board, t, s);
      const first = fastBoard && mode === 'land-back' ? landsFirst(t, s) : null;
      if (first) {
        waits.push(`HELD ${t.id}: ${first.id} was sent back over the same file (${first.file}) and lands first (MODE-8)`);
        continue;
      }
      if (!landBackGoesOn(mode === 'land-back' || (mode === 'resubmit' && s.afterLandBack))) continue;
      const taken = suggested.has(s.worker) && suggested.get(s.worker) !== t.id;
      const elsewhere = s.worker && (taken ? suggested.get(s.worker) : busyOn(s.worker));
      if (elsewhere && s.fast) {
        waits.push(`HELD ${t.id}: its worker ${s.worker} is on ${elsewhere} and comes back to this one after it (MODE-15)`);
        continue;
      }
      let how = elsewhere ? null : assign(s.worker, 'worker', t.id);
      if (elsewhere) how = `resume ${s.worker} (${taken ? `goes to ${elsewhere} now` : `busy on ${elsewhere}`}; wait for it, or new — AGT-43)`;
      let idle = null;
      let held = null;
      if (how.startsWith('new')) ({ how, idle, held } = newWorker(t, how));
      if (held) {
        waits.push(`HELD ${t.id}: ${held} (MODE-15)`);
        continue;
      }
      lines.push(withIdle(`WORK ${t.id} ${how} ${workMode(board, t, s).why}`.trim() + endedAgain(board, t, s, s.worker), idle));
    } else if (s.actor === 'foreman' && s.stop) {
      lines.push(s.stop.kind === 'prerequisite'
        ? `PREREQ ${t.id}: ${s.stop.why} (${s.stop.at}); put its ticket first, or ask the analyst to write it, then agt set ${t.id} blocked_by=<id> (AGT-F5)`
        : `SPLIT ${t.id}: ${s.stop.why}; ask the analyst to split it (agt split) (AGT-F6)`);
    }
  }
  // AGT-F21 (§112): a ticket waiting on a cancelled blocker stays blocked
  // until the analyst re-examines it. While the foreman's question about it
  // is open, its OWNER line stands instead; once answered, the answer is to
  // be recorded.
  for (const t of [...backlog, ...sorted]) {
    for (const c of cancelledBlockers(board, t)) {
      if (!c.asked) lines.push(`REEXAMINE ${t.id}: its blocker ${c.id} was cancelled ("${c.words}"); brief the analyst to re-examine it (agt brief --role analyst --job reexamine) (AGT-F21)`);
      else if (c.answer !== null) lines.push(`REEXAMINE ${t.id}: its blocker ${c.id} was cancelled and the owner answered question ${c.asked} ("${c.answer}"); record it: ${cancelledHow(t.id)} (AGT-F21)`);
    }
  }
  // MODE-2: a ticket on a fast board with no seal (it was in todo before the
  // mode changed, or the owner amended it) is sealed by the foreman.
  if (!over) for (const t of sorted.filter((x) => x.status === 'todo' && st.get(x.id).fast && st.get(x.id).actor === 'worker' && !st.get(x.id).working)) {
    lines.push(`SEAL ${t.id}: ${st.get(t.id).amendOpen ? 'amended by the owner: once the analyst has rewritten what the amend changes, ' : ''}agt propose ${t.id} (MODE-2)`);
  }
  // MODE-11: only the open wave is worked.
  const inWave = (t) => !wave?.mayStart || wave.mayStart(t);
  // AGT-F4, AGT-F3 within max_parallel (AGT-11, LIFE-2).
  let cap = lim - active(board, tickets).length;
  const ready = sorted.filter((x) => st.get(x.id).actor === 'start' && inWave(x));
  const free = ready.filter((x) => !blockers(board, x).length);
  // MODE-15: one ticket of a group at a time, in the order they were written.
  const goesFirst = (t) => free.filter((o) => o.id === t.id || sameGroup(t, o)).sort((a, b) => a.id.localeCompare(b.id))[0];
  for (const t of ready) {
    const mate = fastBoard ? groupBusy(board, t, tickets) || goesFirst(t) : null;
    if (mate && mate.id !== t.id) {
      const on = st.get(mate.id).worker;
      waits.push(`HELD ${t.id}: ${on ? `worker ${on} of its group is on ${mate.id}` : `${mate.id} of its group goes first`}; this one comes after it (MODE-15)`);
      continue;
    }
    if (!free.includes(t)) continue;
    if (cap <= 0 || over) {
      if (fastBoard) continue;
      break;
    }
    lines.push(`START ${t.id}`);
    cap--;
  }
  for (const t of sorted.filter((x) => x.status === 'todo' && st.get(x.id).actor === 'worker' && !st.get(x.id).working && !st.get(x.id).fast && inWave(x))) {
    if (cap <= 0) break;
    const s = st.get(t.id);
    if (!dodGoesOn(t, s)) continue;
    let how = assign(s.worker, 'worker', t.id);
    let idle = null;
    if (how.startsWith('new')) ({ how, idle } = newWorker(t, how));
    lines.push(withIdle(`DOD ${t.id} ${how}`, idle));
    cap--;
  }
  // AGT-F15..F17: milestones reached, full tests, the gate.
  // Assumption D5MVSJ: the mechanical trigger of TEST-8 is agt land itself:
  // the landing that makes every ticket of a milestone done runs the full
  // tests at once and records the run. This line is the fallback: until a
  // full run after the milestone's last landing is on record (no
  // full_test_command yet, a run cut short), next says FULLTESTS; then GATE
  // (green) or BUGS (red).
  let gateLine = false;
  for (const m of B.milestones(board).filter((x) => x.reached && !x.passed && !isWave(board, x))) {
    const blog = B.readBoardLog(board);
    const lastLand = blog.filter((e) => e.event === 'land' && e.milestone === m.id).at(-1);
    const full = blog.filter((e) => e.event === 'fulltest' && e.milestone === m.id && (!lastLand || e.t >= lastLand.t)).at(-1);
    gateLine = true;
    if (!full) lines.push(`FULLTESTS ${m.id}: all its tickets are done; run agt fulltest ${m.id} (TEST-8)`);
    else if (full.exit === 0) lines.push(`GATE ${m.id}: full tests passed; open the milestone gate with the owner (agt milestone show ${m.id}) (MIL-12, MIL-14)`);
    else lines.push(`BUGS ${m.id}: full tests failed (${full.log}); ask the analyst for one bug ticket per error in ${m.id} (TEST-10)`);
  }
  if (wave && !over) lines.push(...waveLines(board, wave));
  const since = sinceGreen(board).length;
  if (!fastBoard && !gateLine && since && board.settings.full_test_command) lines.push(`OFFER-FULLTESTS ${since} ticket(s) landed since the last green full run (TEST-9)`);
  const nLessons = lessonLines(board).length;
  if (nLessons > board.settings.lessons_limit) lines.push(`LESSONS-FULL ${nLessons}/${board.settings.lessons_limit}: ask the analyst to tidy lessons.md (AGT-A5)`);
  // AGT-54: a paused board dispatches, resumes and lands nothing: only the
  // owner's items and the agents still finishing their step are shown.
  // Assumption 6PZQ2D: AGT-54 names the subagents' work and land; the
  // analyst's jobs (REEXAMINE, PREREQ, SPLIT, LESSONS-FULL) and the full
  // test offers wait for the resume too: the owner paused the whole board.
  // §125: the foreman's own context, the model each measured agent ran on,
  // and settings notes: first lines, whatever else the board says.
  const head = [];
  if (over) {
    // The handoff goes to the foreman's own tmux pane (agt handoff), only in a session the owner started with AGT_HANDOFF=1; otherwise the owner gets the message.
    const opted = process.env.TMUX_PANE && process.env.AGT_HANDOFF === '1';
    const send = opted
      ? 'write the handoff message (what you know, what is in flight, what to do next; never name agent ids as reusable: agents of this session cannot be resumed after the clear, the new session dispatches fresh ones from the board; `agt status` and `agt next` are on disk for the new session) and run `agt handoff` with it (a heredoc), then end your turn at once: a job clears this session and the new one reads the message'
      : 'write the handoff message (what you know, what is in flight, what to do next; never name agent ids as reusable: agents of this session cannot be resumed in a fresh one, it dispatches new ones from the board) and hand it to the owner for a fresh session: agt handoff is not available here (it needs AGT_HANDOFF=1 and a tmux pane)';
    const what = fastBoard ? (over === 'soft' ? 'start nothing new but the lines below (no START; a land sent back is finished)' : 'start nothing new') : over === 'soft'
      ? 'start nothing new but the lines below (no START; the DoD of next todo tickets, a split, a land sent back; work reviews and rejected work are the next session\'s, and so is a land-back fix that turns out to need complex logic)'
      : 'start nothing new (no START, DOD, WORK or REVIEW dispatch)';
    const how = `${what}; let the agents at work finish and handle their reports; when no WAIT line is left and the analyst, if briefed, has reported, ${send}`;
    const gt = growthText(fm);
    head.push(fm.level === 'hard'
      ? `HANDOFF-NOW foreman context ${tok(fm.tokens)} tokens is over foreman_context_hard ${tok(fm.hard)}${gt ? ` (${gt})` : ''}: overdue. ${how}. Never stop an agent at work`
      : `HANDOFF-SOON foreman context ${tok(fm.tokens)} tokens is over foreman_context_soft ${tok(fm.soft)} (hard ${tok(fm.hard)}${gt ? `; ${gt}` : ''}): ${how}`);
  }
  if (fm?.mismatch) head.push(`MODEL-MISMATCH foreman: this session runs on ${fm.model}, models.foreman says ${fm.wanted}; only the owner changes a session's model (/model)`);
  // Assumption Q3N7VD (§125): only an agent a line above actually names (a
  // resume, WAIT, RETIRE, idle-list entry) is reported; the retired workers of
  // the board's history are measured too but say nothing. Once per agent.
  const text = [...lines, ...waits].join('\n');
  const named = (id) => new RegExp(`(?<![\\w-])${id}(?![\\w-])`).test(text);
  const said = new Set();
  for (const m of measured.values()) if (m?.mismatch && !said.has(m.agentId) && named(m.agentId) && said.add(m.agentId)) head.push(`MODEL-MISMATCH ${m.role} ${m.agentId}: it ran on ${m.model}, ${m.wanted} was meant; dispatch new agents with the model= on the line, and do not resume this one for work that needs the other model`);
  for (const n of board.settings.notes || []) head.push(`NOTE ${n}`);
  const due = process.env.AGT_ROLE ? null : briefDue(board, session);
  if (due) head.unshift(due);
  const p = pausedBoard(board);
  if (p) {
    const paused = [...st.values()].filter((s) => s.paused).length;
    return [`PAUSED since ${p.t} ("${p.words}"): dispatch, resume and land nothing; ${paused} ticket(s) paused, ${waits.filter((w) => !/ landing:|^HELD /.test(w)).length} agent(s) still finishing their step; agt resume when the owner says so`,
      ...head, ...lines.filter((l) => l.startsWith('OWNER ')), ...waits];
  }
  const acting = lines.filter((l) => !/^(OFFER-FULLTESTS|LESSONS-FULL)/.test(l));
  return [...head, ...lines, ...waits, acting.length ? null : waits.length ? 'BUSY' : over ? null : 'IDLE'].filter(Boolean);
}

// AGT-58: the same agent ending again and again is not just resumed.
function endedAgain(board, t, s, agent) {
  const n = B.readLog(board, t.id).filter((e, i) => i > s.need && e.event === 'ended' && e.agent === agent).length;
  if (n >= 2 && s.fast) return ` (it ended ${n} times without its step: do not resume it; agt stop ${t.id} --stopped "<why>")`;
  return n < 2 ? '' : ` (it ended ${n} times without its step: do not just resume it; fix what stops it, or ask the owner with agt question new --ticket ${t.id})`;
}

// REV-22: the ticket's branch holds more than labels on top of the hand-over.
function movedSinceSubmit(board, t, s) {
  const tip = gitTry(board.root, 'rev-parse', '--verify', '--quiet', B.branchOf(t.id)).out;
  return !!tip && !!s.submitted && tip !== s.submitted && nonLabelChanges(board.root, s.submitted, tip).length > 0;
}

// The review round after land sent a ticket back and it was resubmitted:
// what changed since the commit it had passed (or was accepted) at.
function backStage({ stage, round, since: at, red }) {
  const since = String(at || '').slice(0, 7) || 'the passed commit';
  if (stage === 'changed-after-accept') return `changed-after-accept round ${round} since ${since}: accepted as is there, its branch then changed more than label lines; judge every commit since then against the DoD`;
  if (stage === 'changed-after-pass') return `changed-after-pass round ${round} since ${since}: its branch changed after it passed; judge every commit since then against the DoD`;
  if (red) return `land-back round ${round} since ${since}: the tests were red with main merged in; judge only the fix since then`;
  return `land-back round ${round} since ${since}: judge only the merge since then`;
}
