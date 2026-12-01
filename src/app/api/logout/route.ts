import { connection } from "next/server";
import { json } from "@/lib/guard";
import { clearSessionCookie, requestIsHttps } from "@/lib/salon-access";

export async function POST(request: Request) {
  await connection();
  if (request.headers.get("x-nail-book") !== "1") {
    return json({ error: "请从甲记页面操作" }, 403);
  }
  return new Response(null, {
    status: 204,
    headers: {
      "cache-control": "private, no-store",
      "set-cookie": clearSessionCookie(requestIsHttps(request)),
    },
  });
}
