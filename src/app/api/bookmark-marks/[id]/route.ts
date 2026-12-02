import { removeMark } from "@/lib/bookmarks";
import { json, routeWithId } from "@/lib/guard";

export const DELETE = routeWithId(async (_request, viewer, id) => {
  const removed = await removeMark(viewer.stage, viewer.sub, id);
  if (!removed) return json({ error: "找不到这个书签" }, 404);
  return new Response(null, { status: 204, headers: { "cache-control": "private, no-store" } });
});