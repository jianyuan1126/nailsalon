import { addBookmark, listBookmarks } from "@/lib/bookmarks";
import { isBookmarkColor } from "@/lib/label-colors";
import { isResponse, json, readJson, route } from "@/lib/guard";
import { cleanName, isRecord } from "@/lib/validate";

export const GET = route(async (_request, viewer) => {
  return json({ bookmarks: await listBookmarks(viewer.stage) });
});

export const POST = route(async (request, viewer) => {
  const body = await readJson(request);
  if (isResponse(body)) return body;
  if (!isRecord(body)) return json({ error: "没看懂提交的内容" }, 400);
  const name = cleanName(body.name);
  const color = typeof body.color === "string" && isBookmarkColor(body.color) ? body.color : null;
  if (!name || name.length > 24) return json({ error: "书签请写 1 到 24 个字" }, 400);
  if (!color) return json({ error: "请选一个颜色" }, 400);
  const result = await addBookmark(viewer.stage, name, color);
  if ("error" in result) return json({ error: result.error }, 400);
  return json({ bookmark: result }, 201);
});
