import type { ActionHandler } from "skeleto";
import { fineStatusOf, type FineStatus } from "../../entity/fine.js";
import type { FindFine, SaveFine } from "../../gateway/fine.js";

export type PayFineRequest = { readonly fineId: string; readonly now: string };
export type PayFineResponse = { readonly fineId: string; readonly status: FineStatus };
export type PayFine = ActionHandler<PayFineRequest, PayFineResponse>;

/**
 * Anggota membayar denda
 *
 * Denda yang belum dibayar menjadi lunas.
 *
 * @UseCase {"actor": "Anggota", "risk": true, "transitions": [{"state": "FineStatus", "from": "Unpaid", "to": "Paid", "main": true}]}
 * @Transaction
 */
export function implPayFine(findFine: FindFine, saveFine: SaveFine): PayFine {
  return async (ctx, { fineId, now: nowText }) => {
    const now = new Date(nowText);
    const fine = await findFine(ctx, fineId);
    if (fine === undefined || fineStatusOf(fine) !== "Unpaid") throw new Error(`fine ${fineId} cannot be paid`);
    const paid = { ...fine, paidAt: now };
    await saveFine(ctx, paid);
    return { fineId, status: fineStatusOf(paid) };
  };
}
