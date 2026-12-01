import {
  deleteCustomer,
  getCustomer,
  listCustomerAppointments,
  listCustomerPayments,
  updateCustomer,
} from "@/lib/data";
import { isResponse, json, readJson, routeWithId } from "@/lib/guard";
import { cleanBirthday, cleanName, cleanPhone, isRecord } from "@/lib/validate";

export const GET = routeWithId(async (_request, viewer, id) => {
  const customer = await getCustomer(viewer.stage, id);
  if (!customer) return json({ error: "找不到这位顾客" }, 404);
  const [payments, appointments] = await Promise.all([
    listCustomerPayments(viewer.stage, id),
    listCustomerAppointments(viewer.stage, id),
  ]);
  return json({ customer, payments, appointments });
});

export const PATCH = routeWithId(async (request, viewer, id) => {
  const body = await readJson(request);
  if (isResponse(body)) return body;
  if (!isRecord(body)) return json({ error: "没看懂提交的内容" }, 400);
  const name = cleanName(body.name);
  const phone = cleanPhone(body.phone);
  const birthday = cleanBirthday(body.birthMonth, body.birthDay);
  if (!name) return json({ error: "请填写顾客名字" }, 400);
  if (!phone) return json({ error: "请填写手机号" }, 400);
  if (!birthday) return json({ error: "请选择生日的月和日" }, 400);
  const result = await updateCustomer(viewer.stage, id, {
    name,
    phone,
    birthMonth: birthday.month,
    birthDay: birthday.day,
  });
  if (!result) return json({ error: "找不到这位顾客" }, 404);
  return json(result);
});

export const DELETE = routeWithId(async (_request, viewer, id) => {
  const result = await deleteCustomer(viewer.stage, id);
  if (result === "missing") return json({ error: "找不到这位顾客" }, 404);
  if (result === "used") return json({ error: "这位顾客已有预约或收款，先留着" }, 409);
  return new Response(null, { status: 204, headers: { "cache-control": "private, no-store" } });
});
