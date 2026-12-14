import type { Router } from "express";
import { mount } from "skeleto-express";
import { BusinessError } from "../entity/error.js";
import type { GetFineForMember } from "../usecase/fine/get_fine_for_member.js";
import type { PayFine } from "../usecase/fine/pay_fine.js";

/**
 * Fine routes
 *
 * The routes of the fine area. A plain function: it carries no Skeleto marker and is no component.
 * The use cases are taken from the container once, at startup, by main.ts.
 */
export function mountFine(router: Router, getFineForMember: GetFineForMember, payFine: PayFine): void {
  // Query, so GET.
  mount(router, {
    method: "get",
    path: "/fine/get-fine-for-member",
    useCase: getFineForMember,
    request: (http) => {
      const { fineId, memberId } = http.query;
      if (typeof fineId !== "string" || typeof memberId !== "string") throw new BusinessError("validation", "query parameters fineId and memberId are required");
      return { fineId, memberId };
    },
  });

  mount(router, {
    method: "post",
    path: "/fine/pay-fine",
    useCase: payFine,
    request: (http) => {
      // TechDebt 3Q3BFE: Paying a fine moves money. What happens when the same request is sent twice, for instance after a timeout: refused, or answered again as paid?
      if (typeof http.body?.fineId !== "string" || typeof http.body?.now !== "string") throw new BusinessError("validation", "fineId and now are required");
      return { fineId: http.body.fineId, now: http.body.now };
    },
  });
}
