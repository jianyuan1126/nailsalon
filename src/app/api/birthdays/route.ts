import { json, route } from "@/lib/guard";
import { birthdayNotices } from "@/lib/data";

export const GET = route(async (_request, viewer) => {
  const birthdays = await birthdayNotices(viewer.stage);
  return json({ count: birthdays.length, birthdays });
});
