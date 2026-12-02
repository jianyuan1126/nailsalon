import { changeOwnPassword, replaceSession } from "@/lib/accounts";
import { writeAudit } from "@/lib/audit";
import { sql } from "@/lib/db";
import { json, readJson, route } from "@/lib/guard";
import { passwordChangeError, requestIsHttps, sessionCookie } from "@/lib/salon-access";

export const POST = route(async (request, viewer) => {
  if (!viewer.username) return json({ error: "这个登录不能改密码" }, 400);
  const body = await readJson(request);
  if (body instanceof Response) return body;
  const record = body && typeof body === "object" ? body : {};
  const current = "currentPassword" in record ? String(record.currentPassword ?? "") : "";
  const next = "newPassword" in record ? String(record.newPassword ?? "") : "";
  const confirm = "confirmPassword" in record ? String(record.confirmPassword ?? "") : "";
  const problem = passwordChangeError(current, next, confirm);
  if (problem) return json({ error: problem }, 400);
  const changed = await changeOwnPassword(viewer.sub, current, next);
  if (!changed) return json({ error: "现用密码不对" }, 400);
  await writeAudit(sql, {
    stage: viewer.stage,
    actorId: viewer.sub,
    action: "password.change",
    entity: "user",
    entityId: viewer.sub,
    detail: viewer.username,
  });
  const sessionId = await replaceSession(viewer.sub, viewer.stage);
  return Response.json(
    { ok: true },
    {
      headers: {
        "cache-control": "private, no-store",
        "set-cookie": sessionCookie(sessionId, requestIsHttps(request)),
      },
    },
  );
});
