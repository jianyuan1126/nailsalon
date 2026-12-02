import { begin, json } from "@/lib/guard";
import { readPhoto, removePhoto } from "@/lib/photos";

type Context = { params: Promise<{ id: string; photoId: string }> };

export async function GET(request: Request, context: Context) {
  const viewer = await begin(request);
  if (viewer instanceof Response) return viewer;
  const { id, photoId } = await context.params;
  if (!/^[A-Za-z0-9_-]{1,80}$/.test(id) || !/^[A-Za-z0-9_-]{1,80}$/.test(photoId)) {
    return json({ error: "找不到这张照片" }, 404);
  }
  const photo = await readPhoto(viewer.stage, id, photoId);
  if (!photo) return json({ error: "找不到这张照片" }, 404);
  return new Response(Buffer.from(photo.bytes), {
    headers: { "content-type": photo.type, "cache-control": "private, max-age=3600" },
  });
}

export async function DELETE(request: Request, context: Context) {
  const viewer = await begin(request);
  if (viewer instanceof Response) return viewer;
  const { id, photoId } = await context.params;
  if (!/^[A-Za-z0-9_-]{1,80}$/.test(id) || !/^[A-Za-z0-9_-]{1,80}$/.test(photoId)) {
    return json({ error: "找不到这张照片" }, 404);
  }
  const removed = await removePhoto(viewer.stage, id, photoId);
  if (!removed) return json({ error: "找不到这张照片" }, 404);
  return new Response(null, { status: 204, headers: { "cache-control": "private, no-store" } });
}
