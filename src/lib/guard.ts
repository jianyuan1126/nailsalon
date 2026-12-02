import { connection } from "next/server";
import { requireIdentity } from "../../cursor/identity.js";
import { isAdmin } from "@/lib/access";
import { userFromSession } from "@/lib/accounts";
import { postgresUrl } from "@/lib/db";
import { readCookie } from "@/lib/salon-access";
import { seedSalon } from "@/lib/seed";

export type Stage = "production" | "preview";

export type Viewer = {
  sub: string;
  stage: Stage;
  kind: string;
  username: string;
  displayName: string;
  role: "admin" | "staff" | "";
  technicianId: string | null;
};

export function adminOnly(viewer: Viewer): Response | null {
  if (isAdmin(viewer.role)) return null;
  return json({ error: "只有管理员可以改这里" }, 403);
}

export function json(data: unknown, status = 200): Response {
  return Response.json(data, {
    status,
    headers: { "cache-control": "private, no-store" },
  });
}

export async function readJson(request: Request): Promise<unknown | Response> {
  let text = "";
  try {
    text = await request.text();
  } catch {
    return json({ error: "没看懂提交的内容" }, 400);
  }
  if (text.length > 100_000) return json({ error: "内容太大" }, 413);
  if (!text) return json({ error: "没看懂提交的内容" }, 400);
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return json({ error: "没看懂提交的内容" }, 400);
  }
}

export function isResponse(value: unknown): value is Response {
  return value instanceof Response;
}

export async function ensureSeed(stage: Stage): Promise<void> {
  await seedSalon(stage);
}

export function dataStage(): Stage {
  return process.env.VERCEL_ENV === "preview" ? "preview" : "production";
}

export function databaseMissing(): Response | null {
  if (process.env.VERCEL && postgresUrl() === "") {
    return json({ error: "数据库还没接上。在 Vercel 里加上 DATABASE_URL。" }, 503);
  }
  return null;
}

async function viewer(request: Request): Promise<Viewer | Response> {
  if (process.env.CURSOR_APP_ID) {
    const identity = await requireIdentity(request);
    if (identity instanceof Response || !identity.verified) {
      return json({ error: "请先登录后再看这本账" }, 401);
    }
    const stage: Stage = identity.stage === "preview" ? "preview" : "production";
    await ensureSeed(stage);
    return {
      sub: String(identity.sub),
      stage,
      kind: String(identity.kind),
      username: "",
      displayName: "",
      role: "",
      technicianId: null,
    };
  }
  const stage = dataStage();
  await ensureSeed(stage);
  const sessionId = readCookie(request);
  const user = sessionId ? await userFromSession(sessionId, stage) : null;
  if (!user) return json({ error: "请先输入账号和密码", code: "login" }, 401);
  return {
    sub: user.id,
    stage: user.stage,
    kind: "person",
    username: user.username,
    displayName: user.displayName,
    role: user.role,
    technicianId: user.technicianId,
  };
}

export async function begin(request: Request): Promise<Viewer | Response> {
  await connection();
  if (request.method !== "GET" && request.method !== "HEAD") {
    if (request.headers.get("x-nail-book") !== "1") {
      return json({ error: "请从 Kitro 页面操作" }, 403);
    }
  }
  const missing = databaseMissing();
  if (missing) return missing;
  return viewer(request);
}

export function route(
  handler: (request: Request, viewer: Viewer) => Promise<Response>,
): (request: Request) => Promise<Response> {
  return async (request: Request) => {
    const viewer = await begin(request);
    if (viewer instanceof Response) return viewer;
    try {
      return await handler(request, viewer);
    } catch (error) {
      console.error(error instanceof Error ? error.message : "request failed");
      return json({ error: "记下的时候出了问题，请再试一次" }, 500);
    }
  };
}

export function routeWithId(
  handler: (request: Request, viewer: Viewer, id: string) => Promise<Response>,
): (request: Request, context: { params: Promise<{ id: string }> }) => Promise<Response> {
  return async (request, context) => {
    const viewer = await begin(request);
    if (viewer instanceof Response) return viewer;
    const { id } = await context.params;
    if (!/^[A-Za-z0-9_-]{1,80}$/.test(id)) return json({ error: "找不到这笔记录" }, 404);
    try {
      return await handler(request, viewer, id);
    } catch (error) {
      console.error(error instanceof Error ? error.message : "request failed");
      return json({ error: "记下的时候出了问题，请再试一次" }, 500);
    }
  };
}
