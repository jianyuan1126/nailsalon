import { avatarStamp } from "@/lib/avatar";
import { json, route } from "@/lib/guard";

export const GET = route(async (_request, viewer) => {
  const avatarAt = await avatarStamp(viewer.sub);
  return json({
    username: viewer.username,
    displayName: viewer.displayName,
    role: viewer.role,
    technicianId: viewer.technicianId,
    hasAvatar: avatarAt != null,
    avatarAt,
  });
});
