import { connection } from "next/server";
import { dataStage, ensureSeed, json } from "@/lib/guard";
import { syncBirthdayReminders } from "@/lib/reminders";

export async function GET(request: Request) {
  await connection();
  const secret = process.env.CRON_SECRET?.trim() ?? "";
  const header = request.headers.get("authorization") ?? "";
  if (!secret || header !== `Bearer ${secret}`) return json({ error: "没有权限" }, 401);
  const stage = dataStage();
  await ensureSeed(stage);
  const created = await syncBirthdayReminders(stage);
  return json({ ok: true, created });
}
