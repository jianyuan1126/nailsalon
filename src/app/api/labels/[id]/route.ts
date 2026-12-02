import { adminOnly, json, routeWithId } from "@/lib/guard";
import { removeLabel } from "@/lib/shop-labels";

export const DELETE = routeWithId(async (_request, viewer, id) => {
  const denied = adminOnly(viewer);
  if (denied) return denied;
  const removed = await removeLabel(viewer.stage, id);
  if (!removed) return json({ error: "找不到这个标签" }, 404);
  return new Response(null, { status: 204, headers: { "cache-control": "private, no-store" } });
});
