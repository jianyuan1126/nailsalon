import { cleanRemindMinutes, ensureFeed } from "@/lib/calendar-feed";
import { isResponse, json, readJson, route } from "@/lib/guard";
import { isRecord } from "@/lib/validate";

function feedUrl(request: Request, token: string): string {
  const url = new URL(request.url);
  const forwardedHost = request.headers.get("x-forwarded-host")?.split(",")[0]?.trim();
  const forwardedProto = request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim();
  const origin = `${forwardedProto || url.protocol.replace(":", "")}://${forwardedHost || url.host}`;
  return `${origin}/api/cal/${token}`;
}

export const GET = route(async (request, viewer) => {
  const feed = await ensureFeed(viewer.sub, viewer.stage);
  if (!feed) return json({ error: "这个账号不能订阅日历" }, 400);
  return json({ url: feedUrl(request, feed.token), remindMinutes: feed.remindMinutes });
});

export const POST = route(async (request, viewer) => {
  const body = await readJson(request);
  if (isResponse(body)) return body;
  if (!isRecord(body)) return json({ error: "没看懂提交的内容" }, 400);
  const remindMinutes = cleanRemindMinutes(body.remindMinutes);
  if (remindMinutes == null) return json({ error: "请选择提前提醒的时间" }, 400);
  const feed = await ensureFeed(viewer.sub, viewer.stage, remindMinutes);
  if (!feed) return json({ error: "这个账号不能订阅日历" }, 400);
  return json({ url: feedUrl(request, feed.token), remindMinutes: feed.remindMinutes });
});
