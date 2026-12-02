import { json, routeWithId } from "@/lib/guard";
import { markBirthdayContacted } from "@/lib/reminders";

export const POST = routeWithId(async (_request, viewer, id) => {
  const notice = await markBirthdayContacted(viewer.stage, viewer.sub, id);
  if (!notice) return json({ error: "找不到这条提醒" }, 404);
  return json({ birthday: notice });
});
