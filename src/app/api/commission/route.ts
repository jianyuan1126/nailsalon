import { saveCommissionTiers, listCommissionTiers } from "@/lib/commission-store";
import { adminOnly, isResponse, json, readJson, route } from "@/lib/guard";
import { isRecord } from "@/lib/validate";

export const GET = route(async (_request, viewer) => {
  return json({ tiers: await listCommissionTiers(viewer.stage) });
});

export const PUT = route(async (request, viewer) => {
  const denied = adminOnly(viewer);
  if (denied) return denied;
  const body = await readJson(request);
  if (isResponse(body)) return body;
  if (!isRecord(body) || !Array.isArray(body.tiers)) return json({ error: "没看懂提交的内容" }, 400);
  const rows = [];
  for (const item of body.tiers) {
    if (!isRecord(item)) return json({ error: "没看懂提交的内容" }, 400);
    const maxCents = item.maxCents;
    const rateBps = item.rateBps;
    if (typeof maxCents !== "number" || typeof rateBps !== "number") return json({ error: "金额或提成不对" }, 400);
    rows.push({ maxCents, rateBps });
  }
  const result = await saveCommissionTiers(viewer.stage, viewer.sub, rows);
  if ("error" in result) return json({ error: result.error }, 400);
  return json(result);
});
