// Context limit (AGT-45..48): measured from the token use in the subagent's
// transcript (AGT-46).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

// Assumption F7CPVE: a subagent's transcript is the file
// <claude dir>/projects/<project>/<session>/subagents/agent-<id>.jsonl
// (AGT_CLAUDE_DIR, else ~/.claude); failing that, any .jsonl under
// projects/ whose name holds the id. Its context is the last assistant
// turn's input_tokens + cache_creation_input_tokens + cache_read_input_tokens,
// as a share of the setting context_window (default 1000000).
export function findTranscript(agentId, claudeDir = process.env.AGT_CLAUDE_DIR || path.join(os.homedir(), '.claude')) {
  const projects = path.join(claudeDir, 'projects');
  if (!/^[A-Za-z0-9_-]+$/.test(agentId) || !fs.existsSync(projects)) return null;
  const hits = [];
  const walk = (dir, depth) => {
    let entries = [];
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const e of entries) {
      const p = path.join(dir, e.name);
      if (e.isDirectory() && depth < 4) walk(p, depth + 1);
      else if (e.isFile() && e.name.endsWith('.jsonl') && e.name.includes(agentId)) hits.push(p);
    }
  };
  walk(projects, 0);
  hits.sort((a, b) => fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs);
  return hits.find((h) => path.basename(h) === `agent-${agentId}.jsonl`) || hits[0] || null;
}

export function lastContextTokens(file) {
  const lines = fs.readFileSync(file, 'utf8').split('\n');
  for (let i = lines.length - 1; i >= 0; i--) {
    if (!lines[i].includes('"usage"')) continue;
    try {
      const u = JSON.parse(lines[i]).message?.usage;
      if (u) return (u.input_tokens || 0) + (u.cache_creation_input_tokens || 0) + (u.cache_read_input_tokens || 0);
    } catch {}
  }
  return null;
}

export function measure(board, agentId, file = findTranscript(agentId)) {
  if (!file) return null;
  const tokens = lastContextTokens(file);
  if (tokens === null) return null;
  const window = board.settings.context_window;
  const pct = Math.round((tokens * 1000) / window) / 10;
  return { agentId, file, tokens, window, pct, limit: board.settings.context_limit, retire: pct > board.settings.context_limit };
}
