import { sql } from "@/lib/db";
import { isLabelColor, type LabelColor, type ShopLabel } from "@/lib/label-colors";
import type { Stage } from "@/lib/types";

export async function listLabels(stage: Stage): Promise<ShopLabel[]> {
  const rows = await sql<{ id: string; name: string; color: string }>(
    `select id, name, color from labels where stage = $1 order by created_at asc, name asc`,
    [stage],
  );
  return rows.flatMap((row) => (isLabelColor(row.color) ? [{ id: row.id, name: row.name, color: row.color }] : []));
}

export async function addLabel(stage: Stage, name: string, color: LabelColor): Promise<ShopLabel | { error: string }> {
  const taken = await sql(`select id from labels where stage = $1 and name = $2`, [stage, name]);
  if (taken.length > 0) return { error: "已经有这个标签" };
  const count = await sql<{ total: number }>(`select count(*)::int as total from labels where stage = $1`, [stage]);
  if ((count[0]?.total ?? 0) >= 40) return { error: "标签太多了" };
  const id = crypto.randomUUID();
  const rows = await sql<{ id: string; name: string; color: string }>(
    `insert into labels (id, stage, name, color) values ($1, $2, $3, $4) returning id, name, color`,
    [id, stage, name, color],
  );
  const row = rows[0];
  if (!row || !isLabelColor(row.color)) return { error: "没有记下标签" };
  return { id: row.id, name: row.name, color: row.color };
}

export async function removeLabel(stage: Stage, id: string): Promise<boolean> {
  const rows = await sql(`delete from labels where id = $1 and stage = $2 returning id`, [id, stage]);
  return rows.length > 0;
}
