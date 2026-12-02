import { adminOnly, isResponse, json, readJson, routeWithId } from "@/lib/guard";
import { addLeave } from "@/lib/staff";
import { cleanDate, cleanNote, isRecord } from "@/lib/validate";

export const POST = routeWithId(async (request, viewer, id) => {
  const denied = adminOnly(viewer);
  if (denied) return denied;
  const body = await readJson(request);
  if (isResponse(body)) return body;
  if (!isRecord(body)) return json({ error: "没看懂提交的内容" }, 400);
  const startsOn = cleanDate(body.startsOn);
  const endsOn = cleanDate(body.endsOn);
  const note = cleanNote(body.note);
  if (!startsOn || !endsOn) return json({ error: "请填写请假日期" }, 400);
  if (note === null) return json({ error: "备注太长了" }, 400);
  const result = await addLeave(viewer.stage, viewer.sub, id, { startsOn, endsOn, note });
  if ("error" in result) return json({ error: result.error }, 400);
  return json(result, 201);
});
