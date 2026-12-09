import { writeAudit } from "@/lib/audit";
import { clipPayment } from "@/lib/payment-share";
import { serviceById } from "@/lib/catalog";
import { sql, withTransaction, type Query } from "@/lib/db";
import { resolveCharge } from "@/lib/pricing";
import type { Customer, Payment, PaymentItem, PayMethod, PaymentStatus, Stage } from "@/lib/types";
import { digitsOf, hasDuplicatePhone, type ItemInput } from "@/lib/validate";

function iso(value: unknown): string {
  if (value instanceof Date) return value.toISOString();
  return String(value);
}

function asInt(value: unknown): number {
  const number = typeof value === "number" ? value : typeof value === "string" ? Number(value) : NaN;
  return Number.isFinite(number) ? Math.trunc(number) : 0;
}

function asIntOrNull(value: unknown): number | null {
  if (value == null || value === "") return null;
  return asInt(value);
}

function mapCustomer(row: Record<string, unknown>): Customer {
  return {
    id: String(row.id),
    name: String(row.name),
    phone: String(row.phone ?? ""),
    birthMonth: asIntOrNull(row.birth_month),
    birthDay: asIntOrNull(row.birth_day),
    notes: String(row.notes ?? ""),
    createdAt: iso(row.created_at),
  };
}

const customerColumns = `id, name, phone, birth_month, birth_day, notes, created_at`;

export type CustomerCursor = { name: string; id: string };

export function decodeCustomerCursor(value: string): CustomerCursor | null {
  try {
    const parsed = JSON.parse(Buffer.from(value, "base64url").toString("utf8")) as { n?: unknown; id?: unknown };
    if (typeof parsed.n !== "string" || typeof parsed.id !== "string") return null;
    if (parsed.n.length < 1 || parsed.n.length > 80 || parsed.id.length < 1 || parsed.id.length > 80) return null;
    return { name: parsed.n, id: parsed.id };
  } catch {
    return null;
  }
}

function encodeCustomerCursor(customer: Customer): string {
  return Buffer.from(JSON.stringify({ n: customer.name.toLowerCase(), id: customer.id }), "utf8").toString("base64url");
}

export async function listCustomers(
  stage: Stage,
  query: string,
  options: { cursor: CustomerCursor | null; limit: number },
): Promise<{ customers: Customer[]; nextCursor: string | null }> {
  const params: unknown[] = [stage];
  const where = ["stage = $1"];
  if (query !== "") {
    params.push(`%${query.replace(/[\\%_]/g, "\\$&")}%`);
    where.push(`(name ilike $${params.length} escape '\\' or phone ilike $${params.length} escape '\\')`);
  }
  if (options.cursor) {
    params.push(options.cursor.name, options.cursor.id);
    const idParam = params.length;
    const nameParam = idParam - 1;
    where.push(`(lower(name) > $${nameParam} or (lower(name) = $${nameParam} and id > $${idParam}))`);
  }
  params.push(options.limit + 1);
  const rows = await sql(
    `select ${customerColumns} from customers
     where ${where.join(" and ")}
     order by lower(name) asc, id asc
     limit $${params.length}`,
    params,
  );
  const hasMore = rows.length > options.limit;
  const customers = (hasMore ? rows.slice(0, options.limit) : rows).map(mapCustomer);
  const last = customers[customers.length - 1];
  return { customers, nextCursor: hasMore && last ? encodeCustomerCursor(last) : null };
}

export async function findDuplicatePhone(stage: Stage, phone: string, exceptId?: string): Promise<boolean> {
  const digits = digitsOf(phone);
  if (!digits) return false;
  const rows = await sql<{ id: string; phone_digits: string }>(
    `select id, phone_digits from customers where stage = $1 and phone_digits = $2`,
    [stage, digits],
  );
  return hasDuplicatePhone(
    rows.map((row) => ({ id: String(row.id), digits: String(row.phone_digits) })),
    digits,
    exceptId,
  );
}

export async function insertCustomer(
  stage: Stage,
  input: { name: string; phone: string; birthMonth: number | null; birthDay: number | null; notes: string },
): Promise<{ customer: Customer } | { error: string }> {
  if (await findDuplicatePhone(stage, input.phone)) return { error: "这个手机号已经登记过" };
  const rows = await sql(
    `insert into customers (id, stage, name, phone, phone_digits, birth_month, birth_day, notes)
     values ($1, $2, $3, $4, $5, $6, $7, $8)
     returning ${customerColumns}`,
    [crypto.randomUUID(), stage, input.name, input.phone, digitsOf(input.phone), input.birthMonth, input.birthDay, input.notes],
  );
  return { customer: mapCustomer(rows[0]) };
}

export async function getCustomer(stage: Stage, id: string): Promise<Customer | null> {
  const rows = await sql(`select ${customerColumns} from customers where id = $1 and stage = $2`, [id, stage]);
  return rows[0] ? mapCustomer(rows[0]) : null;
}

export async function updateCustomer(
  stage: Stage,
  id: string,
  input: { name: string; phone: string; birthMonth: number | null; birthDay: number | null; notes: string },
): Promise<{ customer: Customer } | { error: string } | null> {
  if (await findDuplicatePhone(stage, input.phone, id)) return { error: "这个手机号已经登记过" };
  const rows = await sql(
    `update customers
     set name = $3, phone = $4, phone_digits = $5, birth_month = $6, birth_day = $7, notes = $8
     where id = $1 and stage = $2
     returning ${customerColumns}`,
    [id, stage, input.name, input.phone, digitsOf(input.phone), input.birthMonth, input.birthDay, input.notes],
  );
  if (!rows[0]) return null;
  return { customer: mapCustomer(rows[0]) };
}

export async function deleteCustomer(stage: Stage, id: string): Promise<"ok" | "missing" | "used"> {
  const existing = await sql(`select id from customers where id = $1 and stage = $2`, [id, stage]);
  if (existing.length === 0) return "missing";
  const used = await sql<{ count: number }>(
    `select (
       (select count(*) from payments where stage = $1 and customer_id = $2) +
       (select count(*) from appointments where stage = $1 and customer_id = $2)
     )::int as count`,
    [stage, id],
  );
  if (asInt(used[0]?.count) > 0) return "used";
  await sql(`delete from customers where id = $1 and stage = $2`, [id, stage]);
  return "ok";
}

export async function customerCount(stage: Stage): Promise<number> {
  const rows = await sql<{ count: number }>(`select count(*)::int as count from customers where stage = $1`, [stage]);
  return asInt(rows[0]?.count);
}

function groupPayments(rows: Record<string, unknown>[]): Payment[] {
  const payments: Payment[] = [];
  const index = new Map<string, Payment>();
  for (const row of rows) {
    const id = String(row.id);
    let payment = index.get(id);
    if (!payment) {
      payment = {
        id,
        customerId: String(row.customer_id),
        customerName: String(row.customer_name),
        technicianId: String(row.technician_id),
        technicianName: String(row.technician_name),
        appointmentId: row.appointment_id ? String(row.appointment_id) : null,
        method: String(row.method) as PayMethod,
        status: (String(row.status ?? "paid") === "void" ? "void" : "paid") as PaymentStatus,
        subtotalCents: asInt(row.subtotal_cents),
        chargesCents: asInt(row.charges_cents),
        totalCents: asInt(row.total_cents),
        paidAt: iso(row.paid_at),
        items: [],
      };
      index.set(id, payment);
      payments.push(payment);
    }
    if (row.item_id) {
      const item: PaymentItem = {
        key: String(row.service_key),
        label: String(row.label),
        amountCents: asInt(row.amount_cents),
        kind: String(row.kind ?? "service"),
        technicianId: row.item_technician_id == null ? null : String(row.item_technician_id),
        technicianName: String(row.item_technician_name ?? ""),
      };
      payment.items.push(item);
    }
  }
  for (const payment of payments) {
    const names = [...new Set(payment.items.map((item) => item.technicianName).filter(Boolean))];
    if (names.length > 0) payment.technicianName = names.join("、");
  }
  return payments;
}

const paymentSelect = `
  select p.id, p.customer_id, p.technician_id, p.appointment_id, p.method, p.status,
         p.subtotal_cents, p.charges_cents, p.total_cents, p.paid_at,
         c.name as customer_name, t.name as technician_name,
         i.id as item_id, i.service_key, i.label, i.amount_cents, i.kind, i.position,
         i.technician_id as item_technician_id, it.name as item_technician_name
  from payments p
  join customers c on c.id = p.customer_id and c.stage = p.stage
  join technicians t on t.id = p.technician_id and t.stage = p.stage
  left join payment_items i on i.payment_id = p.id
  left join technicians it on it.id = i.technician_id
`;

export async function listPayments(
  stage: Stage,
  range: { start: string | null; end: string | null; technicianId: string | null; limit?: number },
): Promise<Payment[]> {
  const limit = range.limit ?? 200;
  const rows = await sql(
    `${paymentSelect}
     where p.id in (
       select id from payments
       where stage = $1
         and ($2::timestamptz is null or paid_at >= $2)
         and ($3::timestamptz is null or paid_at < $3)
         and (
           $4::text is null
           or technician_id = $4
           or exists (
             select 1 from payment_items item
             where item.payment_id = payments.id and item.technician_id = $4
           )
         )
       order by paid_at desc
       limit $5
     )
     order by p.paid_at desc, i.position asc`,
    [stage, range.start, range.end, range.technicianId, limit],
  );
  return groupPayments(rows).flatMap((payment) => {
    const share = clipPayment(payment, range.technicianId);
    return share ? [share] : [];
  });
}

export async function listCustomerPayments(
  stage: Stage,
  customerId: string,
  technicianId: string | null,
): Promise<Payment[]> {
  const rows = await sql(
    `${paymentSelect}
     where p.stage = $1 and p.customer_id = $2
     order by p.paid_at desc, i.position asc
     limit 80`,
    [stage, customerId],
  );
  return groupPayments(rows).flatMap((payment) => {
    const share = clipPayment(payment, technicianId);
    return share ? [share] : [];
  });
}

export async function totals(
  stage: Stage,
  start: string,
  end: string,
  technicianId: string | null,
): Promise<{ cash: number; tng: number; count: number }> {
  const rows = await sql(
    `select
       coalesce(sum(case when method = 'cash' then amount else 0 end), 0)::int as cash,
       coalesce(sum(case when method = 'tng' then amount else 0 end), 0)::int as tng,
       count(distinct id)::int as count
     from (
       select p.id, p.method, p.total_cents as amount
       from payments p
       where $4::text is null
         and p.stage = $1 and p.status = 'paid' and p.paid_at >= $2 and p.paid_at < $3
       union all
       select p.id, p.method, sum(i.amount_cents)::int as amount
       from payment_items i
       join payments p on p.id = i.payment_id
       where $4::text is not null
         and p.stage = $1 and p.status = 'paid' and i.technician_id = $4
         and p.paid_at >= $2 and p.paid_at < $3
       group by p.id, p.method
       union all
       select p.id, p.method, p.total_cents as amount
       from payments p
       where $4::text is not null
         and p.stage = $1 and p.status = 'paid' and p.technician_id = $4
         and p.paid_at >= $2 and p.paid_at < $3
         and not exists (
           select 1 from payment_items i
           where i.payment_id = p.id and i.technician_id is not null
         )
     ) shares`,
    [stage, start, end, technicianId],
  );
  return {
    cash: asInt(rows[0]?.cash),
    tng: asInt(rows[0]?.tng),
    count: asInt(rows[0]?.count),
  };
}

export async function insertPayment(
  stage: Stage,
  actorId: string,
  input: {
    customerId: string;
    technicianId: string;
    appointmentId: string | null;
    method: PayMethod;
    paidAt: string;
    items: ItemInput[];
    allowOverride: boolean;
  },
): Promise<{ payment: Payment } | { error: string }> {
  return withTransaction(async (query: Query) => {
    const customers = await query<{ id: string; name: string }>(
      `select id, name from customers where id = $1 and stage = $2`,
      [input.customerId, stage],
    );
    if (customers.length === 0) return { error: "找不到这位顾客" };
    const technicians = await query<{ id: string; name: string }>(
      `select id, name from technicians where stage = $1`,
      [stage],
    );
    const technicianName = new Map(technicians.map((person) => [String(person.id), String(person.name)]));
    if (!technicianName.has(input.technicianId)) return { error: "找不到这位美甲师" };
    let snapshots: { serviceId: string | null; priceCents: number | null }[] = [];
    if (input.appointmentId) {
      const appointments = await query<{ id: string; status: string; customer_id: string }>(
        `select id, status, customer_id from appointments where id = $1 and stage = $2`,
        [input.appointmentId, stage],
      );
      if (appointments.length === 0) return { error: "找不到这场预约" };
      if (String(appointments[0].customer_id) !== input.customerId) return { error: "这场预约不是这位顾客的" };
      if (String(appointments[0].status) === "cancelled") return { error: "这场预约已经取消" };
      const lines = await query<{ service_id: string | null; price_cents: number | null }>(
        `select service_id, price_cents from appointment_services where appointment_id = $1`,
        [input.appointmentId],
      );
      snapshots = lines.map((line) => ({
        serviceId: line.service_id == null ? null : String(line.service_id),
        priceCents: line.price_cents == null ? null : asInt(line.price_cents),
      }));
    }
    const paymentId = crypto.randomUUID();
    const saved: {
      key: string;
      label: string;
      amount: number;
      kind: string;
      duration: number;
      position: number;
      technicianId: string;
    }[] = [];
    let subtotal = 0;
    let charges = 0;
    for (const [position, item] of input.items.entries()) {
      const service = await serviceById(query, stage, item.serviceId);
      if (!service || !service.active) return { error: "有个项目已下架或不存在" };
      const snapshot = snapshots.find((line) => line.serviceId === service.id);
      const priced = resolveCharge({
        manual: service.manualPrice,
        catalogCents: service.priceCents,
        requestedCents: item.amountCents,
        allowOverride: input.allowOverride,
        snapshotCents: snapshot?.priceCents,
      });
      if ("error" in priced) return priced;
      const technicianId = item.technicianId || input.technicianId;
      if (!technicianName.has(technicianId)) return { error: "找不到这位美甲师" };
      const kind = service.manualPrice ? "charge" : "service";
      if (kind === "charge") charges += priced.cents;
      else subtotal += priced.cents;
      saved.push({
        key: service.key,
        label: service.name,
        amount: priced.cents,
        kind,
        duration: service.durationMinutes,
        position,
        technicianId,
      });
      if (service.priceCents != null && priced.cents !== service.priceCents && !snapshot) {
        await writeAudit(query, {
          stage,
          actorId,
          action: "payment.adjust",
          entity: "payment",
          entityId: paymentId,
          detail: `${service.name} ${service.priceCents} -> ${priced.cents}`,
        });
      }
    }
    const total = subtotal + charges;
    await query(
      `insert into payments (
         id, stage, customer_id, technician_id, appointment_id, method, total_cents, subtotal_cents, charges_cents, status, paid_at
       ) values ($1, $2, $3, $4, $5, $6, $7, $8, $9, 'paid', $10)`,
      [paymentId, stage, input.customerId, input.technicianId, input.appointmentId, input.method, total, subtotal, charges, input.paidAt],
    );
    for (const line of saved) {
      await query(
        `insert into payment_items (
           id, payment_id, service_key, label, amount_cents, position, kind, duration_minutes, technician_id
         ) values ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
        [crypto.randomUUID(), paymentId, line.key, line.label, line.amount, line.position, line.kind, line.duration, line.technicianId],
      );
    }
    if (input.appointmentId) {
      await query(
        `update appointments set status = 'completed'
         where id = $1 and stage = $2 and status in ('pending', 'confirmed')`,
        [input.appointmentId, stage],
      );
    }
    return {
      payment: {
        id: paymentId,
        customerId: input.customerId,
        customerName: String(customers[0].name),
        technicianId: input.technicianId,
        technicianName: [...new Set(saved.map((line) => technicianName.get(line.technicianId) ?? ""))].filter(Boolean).join("、"),
        appointmentId: input.appointmentId,
        method: input.method,
        status: "paid",
        subtotalCents: subtotal,
        chargesCents: charges,
        totalCents: total,
        paidAt: input.paidAt,
        items: saved.map((line) => ({
          key: line.key,
          label: line.label,
          amountCents: line.amount,
          kind: line.kind,
          technicianId: line.technicianId,
          technicianName: technicianName.get(line.technicianId) ?? "",
        })),
      },
    };
  });
}

export async function voidPayment(stage: Stage, actorId: string, id: string): Promise<boolean> {
  const rows = await sql<{ id: string }>(
    `update payments set status = 'void'
     where id = $1 and stage = $2 and status = 'paid'
     returning id`,
    [id, stage],
  );
  if (rows.length === 0) return false;
  await writeAudit(sql, {
    stage,
    actorId,
    action: "payment.void",
    entity: "payment",
    entityId: id,
    detail: "",
  });
  return true;
}
