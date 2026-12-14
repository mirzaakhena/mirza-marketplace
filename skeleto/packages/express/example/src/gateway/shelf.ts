import type { ActionHandler } from "skeleto";

export type ShelfCount = ActionHandler<string, number | undefined>;

/**
 * Count the books on a shelf
 *
 * @Gateway {"kind": "read"}
 */
export function implShelfCount(): ShelfCount {
  const shelves = new Map([["north", 4]]);
  return async (_ctx, shelf) => shelves.get(shelf);
}
