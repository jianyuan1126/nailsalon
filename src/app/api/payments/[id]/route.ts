import { voidPayment } from "@/lib/data";
import { json, routeWithId } from "@/lib/guard";

export const DELETE = routeWithId(async (_request, viewer, id) => {
  const removed = await voidPayment(viewer.stage, viewer.sub, id);
  if (!removed) return json({ error: "找不到这笔收款" }, 404);
  return new Response(null, { status: 204, headers: { "cache-control": "private, no-store" } });
});
