import { insertAppointment, listAppointments } from "@/lib/data";
import { addDays, salonToday, zonedRange } from "@/lib/format";
import { isResponse, json, readJson, route } from "@/lib/guard";
import { cleanId, cleanNote, cleanSlot, isRecord } from "@/lib/validate";

export const GET = route(async (request, viewer) => {
  const date = new URL(request.url).searchParams.get("date") ?? salonToday();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return json({ error: "日期不对" }, 400);
  const range = zonedRange(date, addDays(date, 1));
  const appointments = await listAppointments(viewer.stage, range.start, range.end);
  return json({ date, appointments });
});

export const POST = route(async (request, viewer) => {
  const body = await readJson(request);
  if (isResponse(body)) return body;
  if (!isRecord(body)) return json({ error: "没看懂提交的内容" }, 400);
  const customerId = cleanId(body.customerId);
  const technicianId = cleanId(body.technicianId);
  const slot = cleanSlot(body.date, body.start, body.end);
  const note = cleanNote(body.note);
  if (!customerId) return json({ error: "请选择顾客" }, 400);
  if (!technicianId) return json({ error: "请选择美甲师" }, 400);
  if (!slot) return json({ error: "预约时间不对。开始和结束要在同一天，至少 15 分钟。" }, 400);
  if (note === null) return json({ error: "备注太长了" }, 400);
  const result = await insertAppointment(viewer.stage, { customerId, technicianId, note, ...slot });
  if ("error" in result) return json({ error: result.error }, 400);
  return json({ appointment: result }, 201);
});
