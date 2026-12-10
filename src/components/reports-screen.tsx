"use client";

import { useMemo, useState } from "react";
import { api } from "@/lib/api-client";
import { isAdmin } from "@/lib/access";
import { addDays, monthStart, salonToday, weekStart } from "@/lib/format";
import { formatRate } from "@/lib/commission";
import { formatRM } from "@/lib/money";
import type { Technician } from "@/lib/types";
import { useQuery } from "@/components/gate";
import { BigButton, EmptyState, ErrorBlock, Field, LoadingBlock, PageHeading, Panel, TextInput } from "@/components/widgets";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";

type Session = { role: string; technicianId: string | null };
type Report = {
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
    method: "cash" | "tng";
    status: string;
    totalCents: number;
    items: string;
  }[];
};

const PRESETS = ["今天", "昨天", "本周", "本月", "自选"] as const;

export function ReportsScreen() {
  const today = salonToday();
  const [preset, setPreset] = useState<(typeof PRESETS)[number]>("今天");
  const [customFrom, setCustomFrom] = useState(today);
  const [customTo, setCustomTo] = useState(today);
  const [technician, setTechnician] = useState("");
  const [voiding, setVoiding] = useState<Report["transactions"][number] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const session = useQuery<Session>("/api/session");
  const techs = useQuery<{ technicians: Technician[] }>("/api/technicians");
  const range = useMemo(() => bounds(preset, today, customFrom, customTo), [preset, today, customFrom, customTo]);
  const admin = session.data ? isAdmin(session.data.role) : false;
  const report = useQuery<Report>(
    `/api/reports?from=${range.from}&to=${range.to}${admin && technician ? `&technician=${technician}` : ""}`,
  );

  if (report.loading && !report.data) return <LoadingBlock />;
  if (report.error || !report.data) return <ErrorBlock message={report.error ?? "没有读到报表"} onRetry={() => void report.reload()} />;

  async function download() {
    const response = await fetch(`/api/reports?from=${range.from}&to=${range.to}&format=csv${admin && technician ? `&technician=${technician}` : ""}`);
    if (!response.ok) {
      setError("没有导出");
      return;
    }
    const blob = await response.blob();
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `Kitro报表-${range.from}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  async function remove() {
    if (!voiding) return;
    setError(null);
    try {
      await api(`/api/payments/${voiding.id}`, { method: "DELETE" });
      setVoiding(null);
      await report.reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : "没有撤销");
    }
  }

  const data = report.data;

  return (
    <div className="grid gap-5">
      <PageHeading title="报表" action={<BigButton onClick={() => void download()}>导出 CSV</BigButton>} />
      <div className="flex flex-wrap gap-2">
        {PRESETS.map((item) => (
          <Button key={item} variant={preset === item ? "default" : "outline"} className="rounded-full" onClick={() => setPreset(item)}>
            {item}
          </Button>
        ))}
      </div>
      {preset === "自选" ? (
        <div className="grid grid-cols-2 gap-3">
          <Field label="从" htmlFor="from">
            <TextInput id="from" type="date" value={customFrom} onChange={(event) => setCustomFrom(event.target.value)} />
          </Field>
          <Field label="到" htmlFor="to">
            <TextInput id="to" type="date" value={customTo} onChange={(event) => setCustomTo(event.target.value)} />
          </Field>
        </div>
      ) : null}
      {admin ? (
        <div className="flex flex-wrap gap-2">
          <Button variant={technician === "" ? "secondary" : "outline"} className="rounded-full" onClick={() => setTechnician("")}>
            全部美甲师
          </Button>
          {(techs.data?.technicians ?? []).map((person) => (
            <Button key={person.id} variant={technician === person.id ? "secondary" : "outline"} className="rounded-full" onClick={() => setTechnician(person.id)}>
              {person.name}
            </Button>
          ))}
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">这里是你自己的营业额。</p>
      )}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Panel>
          <p className="text-xs text-muted-foreground">营业额</p>
          <p className="font-display text-3xl">{formatRM(data.revenueCents)}</p>
        </Panel>
        <Panel>
          <p className="text-xs text-muted-foreground">现金 / TnG</p>
          <p className="mt-1 text-sm">{formatRM(data.cashCents)} · {formatRM(data.tngCents)}</p>
        </Panel>
        <Panel>
          <p className="text-xs text-muted-foreground">完成预约</p>
          <p className="font-heading text-3xl">{data.completedAppointments}</p>
        </Panel>
        <Panel>
          <p className="text-xs text-muted-foreground">取消</p>
          <p className="font-heading text-3xl">{data.cancelledAppointments}</p>
        </Panel>
      </div>
      <section className="grid gap-2">
        <h2 className="font-heading text-2xl">每天</h2>
        {data.daily.length === 0 ? <p className="text-sm text-muted-foreground">这段时间没有收款。</p> : (
          <div className="overflow-hidden rounded-[1.25rem] bg-white ring-1 ring-foreground/10">
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr className="bg-muted/70 text-muted-foreground">
                  <th className="border border-foreground/10 px-3 py-2 text-left font-medium">日期</th>
                  <th className="border border-foreground/10 px-3 py-2 text-right font-medium">营业额</th>
                </tr>
              </thead>
              <tbody>
                {data.daily.map((row) => (
                  <tr key={row.date}>
                    <td className="border border-foreground/10 px-3 py-2">{row.date}</td>
                    <td className="border border-foreground/10 px-3 py-2 text-right">{formatRM(row.revenueCents)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
      <section className="grid gap-2">
        <h2 className="font-heading text-2xl">美甲师</h2>
        <p className="text-sm text-muted-foreground">提成按这段营业额整笔对上档位，不是一档一档分开算。管理员不计。</p>
        <div className="overflow-hidden rounded-[1.25rem] bg-white ring-1 ring-foreground/10">
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr className="bg-muted/70 text-muted-foreground">
                <th className="border border-foreground/10 px-3 py-2 text-left font-medium">美甲师</th>
                <th className="border border-foreground/10 px-3 py-2 text-right font-medium">营业额</th>
                <th className="border border-foreground/10 px-3 py-2 text-right font-medium">提成</th>
              </tr>
            </thead>
            <tbody>
              {data.staff.map((row) => (
                <tr key={row.id}>
                  <td className="border border-foreground/10 px-3 py-2">{row.name}</td>
                  <td className="border border-foreground/10 px-3 py-2 text-right">{formatRM(row.revenueCents)} · {row.payments} 笔</td>
                  <td className="border border-foreground/10 px-3 py-2 text-right">
                    {row.earnsCommission ? `${formatRate(row.rateBps)} · ${formatRM(row.commissionCents)}` : "不计"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      <section className="grid gap-2">
        <h2 className="font-heading text-2xl">热门项目</h2>
        {data.services.length === 0 ? <p className="text-sm text-muted-foreground">还没有项目。</p> : (
          <div className="overflow-hidden rounded-[1.25rem] bg-white ring-1 ring-foreground/10">
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr className="bg-muted/70 text-muted-foreground">
                  <th className="border border-foreground/10 px-3 py-2 text-left font-medium">项目</th>
                  <th className="border border-foreground/10 px-3 py-2 text-right font-medium">次数</th>
                  <th className="border border-foreground/10 px-3 py-2 text-right font-medium">金额</th>
                </tr>
              </thead>
              <tbody>
                {data.services.map((row) => (
                  <tr key={row.name}>
                    <td className="border border-foreground/10 px-3 py-2">{row.name}</td>
                    <td className="border border-foreground/10 px-3 py-2 text-right">{row.count}</td>
                    <td className="border border-foreground/10 px-3 py-2 text-right">{formatRM(row.revenueCents)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
      <section className="grid gap-2">
        <h2 className="font-heading text-2xl">顾客消费</h2>
        {data.customers.length === 0 ? <p className="text-sm text-muted-foreground">还没有顾客消费。</p> : (
          <div className="overflow-hidden rounded-[1.25rem] bg-white ring-1 ring-foreground/10">
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr className="bg-muted/70 text-muted-foreground">
                  <th className="border border-foreground/10 px-3 py-2 text-left font-medium">顾客</th>
                  <th className="border border-foreground/10 px-3 py-2 text-right font-medium">消费</th>
                  <th className="border border-foreground/10 px-3 py-2 text-right font-medium">次数</th>
                </tr>
              </thead>
              <tbody>
                {data.customers.map((row) => (
                  <tr key={row.id}>
                    <td className="border border-foreground/10 px-3 py-2">{row.name}</td>
                    <td className="border border-foreground/10 px-3 py-2 text-right">{formatRM(row.spentCents)}</td>
                    <td className="border border-foreground/10 px-3 py-2 text-right">{row.visits}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
      <section className="grid gap-3">
        <h2 className="font-heading text-2xl">收款明细</h2>
        {data.transactions.length === 0 ? (
          <EmptyState title="没有收款" body="这段时间还没有收下的钱。" />
        ) : (
          data.transactions.map((payment) => (
            <Panel key={payment.id} className={payment.status === "void" ? "opacity-60" : ""}>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="font-medium">{payment.customerName}</p>
                  <p className="text-sm text-muted-foreground">
                    {payment.technicianName} · {payment.method === "cash" ? "现金" : "TnG"}
                    {payment.status === "void" ? " · 已撤销" : ""}
                  </p>
                  <p className="text-sm text-muted-foreground">{payment.items}</p>
                </div>
                <div className="text-right">
                  <p className="font-display text-2xl">{formatRM(payment.totalCents)}</p>
                  {admin && payment.status === "paid" ? (
                    <button type="button" className="text-sm text-destructive" onClick={() => setVoiding(payment)}>
                      撤销
                    </button>
                  ) : null}
                </div>
              </div>
            </Panel>
          ))
        )}
      </section>
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
      <Dialog open={Boolean(voiding)} onOpenChange={(open) => { if (!open) setVoiding(null); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>撤销这笔收款？</DialogTitle>
            <DialogDescription>记录会留下来，但不再算进营业额。</DialogDescription>
          </DialogHeader>
          <BigButton variant="destructive" onClick={() => void remove()}>
            撤销
          </BigButton>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function bounds(preset: (typeof PRESETS)[number], today: string, customFrom: string, customTo: string): { from: string; to: string } {
  if (preset === "昨天") return { from: addDays(today, -1), to: today };
  if (preset === "本周") return { from: weekStart(today), to: addDays(today, 1) };
  if (preset === "本月") return { from: monthStart(today), to: addDays(today, 1) };
  if (preset === "自选") return { from: customFrom, to: addDays(customTo, 1) };
  return { from: today, to: addDays(today, 1) };
}
