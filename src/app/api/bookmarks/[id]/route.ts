import { removeBookmark } from "@/lib/bookmarks";
import { json, routeWithId } from "@/lib/guard";

export const DELETE = routeWithId(async (_request, viewer, id) => {
  const removed = await removeBookmark(viewer.stage, id);
  if (!removed) return json({ error: "找不到这个书签" }, 404);
  return new Response(null, { status: 204, headers: { "cache-control": "private, no-store" } });
});
