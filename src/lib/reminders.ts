import { daysUntilBirthday, reminderYear, shouldNotifyBirthday } from "@/lib/birthday";
import { sql } from "@/lib/db";
import { salonToday } from "@/lib/format";
import type { BirthdayNotice, Stage } from "@/lib/types";

function asInt(value: unknown): number {
  const number = typeof value === "number" ? value : typeof value === "string" ? Number(value) : NaN;
  return Number.isFinite(number) ? Math.trunc(number) : 0;
}

function iso(value: unknown): string {
  if (value == null) return "";
  if (value instanceof Date) return value.toISOString();
  return String(value);
}

export async function syncBirthdayReminders(stage: Stage, today = salonToday()): Promise<number> {
  const rows = await sql<{ id: string; birth_month: number; birth_day: number }>(
    `select id, birth_month, birth_day from customers
     where stage = $1 and birth_month is not null and birth_day is not null`,
    [stage],
  );
  let created = 0;
  for (const row of rows) {
    const month = asInt(row.birth_month);
    const day = asInt(row.birth_day);
    if (!shouldNotifyBirthday(month, day, today)) continue;
    const year = reminderYear(month, day, today);
    const inserted = await sql(
      `insert into birthday_reminders (id, stage, customer_id, year)
       values ($1, $2, $3, $4)
       on conflict (stage, customer_id, year) do nothing
       returning id`,
      [crypto.randomUUID(), stage, row.id, year],
    );
    created += inserted.length;
  }
  return created;
}

export async function listBirthdayReminders(stage: Stage, today = salonToday()): Promise<BirthdayNotice[]> {
  await syncBirthdayReminders(stage, today);
  const rows = await sql(
    `select r.id, r.customer_id, r.year, r.contacted_at,
            c.name, c.phone, c.birth_month, c.birth_day
     from birthday_reminders r
     join customers c on c.id = r.customer_id and c.stage = r.stage
     where r.stage = $1`,
    [stage],
  );
  return rows
    .map((row) => {
      const birthMonth = asInt(row.birth_month);
      const birthDay = asInt(row.birth_day);
      return {
        id: String(row.id),
        customerId: String(row.customer_id),
        name: String(row.name),
        phone: String(row.phone),
        birthMonth,
        birthDay,
        days: daysUntilBirthday(birthMonth, birthDay, today),
        year: asInt(row.year),
        contactedAt: row.contacted_at == null ? null : iso(row.contacted_at),
      };
    })
    .filter((notice) => shouldNotifyBirthday(notice.birthMonth, notice.birthDay, today) && notice.year === reminderYear(notice.birthMonth, notice.birthDay, today))
    .sort((a, b) => Number(Boolean(a.contactedAt)) - Number(Boolean(b.contactedAt)) || a.days - b.days || a.name.localeCompare(b.name, "zh"));
}

export async function markBirthdayContacted(stage: Stage, actorId: string, id: string): Promise<BirthdayNotice | null> {
  const rows = await sql(
    `update birthday_reminders
     set contacted_at = coalesce(contacted_at, now()), contacted_by = coalesce(contacted_by, $3)
     where id = $1 and stage = $2
     returning id`,
    [id, stage, actorId || null],
  );
  if (rows.length === 0) return null;
  const notices = await listBirthdayReminders(stage);
  return notices.find((notice) => notice.id === id) ?? null;
}
