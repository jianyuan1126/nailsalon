import { updateService } from "@/lib/catalog";
import { adminOnly, isResponse, json, readJson, routeWithId } from "@/lib/guard";
import { cleanName, cleanText, isRecord } from "@/lib/validate";

function cleanDuration(value: unknown): number | null {
  const number = typeof value === "number" ? value : Number(value);
  if (!Number.isInteger(number) || number < 0 || number > 480) return null;
  return number;
}

export const PATCH = routeWithId(async (request, viewer, id) => {
  const denied = adminOnly(viewer);
  if (denied) return denied;
  const body = await readJson(request);
  if (isResponse(body)) return body;
  if (!isRecord(body)) return json({ error: "没看懂提交的内容" }, 400);
  const patch: {
    name?: string;
    priceCents?: number | null;
    durationMinutes?: number;
    categoryName?: string;
    manualPrice?: boolean;
    active?: boolean;
  } = {};
  if ("name" in body) {
    const name = cleanName(body.name);
    if (!name) return json({ error: "请填写项目名字" }, 400);
    patch.name = name;
  }
  if ("category" in body) {
    const category = cleanText(body.category, 40);
    if (!category) return json({ error: "请填写分类" }, 400);
    patch.categoryName = category;
  }
  if ("durationMinutes" in body) {
    const duration = cleanDuration(body.durationMinutes);
    if (duration == null) return json({ error: "请填写时长，单位是分钟" }, 400);
    patch.durationMinutes = duration;
  }
  if ("manualPrice" in body) {
    if (typeof body.manualPrice !== "boolean") return json({ error: "没看懂提交的内容" }, 400);
    patch.manualPrice = body.manualPrice;
  }
  if ("active" in body) {
    if (typeof body.active !== "boolean") return json({ error: "没看懂提交的内容" }, 400);
    patch.active = body.active;
  }
  if ("priceCents" in body) {
    if (body.priceCents == null) patch.priceCents = null;
    else if (typeof body.priceCents === "number" && Number.isInteger(body.priceCents) && body.priceCents > 0) {
      patch.priceCents = body.priceCents;
    } else return json({ error: "请填写价格" }, 400);
  }
  if (Object.keys(patch).length === 0) return json({ error: "没有要改的内容" }, 400);
  const result = await updateService(viewer.stage, viewer.sub, id, patch);
  if (result === null) return json({ error: "找不到这个项目" }, 404);
  if ("error" in result) return json({ error: result.error }, 400);
  return json(result);
});
