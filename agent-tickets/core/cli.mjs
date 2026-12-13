// The agt command line: one table of commands, each with who runs it, its
// usage and its help. Output is one fact per line, led by a status word.
import * as board from './cmd-board.mjs';
import * as dod from './cmd-dod.mjs';
import * as work from './cmd-work.mjs';
import * as agents from './cmd-agent.mjs';
import { next } from './cmd-next.mjs';
import { refusal } from './roles.mjs';
import { AgtError } from './util.mjs';

// who: foreman (no AGT_ROLE; owner-only ones need --words), analyst, worker, reviewer, all.
const C = {
  init: { sum: 'create the board in this repo', fn: board.init, who: 'foreman', usage: 'agt init [--language "<lang>"] [--fast "<cmd>"] [--full "<cmd>"] [--main <branch>]', help: 'Create the board .agent-tickets/ in this repo, with settings.json (defaults filled in), lessons.md and one folder per status.' },
  new: { sum: 'write a ticket (backlog, or todo with --todo)', fn: board.create, who: 'analyst', usage: 'agt new "<title>" [--type feature|bug|task] [--background "<text>"] [--request "<1-3 sentences>"] [--repro "<numbered steps>"] [--todo] [--milestone <MS-id|current|next>] [--light] [--blocked-by <ids>] [--related <ids>]', help: 'Write a ticket (LIFE-T1). Without --todo it goes to backlog (Title and Background are enough). With --todo it goes straight to todo and needs --request (and --repro for a bug); its milestone is the one the owner named, else the next one, created when there is none (MIL-7, MIL-8). Text "-" reads stdin. Prints CREATED <id> <status> <milestone> and FILE <path>.' },
  set: { sum: 'change frontmatter fields', fn: board.set, who: 'analyst', usage: 'agt set <id> key=value...   keys: title type light blocked_by related milestone', help: 'Change frontmatter. blocked_by and related take comma-separated ids; setting blocked_by clears a prerequisite stop (the DoD stage resumes once those tickets are done). light only before the seal.' },
  write: { sum: 'replace one section of a ticket', fn: board.write, who: 'analyst|worker', usage: 'agt write <id> "<section>" "<text>"   (text "-" reads stdin)', help: 'Replace one section. Analyst: Title, Background, How to reproduce, Request. Worker: Done when, Out of scope, Manual checks, Handoff. Sealed sections (Request, How to reproduce, Done when, Out of scope) are refused after the seal until the owner\'s amend (DOD-23). Questions and Review are written by the tool.' },
  show: { sum: 'print a ticket and its state', fn: board.show, who: 'all', usage: 'agt show <id> [--path] [--state]', help: 'Print the ticket file and its state lines: STATUS (status, phase, who acts next), AGENTS, SEAL, COUNTED-RUN (the trusted test run and its content fingerprint, REV-14), WORKTREE.' },
  ls: { sum: 'list tickets, one per line', fn: board.ls, who: 'all', usage: 'agt ls [status...] [--milestone <id>] [--all]', help: 'One line per ticket: <id> <status> <phase> <milestone> [light] <title>. Done tickets only with --all or "done".' },
  status: { sum: 'the board at a glance', fn: board.status, who: 'all', usage: 'agt status', help: 'The board at a glance: each milestone with its counts per status, active work against max_parallel, tickets waiting for the owner, the land queue, tickets landed since the last green full run (TEST-9).' },
  move: { sum: 'backlog <-> todo', fn: board.move, who: 'analyst', usage: 'agt move <id> todo|backlog [--milestone <MS-id|current|next>]', help: 'backlog -> todo (LIFE-T2, AGT-49): needs Request (and How to reproduce for a bug); sets the milestone (the next one by default). todo -> backlog only before the seal.' },
  milestone: { sum: 'create, list, assign, show, pass milestones', fn: board.milestone, who: 'analyst (pass: owner via foreman)', usage: 'agt milestone new [--title "<t>"] | ls | set <ticket> <MS-id|current|next> | show <MS-id> | pass <MS-id> --words "<owner>"', help: 'Milestones MS-yymmddHHMM (MIL-6). A ticket\'s milestone is a recommendation and moves any time (MIL-11). show lists the gate\'s conditions: open tickets, full tests, debts due, accepted debts, manual checks (MIL-14). pass records the owner passing the gate; it needs green full tests after the last landing.' },
  history: { sum: 'the ticket log', fn: board.history, who: 'all', usage: 'agt history <id>|board', help: 'The ticket log (or the board log), one event per line.' },
  lessons: { sum: 'list, add, check lessons.md', fn: board.lessons, who: 'worker adds; analyst tidies', usage: 'agt lessons [ls] | add "<general lesson>" | check', help: 'lessons.md (REC-5..8). A lesson is a general pattern and how to avoid it, never a fact of the moment. check says LESSONS-FULL when over lessons_limit: the analyst tidies the file (it may edit lessons.md directly).' },
  split: { sum: 'split a ticket that is too big', fn: board.split, who: 'analyst', usage: 'agt split <id> "<title>" "<request>" ["<title>" "<request>" ...]', help: 'Split a ticket stopped as too big (LIFE-T6): the parts go to todo in the same milestone, related to it. The original stays as the first part: narrow its Request with agt write.' },
  labels: { sum: 'check code labels, owner queue, debts due', fn: board.labels, who: 'all', usage: 'agt labels [--due <MS-id>]', help: 'Scan the code for labels (LBL-4): MALFORMED, DUPLICATE ids, DANGLING (:id) references (exit 1 if any), QUEUE (open Gap/Assumption/Recommendation, LBL-17), ANSWERED (owner answered, Decision not yet in code), DUE (TechDebt Shortcut per milestone), DEBT-UNLABELLED (accepted as is, no TechDebt label naming the ticket yet).' },
  'label-id': { sum: 'print a fresh label id', fn: board.labelId, who: 'all', usage: 'agt label-id', help: 'Print a fresh label id: 6 characters, Crockford base32 without I L O U, unused in the code (LBL-6).' },
  ask: { sum: 'record a question for the owner', fn: dod.ask, who: 'worker', usage: 'agt ask <id> "<question>" [--gap <labelId>]', help: 'Record a question in the ticket; the ticket waits for the owner (LIFE-T4). In the DoD stage: unclear Request, undecided business, a bug that does not reproduce. In the work stage only with --gap: a Gap about money, data or access, written in the code first (LIFE-T13, DOD-18).' },
  answer: { sum: "record the owner's answer", fn: dod.answer, who: 'foreman', usage: 'agt answer <n> "<owner words>" | agt answer <id> Q<k> "<words>" | agt answer <labelId> "<words>"', help: 'Record the owner\'s answer in their own words (OWN-9): <n> is the number from agt questions. A ticket question is marked answered in its Questions; a label answer is kept on the board until a Decision label replaces it in the code (LBL-8).' },
  questions: { sum: 'numbered list of everything waiting for the owner', fn: dod.questions, who: 'all', usage: 'agt questions', help: 'Every item waiting for the owner, numbered once and for good: open ticket questions, owner choices (DoD after two round trips, two rejections, raised light DoD), open owner-queue labels. The owner may answer "nomor 3: ...".' },
  stop: { sum: 'stop the DoD stage: prerequisite or split', fn: dod.stop, who: 'worker', usage: 'agt stop <id> --prerequisite "<what must be in main first>" --at <file:line>  |  agt stop <id> --split "<why too big>"', help: 'Stop in the DoD stage before proposing (LIFE-T5, LIFE-T6, DOD-19). The foreman then puts the prerequisite first or asks the analyst to split.' },
  propose: { sum: 'hand the DoD to the reviewer (light: seal now)', fn: dod.propose, who: 'worker', usage: 'agt propose <id> [--done-when "<- [ ] lines>"] [--out-of-scope "<text>"]', help: 'Hand the DoD to the reviewer (LIFE-T7). Done when needs "- [ ] " lines with their depth of proof; Out of scope must not be empty. A light ticket is sealed at once and becomes ready (LIFE-T11, DOD-27).' },
  'dod-verdict': { sum: 'agree or return a proposed DoD', fn: dod.dodVerdict, who: 'reviewer', usage: 'agt dod-verdict <id> agree|return --note "<why>"', help: 'Judge the proposed DoD against the Request: too empty or too full (DOD-13). agree seals the contract and marks the ticket ready (LIFE-T10). return sends it to the same worker; the second return goes to the owner (DOD-32, LIFE-T9).' },
  amend: { sum: 'the owner changes a sealed contract', fn: dod.amend, who: 'owner via foreman', usage: 'agt amend <id> --words "<owner\'s words>"', help: 'The owner changes a sealed contract (DOD-23, DOD-33, LIFE-T22). Opens the sealed sections for agt write; the ticket goes back to its worker (review -> in_progress, todo loses ready). The seal is taken again at the reviewer\'s agreement (todo) or at submit.' },
  owner: { sum: "record the owner's choice", fn: dod.owner, who: 'owner via foreman', usage: 'agt owner <id> agree|retry|retry-same|retry-new|accept|keep --words "<owner\'s words>" [--unmet 2,3]', help: 'The owner\'s choice. After two DoD round trips: agree (seal as written) or retry. After two rejections (REV-21): retry-same, retry-new (agt next then asks for a new worker), accept (passed and lands; unmet Done when lines become TechDebt to be labelled, default from the last rejection\'s grounds). Raised light ticket with a disputed DoD: keep.' },
  'remove-reviewer': { sum: 'the owner removes a reviewer', fn: dod.removeReviewer, who: 'owner via foreman', usage: 'agt remove-reviewer <id> --words "<owner\'s words>"', help: 'Only the owner removes a reviewer (DOD-30). The ticket then goes the light way: its DoD holds as written, its tests decide.' },
  start: { sum: 'start a ready ticket in its worktree', fn: work.start, who: 'foreman', usage: 'agt start <id>', help: 'Start a ready ticket (LIFE-T12): all blocked_by tickets done, active work under max_parallel. Creates the worktree .agent-tickets/worktrees/<id> on branch agt/<id> from main (the board left out), runs worktree_setup, moves it to in_progress. Prints WORKTREE and BRANCH.' },
  test: { sum: 'run tests without handing over', fn: work.test, who: 'worker|reviewer', usage: 'agt test <id> [--specific|--fast|--failed] [--tests "<cmd>"] [--dir <path>] [-- <command>]', help: 'Run tests in the ticket\'s worktree (or --dir) without handing over. Default: specific then fast. --failed reruns only the tests that failed last (TEST-6). Failures are named with their error and the log path (TEST-5). Logged, never counted (TEST-7).' },
  redproof: { sum: 'record the red-proof for sensitive paths', fn: work.redproof, who: 'worker', usage: 'agt redproof <id> "<guards broken on purpose, tests that went red>"', help: 'Record the red-proof required before submit when the change touches sensitive_paths (REV-18).' },
  submit: { sum: 'hand over: seal check, full specific + fast run', fn: work.submit, who: 'worker', usage: 'agt submit <id> [--tests "<specific test command>"|--tests none]', help: 'Hand over (LIFE-T14): clean worktree, Handoff written, contract unchanged since the seal unless amended (DOD-25), red-proof when sensitive paths are touched; then the full run of specific + fast tests (TEST-3), counted and logged with the content fingerprint. Without a reviewer (light) the ticket is passed at once (LIFE-T18).' },
  verdict: { sum: 'pass or reject the work, citing the DoD', fn: work.verdict, who: 'reviewer', usage: 'agt verdict <id> pass|reject --note "<evidence>" [--note ...] [--grounds done-when:<n>,out-of-scope,regression,claude-md,dod]', help: 'Judge the work against the DoD (LIFE-T15..T17). reject must cite the DoD (REV-1); the second rejection goes to the owner with three options (REV-4, REV-21). The tool refuses when the worktree is dirty or commits after the hand-over add anything but label comments (REV-12, REV-13). The verdict is written into Review.' },
  land: { sum: 'merge the front of the queue into main', fn: work.land, who: 'foreman', usage: 'agt land [<id>]', help: 'Land the front of the queue (LIFE-T19, LIFE-8): merge main into a temporary copy, run specific + fast tests on that content (LIFE-9), merge into main with the board in the same commit. Conflict or red: BACK to the same worker (LIFE-T20). A light ticket over light_max_files or touching sensitive paths: RAISED, gets a reviewer (LIFE-T21). Reports Assumption labels that entered main (LBL-23) and MILESTONE-REACHED.' },
  fulltest: { sum: 'run the full tests on main', fn: work.fulltest, who: 'foreman', usage: 'agt fulltest [<MS-id>] [--since]', help: 'Run full_test_command on main in a temporary copy and record it (TEST-8, LIFE-T24). --since lists the tickets (and files) landed since the last green full run (TEST-13).' },
  next: { sum: "the foreman's next actions", fn: next, who: 'foreman', usage: 'agt next', help: 'The foreman\'s next actions, one per line: OWNER, LAND, REVIEW, WORK, PREREQ, SPLIT, START, DOD (within max_parallel), RETIRE, STUCK, FULLTESTS, GATE, BUGS, OFFER-FULLTESTS, LESSONS-FULL, WAIT; then BUSY or IDLE when nothing is to be done. "resume <agent>" means the same agent, "reuse <agent> from <ticket>" a related ticket\'s worker (AGT-40), "new" a fresh one. Record each dispatch with agt agent.' },
  agent: { sum: 'record a dispatched or resumed agent', fn: agents.agent, who: 'foreman (or a hook)', usage: 'agt agent <id> worker|reviewer <agentId> [--session <id>] [--retire]  |  agt agent - analyst <agentId>', help: 'Record a dispatched or resumed agent in the ticket log (REC-3, AGT-41). Every dispatch and every resume is recorded: that is how agt next knows an agent is at work. A ticket keeps one reviewer; --retire replaces it past the context limit (AGT-39).' },
  context: { sum: "measure a subagent's context", fn: agents.context, who: 'foreman', usage: 'agt context <agentId> [--transcript <file>]', help: 'Measure a subagent\'s context from its transcript (AGT-46): CONTEXT <id> <pct>% ... OK|RETIRE (exit 3 on RETIRE, over context_limit of context_window).' },
  guard: { sum: 'PreToolUse hook: role guard', fn: agents.guard, who: 'PreToolUse hook', usage: 'agt guard   (hook JSON on stdin)', help: 'For a subagent (agent_type ending in worker, reviewer or analyst): denies git push, branch switch, history rewrite and worktree changes (AGT-30); denies edits to the board (AGT-28), and for a worker or reviewer edits outside its ticket\'s worktree (AGT-27, REV-12); prefixes Bash commands with export AGT_ROLE=<role> AGT_AGENT=<id> so agt knows the caller.' },
};

function help(cmd) {
  if (cmd && C[cmd]) return console.log(`${C[cmd].usage}\nWho: ${C[cmd].who}\n${C[cmd].help}`);
  const lines = ['agt — agent-tickets. Run from the project repo or any of its worktrees. `agt help <command>` for one command.', ''];
  for (const [name, c] of Object.entries(C)) lines.push(`${name.padEnd(16)} ${c.sum.padEnd(50)} ${c.who}`);
  lines.push('', 'Env: AGT_ROLE (worker|reviewer|analyst; none = foreman), AGT_AGENT (agent id), AGT_CLAUDE_DIR (default ~/.claude).');
  console.log(lines.join('\n'));
}

export function main(argv) {
  const [cmd, ...rest] = argv;
  if (!cmd || cmd === 'help' || cmd === '--help' || cmd === '-h') return help(rest[0]);
  if (rest.includes('--help')) return help(cmd);
  try {
    const c = C[cmd];
    if (!c) throw new AgtError(`unknown command "${cmd}". Run \`agt help\`.`);
    const pos = rest.filter((a) => !a.startsWith('--'));
    // AGT-33: a subagent's rights, held by the tool itself.
    const why = refusal(cmd, pos);
    if (why) throw new AgtError(`REFUSED ${why}. Nothing was changed. Say what is needed in your report; the foreman decides.`, 6);
    const r = c.fn(rest);
    if (r && typeof r.catch === 'function') r.catch(fail);
  } catch (e) {
    fail(e);
  }
}

function fail(e) {
  if (!(e instanceof AgtError)) throw e;
  console.error(`agt: ${e.message}`);
  process.exitCode = e.code;
}
