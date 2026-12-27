import { randomUUID } from "node:crypto";
import type { NewId } from "../id.js";

/**
 * Make a new id
 *
 * @Gateway {"system": "Id generator", "kind": "read"}
 */
export function implNewId(): NewId {
  return async () => randomUUID();
}
