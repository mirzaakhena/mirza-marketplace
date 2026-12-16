import type { ActionHandler } from "skeleto";
import { BusinessError } from "../entity/error.js";
import type { ShelfCount } from "../gateway/shelf.js";

export type ShelfCountRequest = { readonly shelf: string };
export type ShelfCountResponse = { readonly shelf: string; readonly books: number };
export type GetShelfCount = ActionHandler<ShelfCountRequest, ShelfCountResponse>;

/**
 * A reader sees how many books a shelf holds
 *
 * @UseCase {"actor": "Reader"}
 */
export function implGetShelfCount(shelfCount: ShelfCount): GetShelfCount {
  return async (ctx, { shelf }) => {
    const books = await shelfCount(ctx, shelf);
    if (books === undefined) throw new BusinessError("not_found", `no shelf ${shelf}`, undefined, "shelf_not_found", "shelf", { shelf });
    return { shelf, books };
  };
}
