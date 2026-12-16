import { STATUS_CODES } from "node:http";
import type { ErrorRequestHandler, NextFunction, Request, RequestHandler, Response, Router } from "express";
import { newContext, type ActionHandler, type Context } from "skeleto";

export type Method = "get" | "post" | "put" | "patch" | "delete";

/** HTTP status per kind of business error. Only a thrown value whose kind is listed here (or in the route's `status`) is a refusal the caller may see. */
export type StatusMap = Readonly<Record<string, number>>;

/** CTL-3: validation is the caller's input, not_found and conflict are the state of the business, tech_debt is "not available yet". */
export const DEFAULT_STATUS: StatusMap = Object.freeze({ validation: 400, not_found: 404, conflict: 409, tech_debt: 501 });

export type Route<REQUEST, RESPONSE> = {
  method: Method;
  path: string;
  /** Taken from the container once, at startup (CTL-5), and passed in as a plain function. */
  useCase: ActionHandler<REQUEST, RESPONSE>;
  /** Builds the Request from the HTTP request: the controller checks the shape of the input (CTL-2), the business rules stay in the entity. */
  request: (http: Request) => REQUEST;
  /** Builds the context of the call; the default is `newContext()`. */
  context?: (http: Request) => Context;
  /** Overrides or adds, per route, the status of a kind of business error. */
  status?: StatusMap;
};

/** A business refusal as the package sees it: the thrown value itself, known only by its `kind`. */
export type Refusal = { readonly kind: string; readonly [field: string]: unknown };

/** What the caller gets: a status and a JSON body. */
export type Answer = { status: number; body: unknown };

/** The application's choices for every answer that is not a success, written once and passed to every `mount` and to `mountFallback`. */
export type Answers = {
  /** Shapes a business refusal, given the status its kind has in the status map. Default: that status and `{ message }`, plus the refusal's `code`, `field` and `fill` when it has them. */
  refusal?: (refusal: Refusal, status: number) => Answer;
  /** The body of every unexpected error (status 500). It must hold nothing of the error. Default `{ message: "internal error" }`. */
  internal?: unknown;
  /** The body of an error outside a route that is the caller's own (unknown path 404, broken JSON 400, body too large 413). Default `{ message: <status text> }`. */
  outside?: (status: number) => unknown;
  /** Receives every unexpected error in full, never shown to the caller. Default `console.error`. */
  log?: (error: unknown, http: Request) => void;
};

/** The body the caller gets when nothing the application chose can be sent; it holds nothing of any error. */
const INTERNAL = Object.freeze({ message: "internal error" });

/** The status of a refusal, or undefined when the thrown value is not one. Own keys only, so a kind like "constructor" is not a refusal. */
function refusalStatus(error: unknown, overrides: StatusMap): number | undefined {
  try {
    const kind = typeof error === "object" && error !== null ? (error as { kind?: unknown }).kind : undefined;
    if (typeof kind !== "string") return undefined;
    if (Object.hasOwn(overrides, kind)) return overrides[kind];
    return Object.hasOwn(DEFAULT_STATUS, kind) ? DEFAULT_STATUS[kind] : undefined;
  } catch {
    // A value whose `kind` cannot even be read is not a refusal.
    return undefined;
  }
}

/** The status a thrown value answers with. The package does not import the application's error class: it reads only the `kind` field. */
export function statusOf(error: unknown, overrides: StatusMap = {}): number {
  return refusalStatus(error, overrides) ?? 500;
}

/** Logs without ever throwing: a log function that fails, synchronously or by a rejected promise, must not change what the caller gets. */
function log(answers: Answers, error: unknown, http: Request): void {
  try {
    const result: unknown = answers.log ? answers.log(error, http) : console.error("skeleto-express: unexpected error on", http.method, http.originalUrl, error);
    if (typeof (result as PromiseLike<unknown> | undefined)?.then === "function") (result as PromiseLike<unknown>).then(undefined, (failure) => logFailed(error, failure));
  } catch (failure) {
    logFailed(error, failure);
  }
}

function logFailed(error: unknown, failure: unknown): void {
  try {
    console.error("skeleto-express: the log function failed", failure, "while logging", error);
  } catch {
    // Nothing is left to report to.
  }
}

/** Sends a body the application chose; when that fails (an invalid status, a body that is not JSON), the failure is logged and the fixed 500 is sent. */
function send(res: Response, http: Request, answers: Answers, status: number, body: unknown): void {
  try {
    res.status(status).json(body);
  } catch (failure) {
    log(answers, failure, http);
    try {
      if (res.headersSent) res.end();
      else res.status(500).json(INTERNAL);
    } catch {
      res.destroy();
    }
  }
}

/**
 * The answer functions must answer synchronously. A promise they return is a failure, and its rejection is caught and logged:
 * left alone, a rejected promise ends the Node process by default, so any caller could stop the server.
 */
function synchronous<T>(value: T, answers: Answers, http: Request, name: string): T {
  if (typeof (value as PromiseLike<unknown> | undefined)?.then !== "function") return value;
  (value as PromiseLike<unknown>).then(undefined, (failure) => log(answers, failure, http));
  throw new TypeError(`skeleto-express: answers.${name} returned a promise; it must answer synchronously`);
}

function unexpected(res: Response, http: Request, answers: Answers, error: unknown): void {
  log(answers, error, http);
  send(res, http, answers, 500, answers.internal ?? INTERNAL);
}

/** The default body of a refusal. Only the named fields are copied, so nothing else the thrown value holds reaches the caller. */
function refusalBody(error: unknown): unknown {
  const { code, field, fill } = error as { code?: unknown; field?: unknown; fill?: unknown };
  return {
    message: error instanceof Error ? error.message : String(error),
    ...(typeof code === "string" ? { code } : {}),
    ...(typeof field === "string" ? { field } : {}),
    ...(typeof fill === "object" && fill !== null && !Array.isArray(fill) ? { fill } : {}),
  };
}

function refuse(res: Response, http: Request, answers: Answers, error: unknown, overrides: StatusMap): void {
  const status = refusalStatus(error, overrides);
  if (status === undefined) return unexpected(res, http, answers, error);
  let answer: Answer;
  try {
    answer = answers.refusal ? synchronous(answers.refusal(error as Refusal, status), answers, http, "refusal") : { status, body: refusalBody(error) };
    answer = { status: answer.status, body: answer.body };
  } catch (failure) {
    return unexpected(res, http, answers, failure);
  }
  send(res, http, answers, answer.status, answer.body);
}

/** Mounts one route that calls one use case and answers its Response as JSON; a refusal answers what `answers.refusal` shapes, anything else is hidden and logged. */
export function mount<REQUEST, RESPONSE>(router: Router, route: Route<REQUEST, RESPONSE>, answers: Answers = {}): void {
  const handler: RequestHandler = async (http: Request, res: Response) => {
    let response: RESPONSE;
    try {
      // Awaited, so that a request or context function written async from untyped code rejects into this catch instead of the process.
      const request: REQUEST = await route.request(http);
      const context: Context = await (route.context ? route.context(http) : newContext());
      response = await route.useCase(context, request);
    } catch (error) {
      return refuse(res, http, answers, error, route.status ?? {});
    }
    try {
      res.status(200).json(response);
    } catch (error) {
      // A Response that cannot become JSON is the application's fault, not the caller's.
      unexpected(res, http, answers, error);
    }
  };
  router[route.method](route.path, handler);
}

/**
 * The status of an error raised outside a route, kept only when it is the caller's fault: an error that marks itself `expose` (body parsing marks a broken or
 * too large body so), or the URIError the router raises with status 400 for a path parameter whose %-escape is broken. Any other status is not trusted.
 */
function callerStatus(error: unknown): number | undefined {
  try {
    const { expose, status } = error as { expose?: unknown; status?: unknown };
    if (error instanceof URIError && status === 400) return 400;
    return expose === true && typeof status === "number" && Number.isInteger(status) && status >= 400 && status < 500 ? status : undefined;
  } catch {
    return undefined;
  }
}

function outside(res: Response, http: Request, answers: Answers, status: number): void {
  let body: unknown;
  try {
    body = answers.outside ? synchronous(answers.outside(status), answers, http, "outside") : { message: STATUS_CODES[status] ?? "error" };
  } catch (failure) {
    return unexpected(res, http, answers, failure);
  }
  send(res, http, answers, status, body);
}

/** Mounted after every route: an unknown path, a body the caller broke and any error outside a route answer without error text or stack trace, and the unexpected ones are logged. */
export function mountFallback(router: Router, answers: Answers = {}): void {
  router.use((http: Request, res: Response) => outside(res, http, answers, 404));
  const errors: ErrorRequestHandler = (error: unknown, http: Request, res: Response, next: NextFunction) => {
    // Once the answer has started, only Express can end the connection; the error is still the application's to log.
    if (res.headersSent) {
      log(answers, error, http);
      return next(error);
    }
    const status = callerStatus(error);
    if (status === undefined) unexpected(res, http, answers, error);
    else outside(res, http, answers, status);
  };
  router.use(errors);
}
