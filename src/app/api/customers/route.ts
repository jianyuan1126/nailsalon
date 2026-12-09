import { decodeCustomerCursor, insertCustomer, listCustomers } from "@/lib/data";
import { isResponse, json, readJson, route } from "@/lib/guard";
import { cleanBirthdayOptional, cleanName, cleanPhone, cleanText, isRecord } from "@/lib/validate";

export const GET = route(async (request, viewer) => {
  const params = new URL(request.url).searchParams;
  const query = params.get("q")?.trim() ?? "";
  if (query.length > 40) return json({ error: "搜索太长了" }, 400);
  const limitRaw = params.get("limit");
  const limit = limitRaw == null || limitRaw === "" ? 40 : Number(limitRaw);
  if (!Number.isInteger(limit) || limit < 1 || limit > 50) return json({ error: "一次不能看这么多" }, 400);
  const cursorRaw = params.get("cursor");
  const cursor = cursorRaw ? decodeCustomerCursor(cursorRaw) : null;
  if (cursorRaw && !cursor) return json({ error: "名册翻页失败，请再试一次" }, 400);
  return json(await listCustomers(viewer.stage, query, { cursor, limit }));
});

export const POST = route(async (request, viewer) => {
  const body = await readJson(request);
  if (isResponse(body)) return body;
  if (!isRecord(body)) return json({ error: "没看懂提交的内容" }, 400);
  const name = cleanName(body.name);
  const phone = cleanPhone(body.phone);
  const birthday = cleanBirthdayOptional(body.birthMonth, body.birthDay);
  const notes = cleanText(body.notes, 500);
  if (!name) return json({ error: "请填写顾客名字" }, 400);
  if (!phone) return json({ error: "请填写手机号" }, 400);
  if (!birthday) return json({ error: "生日可以不填；要填请把月和日都选上" }, 400);
  if (notes === null) return json({ error: "备注太长了" }, 400);
  const result = await insertCustomer(viewer.stage, {
    name,
    phone,
    birthMonth: birthday.month,
    birthDay: birthday.day,
    notes,
  });
  if ("error" in result) return json({ error: result.error }, 409);
  return json(result, 201);
});
