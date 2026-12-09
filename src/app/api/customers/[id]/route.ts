import { isAdmin } from "@/lib/access";
import { listAppointments } from "@/lib/bookings";
import { deleteCustomer, getCustomer, listCustomerPayments, updateCustomer } from "@/lib/data";
import { isResponse, json, readJson, routeWithId } from "@/lib/guard";
import { listPhotos } from "@/lib/photos";
import { cleanBirthdayOptional, cleanName, cleanPhone, cleanText, isRecord } from "@/lib/validate";

export const GET = routeWithId(async (_request, viewer, id) => {
  const customer = await getCustomer(viewer.stage, id);
  if (!customer) return json({ error: "找不到这位顾客" }, 404);
  const [payments, appointments, photos] = await Promise.all([
    listCustomerPayments(viewer.stage, id, isAdmin(viewer.role) ? null : viewer.technicianId ?? ""),
    listAppointments(viewer.stage, { start: null, end: null, customerId: id }),
    listPhotos(viewer.stage, id),
  ]);
  const spentCents = payments.filter((payment) => payment.status === "paid").reduce((sum, payment) => sum + payment.totalCents, 0);
  return json({ customer, payments, appointments, photos, spentCents });
});

export const PATCH = routeWithId(async (request, viewer, id) => {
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
  const result = await updateCustomer(viewer.stage, id, {
    name,
    phone,
    birthMonth: birthday.month,
    birthDay: birthday.day,
    notes,
  });
  if (result === null) return json({ error: "找不到这位顾客" }, 404);
  if ("error" in result) return json({ error: result.error }, 409);
  return json(result);
});

export const DELETE = routeWithId(async (_request, viewer, id) => {
  const result = await deleteCustomer(viewer.stage, id);
  if (result === "missing") return json({ error: "找不到这位顾客" }, 404);
  if (result === "used") return json({ error: "这位顾客已有预约或收款，先留着" }, 409);
  return new Response(null, { status: 204, headers: { "cache-control": "private, no-store" } });
});
