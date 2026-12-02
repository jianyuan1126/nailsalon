import { STARTER_ACCOUNTS } from "@/lib/account-seed";
import { seedAccounts } from "@/lib/accounts";
import { seedCatalog } from "@/lib/catalog";
import { sql } from "@/lib/db";
import { salonToday } from "@/lib/format";
import { SERVICES } from "@/lib/services";
import type { Stage } from "@/lib/types";

function technicianId(stage: Stage, slug: string): string {
  return stage === "preview" ? `tech_${slug}_preview` : `tech_${slug}`;
}

const STARTERS = [
  { slug: "yvonne", name: "Yvonne", position: "管理员" },
  { slug: "yuki", name: "Yuki", position: "美甲师" },
] as const;

const seeded = new Map<Stage, Promise<void>>();

export function seedSalon(stage: Stage): Promise<void> {
  const existing = seeded.get(stage);
  if (existing) return existing;
  const job = fillSalon(stage).catch((error: unknown) => {
    seeded.delete(stage);
    throw error;
  });
  seeded.set(stage, job);
  return job;
}

async function fillSalon(stage: Stage): Promise<void> {
  const ready = await sql<{ techs: number; users: number; services: number; hours: number }>(
    `select
       (select count(*)::int from technicians where stage = $1) as techs,
       (select count(*)::int from users where stage = $1) as users,
       (select count(*)::int from services where stage = $1) as services,
       (select count(*)::int from staff_hours h
          join technicians t on t.id = h.technician_id
         where t.stage = $1) as hours`,
    [stage],
  );
  const row = ready[0];
  if (
    Number(row?.techs ?? 0) >= STARTERS.length &&
    Number(row?.users ?? 0) >= STARTER_ACCOUNTS.length &&
    Number(row?.services ?? 0) >= SERVICES.length &&
    Number(row?.hours ?? 0) >= STARTERS.length * 7
  ) {
    return;
  }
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
