import type { ActionHandler } from "skeleto";
import { fineStatusOf, type FineStatus } from "../../entity/fine.js";
import type { FindFine } from "../../gateway/fine.js";

export type GetFineForMemberRequest = { readonly fineId: string; readonly memberId: string };
export type GetFineForMemberResponse = { readonly fineId: string; readonly status: FineStatus; readonly amount: number };
export type GetFineForMember = ActionHandler<GetFineForMemberRequest, GetFineForMemberResponse>;

/**
 * Anggota melihat dendanya
 *
 * Anggota hanya melihat denda atas namanya sendiri.
 *
 * @UseCase {"actor": "Anggota"}
 */
export function implGetFineForMember(findFine: FindFine): GetFineForMember {
  return async (ctx, { fineId, memberId }) => {
    const fine = await findFine(ctx, fineId);
    if (fine === undefined || fine.memberId !== memberId) throw new Error(`fine ${fineId} does not exist`);
    return { fineId, status: fineStatusOf(fine), amount: fine.amount };
  };
}
