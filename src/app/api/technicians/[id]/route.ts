import { updateTechnician } from "@/lib/data";
import { isResponse, json, readJson, routeWithId } from "@/lib/guard";
import { cleanName, isRecord } from "@/lib/validate";

export const PATCH = routeWithId(async (request, viewer, id) => {
  const body = await readJson(request);
  if (isResponse(body)) return body;
  if (!isRecord(body)) return json({ error: "没看懂提交的内容" }, 400);
  const patch: { name?: string; active?: boolean } = {};
  if ("name" in body) {
    const name = cleanName(body.name);
    if (!name) return json({ error: "请填写美甲师的名字" }, 400);
    patch.name = name;
  }
  if ("active" in body) {
    if (typeof body.active !== "boolean") return json({ error: "没看懂提交的内容" }, 400);
    patch.active = body.active;
  }
  if (patch.name === undefined && patch.active === undefined) {
    return json({ error: "没有要改的内容" }, 400);
  }
  const result = await updateTechnician(viewer.stage, id, patch);
  if (result === null) return json({ error: "找不到这位美甲师" }, 404);
  if ("error" in result) return json({ error: result.error }, 400);
  return json(result);
});
