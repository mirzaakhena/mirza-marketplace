import type { OpenPaymentPage } from "../payment.js";

/**
 * Open a payment page (stand-in)
 *
 * @Gateway {"system": "Payment provider", "kind": "effect"}
 */
export function implOpenPaymentPage(): OpenPaymentPage {
  // TechDebt Planned Gateway: no payment provider is chosen yet, so every page opens and nothing is paid
  if (process.env["NODE_ENV"] === "production") throw new Error("the payment provider is a stand-in, which must not run in production");
  return async (ctx, { reference }) => ({ url: `https://payment.invalid/${reference}` });
}
