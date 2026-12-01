"use client";

import Link from "next/link";
import { formatDay, formatTime, greeting } from "@/lib/format";
import { formatRM } from "@/lib/money";
import type { Appointment, BirthdayNotice, Technician, Totals } from "@/lib/types";
import { useQuery } from "@/components/gate";
import { EmptyState, ErrorBlock, LoadingBlock, Panel } from "@/components/widgets";

type Dashboard = {
  today: string;
  appointments: Appointment[];
  birthdays: BirthdayNotice[];
  todayTotals: Totals;
  monthTotals: Totals;
  technicians: Technician[];
};

export function DashboardScreen() {
  const { data, error, loading, reload } = useQuery<Dashboard>("/api/dashboard");
  if (loading && !data) return <LoadingBlock />;
  if (error || !data) return <ErrorBlock message={error ?? "没有读到今天"} onRetry={() => void reload()} />;

  const todayTotal = data.todayTotals.cash + data.todayTotals.tng;
  const monthTotal = data.monthTotals.cash + data.monthTotals.tng;

  return (
    <div className="grid gap-5">
      <header>
        <p className="text-sm text-muted-foreground">{greeting()}</p>
        <h1 className="mt-1 font-heading text-4xl tracking-tight">{formatDay(data.today)}</h1>
      </header>

      {data.birthdays.length > 0 ? (
        <section className="rounded-[1.75rem] bg-secondary px-4 py-4 text-secondary-foreground">
          <p className="text-sm font-medium">生日提醒 · 提前一个月</p>
          <ul className="mt-3 grid gap-2">
            {data.birthdays.map((person) => (
              <li key={person.id} className="flex items-center justify-between gap-3 rounded-2xl bg-card/80 px-3 py-2">
                <div>
                  <p className="font-medium">{person.name}</p>
                  <p className="text-xs text-muted-foreground">
                    {person.days === 0 ? "今天生日" : person.days === 1 ? "明天生日" : `还有 ${person.days} 天`} · {person.birthMonth}月{person.birthDay}日
                  </p>
                </div>
                <a className="text-sm underline underline-offset-2" href={`tel:${person.phone}`}>
                  {person.phone}
                </a>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section className="rounded-[1.75rem] bg-primary px-5 py-5 text-primary-foreground shadow-[0_18px_40px_rgba(142,42,56,0.22)]">
        <p className="text-sm text-primary-foreground/80">今天收了</p>
        <p className="mt-2 font-display text-5xl leading-none tracking-tight">{formatRM(todayTotal)}</p>
        <div className="mt-4 flex flex-wrap gap-x-4 gap-y-1 text-sm">
          <span>现金 {formatRM(data.todayTotals.cash)}</span>
          <span>TnG {formatRM(data.todayTotals.tng)}</span>
          <span>{data.todayTotals.count} 笔</span>
        </div>
        <p className="mt-3 text-sm text-primary-foreground/80">本月已收 {formatRM(monthTotal)}</p>
      </section>

      <div className="grid grid-cols-2 gap-3">
        <Link href="/checkout" className="rounded-[1.5rem] bg-card px-4 py-4 ring-1 ring-foreground/5">
          <p className="text-xs text-muted-foreground">柜台</p>
          <p className="mt-1 font-heading text-2xl">去收银</p>
        </Link>
        <Link href="/book" className="rounded-[1.5rem] bg-card px-4 py-4 ring-1 ring-foreground/5">
          <p className="text-xs text-muted-foreground">日程</p>
          <p className="mt-1 font-heading text-2xl">记预约</p>
        </Link>
      </div>

      <section className="grid gap-3">
        <h2 className="font-heading text-2xl">今天的预约</h2>
        {data.appointments.length === 0 ? (
          <EmptyState title="今天还没有预约" body="空档可以留着。有人要来的时候，把时间和美甲师记下。" />
        ) : (
          data.appointments.map((appointment) => (
            <Panel key={appointment.id} className="flex items-start justify-between gap-3">
              <div>
                <p className="font-display text-2xl leading-none">
                  {formatTime(appointment.startsAt)}–{formatTime(appointment.endsAt)}
                </p>
                <p className="mt-2 font-medium">{appointment.customerName}</p>
                <p className="text-sm text-muted-foreground">
                  {appointment.technicianName}
                  {appointment.note ? ` · ${appointment.note}` : ""}
                  {appointment.status === "done" ? " · 已完成" : ""}
                </p>
              </div>
              {appointment.status === "booked" ? (
                <Link
                  href={`/checkout?customer=${appointment.customerId}&tech=${appointment.technicianId}&appointment=${appointment.id}`}
                  className="shrink-0 rounded-full bg-primary px-3 py-2 text-sm text-primary-foreground"
                >
                  收银
                </Link>
              ) : null}
            </Panel>
          ))
        )}
      </section>
      <p className="text-xs text-muted-foreground">
        在店：{data.technicians.filter((person) => person.active).map((person) => person.name).join("、") || "还没有"}。
        要加人，去美甲师那一页。
      </p>
    </div>
  );
}
