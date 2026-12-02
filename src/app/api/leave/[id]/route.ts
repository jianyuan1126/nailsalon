import { adminOnly, json, routeWithId } from "@/lib/guard";
import { removeLeave } from "@/lib/staff";

export const DELETE = routeWithId(async (_request, viewer, id) => {
  const denied = adminOnly(viewer);
  if (denied) return denied;
  const removed = await removeLeave(viewer.stage, viewer.sub, id);
  if (!removed) return json({ error: "找不到这条请假" }, 404);
  return new Response(null, { status: 204, headers: { "cache-control": "private, no-store" } });
});
