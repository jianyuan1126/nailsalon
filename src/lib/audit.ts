import { sql, type Query } from "@/lib/db";
import type { AuditEntry, Stage } from "@/lib/types";

export async function writeAudit(
  query: Query,
  entry: { stage: Stage; actorId: string; action: string; entity: string; entityId: string; detail: string },
): Promise<void> {
  await query(
    `insert into audit_logs (id, stage, actor_id, action, entity, entity_id, detail)
     values ($1, $2, $3, $4, $5, $6, $7)`,
    [
      crypto.randomUUID(),
      entry.stage,
      entry.actorId || null,
      entry.action,
      entry.entity,
      entry.entityId,
      entry.detail.slice(0, 500),
    ],
  );
}

function iso(value: unknown): string {
  if (value instanceof Date) return value.toISOString();
  return String(value);
}

export async function listAudit(stage: Stage): Promise<AuditEntry[]> {
  const rows = await sql(
    `select a.id, a.action, a.entity, a.entity_id, a.detail, a.created_at,
            coalesce(u.display_name, '') as actor_name
     from audit_logs a
     left join users u on u.id = a.actor_id
     where a.stage = $1
     order by a.created_at desc
     limit 40`,
    [stage],
  );
  return rows.map((row) => ({
    id: String(row.id),
    actorName: String(row.actor_name ?? ""),
    action: String(row.action),
    entity: String(row.entity),
    entityId: String(row.entity_id ?? ""),
    detail: String(row.detail ?? ""),
    createdAt: iso(row.created_at),
  }));
}
