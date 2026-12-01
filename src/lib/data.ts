import { daysUntilBirthday, shouldNotifyBirthday } from "@/lib/birthday";
import { sql, withTransaction, type Query } from "@/lib/db";
import { salonToday } from "@/lib/format";
import { serviceByKey } from "@/lib/services";
import type { Stage } from "@/lib/guard";
import type {
  Appointment,
  AppointmentStatus,
  BirthdayNotice,
  Customer,
  Payment,
  PayMethod,
  Technician,
  Totals,
} from "@/lib/types";
import { digitsOf, type ItemInput } from "@/lib/validate";

function iso(value: unknown): string {
  if (value instanceof Date) return value.toISOString();
  return String(value);
}

function asInt(value: unknown): number {
  const number = typeof value === "number" ? value : typeof value === "string" ? Number(value) : NaN;
  return Number.isFinite(number) ? Math.trunc(number) : 0;
}

function mapTechnician(row: Record<string, unknown>): Technician {
  return { id: String(row.id), name: String(row.name), active: Boolean(row.active) };
}

function mapCustomer(row: Record<string, unknown>): Customer {
  return {
    id: String(row.id),
    name: String(row.name),
    phone: String(row.phone),
    birthMonth: asInt(row.birth_month),
    birthDay: asInt(row.birth_day),
    createdAt: iso(row.created_at),
  };
}

function mapAppointment(row: Record<string, unknown>): Appointment {
  return {
    id: String(row.id),
    customerId: String(row.customer_id),
    customerName: String(row.customer_name),
    customerPhone: String(row.customer_phone),
    technicianId: String(row.technician_id),
    technicianName: String(row.technician_name),
    startsAt: iso(row.starts_at),
    endsAt: iso(row.ends_at),
    note: String(row.note ?? ""),
    status: String(row.status) as AppointmentStatus,
  };
}

const appointmentSelect = `
  select a.id, a.customer_id, a.technician_id, a.starts_at, a.ends_at, a.note, a.status,
         c.name as customer_name, c.phone as customer_phone, t.name as technician_name
  from appointments a
  join customers c on c.id = a.customer_id and c.stage = a.stage
  join technicians t on t.id = a.technician_id and t.stage = a.stage
`;

export async function listTechnicians(stage: Stage): Promise<Technician[]> {
  const rows = await sql(
    `select id, name, active from technicians where stage = $1 order by active desc, name asc`,
    [stage],
  );
  return rows.map(mapTechnician);
}

export async function insertTechnician(stage: Stage, name: string): Promise<Technician> {
  const rows = await sql(
    `insert into technicians (id, stage, name) values ($1, $2, $3) returning id, name, active`,
    [crypto.randomUUID(), stage, name],
  );
  return mapTechnician(rows[0]);
}

export async function updateTechnician(
  stage: Stage,
  id: string,
  patch: { name?: string; active?: boolean },
): Promise<{ technician: Technician } | { error: string } | null> {
  const current = await sql(`select id, name, active from technicians where id = $1 and stage = $2`, [id, stage]);
  if (current.length === 0) return null;
  const nextName = patch.name ?? String(current[0].name);
  const nextActive = patch.active ?? Boolean(current[0].active);
  if (!nextActive) {
    const others = await sql<{ count: number }>(
      `select count(*)::int as count from technicians where stage = $1 and active = true and id <> $2`,
      [stage, id],
    );
    if (asInt(others[0]?.count) === 0) return { error: "店里至少留一位美甲师" };
  }
  const rows = await sql(
    `update technicians set name = $3, active = $4 where id = $1 and stage = $2 returning id, name, active`,
    [id, stage, nextName, nextActive],
  );
  return { technician: mapTechnician(rows[0]) };
}

export async function listCustomers(stage: Stage, query: string): Promise<Customer[]> {
  const rows =
    query === ""
      ? await sql(
          `select id, name, phone, birth_month, birth_day, created_at
           from customers where stage = $1 order by name asc limit 500`,
          [stage],
        )
      : await sql(
          `select id, name, phone, birth_month, birth_day, created_at
           from customers
           where stage = $1 and (name ilike $2 escape '\\' or phone ilike $2 escape '\\')
           order by name asc limit 500`,
          [stage, `%${query.replace(/[\\%_]/g, "\\$&")}%`],
        );
  return rows.map(mapCustomer);
}

export async function findDuplicatePhone(stage: Stage, phone: string, exceptId?: string): Promise<boolean> {
  const digits = digitsOf(phone);
  const rows = await sql<{ id: string; phone: string }>(
    `select id, phone from customers where stage = $1 and ($2::text is null or id <> $2)`,
    [stage, exceptId ?? null],
  );
  return rows.some((row) => row.id !== exceptId && digitsOf(String(row.phone)) === digits);
}

export async function insertCustomer(
  stage: Stage,
  input: { name: string; phone: string; birthMonth: number; birthDay: number },
): Promise<{ customer: Customer; duplicatePhone: boolean }> {
  const duplicatePhone = await findDuplicatePhone(stage, input.phone);
  const rows = await sql(
    `insert into customers (id, stage, name, phone, birth_month, birth_day)
     values ($1, $2, $3, $4, $5, $6)
     returning id, name, phone, birth_month, birth_day, created_at`,
    [crypto.randomUUID(), stage, input.name, input.phone, input.birthMonth, input.birthDay],
  );
  return { customer: mapCustomer(rows[0]), duplicatePhone };
}

export async function getCustomer(stage: Stage, id: string): Promise<Customer | null> {
  const rows = await sql(
    `select id, name, phone, birth_month, birth_day, created_at from customers where id = $1 and stage = $2`,
    [id, stage],
  );
  return rows[0] ? mapCustomer(rows[0]) : null;
}

export async function updateCustomer(
  stage: Stage,
  id: string,
  input: { name: string; phone: string; birthMonth: number; birthDay: number },
): Promise<{ customer: Customer; duplicatePhone: boolean } | null> {
  const duplicatePhone = await findDuplicatePhone(stage, input.phone, id);
  const rows = await sql(
    `update customers set name = $3, phone = $4, birth_month = $5, birth_day = $6
     where id = $1 and stage = $2
     returning id, name, phone, birth_month, birth_day, created_at`,
    [id, stage, input.name, input.phone, input.birthMonth, input.birthDay],
  );
  if (!rows[0]) return null;
  return { customer: mapCustomer(rows[0]), duplicatePhone };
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

export async function birthdayNotices(stage: Stage, today = salonToday()): Promise<BirthdayNotice[]> {
  const rows = await sql(
    `select id, name, phone, birth_month, birth_day from customers where stage = $1`,
    [stage],
  );
  return rows
    .map((row) => {
      const birthMonth = asInt(row.birth_month);
      const birthDay = asInt(row.birth_day);
      return {
        id: String(row.id),
        name: String(row.name),
        phone: String(row.phone),
        birthMonth,
        birthDay,
        days: daysUntilBirthday(birthMonth, birthDay, today),
      };
    })
    .filter((notice) => shouldNotifyBirthday(notice.birthMonth, notice.birthDay, today))
    .sort((a, b) => a.days - b.days || a.name.localeCompare(b.name, "zh"));
}

export async function listAppointments(stage: Stage, start: string, end: string): Promise<Appointment[]> {
  const rows = await sql(
    `${appointmentSelect}
     where a.stage = $1 and a.starts_at >= $2 and a.starts_at < $3
     order by a.starts_at asc`,
    [stage, start, end],
  );
  return rows.map(mapAppointment);
}

export async function listCustomerAppointments(stage: Stage, customerId: string): Promise<Appointment[]> {
  const rows = await sql(
    `${appointmentSelect}
     where a.stage = $1 and a.customer_id = $2
     order by a.starts_at desc
     limit 30`,
    [stage, customerId],
  );
  return rows.map(mapAppointment);
}

export async function insertAppointment(
  stage: Stage,
  input: {
    customerId: string;
    technicianId: string;
    startsAt: string;
    endsAt: string;
    note: string;
  },
): Promise<Appointment | { error: string }> {
  const customer = await sql(`select id from customers where id = $1 and stage = $2`, [input.customerId, stage]);
  const technician = await sql(
    `select id from technicians where id = $1 and stage = $2 and active = true`,
    [input.technicianId, stage],
  );
  if (customer.length === 0) return { error: "找不到这位顾客" };
  if (technician.length === 0) return { error: "找不到这位美甲师" };
  const id = crypto.randomUUID();
  await sql(
    `insert into appointments (id, stage, customer_id, technician_id, starts_at, ends_at, note)
     values ($1, $2, $3, $4, $5, $6, $7)`,
    [id, stage, input.customerId, input.technicianId, input.startsAt, input.endsAt, input.note],
  );
  const rows = await sql(`${appointmentSelect} where a.id = $1 and a.stage = $2`, [id, stage]);
  return mapAppointment(rows[0]);
}

export async function updateAppointment(
  stage: Stage,
  id: string,
  patch: {
    status?: AppointmentStatus;
    technicianId?: string;
    startsAt?: string;
    endsAt?: string;
    note?: string;
  },
): Promise<Appointment | { error: string } | null> {
  const current = await sql(
    `select id, technician_id, starts_at, ends_at, note, status from appointments where id = $1 and stage = $2`,
    [id, stage],
  );
  if (current.length === 0) return null;
  const row = current[0];
  const technicianId = patch.technicianId ?? String(row.technician_id);
  const startsAt = patch.startsAt ?? iso(row.starts_at);
  const endsAt = patch.endsAt ?? iso(row.ends_at);
  const note = patch.note ?? String(row.note ?? "");
  const status = patch.status ?? (String(row.status) as AppointmentStatus);
  if (new Date(endsAt).getTime() <= new Date(startsAt).getTime()) return { error: "结束要晚于开始" };
  if (patch.technicianId) {
    const technician = await sql(
      `select id from technicians where id = $1 and stage = $2 and active = true`,
      [technicianId, stage],
    );
    if (technician.length === 0) return { error: "找不到这位美甲师" };
  }
  await sql(
    `update appointments
     set technician_id = $3, starts_at = $4, ends_at = $5, note = $6, status = $7
     where id = $1 and stage = $2`,
    [id, stage, technicianId, startsAt, endsAt, note, status],
  );
  const rows = await sql(`${appointmentSelect} where a.id = $1 and a.stage = $2`, [id, stage]);
  return mapAppointment(rows[0]);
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
        totalCents: asInt(row.total_cents),
        paidAt: iso(row.paid_at),
        items: [],
      };
      index.set(id, payment);
      payments.push(payment);
    }
    if (row.item_id) {
      payment.items.push({
        key: String(row.service_key),
        label: String(row.label),
        amountCents: asInt(row.amount_cents),
      });
    }
  }
  return payments;
}

const paymentSelect = `
  select p.id, p.customer_id, p.technician_id, p.appointment_id, p.method, p.total_cents, p.paid_at,
         c.name as customer_name, t.name as technician_name,
         i.id as item_id, i.service_key, i.label, i.amount_cents, i.position
  from payments p
  join customers c on c.id = p.customer_id and c.stage = p.stage
  join technicians t on t.id = p.technician_id and t.stage = p.stage
  left join payment_items i on i.payment_id = p.id
`;

export async function listPayments(
  stage: Stage,
  range: { start: string | null; end: string | null; technicianId: string | null },
): Promise<Payment[]> {
  const rows = await sql(
    `${paymentSelect}
     where p.id in (
       select id from payments
       where stage = $1
         and ($2::timestamptz is null or paid_at >= $2)
         and ($3::timestamptz is null or paid_at < $3)
         and ($4::text is null or technician_id = $4)
       order by paid_at desc
       limit 200
     )
     order by p.paid_at desc, i.position asc`,
    [stage, range.start, range.end, range.technicianId],
  );
  return groupPayments(rows);
}

export async function listCustomerPayments(stage: Stage, customerId: string): Promise<Payment[]> {
  const rows = await sql(
    `${paymentSelect}
     where p.stage = $1 and p.customer_id = $2
     order by p.paid_at desc, i.position asc
     limit 80`,
    [stage, customerId],
  );
  return groupPayments(rows);
}

export async function totals(stage: Stage, start: string, end: string): Promise<Totals> {
  const rows = await sql(
    `select
       coalesce(sum(case when method = 'cash' then total_cents else 0 end), 0)::int as cash,
       coalesce(sum(case when method = 'tng' then total_cents else 0 end), 0)::int as tng,
       count(*)::int as count
     from payments
     where stage = $1 and paid_at >= $2 and paid_at < $3`,
    [stage, start, end],
  );
  return {
    cash: asInt(rows[0]?.cash),
    tng: asInt(rows[0]?.tng),
    count: asInt(rows[0]?.count),
  };
}

export async function insertPayment(
  stage: Stage,
  input: {
    customerId: string;
    technicianId: string;
    appointmentId: string | null;
    method: PayMethod;
    items: ItemInput[];
  },
): Promise<{ payment: Payment } | { error: string }> {
  return withTransaction(async (query: Query) => {
    const customers = await query<{ id: string; name: string }>(
      `select id, name from customers where id = $1 and stage = $2`,
      [input.customerId, stage],
    );
    if (customers.length === 0) return { error: "找不到这位顾客" };
    const technicians = await query<{ id: string; name: string }>(
      `select id, name from technicians where id = $1 and stage = $2`,
      [input.technicianId, stage],
    );
    if (technicians.length === 0) return { error: "找不到这位美甲师" };
    if (input.appointmentId) {
      const appointments = await query<{ id: string; status: string; customer_id: string }>(
        `select id, status, customer_id from appointments where id = $1 and stage = $2`,
        [input.appointmentId, stage],
      );
      if (appointments.length === 0) return { error: "找不到这场预约" };
      if (String(appointments[0].customer_id) !== input.customerId) return { error: "这场预约不是这位顾客的" };
      if (String(appointments[0].status) === "cancelled") return { error: "这场预约已经取消" };
    }
    const paymentId = crypto.randomUUID();
    const lines = input.items.map((item, position) => {
      const service = serviceByKey(item.key);
      if (!service) throw new Error("unknown service");
      const amount = service.cents ?? item.amountCents ?? 0;
      return {
        id: crypto.randomUUID(),
        key: service.key,
        label: service.name,
        amount,
        position,
      };
    });
    const total = lines.reduce((sum, line) => sum + line.amount, 0);
    const inserted = await query<{ paid_at: Date | string }>(
      `insert into payments (id, stage, customer_id, technician_id, appointment_id, method, total_cents)
       values ($1, $2, $3, $4, $5, $6, $7)
       returning paid_at`,
      [paymentId, stage, input.customerId, input.technicianId, input.appointmentId, input.method, total],
    );
    for (const line of lines) {
      await query(
        `insert into payment_items (id, payment_id, service_key, label, amount_cents, position)
         values ($1, $2, $3, $4, $5, $6)`,
        [line.id, paymentId, line.key, line.label, line.amount, line.position],
      );
    }
    if (input.appointmentId) {
      await query(
        `update appointments set status = 'done' where id = $1 and stage = $2 and status = 'booked'`,
        [input.appointmentId, stage],
      );
    }
    return {
      payment: {
        id: paymentId,
        customerId: input.customerId,
        customerName: String(customers[0].name),
        technicianId: input.technicianId,
        technicianName: String(technicians[0].name),
        appointmentId: input.appointmentId,
        method: input.method,
        totalCents: total,
        paidAt: iso(inserted[0]?.paid_at),
        items: lines.map((line) => ({ key: line.key, label: line.label, amountCents: line.amount })),
      },
    };
  });
}

export async function deletePayment(stage: Stage, id: string): Promise<boolean> {
  const rows = await sql(`delete from payments where id = $1 and stage = $2 returning id`, [id, stage]);
  return rows.length > 0;
}
