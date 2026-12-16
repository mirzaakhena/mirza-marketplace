import assert from "node:assert/strict";
import { STATUS_CODES, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { after, describe, it } from "node:test";
import express from "express";
import type { Request } from "express";
import { mount, mountFallback, type Answers, type Refusal, type Route } from "skeleto-express";
import type { Context } from "skeleto";

const SECRET = "password for db is hunter2";
const servers: Server[] = [];

/**
 * Starts an app with the given routes behind a JSON body parser, mounts the fallback last unless told not to, and returns its base URL.
 * Without the fallback, an error a route lets escape reaches Express's own handler, which answers with the error's text.
 */
async function serve(routes: Route<unknown, unknown>[], answers?: Answers, before?: (app: express.Express) => void, fallback = true): Promise<string> {
  const app = express();
  app.use(express.json({ limit: "1kb" }));
  before?.(app);
  for (const route of routes) mount(app, route, answers);
  if (fallback) mountFallback(app, answers);
  const server = app.listen(0);
  servers.push(server);
  await new Promise<void>((resolve) => server.once("listening", resolve));
  return `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
}

after(() => {
  for (const server of servers) server.close();
});

/** Fetches with a time limit, so a request that hangs fails the test instead of the run. */
async function call(url: string, init: RequestInit = {}): Promise<{ status: number; text: string }> {
  const res = await fetch(url, { ...init, signal: AbortSignal.timeout(3000) });
  return { status: res.status, text: await res.text() };
}

/** A recording log function. */
function recorder(): { logged: unknown[]; log: (error: unknown, http: Request) => void } {
  const logged: unknown[] = [];
  return { logged, log: (error) => void logged.push(error) };
}

function route(parts: Partial<Route<unknown, unknown>>): Route<unknown, unknown> {
  return { method: "get", path: "/x", useCase: async () => ({ ok: true }), request: () => ({}), ...parts };
}

function holdsNothingOf(text: string): void {
  for (const part of ["hunter2", "password", "Error", "at ", "boom", ".ts"]) assert.ok(!text.includes(part), `answer ${text} holds ${part}`);
}

class Refused extends Error {
  constructor(
    readonly kind: string,
    readonly code: string,
  ) {
    super(`refused: ${code}`);
  }
}

describe("a business refusal", () => {
  it("answers the status and body the application chose, for all its routes", async () => {
    const answers: Answers = { refusal: (refusal, status) => ({ status: refusal.code === "no_session" ? 401 : status, body: { kind: refusal.kind, code: refusal.code } }) };
    const base = await serve(
      [
        route({ path: "/a", useCase: async () => Promise.reject(new Refused("conflict", "already_taken")) }),
        route({ path: "/b", request: () => { throw new Refused("validation", "no_session"); } }),
        route({ path: "/c", useCase: async () => Promise.reject(new Refused("gone", "expired")), status: { gone: 410 } }),
      ],
      answers,
    );
    assert.deepEqual(await call(`${base}/a`), { status: 409, text: JSON.stringify({ kind: "conflict", code: "already_taken" }) });
    assert.deepEqual(await call(`${base}/b`), { status: 401, text: JSON.stringify({ kind: "validation", code: "no_session" }) });
    assert.deepEqual(await call(`${base}/c`), { status: 410, text: JSON.stringify({ kind: "gone", code: "expired" }) });
  });

  it("answers { message } and its code with the status of the map when the application shapes nothing, and is not logged", async () => {
    const { logged, log } = recorder();
    const base = await serve([route({ useCase: async () => Promise.reject(new Refused("not_found", "no_shelf")) })], { log });
    assert.deepEqual(await call(`${base}/x`), { status: 404, text: JSON.stringify({ message: "refused: no_shelf", code: "no_shelf" }) });
    assert.deepEqual(logged, []);
  });

  const carried: Record<string, { own: object; body: object }> = {
    "code, field and fill, with every kind of value": {
      own: { code: "units_over_stock", field: "units", fill: { available: 3, unit: "box", partial: false, shelves: ["north"] } },
      body: { code: "units_over_stock", field: "units", fill: { available: 3, unit: "box", partial: false, shelves: ["north"] } },
    },
    "code alone": { own: { code: "already_taken" }, body: { code: "already_taken" } },
    "fill without field": { own: { code: "too_late", fill: { hours: 72 } }, body: { code: "too_late", fill: { hours: 72 } } },
    "no other field it holds": { own: { code: "taken", secret: SECRET, gap: "K7M2QX" }, body: { code: "taken" } },
    "nothing of a code, field or fill of the wrong shape": { own: { code: 3, field: null, fill: "text" }, body: {} },
    "nothing of a fill that is a list": { own: { fill: ["a"] }, body: {} },
  };
  for (const [what, { own, body }] of Object.entries(carried)) {
    it(`answers by default with ${what}`, async () => {
      const value = Object.assign(new Error("no"), { kind: "conflict" }, own);
      const base = await serve([route({ useCase: async () => Promise.reject(value) })]);
      assert.deepEqual(await call(`${base}/x`), { status: 409, text: JSON.stringify({ message: "no", ...body }) });
    });
  }

  it("answers 500 when the default body cannot be read from the refusal", async () => {
    const { logged, log } = recorder();
    const value = { kind: "conflict", get code(): string { throw new Error(SECRET); } };
    const base = await serve([route({ useCase: async () => Promise.reject(value) })], { log });
    assert.deepEqual(await call(`${base}/x`), { status: 500, text: JSON.stringify({ message: "internal error" }) });
    assert.equal(logged.length, 1);
  });

  it("is not logged when the application shapes it either", async () => {
    const { logged, log } = recorder();
    const base = await serve([route({ useCase: async () => Promise.reject(new Refused("tech_debt", "later")) })], { log, refusal: (_r, status) => ({ status, body: {} }) });
    assert.equal((await call(`${base}/x`)).status, 501);
    assert.deepEqual(logged, []);
  });
});

describe("an unexpected error", () => {
  const thrown: Record<string, () => unknown> = {
    "an Error": () => new Error(SECRET),
    "an Error with an unknown kind": () => Object.assign(new Error(SECRET), { kind: "boom" }),
    "an Error whose kind is only inherited": () => Object.assign(new Error(SECRET), { kind: "constructor" }),
    "a thrown string": () => SECRET,
  };
  const places: Record<string, (value: unknown) => Partial<Route<unknown, unknown>>> = {
    "the use case": (value) => ({ useCase: async () => Promise.reject(value) }),
    "the request function": (value) => ({ request: () => { throw value; } }),
    "the context function": (value) => ({ context: (): Context => { throw value; } }),
  };

  for (const [what, make] of Object.entries(thrown)) {
    for (const [where, place] of Object.entries(places)) {
      it(`hides ${what} from ${where} behind 500 and logs the original value`, async () => {
        const { logged, log } = recorder();
        const value = make();
        const base = await serve([route(place(value))], { log });
        const answer = await call(`${base}/x`);
        assert.deepEqual(answer, { status: 500, text: JSON.stringify({ message: "internal error" }) });
        holdsNothingOf(answer.text);
        assert.equal(logged.length, 1);
        assert.equal(logged[0], value);
      });
    }
  }

  for (const where of ["request", "context"] as const) {
    it(`hides a rejection of an async ${where} function and logs it, and answers a refusal it rejects with`, async () => {
      const { logged, log } = recorder();
      const error = new Error(SECRET);
      const reject = (value: unknown) => ({ [where]: (async () => Promise.reject(value)) as never });
      const base = await serve([route({ path: "/hidden", ...reject(error) }), route({ path: "/refused", ...reject(new Refused("conflict", "taken")) })], { log });
      const answer = await call(`${base}/hidden`);
      assert.deepEqual(answer, { status: 500, text: JSON.stringify({ message: "internal error" }) });
      assert.deepEqual(logged, [error]);
      assert.deepEqual(await call(`${base}/refused`), { status: 409, text: JSON.stringify({ message: "refused: taken", code: "taken" }) });
    });
  }

  it("answers the body the application chose", async () => {
    const base = await serve([route({ useCase: async () => Promise.reject(new Error(SECRET)) })], { internal: { kind: "internal", code: "internal_error" }, log: () => {} });
    assert.deepEqual(await call(`${base}/x`), { status: 500, text: JSON.stringify({ kind: "internal", code: "internal_error" }) });
  });

  for (const fallback of [true, false]) {
    it(`is hidden when the Response cannot become JSON (${fallback ? "with" : "without"} the fallback)`, async () => {
      const { logged, log } = recorder();
      const base = await serve([route({ useCase: async () => ({ big: 1n }) })], { log }, undefined, fallback);
      assert.deepEqual(await call(`${base}/x`), { status: 500, text: JSON.stringify({ message: "internal error" }) });
      assert.equal(logged.length, 1);
    });
  }

  it("is logged with console.error when the application gives no log function", async (t) => {
    const seen: unknown[][] = [];
    t.mock.method(console, "error", (...args: unknown[]) => void seen.push(args));
    const error = new Error(SECRET);
    const base = await serve([route({ useCase: async () => Promise.reject(error) })]);
    const answer = await call(`${base}/x`);
    assert.equal(answer.status, 500);
    holdsNothingOf(answer.text);
    assert.equal(seen.length, 1);
    assert.ok(seen[0]!.includes(error));
  });
});

describe("when the application's own functions fail", () => {
  const cases: Record<string, { answers: Answers; value: unknown }> = {
    "the refusal function throws": { answers: { refusal: () => { throw new Error(SECRET); }, log: () => {} }, value: new Refused("conflict", "x") },
    "the refusal function returns nothing": { answers: { refusal: () => undefined as never, log: () => {} }, value: new Refused("conflict", "x") },
    "the refusal function returns a status HTTP has not": { answers: { refusal: () => ({ status: 99, body: SECRET }), log: () => {} }, value: new Refused("conflict", "x") },
    "the refusal function is async and rejects": { answers: { refusal: (async () => Promise.reject(new Error(SECRET))) as never, log: () => {} }, value: new Refused("conflict", "x") },
    "the refusal function is async and resolves": { answers: { refusal: (async (_r: Refusal, status: number) => ({ status, body: {} })) as never, log: () => {} }, value: new Refused("conflict", "x") },
    "the log function throws": { answers: { log: () => { throw new Error(SECRET); } }, value: new Error(SECRET) },
    "the log function rejects": { answers: { log: (() => Promise.reject(new Error(SECRET))) as () => void }, value: new Error(SECRET) },
    "the internal body is not JSON": { answers: { internal: { big: 1n }, log: () => {} }, value: new Error(SECRET) },
    "the refusal and log functions both throw": { answers: { refusal: () => { throw new Error(SECRET); }, log: () => { throw new Error(SECRET); } }, value: new Refused("conflict", "x") },
  };
  for (const [what, { answers, value }] of Object.entries(cases)) for (const fallback of [true, false]) {
    it(`answers 500 holding no part of any error when ${what} (${fallback ? "with" : "without"} the fallback)`, async (t) => {
      t.mock.method(console, "error", () => {});
      const base = await serve([route({ useCase: async () => Promise.reject(value) })], answers, undefined, fallback);
      const answer = await call(`${base}/x`);
      assert.deepEqual(answer, { status: 500, text: JSON.stringify({ message: "internal error" }) });
      holdsNothingOf(answer.text);
      // The server still answers the next request.
      assert.equal((await call(`${base}/x`)).status, 500);
    });
  }
});

describe("errors outside a route", () => {
  const post = (body: string) => ({ method: "POST", headers: { "content-type": "application/json" }, body });

  it("answers a broken JSON body 400, a body too large 413 and an unknown path 404, with no error text, and logs none of them", async () => {
    const { logged, log } = recorder();
    const base = await serve([route({ method: "post" })], { log });
    const broken = await call(`${base}/x`, post(`{"password": "hunter2"`));
    assert.deepEqual(broken, { status: 400, text: JSON.stringify({ message: "Bad Request" }) });
    const large = await call(`${base}/x`, post(JSON.stringify({ text: "a".repeat(2000) })));
    assert.equal(large.status, 413);
    assert.deepEqual(JSON.parse(large.text), { message: STATUS_CODES[413] });
    const unknown = await call(`${base}/nowhere/hunter2`);
    assert.deepEqual(unknown, { status: 404, text: JSON.stringify({ message: "Not Found" }) });
    for (const answer of [broken, large, unknown]) holdsNothingOf(answer.text);
    assert.deepEqual(logged, []);
  });

  it("answers a path parameter with a broken %-escape 400, with no error text, and logs nothing", async () => {
    const { logged, log } = recorder();
    const base = await serve([route({ path: "/book/:id" })], { log });
    for (const path of ["/book/%", "/book/%E0%A4%A"]) {
      const answer = await call(`${base}${path}`);
      assert.deepEqual(answer, { status: 400, text: JSON.stringify({ message: "Bad Request" }) });
      holdsNothingOf(answer.text);
    }
    assert.deepEqual(logged, []);
  });

  it("does not trust the status of an error that is not the router's URIError nor marked expose", async () => {
    const { logged, log } = recorder();
    const errors = [Object.assign(new Error(SECRET), { status: 400 }), Object.assign(new TypeError(SECRET), { status: 400, statusCode: 400 })];
    const base = await serve([route({})], { log }, (app) => app.use((http, _res, next) => next(errors[Number(http.query.n)])));
    for (const n of [0, 1]) assert.deepEqual(await call(`${base}/x?n=${n}`), { status: 500, text: JSON.stringify({ message: "internal error" }) });
    assert.deepEqual(logged, errors);
  });

  for (const outcome of ["rejects", "resolves"] as const) {
    it(`answers 500 and catches the promise when the application's outside function is async and ${outcome}`, async () => {
      const { logged, log } = recorder();
      const failure = new Error(SECRET);
      const outside = async () => (outcome === "rejects" ? Promise.reject(failure) : { code: "late" });
      const base = await serve([route({ method: "post" })], { log, outside });
      for (const answer of [await call(`${base}/none`), await call(`${base}/x`, post("{"))]) {
        assert.deepEqual(answer, { status: 500, text: JSON.stringify({ message: "internal error" }) });
      }
      await new Promise((resolve) => setImmediate(resolve));
      assert.ok(logged.length >= 2 && logged.every((value) => value === failure || value instanceof TypeError), `logged ${String(logged)}`);
      if (outcome === "rejects") assert.equal(logged.filter((value) => value === failure).length, 2);
      // The server is still up.
      assert.equal((await call(`${base}/none`)).status, 500);
    });
  }

  it("answers the bodies the application chose", async () => {
    const base = await serve([route({ method: "post" })], { outside: (status) => ({ code: `http_${status}` }), log: () => {} });
    assert.deepEqual(await call(`${base}/x`, post("{")), { status: 400, text: JSON.stringify({ code: "http_400" }) });
    assert.deepEqual(await call(`${base}/none`), { status: 404, text: JSON.stringify({ code: "http_404" }) });
  });

  it("hides an unexpected error raised before any route behind 500 and logs it in full", async () => {
    const { logged, log } = recorder();
    const error = Object.assign(new Error(SECRET), { status: 418, expose: false });
    const base = await serve([route({})], { log }, (app) => app.use(() => { throw error; }));
    const answer = await call(`${base}/x`);
    assert.deepEqual(answer, { status: 500, text: JSON.stringify({ message: "internal error" }) });
    holdsNothingOf(answer.text);
    assert.deepEqual(logged, [error]);
  });

  it("logs an error raised after the answer started and ends the request instead of hanging", async (t) => {
    t.mock.method(console, "error", () => {});
    const { logged, log } = recorder();
    const error = new Error(SECRET);
    const base = await serve([route({})], { log }, (app) =>
      app.use((_http, res, next) => {
        res.status(200).write("partial");
        next(error);
      }),
    );
    const ended = await call(`${base}/x`).then(
      () => true,
      (failure: Error) => failure.name !== "TimeoutError",
    );
    assert.ok(ended, "the request hung");
    assert.deepEqual(logged, [error]);
  });

  it("answers 500 when the application's outside function throws, for an unknown path and for a broken body", async (t) => {
    t.mock.method(console, "error", () => {});
    const { logged, log } = recorder();
    const base = await serve([route({ method: "post" })], { log, outside: () => { throw new Error(SECRET); } });
    for (const answer of [await call(`${base}/none`), await call(`${base}/x`, post("{"))]) {
      assert.deepEqual(answer, { status: 500, text: JSON.stringify({ message: "internal error" }) });
    }
    assert.equal(logged.length, 2);
  });
});
