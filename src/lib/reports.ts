import { commissionFor, type CommissionTier } from "@/lib/commission";
import { sql } from "@/lib/db";
import { zonedDate } from "@/lib/format";
import type { PayMethod, Stage } from "@/lib/types";

function asInt(value: unknown): number {
  const number = typeof value === "number" ? value : typeof value === "string" ? Number(value) : NaN;
  return Number.isFinite(number) ? Math.trunc(number) : 0;
}

function iso(value: unknown): string {
  if (value instanceof Date) return value.toISOString();
  return String(value);
}

export type Report = {
  from: string;
  to: string;
  revenueCents: number;
  cashCents: number;
  tngCents: number;
  paymentCount: number;
  completedAppointments: number;
  cancelledAppointments: number;
  staff: { id: string; name: string; revenueCents: number; payments: number; earnsCommission: boolean; rateBps: number; commissionCents: number }[];
  services: { name: string; count: number; revenueCents: number }[];
  customers: { id: string; name: string; spentCents: number; visits: number }[];
  daily: { date: string; revenueCents: number }[];
  transactions: {
    id: string;
    paidAt: string;
    customerName: string;
    technicianName: string;
    method: PayMethod;
    status: string;
    totalCents: number;
    items: string;
  }[];
};

export async function buildReport(
  stage: Stage,
  from: string,
  to: string,
  technicianId: string | null,
  tiers: CommissionTier[],
): Promise<Report> {
  const start = new Date(`${from}T00:00:00+08:00`).toISOString();
  const end = new Date(`${to}T00:00:00+08:00`).toISOString();
  const [payments, counts, staff, services, customers, lines] = await Promise.all([
    sql<{ id: string; method: string; amount: number; paid_at: Date | string }>(
      `select p.id, p.method, p.total_cents as amount, p.paid_at
       from payments p
       where p.stage = $1 and p.status = 'paid' and p.paid_at >= $2 and p.paid_at < $3
         and $4::text is null
       union all
       select p.id, p.method, sum(i.amount_cents)::int as amount, p.paid_at
       from payment_items i
       join payments p on p.id = i.payment_id
       where $4::text is not null
         and p.stage = $1 and p.status = 'paid' and i.technician_id = $4
         and p.paid_at >= $2 and p.paid_at < $3
       group by p.id, p.method, p.paid_at
       union all
       select p.id, p.method, p.total_cents as amount, p.paid_at
       from payments p
       where $4::text is not null
         and p.stage = $1 and p.status = 'paid' and p.technician_id = $4
         and p.paid_at >= $2 and p.paid_at < $3
         and not exists (
           select 1 from payment_items i
           where i.payment_id = p.id and i.technician_id is not null
         )`,
      [stage, start, end, technicianId],
    ),
    sql<{ status: string; count: number }>(
      `select status, count(*)::int as count from appointments
       where stage = $1 and starts_at >= $2 and starts_at < $3
         and ($4::text is null or technician_id = $4)
       group by status`,
      [stage, start, end, technicianId],
    ),
    sql<{ id: string; name: string; role: string | null; revenue: number; payments: number }>(
      `select t.id, t.name,
              (select u.role from users u where u.technician_id = t.id and u.stage = t.stage limit 1) as role,
              coalesce(split.revenue, 0)::int as revenue,
              coalesce(split.payments, 0)::int as payments
       from technicians t
       left join lateral (
         select coalesce(sum(amount), 0)::int as revenue, count(distinct payment_id)::int as payments
         from (
           select p.id as payment_id, i.amount_cents as amount
           from payment_items i
           join payments p on p.id = i.payment_id
           where p.stage = t.stage and p.status = 'paid' and i.technician_id = t.id
             and p.paid_at >= $2 and p.paid_at < $3
           union all
           select p.id as payment_id, p.total_cents as amount
           from payments p
           where p.stage = t.stage and p.status = 'paid' and p.technician_id = t.id
             and p.paid_at >= $2 and p.paid_at < $3
             and not exists (
               select 1 from payment_items i
               where i.payment_id = p.id and i.technician_id is not null
             )
         ) shares
       ) split on true
       where t.stage = $1 and ($4::text is null or t.id = $4)
       order by revenue desc, t.name asc`,
      [stage, start, end, technicianId],
    ),
    sql<{ name: string; count: number; revenue: number }>(
      `select i.label as name, count(*)::int as count, coalesce(sum(i.amount_cents), 0)::int as revenue
       from payment_items i
       join payments p on p.id = i.payment_id
       where p.stage = $1 and p.status = 'paid' and p.paid_at >= $2 and p.paid_at < $3
         and ($4::text is null or coalesce(i.technician_id, p.technician_id) = $4)
       group by i.label
       order by count desc, revenue desc
       limit 20`,
      [stage, start, end, technicianId],
    ),
    sql<{ id: string; name: string; spent: number; visits: number }>(
      `select c.id, c.name, coalesce(sum(share.amount), 0)::int as spent, count(distinct share.payment_id)::int as visits
       from customers c
       join (
         select p.customer_id, p.id as payment_id, i.amount_cents as amount
         from payment_items i
         join payments p on p.id = i.payment_id
         where p.stage = $1 and p.status = 'paid' and p.paid_at >= $2 and p.paid_at < $3
           and i.technician_id is not null
           and ($4::text is null or i.technician_id = $4)
         union all
         select p.customer_id, p.id as payment_id, p.total_cents as amount
         from payments p
         where p.stage = $1 and p.status = 'paid' and p.paid_at >= $2 and p.paid_at < $3
           and ($4::text is null or p.technician_id = $4)
           and not exists (
             select 1 from payment_items i
             where i.payment_id = p.id and i.technician_id is not null
           )
       ) share on share.customer_id = c.id
       where c.stage = $1
       group by c.id, c.name
       order by spent desc
       limit 30`,
      [stage, start, end, technicianId],
    ),
    sql<{
      id: string;
      paid_at: Date | string;
      customer_name: string;
      technician_id: string;
      technician_name: string;
      method: string;
      status: string;
      total_cents: number;
      label: string | null;
      amount_cents: number | null;
      item_technician_id: string | null;
      item_technician_name: string | null;
    }>(
      `select p.id, p.paid_at, c.name as customer_name, p.technician_id, t.name as technician_name,
              p.method, p.status, p.total_cents, i.label, i.amount_cents,
              i.technician_id as item_technician_id, it.name as item_technician_name
       from payments p
       join customers c on c.id = p.customer_id
       join technicians t on t.id = p.technician_id
       left join payment_items i on i.payment_id = p.id
       left join technicians it on it.id = i.technician_id
       where p.stage = $1 and p.paid_at >= $2 and p.paid_at < $3
         and (
           $4::text is null
           or exists (
             select 1 from payment_items owned
             where owned.payment_id = p.id and owned.technician_id = $4
           )
           or (
             p.technician_id = $4
             and not exists (
               select 1 from payment_items owned
               where owned.payment_id = p.id and owned.technician_id is not null
             )
           )
         )
       order by p.paid_at desc, i.position asc
       limit 800`,
      [stage, start, end, technicianId],
    ),
  ]);

  const dailyMap = new Map<string, number>();
  const paymentIds = new Set<string>();
  let cash = 0;
  let tng = 0;
  for (const row of payments) {
    const amount = asInt(row.amount);
    paymentIds.add(String(row.id));
    if (row.method === "cash") cash += amount;
    else tng += amount;
    const date = zonedDate(iso(row.paid_at));
    dailyMap.set(date, (dailyMap.get(date) ?? 0) + amount);
  }
  const countOf = (status: string) => asInt(counts.find((row) => row.status === status)?.count);
  const transactions: Report["transactions"] = [];
  const seen = new Map<string, Report["transactions"][number]>();
  for (const row of lines) {
    const itemTechnicianId = row.item_technician_id == null ? null : String(row.item_technician_id);
    if (technicianId) {
      if (itemTechnicianId) {
        if (itemTechnicianId !== technicianId) continue;
      } else if (String(row.technician_id) !== technicianId) {
        continue;
      }
    }
    const id = String(row.id);
    let transaction = seen.get(id);
    if (!transaction) {
      transaction = {
        id,
        paidAt: iso(row.paid_at),
        customerName: String(row.customer_name),
        technicianName: technicianId && row.item_technician_name ? String(row.item_technician_name) : String(row.technician_name),
        method: row.method === "tng" ? "tng" : "cash",
        status: String(row.status),
        totalCents: technicianId ? 0 : asInt(row.total_cents),
        items: "",
      };
      seen.set(id, transaction);
      transactions.push(transaction);
    }
    if (row.label) {
      if (technicianId) transaction.totalCents += asInt(row.amount_cents);
      const label = row.item_technician_name ? `${row.label} ${row.item_technician_name}` : String(row.label);
      transaction.items = transaction.items ? `${transaction.items}、${label}` : label;
    } else if (technicianId && transaction.totalCents === 0) {
      transaction.totalCents = asInt(row.total_cents);
    }
  }

  return {
    from,
    to,
    revenueCents: cash + tng,
    cashCents: cash,
    tngCents: tng,
    paymentCount: paymentIds.size,
    completedAppointments: countOf("completed"),
    cancelledAppointments: countOf("cancelled"),
    staff: staff.map((row) => {
      const revenueCents = asInt(row.revenue);
      const earnsCommission = row.role !== "admin";
      const commission = earnsCommission ? commissionFor(revenueCents, tiers) : { rateBps: 0, commissionCents: 0 };
      return {
        id: String(row.id),
        name: String(row.name),
        revenueCents,
        payments: asInt(row.payments),
        earnsCommission,
        rateBps: commission.rateBps,
        commissionCents: commission.commissionCents,
      };
    }),
    services: services.map((row) => ({
      name: String(row.name),
      count: asInt(row.count),
      revenueCents: asInt(row.revenue),
    })),
    customers: customers.map((row) => ({
      id: String(row.id),
      name: String(row.name),
      spentCents: asInt(row.spent),
      visits: asInt(row.visits),
    })),
    daily: [...dailyMap.entries()]
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([date, revenueCents]) => ({ date, revenueCents })),
    transactions,
  };
}

function csvCell(value: string | number): string {
  const text = String(value);
  if (/[",\n]/.test(text)) return `"${text.replace(/"/g, '""')}"`;
  return text;
}

export function reportCsv(report: Report): string {
  const lines = [
    ["从", report.from],
    ["到", report.to],
    ["营业额", (report.revenueCents / 100).toFixed(2)],
    ["现金", (report.cashCents / 100).toFixed(2)],
    ["TnG", (report.tngCents / 100).toFixed(2)],
    ["收款笔数", report.paymentCount],
    ["已完成预约", report.completedAppointments],
    ["已取消预约", report.cancelledAppointments],
    [],
    ["美甲师", "营业额", "笔数", "提成比例", "提成"],
    ...report.staff.map((row) => [
      row.name,
      (row.revenueCents / 100).toFixed(2),
      row.payments,
      row.earnsCommission ? (row.rateBps / 100).toFixed(2) : "",
      row.earnsCommission ? (row.commissionCents / 100).toFixed(2) : "",
    ]),
    [],
    ["项目", "次数", "金额"],
    ...report.services.map((row) => [row.name, row.count, (row.revenueCents / 100).toFixed(2)]),
    [],
    ["顾客", "消费", "次数"],
    ...report.customers.map((row) => [row.name, (row.spentCents / 100).toFixed(2), row.visits]),
    [],
    ["日期", "单号", "顾客", "美甲师", "项目", "合计", "方式", "状态"],
    ...report.transactions.map((row) => [
      row.paidAt,
      row.id,
      row.customerName,
      row.technicianName,
      row.items,
      (row.totalCents / 100).toFixed(2),
      row.method === "cash" ? "现金" : "TnG",
      row.status === "void" ? "已撤销" : "已收",
    ]),
  ];
  return `\uFEFF${lines.map((line) => line.map(csvCell).join(",")).join("\r\n")}`;
}
