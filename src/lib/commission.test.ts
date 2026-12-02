import assert from "node:assert/strict";
import test from "node:test";
import { DEFAULT_TIERS, commissionFor, formatRate, tiersFromCeilings } from "./commission.ts";

test("uses the whole amount at the matching rate", () => {
  assert.deepEqual(commissionFor(499_900, DEFAULT_TIERS), { rateBps: 1200, commissionCents: 59_988 });
  assert.deepEqual(commissionFor(500_000, DEFAULT_TIERS), { rateBps: 1500, commissionCents: 75_000 });
  assert.deepEqual(commissionFor(799_900, DEFAULT_TIERS), { rateBps: 1500, commissionCents: 119_985 });
  assert.deepEqual(commissionFor(800_000, DEFAULT_TIERS), { rateBps: 1800, commissionCents: 144_000 });
  assert.deepEqual(commissionFor(1_199_900, DEFAULT_TIERS), { rateBps: 1800, commissionCents: 215_982 });
  assert.deepEqual(commissionFor(1_200_000, DEFAULT_TIERS), { rateBps: 2000, commissionCents: 240_000 });
  assert.deepEqual(commissionFor(2_000_000, DEFAULT_TIERS), { rateBps: 2000, commissionCents: 400_000 });
});

test("keeps the top rate after the last amount", () => {
  assert.equal(commissionFor(2_500_000, DEFAULT_TIERS).rateBps, 2000);
  assert.deepEqual(commissionFor(0, DEFAULT_TIERS), { rateBps: 1200, commissionCents: 0 });
});

test("builds the next band from the previous ceiling", () => {
  const tiers = tiersFromCeilings([
    { maxCents: 499_900, rateBps: 1200 },
    { maxCents: 799_900, rateBps: 1500 },
  ]);
  assert.deepEqual(tiers, [
    { minCents: 0, maxCents: 499_900, rateBps: 1200 },
    { minCents: 500_000, maxCents: 799_900, rateBps: 1500 },
  ]);
  assert.deepEqual(tiersFromCeilings([{ maxCents: 100, rateBps: 12000 }]), { error: "提成请填 0 到 100" });
});

test("formats a percent without trailing zeros", () => {
  assert.equal(formatRate(1200), "12%");
  assert.equal(formatRate(1250), "12.5%");
});
