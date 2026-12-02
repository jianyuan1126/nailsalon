import { adminOnly, isResponse, json, readJson, routeWithId } from "@/lib/guard";
import { replaceHours } from "@/lib/staff";
import { cleanClock, isRecord } from "@/lib/validate";

export const PUT = routeWithId(async (request, viewer, id) => {
  const denied = adminOnly(viewer);
  if (denied) return denied;
  const body = await readJson(request);
  if (isResponse(body)) return body;
  if (!isRecord(body) || !Array.isArray(body.hours)) return json({ error: "没看懂提交的内容" }, 400);
  const hours = [];
  for (const raw of body.hours) {
    if (!raw || typeof raw !== "object") return json({ error: "上班时间不对" }, 400);
    const row = raw as Record<string, unknown>;
    const weekday = typeof row.weekday === "number" ? row.weekday : Number(row.weekday);
    const start = cleanClock(row.start);
    const end = cleanClock(row.end);
    if (!Number.isInteger(weekday) || !start || !end || typeof row.working !== "boolean") {
      return json({ error: "上班时间不对" }, 400);
    }
    const breakStart = row.breakStart == null || row.breakStart === "" ? null : cleanClock(row.breakStart);
    const breakEnd = row.breakEnd == null || row.breakEnd === "" ? null : cleanClock(row.breakEnd);
    if (row.breakStart && breakStart === null) return json({ error: "休息时间不对" }, 400);
    if (row.breakEnd && breakEnd === null) return json({ error: "休息时间不对" }, 400);
    hours.push({ weekday, working: row.working, start, end, breakStart, breakEnd });
  }
  const result = await replaceHours(viewer.stage, viewer.sub, id, hours);
  if ("error" in result) return json({ error: result.error }, 400);
  return json(result);
});
