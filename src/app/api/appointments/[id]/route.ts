import { updateAppointment } from "@/lib/data";
import { isResponse, json, readJson, routeWithId } from "@/lib/guard";
import { cleanId, cleanNote, cleanSlot, cleanStatus, isRecord } from "@/lib/validate";

export const PATCH = routeWithId(async (request, viewer, id) => {
  const body = await readJson(request);
  if (isResponse(body)) return body;
  if (!isRecord(body)) return json({ error: "没看懂提交的内容" }, 400);
  const patch: {
    status?: "booked" | "done" | "cancelled";
    technicianId?: string;
    startsAt?: string;
    endsAt?: string;
    note?: string;
  } = {};
  if ("status" in body) {
    const status = cleanStatus(body.status);
    if (!status) return json({ error: "状态不对" }, 400);
    patch.status = status;
  }
  if ("date" in body || "start" in body || "end" in body) {
    const slot = cleanSlot(body.date, body.start, body.end);
    if (!slot) return json({ error: "预约时间不对。开始和结束要在同一天，至少 15 分钟。" }, 400);
    patch.startsAt = slot.startsAt;
    patch.endsAt = slot.endsAt;
  }
  if ("note" in body) {
    const note = cleanNote(body.note);
    if (note === null) return json({ error: "备注太长了" }, 400);
    patch.note = note;
  }
  if ("technicianId" in body) {
    const technicianId = cleanId(body.technicianId);
    if (!technicianId) return json({ error: "请选择美甲师" }, 400);
    patch.technicianId = technicianId;
  }
  if (Object.keys(patch).length === 0) return json({ error: "没有要改的内容" }, 400);
  const result = await updateAppointment(viewer.stage, id, patch);
  if (result === null) return json({ error: "找不到这场预约" }, 404);
  if ("error" in result) return json({ error: result.error }, 400);
  return json({ appointment: result });
});
