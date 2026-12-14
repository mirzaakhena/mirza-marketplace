import type { ActionHandler } from "skeleto";
import { fineStatusOf, type FineStatus } from "../../entity/fine.js";
import type { FindFine, SaveFine } from "../../gateway/fine.js";

export type WaiveFineRequest = { readonly fineId: string; readonly now: string };
export type WaiveFineResponse = { readonly fineId: string; readonly status: FineStatus };
export type WaiveFine = ActionHandler<WaiveFineRequest, WaiveFineResponse>;

/**
 * Pustakawan membebaskan denda
 *
 * Tagihan dihapus tanpa pembayaran.
 *
 * @UseCase {"actor": "Pustakawan", "risk": true, "transitions": [{"state": "FineStatus", "from": "Unpaid", "to": "Waived"}]}
 * @Transaction
 */
export function implWaiveFine(findFine: FindFine, saveFine: SaveFine): WaiveFine {
  return async (ctx, { fineId, now: nowText }) => {
    const now = new Date(nowText);
    const fine = await findFine(ctx, fineId);
    if (fine === undefined || fineStatusOf(fine) !== "Unpaid") throw new Error(`fine ${fineId} cannot be waived`);
    const waived = { ...fine, waivedAt: now };
    await saveFine(ctx, waived);
    return { fineId, status: fineStatusOf(waived) };
  };
}
