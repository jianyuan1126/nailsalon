import { listCommissionTiers } from "@/lib/commission-store";
import { isAdmin } from "@/lib/access";
import { addDays, salonToday } from "@/lib/format";
import { json, route } from "@/lib/guard";
import { buildReport, reportCsv } from "@/lib/reports";
import { cleanId } from "@/lib/validate";

export const GET = route(async (request, viewer) => {
  const params = new URL(request.url).searchParams;
  const today = salonToday();
  const from = params.get("from") ?? today;
  const to = params.get("to") ?? addDays(today, 1);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(from) || !/^\d{4}-\d{2}-\d{2}$/.test(to) || to <= from) {
    return json({ error: "日期不对" }, 400);
  }
  const requested = params.get("technician");
  const technician = requested ? cleanId(requested) : null;
  if (requested && !technician) return json({ error: "找不到这位美甲师" }, 400);
  if (!isAdmin(viewer.role) && !viewer.technicianId) return json({ error: "这个账号没有对应的美甲师" }, 403);
  const scoped = isAdmin(viewer.role) ? technician : viewer.technicianId;
  const report = await buildReport(viewer.stage, from, to, scoped, await listCommissionTiers(viewer.stage));
  if (params.get("format") === "csv") {
    return new Response(reportCsv(report), {
      headers: {
        "content-type": "text/csv; charset=utf-8",
        "content-disposition": `attachment; filename="report-${from}.csv"`,
        "cache-control": "private, no-store",
      },
    });
  }
  return json(report);
});
