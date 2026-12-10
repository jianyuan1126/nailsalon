export const SALON_TZ = "Asia/Kuala_Lumpur";

const WEEK = ["日", "一", "二", "三", "四", "五", "六"];

export function salonToday(now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: SALON_TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

export function addDays(iso: string, days: number): string {
  const [year, month, date] = iso.split("-").map(Number);
  const next = new Date(Date.UTC(year, month - 1, date + days));
  const y = next.getUTCFullYear();
  const m = String(next.getUTCMonth() + 1).padStart(2, "0");
  const d = String(next.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function monthStart(iso: string): string {
  return `${iso.slice(0, 8)}01`;
}

export function monthEnd(iso: string): string {
  const [year, month] = iso.split("-").map(Number);
  if (month === 12) return `${year + 1}-01-01`;
  return `${year}-${String(month + 1).padStart(2, "0")}-01`;
}

export function weekStart(iso: string): string {
  const [year, month, date] = iso.split("-").map(Number);
  const day = new Date(Date.UTC(year, month - 1, date)).getUTCDay();
  const diff = day === 0 ? 6 : day - 1;
  return addDays(iso, -diff);
}

export function formatRegistered(iso: string): string {
  const [year, month, day] = zonedDate(iso).split("-");
  return `${year}年${Number(month)}月${Number(day)}日`;
}

export function zonedRange(startISO: string, endISOExclusive: string): { start: string; end: string } {
  return {
    start: new Date(`${startISO}T00:00:00+08:00`).toISOString(),
    end: new Date(`${endISOExclusive}T00:00:00+08:00`).toISOString(),
  };
}

export function combineZoned(date: string, time: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{2}:\d{2}$/.test(time)) return null;
  const value = new Date(`${date}T${time}:00+08:00`);
  if (Number.isNaN(value.getTime())) return null;
  return value.toISOString();
}

export function formatDay(isoDate: string): string {
  const [year, month, date] = isoDate.split("-").map(Number);
  const week = WEEK[new Date(Date.UTC(year, month - 1, date)).getUTCDay()];
  return `${month}月${date}日 · 周${week}`;
}

export function formatMonthDay(month: number, day: number): string {
  return `${month}月${day}日`;
}

export function dayParts(isoDate: string): { week: string; day: string } {
  const [year, month, date] = isoDate.split("-").map(Number);
  return {
    week: `周${WEEK[new Date(Date.UTC(year, month - 1, date)).getUTCDay()]}`,
    day: String(date),
  };
}

export function zonedDate(iso: string): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: SALON_TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(iso));
}

export function zonedClock(iso: string): string {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: SALON_TZ,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date(iso));
  const hour = parts.find((part) => part.type === "hour")?.value ?? "00";
  const minute = parts.find((part) => part.type === "minute")?.value ?? "00";
  return `${hour}:${minute}`;
}

export function formatTime(iso: string): string {
  return new Intl.DateTimeFormat("zh-CN", {
    timeZone: SALON_TZ,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(new Date(iso));
}

export function formatShortDate(iso: string): string {
  return new Intl.DateTimeFormat("zh-CN", {
    timeZone: SALON_TZ,
    month: "numeric",
    day: "numeric",
  }).format(new Date(iso));
}

export function formatStamp(iso: string): string {
  return `${formatShortDate(iso)} ${formatTime(iso)}`;
}

export function greeting(now = new Date()): string {
  const hour = Number(
    new Intl.DateTimeFormat("en-GB", {
      timeZone: SALON_TZ,
      hour: "2-digit",
      hourCycle: "h23",
    }).format(now),
  );
  if (hour < 11) return "早安";
  if (hour < 14) return "午安";
  if (hour < 18) return "下午好";
  return "晚上好";
}

export function clockMinutes(time: string): number | null {
  const match = /^(\d{2}):(\d{2})$/.exec(time);
  if (!match) return null;
  return Number(match[1]) * 60 + Number(match[2]);
}

export function minutesToClock(minutes: number): string {
  const wrapped = ((minutes % (24 * 60)) + 24 * 60) % (24 * 60);
  const hour = Math.floor(wrapped / 60);
  const minute = wrapped % 60;
  return `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
}
