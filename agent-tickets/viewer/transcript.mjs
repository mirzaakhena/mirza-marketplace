// The one place the viewer knows about Claude Code transcripts (F90): an
// agent's transcript is a file of JSON lines, and the last tool call in it
// is what the agent is doing now. With no file, or a file of another shape,
// this answers null and the page shows only that the agent is at work.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { findTranscript } from '../core/context.mjs';

const TAIL = 256 * 1024;
const short = (s, n) => {
  const one = String(s || '').replace(/\s+/g, ' ').trim();
  return one.length > n ? `${one.slice(0, n - 1)}…` : one;
};

// Assumption DMN5GN: the transcript of an agent is looked for first where its
// dispatch's session puts it (<claude dir>/projects/*/<session>/subagents/
// agent-<id>.jsonl), then the way agt context finds it (core/context.mjs);
// a path found is kept for the life of the server, a miss is tried again
// after 30 seconds.
const found = new Map(); // agent -> { file, at }
export function transcriptOf(agent, session, claudeDir = process.env.AGT_CLAUDE_DIR || path.join(os.homedir(), '.claude')) {
  if (!agent || !/^[A-Za-z0-9_-]+$/.test(agent)) return null;
  const hit = found.get(agent);
  if (hit && (hit.file ? fs.existsSync(hit.file) : Date.now() - hit.at < 30000)) return hit.file;
  let file = null;
  const projects = path.join(claudeDir, 'projects');
  if (session && /^[A-Za-z0-9_-]+$/.test(session)) {
    try {
      for (const p of fs.readdirSync(projects)) {
        const f = path.join(projects, p, session, 'subagents', `agent-${agent}.jsonl`);
        if (fs.existsSync(f)) {
          file = f;
          break;
        }
      }
    } catch {}
  }
  if (!file) file = findTranscript(agent, claudeDir);
  found.set(agent, { file, at: Date.now() });
  return file;
}

function describe(name, input) {
  name = typeof name === 'string' && name ? name : 'a tool';
  if (!input || typeof input !== 'object') return name;
  if (typeof input.description === 'string' && input.description.trim()) return short(input.description, 160);
  if (name === 'Bash') return short(input.command, 120) || name;
  if (input.file_path) return `${name} ${path.basename(String(input.file_path))}`;
  if (input.pattern) return `${name} "${short(input.pattern, 60)}"`;
  return name;
}

// { step, tool, at } of the last tool call made after `since` (ms), or null.
export function lastStep(file, since = 0) {
  if (!file) return null;
  let text;
  try {
    const size = fs.statSync(file).size;
    const fd = fs.openSync(file, 'r');
    const buf = Buffer.alloc(Math.min(size, TAIL));
    fs.readSync(fd, buf, 0, buf.length, size - buf.length);
    fs.closeSync(fd);
    text = buf.toString('utf8');
  } catch {
    return null;
  }
  const lines = text.split('\n');
  for (let i = lines.length - 1; i >= 0; i--) {
    if (!lines[i].includes('"tool_use"')) continue;
    let rec;
    try {
      rec = JSON.parse(lines[i]);
    } catch {
      continue; // the first line of a tail is usually cut in half
    }
    const content = rec?.message?.content;
    if (rec?.type !== 'assistant' || !Array.isArray(content)) continue;
    const use = [...content].reverse().find((c) => c?.type === 'tool_use');
    if (!use) continue;
    const at = rec.timestamp ? new Date(rec.timestamp).getTime() : null;
    if (since && at && at < since - 1000) return null; // a step of an earlier dispatch is not this one's
    return { step: describe(use.name, use.input), tool: use.name, at };
  }
  return null;
}
