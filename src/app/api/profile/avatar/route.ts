import { readAvatar } from "@/lib/avatar";
import { json, route } from "@/lib/guard";

export const GET = route(async (_request, viewer) => {
  const avatar = await readAvatar(viewer.sub);
  if (!avatar) return json({ error: "还没有头像" }, 404);
  return new Response(Buffer.from(avatar.bytes), {
    headers: {
      "content-type": avatar.type,
      "cache-control": "private, max-age=86400",
    },
  });
});
