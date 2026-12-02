import { json, routeWithId } from "@/lib/guard";
import { addPhoto, listPhotos } from "@/lib/photos";
import { cleanText } from "@/lib/validate";

export const GET = routeWithId(async (_request, viewer, id) => {
  return json({ photos: await listPhotos(viewer.stage, id) });
});

export const POST = routeWithId(async (request, viewer, id) => {
  const form = await request.formData().catch(() => null);
  if (!form) return json({ error: "没有收到图片" }, 400);
  const file = form.get("file");
  if (!(file instanceof File)) return json({ error: "请选择一张图片" }, 400);
  const caption = cleanText(form.get("caption"), 80);
  if (caption === null) return json({ error: "说明太长了" }, 400);
  const bytes = new Uint8Array(await file.arrayBuffer());
  const result = await addPhoto(viewer.stage, id, { type: file.type, bytes, caption });
  if ("error" in result) return json({ error: result.error }, 400);
  return json(result, 201);
});
