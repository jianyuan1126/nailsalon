export type CommissionTier = {
  minCents: number;
  maxCents: number;
  rateBps: number;
};

export const DEFAULT_TIERS: CommissionTier[] = [
  { minCents: 0, maxCents: 499_900, rateBps: 1200 },
  { minCents: 500_000, maxCents: 799_900, rateBps: 1500 },
  { minCents: 800_000, maxCents: 1_199_900, rateBps: 1800 },
  { minCents: 1_200_000, maxCents: 2_000_000, rateBps: 2000 },
];

export function formatRate(rateBps: number): string {
  const percent = rateBps / 100;
  const text = Number.isInteger(percent) ? String(percent) : percent.toFixed(2).replace(/0+$/, "").replace(/\.$/, "");
  return `${text}%`;
}

export function commissionFor(
  revenueCents: number,
  tiers: CommissionTier[],
): { rateBps: number; commissionCents: number } {
  const amount = Math.max(0, Math.round(revenueCents));
  const sorted = [...tiers].sort((a, b) => a.minCents - b.minCents);
  if (sorted.length === 0) return { rateBps: 0, commissionCents: 0 };
  if (amount === 0) return { rateBps: sorted[0].rateBps, commissionCents: 0 };
  const exact = sorted.find((tier) => amount >= tier.minCents && amount <= tier.maxCents);
  const chosen = exact ?? [...sorted].reverse().find((tier) => amount >= tier.minCents) ?? sorted[0];
  return { rateBps: chosen.rateBps, commissionCents: Math.round((amount * chosen.rateBps) / 10000) };
}

export function tiersFromCeilings(rows: { maxCents: number; rateBps: number }[]): CommissionTier[] | { error: string } {
  if (rows.length < 1 || rows.length > 8) return { error: "请设 1 到 8 档" };
  const tiers: CommissionTier[] = [];
  let minCents = 0;
  for (const row of rows) {
    if (!Number.isInteger(row.maxCents) || row.maxCents < minCents || row.maxCents > 100_000_000) {
      return { error: "金额要一档比一档高" };
    }
    if (!Number.isInteger(row.rateBps) || row.rateBps < 0 || row.rateBps > 10000) {
      return { error: "提成请填 0 到 100" };
    }
    tiers.push({ minCents, maxCents: row.maxCents, rateBps: row.rateBps });
    minCents = row.maxCents + 100;
  }
  return tiers;
}
