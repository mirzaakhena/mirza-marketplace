import assert from "node:assert/strict";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { after, before, describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { createApp } from "../example/main.js";
import { DEFAULT_STATUS, statusOf } from "skeleto-express";

const SRC = fileURLToPath(new URL("../example/src", import.meta.url));

describe("skeleton controller under Skeleto", () => {
  let server: Server;
  let base: string;

  before(async () => {
    const app = await createApp(SRC);
    server = app.listen(0);
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });
  after(() => server.close());

  it("answers the Response of the use case as JSON with 200", async () => {
    const res = await fetch(`${base}/shelf/get-shelf-count?shelf=north`);
    assert.equal(res.status, 200);
    assert.deepEqual(await res.json(), { shelf: "north", books: 4 });
  });

  it("answers a validation error raised by the controller with 400", async () => {
    const res = await fetch(`${base}/shelf/get-shelf-count`);
    assert.equal(res.status, 400);
    assert.deepEqual(await res.json(), { message: "query parameter shelf is required", code: "shelf_required", field: "shelf" });
  });

  it("answers a not_found business error with 404 and its message", async () => {
    const res = await fetch(`${base}/shelf/get-shelf-count?shelf=moon`);
    assert.equal(res.status, 404);
    assert.deepEqual(await res.json(), { message: "no shelf moon", code: "shelf_not_found", field: "shelf", fill: { shelf: "moon" } });
  });

  it("answers an unknown path with 404 and no error text", async () => {
    const res = await fetch(`${base}/shelf/nowhere`);
    assert.equal(res.status, 404);
    assert.deepEqual(await res.json(), { message: "Not Found" });
  });
});

describe("status of a thrown value", () => {
  it("maps every kind of business error", () => {
    for (const [kind, status] of Object.entries({ validation: 400, not_found: 404, conflict: 409, tech_debt: 501 })) {
      assert.equal(statusOf({ kind }), status);
      assert.equal(DEFAULT_STATUS[kind], status);
    }
  });

  it("answers 500 for an unknown kind, a non-string kind, an error without kind and a thrown non-object", () => {
    assert.equal(statusOf({ kind: "other" }), 500);
    assert.equal(statusOf({ kind: 3 }), 500);
    assert.equal(statusOf(new Error("boom")), 500);
    assert.equal(statusOf("boom"), 500);
    assert.equal(statusOf(null), 500);
  });

  it("lets a route override one kind", () => {
    assert.equal(statusOf({ kind: "conflict" }, { conflict: 422 }), 422);
    assert.equal(statusOf({ kind: "validation" }, { conflict: 422 }), 400);
  });
});
