import { listMarks } from "@/lib/bookmarks";
import { listAppointments } from "@/lib/bookings";
import { sql } from "@/lib/db";
import { addDays, salonToday, zonedRange } from "@/lib/format";
import { buildCalendar, kualaStamp, type CalendarEvent } from "@/lib/ics";
import { newSessionId } from "@/lib/salon-access";
import { listLeave, listTechnicians } from "@/lib/staff";
import type { Stage } from "@/lib/types";

export const REMIND_MINUTES = [0, 15, 30, 60, 120, 1440] as const;

export type FeedOwner = {
  token: string;
  remindMinutes: number;
  stage: Stage;
};

export function cleanRemindMinutes(value: unknown): number | null {
  const minutes = typeof value === "number" ? value : typeof value === "string" ? Number(value) : NaN;
  return REMIND_MINUTES.includes(minutes as (typeof REMIND_MINUTES)[number]) ? minutes : null;
}

export async function ensureFeed(userId: string, stage: Stage, remindMinutes?: number): Promise<FeedOwner | null> {
  const rows = await sql<{ calendar_token: string | null; remind_minutes: number; stage: string }>(
    `select calendar_token, remind_minutes, stage from users where id = $1 and stage = $2`,
    [userId, stage],
  );
  const row = rows[0];
  if (!row) return null;
  const token = row.calendar_token || newSessionId();
  const minutes = remindMinutes ?? (REMIND_MINUTES.includes(row.remind_minutes as (typeof REMIND_MINUTES)[number]) ? row.remind_minutes : 60);
  if (token !== row.calendar_token || minutes !== row.remind_minutes) {
    await sql(`update users set calendar_token = $1, remind_minutes = $2 where id = $3 and stage = $4`, [token, minutes, userId, stage]);
  }
  return { token, remindMinutes: minutes, stage };
}

export async function feedByToken(token: string): Promise<FeedOwner | null> {
  const rows = await sql<{ calendar_token: string; remind_minutes: number; stage: string }>(
    `select calendar_token, remind_minutes, stage from users where calendar_token = $1`,
    [token],
  );
  const row = rows[0];
  if (!row || (row.stage !== "production" && row.stage !== "preview")) return null;
  const minutes = REMIND_MINUTES.includes(row.remind_minutes as (typeof REMIND_MINUTES)[number]) ? row.remind_minutes : 60;
  return { token: row.calendar_token, remindMinutes: minutes, stage: row.stage };
}

export async function renderFeed(owner: FeedOwner): Promise<string> {
  const today = salonToday();
  const from = addDays(today, -14);
  const to = addDays(today, 120);
  const range = zonedRange(from, to);
  const [appointments, leave, marks, technicians] = await Promise.all([
    listAppointments(owner.stage, { start: range.start, end: range.end }),
    listLeave(owner.stage, from, to),
    listMarks(owner.stage, from, to),
    listTechnicians(owner.stage),
  ]);
  const names = new Map(technicians.map((person) => [person.id, person.name]));
  const events: CalendarEvent[] = [];
  for (const appointment of appointments) {
    if (appointment.status === "cancelled" || appointment.status === "no_show") continue;
    const work = appointment.services.map((service) => service.name).join("、");
    const upcoming = appointment.status === "pending" || appointment.status === "confirmed";
    events.push({
      uid: `appt-${appointment.id}@kitro`,
      summary: [appointment.label?.name, appointment.technicianName, appointment.customerName].filter(Boolean).join(" · "),
      description: work || "预约",
      start: kualaStamp(appointment.startsAt),
      end: kualaStamp(appointment.endsAt),
      allDay: false,
      alarmMinutes: upcoming ? owner.remindMinutes : 0,
    });
  }
  for (const row of leave) {
    events.push({
      uid: `leave-${row.id}@kitro`,
      summary: `${names.get(row.technicianId) ?? "美甲师"} 休假`,
      description: row.note,
      start: row.startsOn,
      end: addDays(row.endsOn, 1),
      allDay: true,
      alarmMinutes: owner.remindMinutes,
    });
  }
  for (const row of marks) {
    const who = row.technicianId ? names.get(row.technicianId) : "";
    events.push({
      uid: `mark-${row.id}@kitro`,
      summary: who ? `${row.name} · ${who}` : row.name,
      description: row.name,
      start: row.startsOn,
      end: addDays(row.endsOn, 1),
      allDay: true,
      alarmMinutes: owner.remindMinutes,
    });
  }
  return buildCalendar(events);
}
