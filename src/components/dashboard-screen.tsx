"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { formatDay, formatStamp, formatTime, greeting } from "@/lib/format";
import { formatRM } from "@/lib/money";
import { isAdmin } from "@/lib/access";
import { STATUS_LABEL } from "@/lib/labels";
import type { Appointment, BirthdayNotice, Payment, Technician, Totals } from "@/lib/types";
import { useQuery } from "@/components/gate";
import { ProfileMark } from "@/components/profile-mark";
import { SwipeEdit } from "@/components/swipe-edit";
import { EmptyState, ErrorBlock, LoadingBlock, Panel } from "@/components/widgets";

type Dashboard = {
  today: string;
  ownSales: boolean;
  appointments: Appointment[];
  upcoming: Appointment[];
  birthdays: BirthdayNotice[];
  todayTotals: Totals;
  monthTotals: Totals;
  technicians: Technician[];
  completedCount: number;
  cancelledCount: number;
  customerCount: number;
  recentPayments: Payment[];
};

export function DashboardScreen() {
  const router = useRouter();
  const session = useQuery<{ role: string }>("/api/session");
  const { data, error, loading, reload } = useQuery<Dashboard>("/api/dashboard");
  if (loading && !data) return <LoadingBlock />;
  if (error || !data) return <ErrorBlock message={error ?? "没有读到今天"} onRetry={() => void reload()} />;

  const admin = session.data ? isAdmin(session.data.role) : false;

  const todayTotal = data.todayTotals.cash + data.todayTotals.tng;
  const monthTotal = data.monthTotals.cash + data.monthTotals.tng;

  return (
    <div className="grid gap-5">
      <header className="flex items-center gap-3">
        <ProfileMark className="hidden size-14 md:block" />
        <div>
          <p className="text-sm text-muted-foreground">{greeting()}</p>
          <h1 className="mt-1 font-heading text-4xl tracking-tight">{formatDay(data.today)}</h1>
        </div>
      </header>

      <section className="rounded-[1.75rem] bg-primary px-5 py-5 text-primary-foreground shadow-[0_18px_40px_rgba(183,110,121,0.28)]">
        <p className="text-center text-sm text-primary-foreground/80">{data.ownSales ? "你今天收了" : "今天收了"}</p>
        <p className="mt-2 text-center font-display text-5xl leading-none tracking-tight">{formatRM(todayTotal)}</p>
        <div className="mt-4 grid grid-cols-2 gap-3">
          <div className="flex min-h-24 flex-col items-center justify-center gap-2 rounded-2xl bg-primary-foreground/15 px-3.5 py-3 text-center">
            <p className="text-sm text-primary-foreground/80">现金</p>
            <p className="font-display text-2xl leading-none tracking-tight">{formatRM(data.todayTotals.cash)}</p>
          </div>
          <div className="flex min-h-24 flex-col items-center justify-center gap-2 rounded-2xl bg-primary-foreground/15 px-3.5 py-3 text-center">
            <p className="flex items-center justify-center gap-1.5 text-sm text-primary-foreground/80">
              <span className="relative size-5 shrink-0 overflow-hidden rounded-[5px]">
                <img src="/tng-ewallet.png" alt="" className="absolute max-w-none" style={{ width: "215%", height: "auto", left: "-55%", top: "-24%" }} />
              </span>
              TnG
            </p>
            <p className="font-display text-2xl leading-none tracking-tight">{formatRM(data.todayTotals.tng)}</p>
          </div>
        </div>
        <p className="mt-3 text-sm text-primary-foreground/80">
          {data.todayTotals.count} 笔 · {data.ownSales ? "你本月已收" : "本月已收"} {formatRM(monthTotal)}
        </p>
      </section>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat label="顾客" value={String(data.customerCount)} />
        <Stat label="今天预约" value={String(data.appointments.length)} />
        <Stat label="已完成" value={String(data.completedCount)} />
        <Stat label="已取消" value={String(data.cancelledCount)} />
      </div>

      {data.birthdays.length > 0 ? (
        <section className="rounded-[1.75rem] bg-secondary px-4 py-4 text-secondary-foreground">
          <div className="flex items-center justify-between gap-3">
            <p className="text-sm font-medium">生日提醒 · 提前一个月</p>
            <Link href="/birthdays" className="text-sm underline underline-offset-2">
              全部
            </Link>
          </div>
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

      <section className="grid gap-3">
        <h2 className="font-heading text-2xl">今天的预约</h2>
        {data.appointments.length === 0 ? (
          <EmptyState title="今天还没有预约" body="空档可以留着。有人要来的时候，把时间和美甲师记下。" />
        ) : (
          data.appointments
            .slice()
            .sort((a, b) => a.startsAt.localeCompare(b.startsAt))
            .map((appointment) => {
              const open = appointment.status === "pending" || appointment.status === "confirmed";
              const face = (
                <Panel className={`flex items-start justify-between gap-3 p-0 ${appointment.status === "completed" ? "bg-secondary" : ""}`}>
                  {open ? (
                    <Link href={`/book?appointment=${appointment.id}`} className="min-w-0 flex-1 p-4">
                      <AppointmentSummary appointment={appointment} />
                    </Link>
                  ) : (
                    <div className="min-w-0 flex-1 p-4">
                      <AppointmentSummary appointment={appointment} />
                    </div>
                  )}
                  {open ? (
                    <Link
                      href={`/checkout?customer=${appointment.customerId}&tech=${appointment.technicianId}&appointment=${appointment.id}`}
                      className="mr-4 mt-4 shrink-0 rounded-full bg-primary px-3 py-2 text-sm text-primary-foreground"
                    >
                      收银
                    </Link>
                  ) : null}
                </Panel>
              );
              if (appointment.status !== "completed" || !admin) return <div key={appointment.id}>{face}</div>;
              return (
                <SwipeEdit key={appointment.id} onEdit={() => router.push(`/book?appointment=${appointment.id}`)}>
                  {face}
                </SwipeEdit>
              );
            })
        )}
      </section>

      <section className="grid gap-3">
        <h2 className="font-heading text-2xl">接下来</h2>
        {data.upcoming.length === 0 ? (
          <p className="text-sm text-muted-foreground">接下来七天还没有预约。</p>
        ) : (
          data.upcoming
            .slice()
            .sort((a, b) => a.startsAt.localeCompare(b.startsAt))
            .map((appointment) => (
            <Panel key={appointment.id} className="p-0">
              <Link href={`/book?appointment=${appointment.id}`} className="block p-4">
                <p className="font-medium">
                  {formatStamp(appointment.startsAt)}–{formatTime(appointment.endsAt)} · {appointment.customerName}
                </p>
                <p className="text-sm text-muted-foreground">
                  {appointment.technicianName} · {STATUS_LABEL[appointment.status]}
                </p>
              </Link>
            </Panel>
          ))
        )}
      </section>

      <section className="grid gap-3">
        <div className="flex items-center justify-between">
          <h2 className="font-heading text-2xl">{data.ownSales ? "你的收款" : "最近收款"}</h2>
          <Link href="/reports" className="text-sm text-muted-foreground">
            报表
          </Link>
        </div>
        {data.recentPayments.length === 0 ? (
          <p className="text-sm text-muted-foreground">还没有收款。</p>
        ) : (
          data.recentPayments.map((payment) => (
            <Panel key={payment.id} className="p-0">
              <Link href={`/customers/${payment.customerId}?payment=${payment.id}`} className="flex items-center justify-between gap-3 p-4">
                <div>
                  <p className="font-medium">{payment.customerName}</p>
                  <p className="text-sm text-muted-foreground">
                    {formatStamp(payment.paidAt)} · {payment.items.length > 0 ? payment.items.map((item) => item.technicianName ? `${item.label} ${item.technicianName}` : item.label).join("、") : payment.technicianName} · {payment.method === "cash" ? "现金" : "TnG"}
                  </p>
                </div>
                <span className="font-display text-xl">{formatRM(payment.totalCents)}</span>
              </Link>
            </Panel>
          ))
        )}
      </section>
      <p className="text-xs text-muted-foreground">
        在店：{data.technicians.filter((person) => person.active).map((person) => person.name).join("、") || "还没有"}。
      </p>
    </div>
  );
}

function AppointmentSummary({ appointment }: { appointment: Appointment }) {
  return (
    <>
      <p className="font-display text-2xl leading-none">
        {formatTime(appointment.startsAt)}–{formatTime(appointment.endsAt)}
      </p>
      <p className="mt-2 font-medium">{appointment.customerName}</p>
      <p className="text-sm text-muted-foreground">
        {appointment.technicianName} · {STATUS_LABEL[appointment.status]}
        {appointment.note ? ` · ${appointment.note}` : ""}
      </p>
    </>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-[1.5rem] bg-card px-4 py-4 ring-1 ring-foreground/5">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="mt-1 font-heading text-2xl">{value}</p>
    </div>
  );
}
