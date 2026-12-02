import { listAudit } from "@/lib/audit";
import { isAdmin } from "@/lib/access";
import { adminOnly, json, route } from "@/lib/guard";

export const GET = route(async (_request, viewer) => {
  const denied = adminOnly(viewer);
  if (denied) return denied;
  return json({ entries: await listAudit(viewer.stage), admin: isAdmin(viewer.role) });
});
