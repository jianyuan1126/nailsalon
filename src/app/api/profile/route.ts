import { clearAvatar, saveAvatar } from "@/lib/avatar";
import { json, route } from "@/lib/guard";

export const POST = route(async (request, viewer) => {
  const form = await request.formData().catch(() => null);
  if (!form) return json({ error: "没有收到图片" }, 400);
  const file = form.get("file");
  if (!(file instanceof File)) return json({ error: "请选择一张图片" }, 400);
  const result = await saveAvatar(viewer.sub, { type: file.type, bytes: new Uint8Array(await file.arrayBuffer()) });
  if ("error" in result) return json({ error: result.error }, 400);
  return json(result);
});

export const DELETE = route(async (_request, viewer) => {
  const cleared = await clearAvatar(viewer.sub);
  if (!cleared) return json({ error: "这个登录不能改头像" }, 400);
  return json({ avatarAt: null });
});
