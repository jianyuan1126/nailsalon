import { isAdmin } from "@/lib/access";
import { listHours, listLeave, listTechnicians, createStaff } from "@/lib/staff";
import { addDays, salonToday } from "@/lib/format";
import { adminOnly, isResponse, json, readJson, route } from "@/lib/guard";
import { cleanUsername } from "@/lib/salon-access";
import { cleanDate, cleanEmail, cleanName, cleanPhoneOptional, cleanText, isRecord } from "@/lib/validate";

export const GET = route(async (_request, viewer) => {
  const today = salonToday();
  const [technicians, hours, leave] = await Promise.all([
    listTechnicians(viewer.stage),
    listHours(viewer.stage),
    listLeave(viewer.stage, addDays(today, -40), addDays(today, 70)),
  ]);
  return json({ technicians, hours, leave, viewerTechnicianId: viewer.technicianId, role: isAdmin(viewer.role) ? "admin" : viewer.role });
});

export const POST = route(async (request, viewer) => {
  const denied = adminOnly(viewer);
  if (denied) return denied;
  const body = await readJson(request);
  if (isResponse(body)) return body;
  if (!isRecord(body)) return json({ error: "没看懂提交的内容" }, 400);
  const name = cleanName(body.name);
  const phone = cleanPhoneOptional(body.phone);
  const email = cleanEmail(body.email);
  const position = cleanText(body.position, 40);
  const joinedOn = cleanDate(body.joinedOn);
  const username = cleanUsername(typeof body.username === "string" ? body.username : "");
  const password = typeof body.password === "string" ? body.password : "";
  const role = body.role === "admin" ? "admin" : "staff";
  if (!name) return json({ error: "请填写美甲师的名字" }, 400);
  if (phone === null) return json({ error: "手机号不对" }, 400);
  if (email === null) return json({ error: "邮箱不对" }, 400);
  if (position === null) return json({ error: "职位太长了" }, 400);
  if (joinedOn === null) return json({ error: "入职日期不对" }, 400);
  if (!username) return json({ error: "登录名用小写英文或数字" }, 400);
  if (password.length < 6 || password.length > 80) return json({ error: "密码至少 6 个字" }, 400);
  const result = await createStaff(viewer.stage, viewer.sub, {
    name,
    phone,
    email,
    position,
    joinedOn,
    username,
    password,
    role,
  });
  if ("error" in result) return json({ error: result.error }, 400);
  return json(result, 201);
});
