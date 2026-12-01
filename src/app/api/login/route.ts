import { connection } from "next/server";
import { json } from "@/lib/guard";
import {
  passwordMatches,
  requestIsHttps,
  salonPassword,
  sessionCookie,
} from "@/lib/salon-access";

export async function POST(request: Request) {
  await connection();
  if (request.headers.get("x-nail-book") !== "1") {
    return json({ error: "请从甲记页面操作" }, 403);
  }
  const password = salonPassword();
  if (password === "") {
    return json({ error: "这台还没有设置店里的密码" }, 503);
  }
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return json({ error: "没看懂提交的内容" }, 400);
  }
  const given = body && typeof body === "object" && "password" in body ? String(body.password ?? "") : "";
  if (!passwordMatches(given, password)) {
    return json({ error: "密码不对" }, 401);
  }
  return Response.json(
    { ok: true },
    {
      headers: {
        "cache-control": "private, no-store",
        "set-cookie": sessionCookie(password, requestIsHttps(request)),
      },
    },
  );
}
