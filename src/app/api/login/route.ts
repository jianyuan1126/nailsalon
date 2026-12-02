import { connection } from "next/server";
import { findUser, openSession } from "@/lib/accounts";
import { dataStage, databaseMissing, ensureSeed, json } from "@/lib/guard";
import { cleanUsername, requestIsHttps, sessionCookie, verifyPassword } from "@/lib/salon-access";

export async function POST(request: Request) {
  await connection();
  if (request.headers.get("x-nail-book") !== "1") {
    return json({ error: "请从 Kitro 页面操作" }, 403);
  }
  const missing = databaseMissing();
  if (missing) return missing;
  const stage = dataStage();
  await ensureSeed(stage);
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return json({ error: "没看懂提交的内容" }, 400);
  }
  const record = body && typeof body === "object" ? body : {};
  const username = "username" in record ? cleanUsername(String(record.username ?? "")) : null;
  const password = "password" in record ? String(record.password ?? "") : "";
  const user = username ? await findUser(stage, username) : null;
  if (!user || !verifyPassword(password, user.passwordHash)) {
    return json({ error: "账号或密码不对" }, 401);
  }
  const sessionId = await openSession(user.id, stage);
  return Response.json(
    { ok: true, displayName: user.displayName },
    {
      headers: {
        "cache-control": "private, no-store",
        "set-cookie": sessionCookie(sessionId, requestIsHttps(request)),
      },
    },
  );
}
