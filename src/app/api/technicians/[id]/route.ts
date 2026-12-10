import { commissionFor } from "@/lib/commission";
import { listCommissionTiers } from "@/lib/commission-store";
import { isAdmin } from "@/lib/access";
import { listAppointments } from "@/lib/bookings";
import { sql } from "@/lib/db";
import { addDays, monthStart, salonToday, zonedRange } from "@/lib/format";
import { adminOnly, isResponse, json, readJson, routeWithId } from "@/lib/guard";
import {
  getTechnician,
  hoursFor,
  listLeave,
  staffAccount,
  staffRevenue,
  updateStaff,
} from "@/lib/staff";
import { cleanDate, cleanEmail, cleanName, cleanPhoneOptional, cleanText, isRecord } from "@/lib/validate";

export const GET = routeWithId(async (_request, viewer, id) => {
  if (!isAdmin(viewer.role) && viewer.technicianId !== id) return json({ error: "只能看自己的业绩" }, 403);
  const technician = await getTechnician(viewer.stage, id);
  if (!technician) return json({ error: "找不到这位美甲师" }, 404);
  const today = salonToday();
  const month = zonedRange(monthStart(today), addDays(today, 1));
  const [hours, leave, appointments, revenueCents, monthCents, linked, tiers] = await Promise.all([
    hoursFor(sql, id),
    listLeave(viewer.stage, "2000-01-01", "2100-01-01"),
    listAppointments(viewer.stage, { start: null, end: null, technicianId: id }),
    staffRevenue(viewer.stage, id, null, null),
    staffRevenue(viewer.stage, id, month.start, month.end),
    staffAccount(viewer.stage, id),
    listCommissionTiers(viewer.stage),
  ]);
  const account = isAdmin(viewer.role) ? linked : null;
  const earnsCommission = linked?.role !== "admin";
  const monthCommission = earnsCommission ? commissionFor(monthCents, tiers) : { rateBps: 0, commissionCents: 0 };
  return json({
    technician,
    account,
    hours: hours.map((row) => ({ ...row, technicianId: id })),
    leave: leave.filter((row) => row.technicianId === id),
    appointments: appointments.slice(0, 40),
    revenueCents,
    monthCents,
    earnsCommission,
    monthRateBps: monthCommission.rateBps,
    monthCommissionCents: monthCommission.commissionCents,
  });
});

export const PATCH = routeWithId(async (request, viewer, id) => {
  const denied = adminOnly(viewer);
  if (denied) return denied;
  const body = await readJson(request);
  if (isResponse(body)) return body;
  if (!isRecord(body)) return json({ error: "没看懂提交的内容" }, 400);
  const patch: {
    name?: string;
    active?: boolean;
    phone?: string;
    email?: string;
    position?: string;
    joinedOn?: string | null;
  } = {};
  if ("name" in body) {
    const name = cleanName(body.name);
    if (!name) return json({ error: "请填写美甲师的名字" }, 400);
    patch.name = name;
  }
  if ("active" in body) {
    if (typeof body.active !== "boolean") return json({ error: "没看懂提交的内容" }, 400);
    patch.active = body.active;
  }
  if ("phone" in body) {
    const phone = cleanPhoneOptional(body.phone);
    if (phone === null) return json({ error: "手机号不对" }, 400);
    patch.phone = phone;
  }
  if ("email" in body) {
    const email = cleanEmail(body.email);
    if (email === null) return json({ error: "邮箱不对" }, 400);
    patch.email = email;
  }
  if ("position" in body) {
    const position = cleanText(body.position, 40);
    if (position === null) return json({ error: "职位太长了" }, 400);
    patch.position = position;
  }
  if ("joinedOn" in body) {
    const joinedOn = cleanDate(body.joinedOn);
    if (joinedOn === null) return json({ error: "入职日期不对" }, 400);
    patch.joinedOn = joinedOn || null;
  }
  if (Object.keys(patch).length === 0) return json({ error: "没有要改的内容" }, 400);
  const result = await updateStaff(viewer.stage, viewer.sub, id, patch);
  if (result === null) return json({ error: "找不到这位美甲师" }, 404);
  if ("error" in result) return json({ error: result.error }, 400);
  return json(result);
});
