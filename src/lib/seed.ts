import { seedAccounts } from "@/lib/accounts";
import { seedCatalog } from "@/lib/catalog";
import { sql } from "@/lib/db";
import { salonToday } from "@/lib/format";
import type { Stage } from "@/lib/types";

function technicianId(stage: Stage, slug: string): string {
  return stage === "preview" ? `tech_${slug}_preview` : `tech_${slug}`;
}

const STARTERS = [
  { slug: "yvonne", name: "Yvonne", position: "管理员" },
  { slug: "yuki", name: "Yuki", position: "美甲师" },
] as const;

export async function seedSalon(stage: Stage): Promise<void> {
  const today = salonToday();
  for (const person of STARTERS) {
    const id = technicianId(stage, person.slug);
    await sql(
      `insert into technicians (id, stage, name, position, joined_on)
       values ($1, $2, $3, $4, $5)
       on conflict (id) do nothing`,
      [id, stage, person.name, person.position, today],
    );
  }
  await seedAccounts(stage);
  for (const person of STARTERS) {
    await sql(
      `update users set technician_id = $1
       where stage = $2 and username = $3 and technician_id is null`,
      [technicianId(stage, person.slug), stage, person.slug],
    );
  }
  await seedCatalog(stage);
  const technicians = await sql<{ id: string }>(`select id from technicians where stage = $1`, [stage]);
  for (const technician of technicians) {
    const existing = await sql<{ count: number }>(
      `select count(*)::int as count from staff_hours where technician_id = $1`,
      [technician.id],
    );
    if (Number(existing[0]?.count ?? 0) > 0) continue;
    for (let weekday = 0; weekday < 7; weekday += 1) {
      await sql(
        `insert into staff_hours (technician_id, weekday, working, start_time, end_time, break_start, break_end)
         values ($1, $2, true, '10:00', '20:00', '13:00', '14:00')
         on conflict (technician_id, weekday) do nothing`,
        [technician.id, weekday],
      );
    }
  }
}
