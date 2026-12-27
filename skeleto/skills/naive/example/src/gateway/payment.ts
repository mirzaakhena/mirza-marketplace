import type { ActionHandler } from "skeleto";

/** Opens a page where the member pays `amount`; `reference` comes back with the payment. */
export type OpenPaymentPage = ActionHandler<{ readonly reference: string; readonly amount: number }, { readonly url: string }>;
