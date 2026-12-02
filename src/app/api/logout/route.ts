import { connection } from "next/server";
import { closeSession } from "@/lib/accounts";
import { json } from "@/lib/guard";
import { clearSessionCookie, readCookie, requestIsHttps } from "@/lib/salon-access";

export async function POST(request: Request) {
  await connection();
  if (request.headers.get("x-nail-book") !== "1") {
    return json({ error: "请从 Kitro 页面操作" }, 403);
  }
  const sessionId = readCookie(request);
  if (sessionId) await closeSession(sessionId);
  return new Response(null, {
    status: 204,
    headers: {
      "cache-control": "private, no-store",
      "set-cookie": clearSessionCookie(requestIsHttps(request)),
    },
  });
}
