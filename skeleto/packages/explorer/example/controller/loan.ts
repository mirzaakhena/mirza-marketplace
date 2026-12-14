import type { Router } from "express";
import { mount } from "skeleto-express";
import { BusinessError } from "../entity/error.js";
import type { ApproveLoan } from "../usecase/loan/approve_loan.js";
import type { ExtendLoan } from "../usecase/loan/extend_loan.js";
import type { RequestLoan } from "../usecase/loan/request_loan.js";

/**
 * Loan routes
 *
 * The routes of the loan area. A plain function: it carries no Skeleto marker and is no component.
 * The use cases are taken from the container once, at startup, by main.ts.
 */
export function mountLoan(router: Router, requestLoan: RequestLoan, approveLoan: ApproveLoan, extendLoan: ExtendLoan): void {
  // Command, so POST; the path is /<area>/<use case kebab>.
  mount(router, {
    method: "post",
    path: "/loan/request-loan",
    useCase: requestLoan,
    request: (http) => {
      const { loanId, bookId, memberId, now } = http.body ?? {};
      if ([loanId, bookId, memberId, now].some((field) => typeof field !== "string" || field === "")) {
        throw new BusinessError("validation", "loanId, bookId, memberId and now are required");
      }
      return { loanId, bookId, memberId, now };
    },
  });

  mount(router, {
    method: "post",
    path: "/loan/approve-loan",
    useCase: approveLoan,
    request: (http) => {
      // TechDebt 19GEX1: Which user may approve a loan, and how does the controller learn who is calling? The prototype has no login.
      if (typeof http.body?.loanId !== "string" || typeof http.body?.now !== "string") throw new BusinessError("validation", "loanId and now are required");
      return { loanId: http.body.loanId, now: http.body.now };
    },
  });

  mount(router, {
    method: "post",
    path: "/loan/extend-loan",
    useCase: extendLoan,
    // TechDebt Planned Controller: request shape not checked yet; the use case is still a skeleton, so this route answers 501 until it is built.
    request: (http) => http.body,
  });
}
