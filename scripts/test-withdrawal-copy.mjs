/**
 * What a student is told about a withdrawal: why an amount cannot be sent, and what the date on a
 * finished request means.
 * Run: node --experimental-strip-types --import ./scripts/register-loader.mjs scripts/test-withdrawal-copy.mjs
 */
import { makeHarness } from "./lib/test-kit.mjs";

const t0 = Date.now();
const { check, assert, eq, finish } = makeHarness();

const { amountProblem, processedLabel } = await import("@/lib/withdrawal-data");

const etb = (over) => ({ amount: 100, unit: "ETB", min: 50, cap: 5000, affordable: 300, ...over });

await check("an amount inside the limits and the balance has no problem", () => {
  eq(amountProblem(etb({})), null);
});

await check("more than the balance says how much the balance covers", () => {
  eq(amountProblem(etb({ amount: 400 })), "Your XP covers 300 ETB at most.");
});

await check("a balance under the minimum says what is missing", () => {
  eq(
    amountProblem(etb({ amount: 50, affordable: 20 })),
    "You can withdraw from 50 ETB. Your XP covers 20 ETB so far.",
  );
});

await check("below the minimum and above the cap are named", () => {
  eq(amountProblem(etb({ amount: 10 })), "The minimum is 50 ETB.");
  eq(
    amountProblem(etb({ amount: 6000, affordable: 9000 })),
    "The most you can send at once is 5,000 ETB.",
  );
});

await check("a rejected or approved request is never called disbursed", () => {
  eq(processedLabel("paid"), "Paid on");
  eq(processedLabel("approved"), "Approved on");
  eq(processedLabel("rejected"), "Rejected on");
  assert(!/disburs/i.test(processedLabel("rejected")));
});

finish(t0);
