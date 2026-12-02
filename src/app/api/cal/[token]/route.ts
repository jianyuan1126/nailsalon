import { connection } from "next/server";
import { feedByToken, renderFeed } from "@/lib/calendar-feed";

export async function GET(_request: Request, context: { params: Promise<{ token: string }> }) {
  await connection();
  const { token } = await context.params;
  if (!/^[A-Za-z0-9_-]{20,80}$/.test(token)) return new Response("找不到日历", { status: 404 });
  try {
    const feed = await feedByToken(token);
    if (!feed) return new Response("找不到日历", { status: 404 });
    const body = await renderFeed(feed);
    return new Response(body, {
      headers: {
        "content-type": "text/calendar; charset=utf-8",
        "content-disposition": "inline; filename=\"kitro.ics\"",
        "cache-control": "private, max-age=300",
      },
    });
  } catch (error) {
    console.error(error instanceof Error ? error.message : "calendar failed");
    return new Response("日历暂时读不到", { status: 500 });
  }
}
