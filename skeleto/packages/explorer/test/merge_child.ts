// Run by test/merge.test.ts as its own process, the way node runs one test file: writes one case of `implPay` and exits.
import { assertTransition } from "../src/transition.js";

const [root, name] = process.argv.slice(2) as [string, string];
let value: string | undefined = "Open";
const observe = (): string | undefined => value;
const act = (): void => void (value = "Paid");
await assertTransition({ root, useCase: "implPay", name, state: "OrderStage", observe, act });
