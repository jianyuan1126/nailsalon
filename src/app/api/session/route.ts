import { route } from "@/lib/guard";

export const GET = route(async (_request, viewer) => {
  return Response.json(
    {
      username: viewer.username,
      displayName: viewer.displayName,
      role: viewer.role,
      technicianId: viewer.technicianId,
    },
    { headers: { "cache-control": "private, no-store" } },
  );
});
