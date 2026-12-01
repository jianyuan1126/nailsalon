import { combineZoned } from "@/lib/format";
import { serviceByKey } from "@/lib/services";
import type { AppointmentStatus, PayMethod } from "@/lib/types";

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

export function cleanBirthday(month: unknown, day: unknown): { month: number; day: number } | null {
  const birthMonth = typeof month === "number" ? month : Number(month);
  const birthDay = typeof day === "number" ? day : Number(day);
  if (!Number.isInteger(birthMonth) || !Number.isInteger(birthDay)) return null;
  if (birthMonth < 1 || birthMonth > 12 || birthDay < 1) return null;
  const max = birthMonth === 2 ? 29 : [4, 6, 9, 11].includes(birthMonth) ? 30 : 31;
  if (birthDay > max) return null;
  return { month: birthMonth, day: birthDay };
}

export function cleanNote(value: unknown): string | null {
  if (value == null || value === "") return "";
  if (typeof value !== "string") return null;
  const note = value.trim();
  if (note.length > 200) return null;
  return note;
}

export function cleanMethod(value: unknown): PayMethod | null {
  if (value === "cash" || value === "tng") return value;
  return null;
}

export function cleanStatus(value: unknown): AppointmentStatus | null {
  if (value === "booked" || value === "done" || value === "cancelled") return value;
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

export type ItemInput = { key: string; amountCents?: number };

export function cleanItems(value: unknown): ItemInput[] | null {
  if (!Array.isArray(value) || value.length < 1 || value.length > 30) return null;
  const items: ItemInput[] = [];
  const seenFixed = new Set<string>();
  for (const raw of value) {
    if (!raw || typeof raw !== "object") return null;
    const key = (raw as { key?: unknown }).key;
    if (typeof key !== "string") return null;
    const service = serviceByKey(key);
    if (!service) return null;
    if (service.cents == null) {
      const amount = (raw as { amountCents?: unknown }).amountCents;
      if (typeof amount !== "number" || !Number.isInteger(amount) || amount <= 0 || amount > 999_900) {
        return null;
      }
      items.push({ key, amountCents: amount });
    } else if (!seenFixed.has(key)) {
      seenFixed.add(key);
      items.push({ key });
    }
  }
  return items.length > 0 ? items : null;
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
