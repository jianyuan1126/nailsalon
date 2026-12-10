import { writeAudit } from "@/lib/audit";
import { isLabelColor, type LabelColor } from "@/lib/label-colors";
import { serviceById } from "@/lib/catalog";
import { sql, withTransaction, type Query } from "@/lib/db";
import { zonedClock, zonedDate } from "@/lib/format";
import { resolveCharge } from "@/lib/pricing";
import { appointmentMinutes, appointmentSpan, occupiesSlot, scheduleProblem } from "@/lib/schedule";
import { hoursFor, leaveFor } from "@/lib/staff";
import type { Appointment, AppointmentService, AppointmentStatus, Stage } from "@/lib/types";
import { digitsOf, type ItemInput } from "@/lib/validate";

function iso(value: unknown): string {
  if (value instanceof Date) return value.toISOString();
  return String(value);
}

function asInt(value: unknown): number {
  const number = typeof value === "number" ? value : typeof value === "string" ? Number(value) : NaN;
  return Number.isFinite(number) ? Math.trunc(number) : 0;
}

function asIntOrNull(value: unknown): number | null {
  if (value == null) return null;
  return asInt(value);
}

function mapService(row: Record<string, unknown>): AppointmentService | null {
  if (!row.line_id) return null;
  return {
    id: String(row.line_id),
    serviceId: row.service_id == null ? null : String(row.service_id),
    key: String(row.service_key),
    name: String(row.service_name),
    priceCents: asIntOrNull(row.price_cents),
    durationMinutes: asInt(row.duration_minutes),
    manualPrice: Boolean(row.manual_price),
  };
}

function groupAppointments(rows: Record<string, unknown>[]): Appointment[] {
  const appointments: Appointment[] = [];
  const index = new Map<string, Appointment>();
  for (const row of rows) {
    const id = String(row.id);
    let appointment = index.get(id);
    if (!appointment) {
      appointment = {
        id,
        customerId: String(row.customer_id),
        customerName: String(row.customer_name),
        customerPhone: String(row.customer_phone ?? ""),
        technicianId: String(row.technician_id),
        technicianName: String(row.technician_name),
        startsAt: iso(row.starts_at),
        endsAt: iso(row.ends_at),
        note: String(row.note ?? ""),
        status: String(row.status) as AppointmentStatus,
        walkIn: Boolean(row.walk_in),
        label: labelFrom(row),
        services: [],
      };
      index.set(id, appointment);
      appointments.push(appointment);
    }
    const service = mapService(row);
    if (service) appointment.services.push(service);
  }
  return appointments;
}

const appointmentSelect = `
  select a.id, a.customer_id, a.technician_id, a.starts_at, a.ends_at, a.note, a.status, a.walk_in,
         c.name as customer_name, c.phone as customer_phone, t.name as technician_name,
         lb.id as label_id, lb.name as label_name, lb.color as label_color,
         s.id as line_id, s.service_id, s.service_key, s.name as service_name,
         s.price_cents, s.duration_minutes, s.manual_price, s.position
  from appointments a
  join customers c on c.id = a.customer_id and c.stage = a.stage
  join technicians t on t.id = a.technician_id and t.stage = a.stage
  left join labels lb on lb.id = a.label_id
  left join appointment_services s on s.appointment_id = a.id
`;

function labelFrom(row: Record<string, unknown>): { id: string; name: string; color: LabelColor } | null {
  if (row.label_id == null) return null;
  const color = String(row.label_color ?? "");
  return { id: String(row.label_id), name: String(row.label_name ?? ""), color: isLabelColor(color) ? color : "green" };
}

async function checkedLabel(query: Query, stage: Stage, labelId: string | null): Promise<string | null | { error: string }> {
  if (!labelId) return null;
  const rows = await query(`select id from labels where id = $1 and stage = $2`, [labelId, stage]);
  if (rows.length === 0) return { error: "找不到这个标签" };
  return labelId;
}

async function loadAppointment(query: Query, stage: Stage, id: string): Promise<Appointment | null> {
  const rows = await query<Record<string, unknown>>(
    `${appointmentSelect} where a.id = $1 and a.stage = $2 order by s.position asc`,
    [id, stage],
  );
  return groupAppointments(rows)[0] ?? null;
}

export async function listAppointments(
  stage: Stage,
  range: {
    start: string | null;
    end: string | null;
    customerId?: string | null;
    technicianId?: string | null;
    openOnly?: boolean;
    since?: string | null;
  },
): Promise<Appointment[]> {
  const rows = await sql(
    `${appointmentSelect}
     where a.stage = $1
       and ($2::timestamptz is null or a.starts_at >= $2)
       and ($3::timestamptz is null or a.starts_at < $3)
       and ($4::text is null or a.customer_id = $4)
       and ($5::boolean = false or a.status in ('pending', 'confirmed'))
       and ($6::text is null or a.technician_id = $6)
       and ($7::timestamptz is null or a.starts_at >= $7)
     order by a.starts_at desc, s.position asc`,
    [
      stage,
      range.start,
      range.end,
      range.customerId ?? null,
      Boolean(range.openOnly),
      range.technicianId ?? null,
      range.since ?? null,
    ],
  );
  return groupAppointments(rows);
}

export async function countAppointments(
  stage: Stage,
  start: string,
  end: string,
): Promise<{ completed: number; cancelled: number }> {
  const rows = await sql<{ status: string; count: number }>(
    `select status, count(*)::int as count
     from appointments
     where stage = $1 and starts_at >= $2 and starts_at < $3
     group by status`,
    [stage, start, end],
  );
  const count = (status: string) => asInt(rows.find((row) => row.status === status)?.count);
  return { completed: count("completed"), cancelled: count("cancelled") };
}

type ResolvedLine = {
  serviceId: string;
  key: string;
  name: string;
  priceCents: number | null;
  durationMinutes: number;
  manualPrice: boolean;
};

async function resolveLines(
  query: Query,
  stage: Stage,
  items: ItemInput[],
  allowOverride: boolean,
  snapshots: AppointmentService[],
): Promise<{ lines: ResolvedLine[] } | { error: string }> {
  const lines: ResolvedLine[] = [];
  for (const item of items) {
    const service = await serviceById(query, stage, item.serviceId);
    if (!service || !service.active) return { error: "有个项目已下架或不存在" };
    const snapshot = snapshots.find((line) => line.serviceId === service.id);
    const priced = resolveCharge({
      manual: service.manualPrice,
      catalogCents: service.priceCents,
      requestedCents: item.amountCents,
      allowOverride,
      snapshotCents: snapshot?.priceCents,
    });
    if ("error" in priced) return priced;
    lines.push({
      serviceId: service.id,
      key: service.key,
      name: service.name,
      priceCents: priced.cents,
      durationMinutes: service.durationMinutes,
      manualPrice: service.manualPrice,
    });
  }
  return { lines };
}

async function customerForWalkIn(
  query: Query,
  stage: Stage,
  input: { name: string; phone: string },
): Promise<{ id: string } | { error: string }> {
  const digits = digitsOf(input.phone);
  if (digits) {
    const existing = await query<{ id: string }>(
      `select id from customers where stage = $1 and phone_digits = $2 limit 1`,
      [stage, digits],
    );
    if (existing[0]) return { error: "这个手机号已经登记过" };
  }
  const id = crypto.randomUUID();
  await query(
    `insert into customers (id, stage, name, phone, phone_digits, birth_month, birth_day, notes)
     values ($1, $2, $3, $4, $5, null, null, '')`,
    [id, stage, input.name, input.phone, digits],
  );
  return { id };
}

export async function insertAppointment(
  stage: Stage,
  actorId: string,
  input: {
    customerId: string | null;
    walkIn: { name: string; phone: string } | null;
    technicianId: string;
    date: string;
    start: string;
    items: ItemInput[];
    note: string;
    status: AppointmentStatus;
    labelId: string | null;
    allowOverride: boolean;
  },
): Promise<Appointment | { error: string }> {
  if (!input.customerId && !input.walkIn) return { error: "请选择顾客" };
  if (input.status !== "pending" && input.status !== "confirmed") return { error: "新预约请选待确认或已确认" };
  return withTransaction(async (query) => {
    let customerId = input.customerId;
    if (input.walkIn) {
      const created = await customerForWalkIn(query, stage, input.walkIn);
      if ("error" in created) return created;
      customerId = created.id;
    }
    const customers = await query(`select id from customers where id = $1 and stage = $2`, [customerId, stage]);
    if (customers.length === 0) return { error: "找不到这位顾客" };
    const locked = await query(
      `select id from technicians where id = $1 and stage = $2 and active = true for update`,
      [input.technicianId, stage],
    );
    if (locked.length === 0) return { error: "找不到这位美甲师" };
    const resolved = await resolveLines(query, stage, input.items, input.allowOverride, []);
    if ("error" in resolved) return resolved;
    const span = appointmentSpan(
      input.date,
      input.start,
      appointmentMinutes(resolved.lines.map((line) => line.durationMinutes)),
    );
    if ("error" in span) return span;
    const hours = await hoursFor(query, input.technicianId);
    const leave = await leaveFor(query, input.technicianId, input.date);
    const schedule = scheduleProblem(
      input.date,
      span.startsAt,
      span.endsAt,
      hours.find((row) => row.weekday === new Date(`${input.date}T00:00:00Z`).getUTCDay()),
      leave,
    );
    if (schedule) return { error: schedule };
    const clash = await query(
      `select id from appointments
       where stage = $1 and technician_id = $2
         and status in ('pending', 'confirmed', 'completed')
         and starts_at < $4 and ends_at > $3
       limit 1`,
      [stage, input.technicianId, span.startsAt, span.endsAt],
    );
    if (clash.length > 0) return { error: "这位美甲师这个时间已经有预约" };
    const labelId = await checkedLabel(query, stage, input.labelId);
    if (labelId && typeof labelId === "object") return labelId;
    const id = crypto.randomUUID();
    await query(
      `insert into appointments (id, stage, customer_id, technician_id, starts_at, ends_at, note, status, walk_in, label_id)
       values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
      [id, stage, customerId, input.technicianId, span.startsAt, span.endsAt, input.note, input.status, Boolean(input.walkIn), labelId],
    );
    for (const [position, line] of resolved.lines.entries()) {
      await query(
        `insert into appointment_services (
           id, appointment_id, service_id, service_key, name, price_cents, duration_minutes, manual_price, position
         ) values ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
        [
          crypto.randomUUID(),
          id,
          line.serviceId,
          line.key,
          line.name,
          line.priceCents,
          line.durationMinutes,
          line.manualPrice,
          position,
        ],
      );
    }
    const appointment = await loadAppointment(query, stage, id);
    if (!appointment) return { error: "没有记下这场预约" };
    return appointment;
  });
}

export async function updateAppointment(
  stage: Stage,
  actorId: string,
  id: string,
  patch: {
    status?: AppointmentStatus;
    technicianId?: string;
    date?: string;
    start?: string;
    items?: ItemInput[];
    note?: string;
    labelId?: string | null;
    allowOverride: boolean;
  },
): Promise<Appointment | { error: string } | null> {
  return withTransaction(async (query) => {
    const current = await loadAppointment(query, stage, id);
    if (!current) return null;
    if (current.status === "completed" && !patch.allowOverride) return { error: "已经完成的预约不能改" };
    const technicianId = patch.technicianId ?? current.technicianId;
    await query(`select id from technicians where id = $1 and stage = $2 for update`, [technicianId, stage]);
    const technician = await query(
      `select id from technicians where id = $1 and stage = $2 and active = true`,
      [technicianId, stage],
    );
    if (technician.length === 0) return { error: "找不到这位美甲师" };
    const status = patch.status ?? current.status;
    const date = patch.date ?? zonedDate(current.startsAt);
    const start = patch.start ?? zonedClock(current.startsAt);
    let services = current.services;
    if (patch.items) {
      const resolved = await resolveLines(query, stage, patch.items, patch.allowOverride, current.services);
      if ("error" in resolved) return resolved;
      services = resolved.lines.map((line) => ({
        id: "",
        serviceId: line.serviceId,
        key: line.key,
        name: line.name,
        priceCents: line.priceCents,
        durationMinutes: line.durationMinutes,
        manualPrice: line.manualPrice,
      }));
    }
    const moving = Boolean(patch.date || patch.start || patch.items);
    let startsAt = current.startsAt;
    let endsAt = current.endsAt;
    if (moving) {
      const previousMinutes = Math.max(
        15,
        Math.round((new Date(current.endsAt).getTime() - new Date(current.startsAt).getTime()) / 60_000),
      );
      const minutes = patch.items ? appointmentMinutes(services.map((line) => line.durationMinutes)) : previousMinutes;
      const span = appointmentSpan(date, start, minutes);
      if ("error" in span) return span;
      startsAt = span.startsAt;
      endsAt = span.endsAt;
    }
    const timeChanged = moving || Boolean(patch.technicianId);
    if (occupiesSlot(status) && (timeChanged || !occupiesSlot(current.status))) {
      const hours = await hoursFor(query, technicianId);
      const leave = await leaveFor(query, technicianId, zonedDate(startsAt));
      const schedule = scheduleProblem(
        zonedDate(startsAt),
        startsAt,
        endsAt,
        hours.find((row) => row.weekday === new Date(`${zonedDate(startsAt)}T00:00:00Z`).getUTCDay()),
        leave,
      );
      if (schedule) return { error: schedule };
      const clash = await query(
        `select id from appointments
         where stage = $1 and technician_id = $2 and id <> $3
           and status in ('pending', 'confirmed', 'completed')
           and starts_at < $5 and ends_at > $4
         limit 1`,
        [stage, technicianId, id, startsAt, endsAt],
      );
      if (clash.length > 0) return { error: "这位美甲师这个时间已经有预约" };
    }
    const note = patch.note ?? current.note;
    const labelId = patch.labelId === undefined ? (current.label?.id ?? null) : await checkedLabel(query, stage, patch.labelId);
    if (labelId && typeof labelId === "object") return labelId;
    await query(
      `update appointments
       set technician_id = $3, starts_at = $4, ends_at = $5, note = $6, status = $7, label_id = $8
       where id = $1 and stage = $2`,
      [id, stage, technicianId, startsAt, endsAt, note, status, labelId],
    );
    if (patch.items) {
      await query(`delete from appointment_services where appointment_id = $1`, [id]);
      for (const [position, line] of services.entries()) {
        await query(
          `insert into appointment_services (
             id, appointment_id, service_id, service_key, name, price_cents, duration_minutes, manual_price, position
           ) values ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
          [
            crypto.randomUUID(),
            id,
            line.serviceId,
            line.key,
            line.name,
            line.priceCents,
            line.durationMinutes,
            line.manualPrice,
            position,
          ],
        );
      }
    }
    if (status === "cancelled" && current.status !== "cancelled") {
      await writeAudit(query, {
        stage,
        actorId,
        action: "appointment.cancel",
        entity: "appointment",
        entityId: id,
        detail: current.customerName,
      });
    }
    return loadAppointment(query, stage, id);
  });
}
