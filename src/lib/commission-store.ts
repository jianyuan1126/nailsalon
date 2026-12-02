import { writeAudit } from "@/lib/audit";
import { DEFAULT_TIERS, tiersFromCeilings, type CommissionTier } from "@/lib/commission";
import { sql, withTransaction } from "@/lib/db";
import type { Stage } from "@/lib/types";

function asInt(value: unknown): number {
  const number = typeof value === "number" ? value : typeof value === "string" ? Number(value) : NaN;
  return Number.isFinite(number) ? Math.trunc(number) : 0;
}

export async function listCommissionTiers(stage: Stage): Promise<CommissionTier[]> {
  const rows = await sql<{ min_cents: number; max_cents: number; rate_bps: number }>(
    `select min_cents, max_cents, rate_bps
     from commission_tiers
     where stage = $1
     order by position asc`,
    [stage],
  );
  if (rows.length === 0) return DEFAULT_TIERS;
  return rows.map((row) => ({
    minCents: asInt(row.min_cents),
    maxCents: asInt(row.max_cents),
    rateBps: asInt(row.rate_bps),
  }));
}

export async function saveCommissionTiers(
  stage: Stage,
  actorId: string,
  rows: { maxCents: number; rateBps: number }[],
): Promise<{ tiers: CommissionTier[] } | { error: string }> {
  const tiers = tiersFromCeilings(rows);
  if ("error" in tiers) return tiers;
  const detail = tiers.map((tier) => `${tier.minCents / 100}-${tier.maxCents / 100} ${tier.rateBps / 100}%`).join("，");
  return withTransaction(async (query) => {
    await query(`delete from commission_tiers where stage = $1`, [stage]);
    for (const [position, tier] of tiers.entries()) {
      await query(
        `insert into commission_tiers (id, stage, position, min_cents, max_cents, rate_bps)
         values ($1, $2, $3, $4, $5, $6)`,
        [crypto.randomUUID(), stage, position, tier.minCents, tier.maxCents, tier.rateBps],
      );
    }
    await writeAudit(query, {
      stage,
      actorId,
      action: "commission.update",
      entity: "commission",
      entityId: stage,
      detail,
    });
    return { tiers };
  });
}
