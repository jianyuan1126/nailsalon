import { combineZoned } from "@/lib/format";
import { hasDuplicatePhone } from "@/lib/phone";
import type { AppointmentStatus, PayMethod } from "@/lib/types";

export { hasDuplicatePhone };

const ID = /^[A-Za-z0-9_-]{1,80}$/;

export function cleanId(value: unknown): string | null {
  if (typeof value !== "string" || !ID.test(value)) return null;
  return value;
}

export function cleanName(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const name = value.trim().replace(/\s+/g, " ");
  if (name.length < 1 || name.length > 40) return null;
  return name;
}

export function digitsOf(phone: string): string {
  return phone.replace(/\D/g, "");
}

export function cleanPhone(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const phone = value.trim();
  const digits = digitsOf(phone);
  if (phone.length > 20 || digits.length < 8 || digits.length > 15) return null;
  return phone;
}

export function cleanPhoneOptional(value: unknown): string | null {
  if (value == null || value === "") return "";
  return cleanPhone(value);
}

export function cleanBirthday(month: unknown, day: unknown): { month: number; day: number } | null {
  const birthMonth = typeof month === "number" ? month : Number(month);
  const birthDay = typeof day === "number" ? day : Number(day);
  if (!Number.isInteger(birthMonth) || !Number.isInteger(birthDay)) return null;
  if (birthMonth < 1 || birthMonth > 12 || birthDay < 1) return null;
  const max = birthMonth === 2 ? 29 : [4, 6, 9, 11].includes(birthMonth) ? 30 : 31;
  if (birthDay > max) return null;
  return { month: birthMonth, day: birthDay };
}

function isBirthdayBlank(value: unknown): boolean {
  return value == null || value === "";
}

export function cleanBirthdayOptional(
  month: unknown,
  day: unknown,
): { month: number | null; day: number | null } | null {
  if (isBirthdayBlank(month) && isBirthdayBlank(day)) return { month: null, day: null };
  return cleanBirthday(month, day);
}

export function cleanText(value: unknown, max: number): string | null {
  if (value == null || value === "") return "";
  if (typeof value !== "string") return null;
  const text = value.trim();
  if (text.length > max) return null;
  return text;
}

export function cleanNote(value: unknown): string | null {
  return cleanText(value, 200);
}

export function cleanEmail(value: unknown): string | null {
  if (value == null || value === "") return "";
  if (typeof value !== "string") return null;
  const email = value.trim();
  if (email.length > 80 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return null;
  return email;
}

export function cleanDate(value: unknown): string | null {
  if (value == null || value === "") return "";
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  return value;
}

export function cleanClock(value: unknown): string | null {
  if (typeof value !== "string" || !/^\d{2}:\d{2}$/.test(value)) return null;
  const [hour, minute] = value.split(":").map(Number);
  if (hour > 23 || minute > 59) return null;
  return value;
}

export function cleanMethod(value: unknown): PayMethod | null {
  if (value === "cash" || value === "tng") return value;
  return null;
}

export function cleanStatus(value: unknown): AppointmentStatus | null {
  if (
    value === "pending" ||
    value === "confirmed" ||
    value === "completed" ||
    value === "cancelled" ||
    value === "no_show"
  ) {
    return value;
  }
  return null;
}

export function cleanSlot(
  date: unknown,
  start: unknown,
  end: unknown,
): { startsAt: string; endsAt: string } | null {
  if (typeof date !== "string" || typeof start !== "string" || typeof end !== "string") return null;
  const startsAt = combineZoned(date, start);
  const endsAt = combineZoned(date, end);
  if (!startsAt || !endsAt) return null;
  const diff = new Date(endsAt).getTime() - new Date(startsAt).getTime();
  if (diff < 15 * 60 * 1000 || diff > 8 * 60 * 60 * 1000) return null;
  return { startsAt, endsAt };
}

export type ItemInput = { serviceId: string; amountCents?: number; technicianId?: string };

export function cleanAmount(value: unknown): number | undefined | null {
  if (value == null || value === "") return undefined;
  if (typeof value !== "number" || !Number.isInteger(value) || value <= 0 || value > 999_900) return null;
  return value;
}

export function cleanItems(value: unknown): ItemInput[] | null {
  if (!Array.isArray(value) || value.length < 1 || value.length > 30) return null;
  const items: ItemInput[] = [];
  for (const raw of value) {
    if (!raw || typeof raw !== "object") return null;
    const serviceId = cleanId((raw as { serviceId?: unknown }).serviceId);
    if (!serviceId) return null;
    const amount = cleanAmount((raw as { amountCents?: unknown }).amountCents);
    if (amount === null) return null;
    const rawTechnician = (raw as { technicianId?: unknown }).technicianId;
    const technicianId = rawTechnician == null || rawTechnician === "" ? undefined : cleanId(rawTechnician);
    if (rawTechnician != null && rawTechnician !== "" && !technicianId) return null;
    items.push({
      serviceId,
      ...(amount == null ? {} : { amountCents: amount }),
      ...(technicianId ? { technicianId } : {}),
    });
  }
  return items;
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
