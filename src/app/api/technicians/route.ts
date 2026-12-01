import { insertTechnician, listTechnicians } from "@/lib/data";
import { isResponse, json, readJson, route } from "@/lib/guard";
import { cleanName, isRecord } from "@/lib/validate";

export const GET = route(async (_request, viewer) => {
  return json({ technicians: await listTechnicians(viewer.stage) });
});

export const POST = route(async (request, viewer) => {
  const body = await readJson(request);
  if (isResponse(body)) return body;
  if (!isRecord(body)) return json({ error: "没看懂提交的内容" }, 400);
  const name = cleanName(body.name);
  if (!name) return json({ error: "请填写美甲师的名字" }, 400);
  const technician = await insertTechnician(viewer.stage, name);
  return json({ technician }, 201);
});
