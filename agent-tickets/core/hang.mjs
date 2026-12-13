// Shell commands that never end on their own in an agent's shell, where no
// keyboard is attached and nobody presses Ctrl-C. The guard refuses them
// before they run, as kerjaan2's guard did (core/hang.mjs there).
//
// This is not a shell parser and does not try to be: it looks for the few
// shapes that hung real agents, after quoted text and heredoc bodies are
// taken out, so prose in a commit message or a ticket note is never read as
// a command. What it cannot see cheaply the time limit on every test run
// covers (test_timeout_minutes).

const STANDARD = 'Run tests in the foreground with `agt test <id>` (or `agt test <id> -- <command>`): it always ends, at test_timeout_minutes at the latest. If a command was moved to the background, wait for its completion notice.';

// Quoted text becomes one placeholder word; heredoc bodies disappear, their
// `<<` stays so the command reading them is seen to have input.
function plain(cmd) {
  let s = String(cmd);
  // Heredocs: from the line after `<<WORD` to the line that is WORD alone.
  s = s.replace(/<<-?\s*(['"]?)([A-Za-z_][A-Za-z0-9_]*)\1([^\n]*)\n[\s\S]*?\n\s*\2\s*(?=\n|$)/g, '<<HEREDOC$3');
  s = s.replace(/'[^']*'/g, ' Q ').replace(/"(?:\\.|[^"\\])*"/g, ' Q ').replace(/\$\((?:[^()]|\([^()]*\))*\)/g, ' Q ');
  return s;
}

// The simple commands, each with whether its input comes from a pipe.
function segments(s) {
  const out = [];
  const parts = s.split(/(\|\||&&|\||;|&|\n|\(|\)|\{|\}|\bthen\b|\bdo\b|\belse\b)/);
  let piped = false;
  for (const p of parts) {
    if (p === '|') {
      piped = true;
      continue;
    }
    if (/^(\|\||&&|;|&|\n|\(|\)|\{|\}|then|do|else)$/.test(p)) {
      piped = false;
      continue;
    }
    if (!p.trim()) continue;
    out.push({ words: p.trim().split(/\s+/), piped });
    piped = false;
  }
  return out;
}

const WRAPPERS = new Set(['sudo', 'exec', 'command', 'nohup', 'time', 'env', 'builtin']);

function commandOf(words) {
  let i = 0;
  while (i < words.length && (/^[A-Za-z_][A-Za-z0-9_]*=/.test(words[i]) || WRAPPERS.has(words[i]))) i++;
  return { name: words[i] || '', args: words.slice(i + 1) };
}

// Operands: what is left once options and redirections (with their targets) are gone.
function operands(args) {
  const out = [];
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (/^\d*(>>?|<|&>|>&|<>)&?$/.test(a)) {
      i++; // the target is the next word
      continue;
    }
    if (/^\d*(>>?|<|&>|>&|<>)/.test(a) || a === '-') continue;
    if (a.startsWith('-') && a !== '--') continue;
    out.push(a);
  }
  return out;
}

const readsInput = (args) => args.some((a) => /^\d*<(?!&)/.test(a) || /^<</.test(a));

export function hangReason(cmd) {
  const s = plain(cmd);
  for (const { words, piped } of segments(s)) {
    const { name, args } = commandOf(words);
    // 1. A command that copies its input, given no file and no input: it
    //    waits for a keyboard that never types (`cat > /tmp/x`).
    if ((name === 'cat' && !operands(args).length) || name === 'tee') {
      if (!piped && !readsInput(args)) {
        return `\`${name}\` here has nothing to read: no file, no pipe, no \`<\` or heredoc, so it waits for keyboard input that never comes and the command never ends. Give it a file, or write the file with a heredoc (\`cat > f <<'EOF'\` ... \`EOF\`).`;
      }
    }
    // 2. Following a file or a log for ever.
    if (name === 'tail' && args.some((a) => /^-[A-Za-z0-9]*[fF]/.test(a) || a === '--follow' || a.startsWith('--follow='))) {
      return '`tail -f` follows the file for ever: the command never ends. Read it once (`tail -n 50 <file>`).';
    }
    if (name === 'watch') return '`watch` repeats for ever: the command never ends.';
  }
  // 3. A wait loop with no limit: `until [ -s out ]; do sleep 5; done`. A loop
  //    that counts (`-lt`, `((i++))`, `$SECONDS`) or runs a list (`for`) ends.
  const loop = /\b(while|until)\b([\s\S]*?)\bdo\b([\s\S]*?)\bdone\b/g;
  for (let m; (m = loop.exec(s)); ) {
    const whole = m[2] + m[3];
    if (!/(^|[\s;&|(])sleep\b/.test(whole)) continue;
    if (/-(lt|le|gt|ge|eq|ne)\b|\(\(|\bSECONDS\b|\btimeout\b|\bseq\b/.test(whole)) continue;
    return 'this loop waits with `sleep` and has no limit: if what it waits for never happens (the writer died, the file stays empty, the run never starts), it never ends.';
  }
  return null;
}

export const hangMessage = (reason) => `agent-tickets: this command was refused before it ran: ${reason} ${STANDARD}`;
