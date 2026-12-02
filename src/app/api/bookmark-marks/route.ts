import { addMark } from "@/lib/bookmarks";
import { isResponse, json, readJson, route } from "@/lib/guard";
import { cleanDate, cleanId, isRecord } from "@/lib/validate";

export const POST = route(async (request, viewer) => {
  const body = await readJson(request);
  if (isResponse(body)) return body;
  if (!isRecord(body)) return json({ error: "没看懂提交的内容" }, 400);
  const bookmarkId = cleanId(body.bookmarkId);
  const startsOn = cleanDate(body.startsOn);
  const endsOn = cleanDate(body.endsOn);
  let technicianId: string | null = null;
  if (body.technicianId != null && body.technicianId !== "") {
    technicianId = cleanId(body.technicianId);
    if (!technicianId) return json({ error: "找不到这位美甲师" }, 400);
  }
  if (!bookmarkId) return json({ error: "请选择书签" }, 400);
  if (!startsOn || !endsOn) return json({ error: "请填写日期" }, 400);
  const result = await addMark(viewer.stage, viewer.sub, { bookmarkId, technicianId, startsOn, endsOn });
  if ("error" in result) return json({ error: result.error }, 400);
  return json(result, 201);
});
