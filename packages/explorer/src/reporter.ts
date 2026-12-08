import { createServer, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import { join } from "node:path";
import { businessWatcher, type BusinessEvent } from "./business.js";
import { livePage, type LiveItem } from "./view/live.js";

/** The parts of a node:test event this reporter reads. */
type TestEvent = { type: string; data: { name?: string; nesting?: number; file?: string; line?: number; column?: number; skip?: unknown; todo?: unknown; details?: { duration_ms?: number; type?: string; error?: { message?: string; stack?: string; cause?: { message?: string; stack?: string } } } } };

/** A failure as text: the assertion's own message (node wraps it as the `cause` of "test failed"), cut to a size a panel can hold. */
function failureText(error: NonNullable<NonNullable<TestEvent["data"]["details"]>["error"]>): string {
  const inner = error.cause ?? error;
  return (inner.stack ?? inner.message ?? error.message ?? "failed").slice(0, 3000);
}

function shortFile(file: string | undefined): string {
  if (file === undefined) return "(no file)";
  const cwd = process.cwd() + "/";
  return file.startsWith(cwd) ? file.slice(cwd.length) : file;
}

/**
 * A node:test reporter that serves a live page while the run goes: `--test-reporter=skeleto-explorer/reporter`, next to the usual terminal reporter.
 * It yields only one line (the address); the terminal output stays the other reporter's. `SKELETO_LIVE=0` turns it off; `SKELETO_LIVE_PORT` chooses the port (default: a free one).
 * Business events: the transition cases that `assertTransition` writes while the tests run are read from `.skeleto/transitions` in the working directory
 * (`SKELETO_LIVE_RESULTS` names another folder) and shown as sentences; test files are not changed.
 * The server listens on 127.0.0.1 only and stops when the run ends; the page then keeps showing the last state.
 */
export default async function* reporter(source: AsyncIterable<TestEvent>): AsyncGenerator<string> {
  if (process.env.SKELETO_LIVE === "0") { for await (const _ of source) { /* drain */ } return; }
  const items: LiveItem[] = [];
  const events: BusinessEvent[] = [];
  const clients = new Set<ServerResponse>();
  const stack: string[] = [];
  const gone = new Set<number>();
  let finished = false;
  const send = (res: ServerResponse, message: unknown): void => { res.write(`data: ${JSON.stringify(message)}\n\n`); };
  const publish = (item: LiveItem): void => { for (const res of clients) send(res, item); };

  const server = createServer((req, res) => {
    if (req.url === "/events") {
      res.writeHead(200, { "content-type": "text/event-stream", "cache-control": "no-cache", connection: "keep-alive" });
      // A page that connects late gets everything so far first, so it never misses a box.
      for (const item of items) if (!gone.has(item.id)) send(res, item);
      for (const event of events) send(res, event);
      if (finished) { send(res, { done: true }); res.end(); return; }
      clients.add(res);
      req.on("close", () => clients.delete(res));
      return;
    }
    res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
    res.end(livePage());
  });
  const port = Number(process.env.SKELETO_LIVE_PORT ?? 0);
  await new Promise<void>((resolve, reject) => { server.once("error", reject); server.listen(Number.isInteger(port) ? port : 0, "127.0.0.1", resolve); });
  yield `Live tests: http://127.0.0.1:${(server.address() as AddressInfo).port}/\n`;

  // Events carry no id, so a box is found again by where the test is declared (file, line, column, name); the first one in the wanted state wins, because a loop makes
  // several tests with one position and name. The parents are not known when a test is enqueued (node enqueues all tests of one level before the nested ones),
  // but they are when it is dequeued, which is when it starts to run: `stack` follows the chain being run, and the box gets its full name then.
  const keyOf = (d: TestEvent["data"]): string => `${d.file}\0${d.line}\0${d.column}\0${d.name}`;
  const find = (key: string, states: LiveItem["state"][]): LiveItem | undefined => { for (const state of states) { const hit = items.find((i) => keys.get(i.id) === key && i.state === state); if (hit !== undefined) return hit; } return undefined; };
  const keys = new Map<number, string>();
  const make = (d: TestEvent["data"]): LiveItem => { const item: LiveItem = { id: items.length, group: shortFile(d.file), name: d.name ?? "", state: "queued" }; items.push(item); keys.set(item.id, keyOf(d)); return item; };

  const watcher = businessWatcher(process.env.SKELETO_LIVE_RESULTS ?? join(process.cwd(), ".skeleto", "transitions"), Date.now(), (event) => {
    const full = { ...event, id: events.length };
    events.push(full);
    publish(full as unknown as LiveItem);
  });
  const timer = setInterval(watcher.poll, 100);

  for await (const event of source) {
    const d = event.data;
    if (d === undefined || d.name === undefined) continue;
    const nesting = d.nesting ?? 0, key = keyOf(d);
    // The test file itself is announced as a test of its own; it only gets a box when the file fails as a whole (cannot be loaded).
    const isFile = nesting === 0 && d.file !== undefined && (d.file === d.name || d.file.endsWith("/" + d.name));
    if (event.type === "test:enqueue") {
      if (!isFile) publish(make(d));
    } else if (event.type === "test:dequeue") {
      stack.length = nesting;
      stack[nesting] = d.name;
      const item = find(key, ["queued"]);
      if (item !== undefined) { item.name = stack.join(" > "); item.state = "running"; publish(item); }
    } else if (event.type === "test:pass" || event.type === "test:fail") {
      const item = find(key, ["running", "queued"]) ?? make(d);
      // A suite is a group of tests, not a test: its box is taken away again.
      if (d.details?.type === "suite" && (event.type === "test:pass" || (d.details.error as { failureType?: string } | undefined)?.failureType === "subtestsFailed")) { gone.add(item.id); for (const res of clients) send(res, { id: item.id, gone: true }); continue; }
      item.state = event.type === "test:fail" ? "fail" : d.skip !== undefined && d.skip !== false ? "skip" : d.todo !== undefined && d.todo !== false ? "todo" : "pass";
      item.durationMs = d.details?.duration_ms;
      if (d.details?.error !== undefined) item.message = failureText(d.details.error);
      publish(item);
    }
  }
  clearInterval(timer);
  watcher.poll();
  finished = true;
  for (const res of clients) { send(res, { done: true }); res.end(); }
  clients.clear();
  await new Promise<void>((resolve) => { server.close(() => resolve()); server.closeAllConnections(); });
}
