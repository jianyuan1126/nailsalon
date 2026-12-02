import { isAdmin } from "@/lib/access";
import { insertPayment, listPayments } from "@/lib/data";
import { addDays, combineZoned, monthStart, salonToday, zonedRange } from "@/lib/format";
import { isResponse, json, readJson, route } from "@/lib/guard";
import { cleanId, cleanItems, cleanMethod, isRecord } from "@/lib/validate";

export const GET = route(async (request, viewer) => {
  const params = new URL(request.url).searchParams;
  const range = params.get("range") ?? "today";
  if (range !== "today" && range !== "month" && range !== "all") {
    return json({ error: "日期范围不对" }, 400);
  }
  const requested = params.get("technician");
  const technician = requested ? cleanId(requested) : null;
  if (requested && !technician) return json({ error: "找不到这位美甲师" }, 400);
  const scoped = isAdmin(viewer.role) ? technician : viewer.technicianId;
  const today = salonToday();
  const bounds =
    range === "all"
      ? { start: null, end: null }
      : range === "month"
        ? zonedRange(monthStart(today), addDays(today, 1))
        : zonedRange(today, addDays(today, 1));
  const payments = await listPayments(viewer.stage, {
    start: bounds.start,
    end: bounds.end,
    technicianId: scoped,
  });
  return json({ range, payments });
});

export const POST = route(async (request, viewer) => {
  const body = await readJson(request);
  if (isResponse(body)) return body;
  if (!isRecord(body)) return json({ error: "没看懂提交的内容" }, 400);
  const customerId = cleanId(body.customerId);
  const technicianId = cleanId(body.technicianId);
  const method = cleanMethod(body.method);
  const items = cleanItems(body.items);
  const appointmentId = body.appointmentId == null || body.appointmentId === "" ? null : cleanId(body.appointmentId);
  const paidAt = combineZoned(typeof body.date === "string" ? body.date : "", typeof body.time === "string" ? body.time : "");
  if (!customerId) return json({ error: "请选择顾客" }, 400);
  if (!paidAt) return json({ error: "请填写日期和时间" }, 400);
  if (!technicianId) return json({ error: "请选择美甲师" }, 400);
  if (!method) return json({ error: "请选择现金或 TnG" }, 400);
  if (!items) return json({ error: "请至少选一个项目，自己定价的要填金额" }, 400);
  if (body.appointmentId != null && body.appointmentId !== "" && !appointmentId) {
    return json({ error: "找不到这场预约" }, 400);
  }
  const result = await insertPayment(viewer.stage, viewer.sub, {
    customerId,
    technicianId,
    appointmentId,
    method,
    paidAt,
    items,
    allowOverride: isAdmin(viewer.role),
  });
  if ("error" in result) return json({ error: result.error }, 400);
  return json(result, 201);
});
