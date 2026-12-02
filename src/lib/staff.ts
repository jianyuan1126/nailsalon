import { writeAudit } from "@/lib/audit";
import { sql, withTransaction, type Query } from "@/lib/db";
import { hashPassword } from "@/lib/salon-access";
import { hoursProblem, type HoursRow } from "@/lib/schedule";
import type { StaffHours, StaffLeave, Stage, Technician } from "@/lib/types";

function asInt(value: unknown): number {
  const number = typeof value === "number" ? value : typeof value === "string" ? Number(value) : NaN;
  return Number.isFinite(number) ? Math.trunc(number) : 0;
}

function asDate(value: unknown): string {
  if (value instanceof Date) {
    const year = value.getUTCFullYear();
    const month = String(value.getUTCMonth() + 1).padStart(2, "0");
    const day = String(value.getUTCDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
  }
  return String(value).slice(0, 10);
}

export function mapTechnician(row: Record<string, unknown>): Technician {
  return {
    id: String(row.id),
    name: String(row.name),
    active: Boolean(row.active),
    phone: String(row.phone ?? ""),
    email: String(row.email ?? ""),
    position: String(row.position ?? ""),
    joinedOn: row.joined_on == null ? null : asDate(row.joined_on),
  };
}

function mapHours(row: Record<string, unknown>): StaffHours {
  return {
    technicianId: String(row.technician_id),
    weekday: asInt(row.weekday),
    working: Boolean(row.working),
    start: String(row.start_time),
    end: String(row.end_time),
    breakStart: row.break_start == null ? null : String(row.break_start),
    breakEnd: row.break_end == null ? null : String(row.break_end),
  };
}

function mapLeave(row: Record<string, unknown>): StaffLeave {
  return {
    id: String(row.id),
    technicianId: String(row.technician_id),
    startsOn: asDate(row.starts_on),
    endsOn: asDate(row.ends_on),
    note: String(row.note ?? ""),
  };
}

const technicianColumns = `id, name, active, phone, email, position, joined_on`;

export async function listTechnicians(stage: Stage): Promise<Technician[]> {
  const rows = await sql(
    `select ${technicianColumns} from technicians where stage = $1 order by active desc, name asc`,
    [stage],
  );
  return rows.map(mapTechnician);
}

export async function listHours(stage: Stage): Promise<StaffHours[]> {
  const rows = await sql(
    `select h.technician_id, h.weekday, h.working, h.start_time, h.end_time, h.break_start, h.break_end
     from staff_hours h
     join technicians t on t.id = h.technician_id
     where t.stage = $1
     order by h.weekday asc`,
    [stage],
  );
  return rows.map(mapHours);
}

export async function listLeave(stage: Stage, from: string, to: string): Promise<StaffLeave[]> {
  const rows = await sql(
    `select l.id, l.technician_id, l.starts_on, l.ends_on, l.note
     from staff_leave l
     join technicians t on t.id = l.technician_id
     where t.stage = $1 and l.ends_on >= $2 and l.starts_on < $3
     order by l.starts_on asc`,
    [stage, from, to],
  );
  return rows.map(mapLeave);
}

export async function getTechnician(stage: Stage, id: string): Promise<Technician | null> {
  const rows = await sql(`select ${technicianColumns} from technicians where id = $1 and stage = $2`, [id, stage]);
  return rows[0] ? mapTechnician(rows[0]) : null;
}

export async function hoursFor(query: Query, technicianId: string): Promise<HoursRow[]> {
  const rows = await query<Record<string, unknown>>(
    `select weekday, working, start_time, end_time, break_start, break_end
     from staff_hours where technician_id = $1 order by weekday asc`,
    [technicianId],
  );
  return rows.map((row) => ({
    weekday: asInt(row.weekday),
    working: Boolean(row.working),
    start: String(row.start_time),
    end: String(row.end_time),
    breakStart: row.break_start == null ? null : String(row.break_start),
    breakEnd: row.break_end == null ? null : String(row.break_end),
  }));
}

export async function leaveFor(query: Query, technicianId: string, date: string): Promise<{ startsOn: string; endsOn: string }[]> {
  const rows = await query<Record<string, unknown>>(
    `select starts_on, ends_on from staff_leave
     where technician_id = $1 and starts_on <= $2 and ends_on >= $2`,
    [technicianId, date],
  );
  return rows.map((row) => ({ startsOn: asDate(row.starts_on), endsOn: asDate(row.ends_on) }));
}

async function insertDefaultHours(query: Query, technicianId: string): Promise<void> {
  for (let weekday = 0; weekday < 7; weekday += 1) {
    await query(
      `insert into staff_hours (technician_id, weekday, working, start_time, end_time, break_start, break_end)
       values ($1, $2, true, '10:00', '20:00', '13:00', '14:00')
       on conflict (technician_id, weekday) do nothing`,
      [technicianId, weekday],
    );
  }
}

export async function createStaff(
  stage: Stage,
  actorId: string,
  input: {
    name: string;
    phone: string;
    email: string;
    position: string;
    joinedOn: string;
    username: string;
    password: string;
    role: "admin" | "staff";
  },
): Promise<{ technician: Technician } | { error: string }> {
  return withTransaction(async (query) => {
    const taken = await query<{ id: string }>(
      `select id from users where stage = $1 and username = $2`,
      [stage, input.username],
    );
    if (taken.length > 0) return { error: "这个登录名已经有人用了" };
    const id = crypto.randomUUID();
    const rows = await query<Record<string, unknown>>(
      `insert into technicians (id, stage, name, phone, email, position, joined_on)
       values ($1, $2, $3, $4, $5, $6, $7)
       returning ${technicianColumns}`,
      [id, stage, input.name, input.phone, input.email, input.position, input.joinedOn || null],
    );
    await insertDefaultHours(query, id);
    await query(
      `insert into users (id, stage, username, display_name, password_hash, role, technician_id)
       values ($1, $2, $3, $4, $5, $6, $7)`,
      [crypto.randomUUID(), stage, input.username, input.name, hashPassword(input.password), input.role, id],
    );
    await writeAudit(query, {
      stage,
      actorId,
      action: "staff.create",
      entity: "technician",
      entityId: id,
      detail: `${input.name} · ${input.username}`,
    });
    return { technician: mapTechnician(rows[0]) };
  });
}

export async function updateStaff(
  stage: Stage,
  actorId: string,
  id: string,
  patch: {
    name?: string;
    active?: boolean;
    phone?: string;
    email?: string;
    position?: string;
    joinedOn?: string | null;
  },
): Promise<{ technician: Technician } | { error: string } | null> {
  const current = await sql<Record<string, unknown>>(
    `select ${technicianColumns} from technicians where id = $1 and stage = $2`,
    [id, stage],
  );
  if (current.length === 0) return null;
  const row = current[0];
  const next = {
    name: patch.name ?? String(row.name),
    active: patch.active ?? Boolean(row.active),
    phone: patch.phone ?? String(row.phone ?? ""),
    email: patch.email ?? String(row.email ?? ""),
    position: patch.position ?? String(row.position ?? ""),
    joinedOn: patch.joinedOn === undefined ? (row.joined_on == null ? null : asDate(row.joined_on)) : patch.joinedOn,
  };
  if (!next.active) {
    const others = await sql<{ count: number }>(
      `select count(*)::int as count from technicians where stage = $1 and active = true and id <> $2`,
      [stage, id],
    );
    if (asInt(others[0]?.count) === 0) return { error: "店里至少留一位美甲师" };
  }
  const rows = await sql<Record<string, unknown>>(
    `update technicians
     set name = $3, active = $4, phone = $5, email = $6, position = $7, joined_on = $8
     where id = $1 and stage = $2
     returning ${technicianColumns}`,
    [id, stage, next.name, next.active, next.phone, next.email, next.position, next.joinedOn || null],
  );
  if (patch.name) {
    await sql(`update users set display_name = $3 where technician_id = $1 and stage = $2`, [id, stage, patch.name]);
  }
  await writeAudit(sql, {
    stage,
    actorId,
    action: patch.active === false ? "staff.deactivate" : "staff.update",
    entity: "technician",
    entityId: id,
    detail: next.name,
  });
  return { technician: mapTechnician(rows[0]) };
}

export async function replaceHours(
  stage: Stage,
  actorId: string,
  technicianId: string,
  hours: HoursRow[],
): Promise<{ error: string } | { ok: true }> {
  const technician = await getTechnician(stage, technicianId);
  if (!technician) return { error: "找不到这位美甲师" };
  if (hours.length !== 7) return { error: "请填写一周的上班时间" };
  const seen = new Set<number>();
  for (const row of hours) {
    if (row.weekday < 0 || row.weekday > 6 || seen.has(row.weekday)) return { error: "上班日不对" };
    seen.add(row.weekday);
    const problem = hoursProblem(row);
    if (problem) return { error: problem };
  }
  await withTransaction(async (query) => {
    for (const row of hours) {
      await query(
        `insert into staff_hours (technician_id, weekday, working, start_time, end_time, break_start, break_end)
         values ($1, $2, $3, $4, $5, $6, $7)
         on conflict (technician_id, weekday) do update
         set working = excluded.working, start_time = excluded.start_time, end_time = excluded.end_time,
             break_start = excluded.break_start, break_end = excluded.break_end`,
        [technicianId, row.weekday, row.working, row.start, row.end, row.breakStart, row.breakEnd],
      );
    }
    await writeAudit(query, {
      stage,
      actorId,
      action: "staff.hours",
      entity: "technician",
      entityId: technicianId,
      detail: technician.name,
    });
  });
  return { ok: true };
}

export async function addLeave(
  stage: Stage,
  actorId: string,
  technicianId: string,
  input: { startsOn: string; endsOn: string; note: string },
): Promise<{ leave: StaffLeave } | { error: string }> {
  const technician = await getTechnician(stage, technicianId);
  if (!technician) return { error: "找不到这位美甲师" };
  if (input.endsOn < input.startsOn) return { error: "请假结束要晚于开始" };
  const id = crypto.randomUUID();
  const rows = await sql<Record<string, unknown>>(
    `insert into staff_leave (id, technician_id, starts_on, ends_on, note)
     values ($1, $2, $3, $4, $5)
     returning id, technician_id, starts_on, ends_on, note`,
    [id, technicianId, input.startsOn, input.endsOn, input.note],
  );
  await writeAudit(sql, {
    stage,
    actorId,
    action: "staff.leave",
    entity: "leave",
    entityId: id,
    detail: `${technician.name} ${input.startsOn}–${input.endsOn}`,
  });
  return { leave: mapLeave(rows[0]) };
}

export async function removeLeave(stage: Stage, actorId: string, id: string): Promise<boolean> {
  const rows = await sql<{ id: string }>(
    `delete from staff_leave
     where id = $1
       and technician_id in (select id from technicians where stage = $2)
     returning id`,
    [id, stage],
  );
  if (rows.length === 0) return false;
  await writeAudit(sql, {
    stage,
    actorId,
    action: "staff.leave.remove",
    entity: "leave",
    entityId: id,
    detail: "",
  });
  return true;
}

export async function staffAccount(stage: Stage, technicianId: string): Promise<{ username: string; role: string } | null> {
  const rows = await sql<{ username: string; role: string }>(
    `select username, role from users where stage = $1 and technician_id = $2`,
    [stage, technicianId],
  );
  return rows[0] ? { username: rows[0].username, role: rows[0].role } : null;
}

export async function staffRevenue(stage: Stage, technicianId: string, start: string | null, end: string | null): Promise<number> {
  const rows = await sql<{ total: number }>(
    `select coalesce(sum(amount), 0)::int as total
     from (
       select i.amount_cents as amount
       from payment_items i
       join payments p on p.id = i.payment_id
       where p.stage = $1 and p.status = 'paid' and i.technician_id = $2
         and ($3::timestamptz is null or p.paid_at >= $3)
         and ($4::timestamptz is null or p.paid_at < $4)
       union all
       select p.total_cents as amount
       from payments p
       where p.stage = $1 and p.status = 'paid' and p.technician_id = $2
         and ($3::timestamptz is null or p.paid_at >= $3)
         and ($4::timestamptz is null or p.paid_at < $4)
         and not exists (
           select 1 from payment_items i
           where i.payment_id = p.id and i.technician_id is not null
         )
     ) shares`,
    [stage, technicianId, start, end],
  );
  return asInt(rows[0]?.total);
}
