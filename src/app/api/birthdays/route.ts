import { json, route } from "@/lib/guard";
import { listBirthdayReminders } from "@/lib/reminders";

export const GET = route(async (_request, viewer) => {
  const birthdays = await listBirthdayReminders(viewer.stage);
  return json({
    count: birthdays.filter((notice) => !notice.contactedAt).length,
    birthdays,
  });
});
