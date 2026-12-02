import { listMarks } from "@/lib/bookmarks";
import { insertAppointment, listAppointments } from "@/lib/bookings";
import { isAdmin } from "@/lib/access";
import { addDays, salonToday, zonedRange } from "@/lib/format";
import { listLeave } from "@/lib/staff";
import { isResponse, json, readJson, route } from "@/lib/guard";
import { cleanId, cleanItems, cleanName, cleanNote, cleanPhoneOptional, cleanStatus, isRecord } from "@/lib/validate";

function isDate(value: string | null): value is string {
  return Boolean(value && /^\d{4}-\d{2}-\d{2}$/.test(value));
}

export const GET = route(async (request, viewer) => {
  const params = new URL(request.url).searchParams;
  const date = params.get("date");
  const from = params.get("from");
  const to = params.get("to");
  const customerId = params.get("customer");
  const open = params.get("open") === "1";
  let start: string | null = null;
  let end: string | null = null;
  if (date) {
    if (!isDate(date)) return json({ error: "日期不对" }, 400);
    const range = zonedRange(date, addDays(date, 1));
    start = range.start;
    end = range.end;
  } else if (from || to) {
    if (!isDate(from) || !isDate(to) || to < from) return json({ error: "日期不对" }, 400);
    const range = zonedRange(from, to);
    start = range.start;
    end = range.end;
  }
  const customer = customerId ? cleanId(customerId) : null;
  if (customerId && !customer) return json({ error: "找不到这位顾客" }, 400);
  const ranged = isDate(from) && isDate(to);
  const since = open ? zonedRange(addDays(salonToday(), -1), salonToday()).start : null;
  const [appointments, leave, marks] = await Promise.all([
    listAppointments(viewer.stage, { start, end, customerId: customer, openOnly: open, since }),
    ranged ? listLeave(viewer.stage, from, to) : Promise.resolve([]),
    ranged ? listMarks(viewer.stage, from, to) : Promise.resolve([]),
  ]);
  return json({ appointments, leave, marks });
});

export const POST = route(async (request, viewer) => {
  const body = await readJson(request);
  if (isResponse(body)) return body;
  if (!isRecord(body)) return json({ error: "没看懂提交的内容" }, 400);
  const technicianId = cleanId(body.technicianId);
  const note = cleanNote(body.note);
  let labelId: string | null = null;
  if (body.labelId != null && body.labelId !== "") {
    labelId = cleanId(body.labelId);
    if (!labelId) return json({ error: "找不到这个标签" }, 400);
  }
  const items = cleanItems(body.services);
  const status = body.status == null ? "confirmed" : cleanStatus(body.status);
  const date = typeof body.date === "string" ? body.date : "";
  const start = typeof body.start === "string" ? body.start : "";
  if (!technicianId) return json({ error: "请选择美甲师" }, 400);
  if (note === null) return json({ error: "备注太长了" }, 400);
  if (!items) return json({ error: "请至少选一个项目" }, 400);
  if (!status) return json({ error: "状态不对" }, 400);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{2}:\d{2}$/.test(start)) return json({ error: "预约时间不对" }, 400);
  let customerId: string | null = null;
  let walkIn: { name: string; phone: string } | null = null;
  if (body.walkIn && isRecord(body.walkIn)) {
    const name = cleanName(body.walkIn.name);
    const phone = cleanPhoneOptional(body.walkIn.phone);
    if (!name) return json({ error: "请填写顾客名字" }, 400);
    if (phone === null) return json({ error: "手机号不对" }, 400);
    walkIn = { name, phone };
  } else {
    customerId = cleanId(body.customerId);
    if (!customerId) return json({ error: "请选择顾客" }, 400);
  }
  const result = await insertAppointment(viewer.stage, viewer.sub, {
    customerId,
    walkIn,
    technicianId,
    date,
    start,
    items,
    note,
    labelId,
    status,
    allowOverride: isAdmin(viewer.role),
  });
  if ("error" in result) return json({ error: result.error }, 400);
  return json({ appointment: result, today: salonToday() }, 201);
});
