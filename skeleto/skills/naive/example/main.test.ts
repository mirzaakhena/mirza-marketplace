import assert from "node:assert/strict";
import { test } from "node:test";
import { Skeleto } from "skeleto";
import { MARKERS } from "./src/markers.js";

test("the application starts, and its use cases are in the container", async () => {
  const container = (await Skeleto.start("src", { decorators: MARKERS })).getContainer();
  for (const name of ["ApproveLoan", "GetLoanForMember"]) assert.equal(typeof container.get(name)?.getInstance(), "function");
});
