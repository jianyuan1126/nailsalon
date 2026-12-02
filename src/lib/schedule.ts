export type HoursRow = {
  weekday: number;
  working: boolean;
  start: string;
  end: string;
  breakStart: string | null;
  breakEnd: string | null;
};

export type LeaveSpan = { startsOn: string; endsOn: string };

const OCCUPYING = new Set(["pending", "confirmed", "completed"]);

export function occupiesSlot(status: string): boolean {
  return OCCUPYING.has(status);
}

export function rangesOverlap(startA: number, endA: number, startB: number, endB: number): boolean {
  return startA < endB && startB < endA;
}

export function appointmentMinutes(durations: number[]): number {
  const sum = durations.reduce((total, minutes) => total + minutes, 0);
  return Math.max(sum, 15);
}

function clockMinutes(time: string): number | null {
  const match = /^(\d{2}):(\d{2})$/.exec(time);
  if (!match) return null;
  return Number(match[1]) * 60 + Number(match[2]);
}

function combineZoned(date: string, time: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{2}:\d{2}$/.test(time)) return null;
  const value = new Date(`${date}T${time}:00+08:00`);
  if (Number.isNaN(value.getTime())) return null;
  return value.toISOString();
}

function zonedParts(iso: string): { date: string; clock: string } {
  const shifted = new Date(new Date(iso).getTime() + 8 * 60 * 60 * 1000);
  const year = shifted.getUTCFullYear();
  const month = String(shifted.getUTCMonth() + 1).padStart(2, "0");
  const day = String(shifted.getUTCDate()).padStart(2, "0");
  const hour = String(shifted.getUTCHours()).padStart(2, "0");
  const minute = String(shifted.getUTCMinutes()).padStart(2, "0");
  return { date: `${year}-${month}-${day}`, clock: `${hour}:${minute}` };
}

export function appointmentSpan(
  date: string,
  start: string,
  minutes: number,
): { startsAt: string; endsAt: string } | { error: string } {
  const startsAt = combineZoned(date, start);
  if (!startsAt) return { error: "预约时间不对" };
  const total = appointmentMinutes([minutes]);
  const endsAt = new Date(new Date(startsAt).getTime() + total * 60_000).toISOString();
  if (zonedParts(endsAt).date !== date) return { error: "结束时间要在同一天" };
  if (new Date(endsAt).getTime() - new Date(startsAt).getTime() > 8 * 60 * 60 * 1000) {
    return { error: "预约最长 8 小时" };
  }
  return { startsAt, endsAt };
}

export function weekdayOf(date: string): number {
  const [year, month, day] = date.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day)).getUTCDay();
}

export function hoursProblem(row: HoursRow): string | null {
  if (!row.working) return null;
  const start = clockMinutes(row.start);
  const end = clockMinutes(row.end);
  if (start == null || end == null || end <= start) return "下班时间要晚于上班时间";
  const hasBreakStart = Boolean(row.breakStart);
  const hasBreakEnd = Boolean(row.breakEnd);
  if (hasBreakStart !== hasBreakEnd) return "休息要填写开始和结束";
  if (row.breakStart && row.breakEnd) {
    const breakStart = clockMinutes(row.breakStart);
    const breakEnd = clockMinutes(row.breakEnd);
    if (breakStart == null || breakEnd == null || breakEnd <= breakStart) return "休息结束要晚于开始";
    if (breakStart < start || breakEnd > end) return "休息要在上班时间里";
  }
  return null;
}

export function scheduleProblem(
  date: string,
  startsAt: string,
  endsAt: string,
  hours: HoursRow | undefined,
  leave: LeaveSpan[],
): string | null {
  if (leave.some((span) => date >= span.startsOn && date <= span.endsOn)) return "这位美甲师这天请假";
  if (!hours || !hours.working) return "这位美甲师这天不上班";
  const start = clockMinutes(zonedParts(startsAt).clock);
  const end = clockMinutes(zonedParts(endsAt).clock);
  const open = clockMinutes(hours.start);
  const close = clockMinutes(hours.end);
  if (start == null || end == null || open == null || close == null) return "上班时间不对";
  if (start < open || end > close) return "这个时间不在上班时间内";
  if (hours.breakStart && hours.breakEnd) {
    const breakStart = clockMinutes(hours.breakStart);
    const breakEnd = clockMinutes(hours.breakEnd);
    if (breakStart != null && breakEnd != null && rangesOverlap(start, end, breakStart, breakEnd)) {
      return "这个时间和休息时间重叠";
    }
  }
  return null;
}
