import { connection } from "next/server";
import { requireIdentity } from "../../cursor/identity.js";
import { postgresUrl, sql } from "@/lib/db";
import { hasSalonSession, salonPassword } from "@/lib/salon-access";

export type Stage = "production" | "preview";

export type Viewer = {
  sub: string;
  stage: Stage;
  kind: string;
};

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

async function ensureSeed(stage: Stage): Promise<void> {
  const id = stage === "preview" ? "tech_yuki_preview" : "tech_yuki";
  await sql(
    `insert into technicians (id, stage, name)
     select $1, $2, 'Yuki'
     where not exists (select 1 from technicians where stage = $2)
     on conflict (id) do nothing`,
    [id, stage],
  );
}

function dataStage(): Stage {
  return process.env.VERCEL_ENV === "preview" ? "preview" : "production";
}

async function viewer(request: Request): Promise<Viewer | Response> {
  if (process.env.CURSOR_APP_ID) {
    const identity = await requireIdentity(request);
    if (identity instanceof Response || !identity.verified) {
      return json({ error: "请先登录后再看这本账" }, 401);
    }
    const stage: Stage = identity.stage === "preview" ? "preview" : "production";
    return { sub: String(identity.sub), stage, kind: String(identity.kind) };
  }
  const password = salonPassword();
  if (password !== "") {
    if (!hasSalonSession(request, password)) {
      return json({ error: "请先输入店里的密码", code: "login" }, 401);
    }
    return { sub: "salon", stage: dataStage(), kind: "person" };
  }
  if (process.env.VERCEL) {
    return json({ error: "还没有设置店里的密码。在 Vercel 里加上 SALON_PASSWORD。" }, 503);
  }
  const identity = await requireIdentity(request);
  if (identity instanceof Response || !identity.verified) {
    return json({ error: "请先登录后再看这本账" }, 401);
  }
  return { sub: String(identity.sub), stage: "production", kind: String(identity.kind) };
}

export async function begin(request: Request): Promise<Viewer | Response> {
  await connection();
  if (request.method !== "GET" && request.method !== "HEAD") {
    if (request.headers.get("x-nail-book") !== "1") {
      return json({ error: "请从甲记页面操作" }, 403);
    }
  }
  const who = await viewer(request);
  if (who instanceof Response) return who;
  if (process.env.VERCEL && postgresUrl() === "") {
    return json({ error: "数据库还没接上。在 Vercel 里加上 DATABASE_URL。" }, 503);
  }
  await ensureSeed(who.stage);
  return who;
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
