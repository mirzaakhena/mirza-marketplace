import type { Now } from "../clock.js";

/**
 * Read the current time
 *
 * @Gateway {"system": "System clock", "kind": "read"}
 */
export function implNow(): Now {
  return async () => new Date();
}
