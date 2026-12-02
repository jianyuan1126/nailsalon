import { createService, listCategories, listServices } from "@/lib/catalog";
import { adminOnly, isResponse, json, readJson, route } from "@/lib/guard";
import { cleanName, cleanText, isRecord } from "@/lib/validate";

function cleanDuration(value: unknown): number | null {
  const number = typeof value === "number" ? value : Number(value);
  if (!Number.isInteger(number) || number < 0 || number > 480) return null;
  return number;
}

function cleanPrice(value: unknown, manual: boolean): number | null | undefined {
  if (manual) return null;
  const number = typeof value === "number" ? value : Number(value);
  if (!Number.isInteger(number) || number <= 0 || number > 999_900) return undefined;
  return number;
}

export const GET = route(async (request, viewer) => {
  const includeInactive = new URL(request.url).searchParams.get("all") === "1";
  if (includeInactive && adminOnly(viewer)) {
    return json({
      services: await listServices(viewer.stage, false),
      categories: await listCategories(viewer.stage),
    });
  }
  return json({
    services: await listServices(viewer.stage, includeInactive),
    categories: await listCategories(viewer.stage),
  });
});

export const POST = route(async (request, viewer) => {
  const denied = adminOnly(viewer);
  if (denied) return denied;
  const body = await readJson(request);
  if (isResponse(body)) return body;
  if (!isRecord(body)) return json({ error: "没看懂提交的内容" }, 400);
  const name = cleanName(body.name);
  const categoryName = cleanText(body.category, 40);
  const duration = cleanDuration(body.durationMinutes);
  const manual = Boolean(body.manualPrice);
  const price = cleanPrice(body.priceCents, manual);
  if (!name) return json({ error: "请填写项目名字" }, 400);
  if (!categoryName) return json({ error: "请填写分类" }, 400);
  if (duration == null) return json({ error: "请填写时长，单位是分钟" }, 400);
  if (price === undefined) return json({ error: "请填写价格" }, 400);
  const result = await createService(viewer.stage, viewer.sub, {
    name,
    categoryName,
    durationMinutes: duration,
    manualPrice: manual,
    priceCents: price,
  });
  if ("error" in result) return json({ error: result.error }, 400);
  return json(result, 201);
});
