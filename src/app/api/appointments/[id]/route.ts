import { isAdmin } from "@/lib/access";
import { updateAppointment } from "@/lib/bookings";
import { isResponse, json, readJson, routeWithId } from "@/lib/guard";
import { cleanId, cleanItems, cleanNote, cleanStatus, isRecord } from "@/lib/validate";

export const PATCH = routeWithId(async (request, viewer, id) => {
  const body = await readJson(request);
  if (isResponse(body)) return body;
  if (!isRecord(body)) return json({ error: "没看懂提交的内容" }, 400);
  const patch: {
    status?: "pending" | "confirmed" | "completed" | "cancelled" | "no_show";
    technicianId?: string;
    date?: string;
    start?: string;
    items?: { serviceId: string; amountCents?: number }[];
    note?: string;
    labelId?: string | null;
    allowOverride: boolean;
  } = { allowOverride: isAdmin(viewer.role) };
  if ("status" in body) {
    const status = cleanStatus(body.status);
    if (!status) return json({ error: "状态不对" }, 400);
    patch.status = status;
  }
  if ("date" in body || "start" in body) {
    if (typeof body.date !== "string" || typeof body.start !== "string") return json({ error: "预约时间不对" }, 400);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(body.date) || !/^\d{2}:\d{2}$/.test(body.start)) {
      return json({ error: "预约时间不对" }, 400);
    }
    patch.date = body.date;
    patch.start = body.start;
  }
  if ("note" in body) {
    const note = cleanNote(body.note);
    if (note === null) return json({ error: "备注太长了" }, 400);
    patch.note = note;
  }
  if ("labelId" in body) {
    if (body.labelId == null || body.labelId === "") {
      patch.labelId = null;
    } else {
      const labelId = cleanId(body.labelId);
      if (!labelId) return json({ error: "找不到这个标签" }, 400);
      patch.labelId = labelId;
    }
  }
  if ("technicianId" in body) {
    const technicianId = cleanId(body.technicianId);
    if (!technicianId) return json({ error: "请选择美甲师" }, 400);
    patch.technicianId = technicianId;
  }
  if ("services" in body) {
    const items = cleanItems(body.services);
    if (!items) return json({ error: "请至少选一个项目" }, 400);
    patch.items = items;
  }
  if (Object.keys(patch).length === 1) return json({ error: "没有要改的内容" }, 400);
  const result = await updateAppointment(viewer.stage, viewer.sub, id, patch);
  if (result === null) return json({ error: "找不到这场预约" }, 404);
  if ("error" in result) return json({ error: result.error }, 400);
  return json({ appointment: result });
});
