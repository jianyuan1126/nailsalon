"use client";

import { useState } from "react";
import { api } from "@/lib/api-client";
import { formatStamp } from "@/lib/format";
import { formatRM } from "@/lib/money";
import type { Payment, Technician } from "@/lib/types";
import { useQuery } from "@/components/gate";
import { BigButton, EmptyState, ErrorBlock, LoadingBlock, PageHeading, Panel } from "@/components/widgets";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

const RANGES = [
  { id: "today", label: "今天" },
  { id: "month", label: "本月" },
  { id: "all", label: "全部" },
] as const;

export function LedgerScreen() {
  const [range, setRange] = useState<(typeof RANGES)[number]["id"]>("today");
  const [technician, setTechnician] = useState("");
  const techs = useQuery<{ technicians: Technician[] }>("/api/technicians");
  const payments = useQuery<{ payments: Payment[] }>(
    `/api/payments?range=${range}${technician ? `&technician=${technician}` : ""}`,
  );
  const [voiding, setVoiding] = useState<Payment | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (payments.loading && !payments.data) return <LoadingBlock />;
  if (payments.error || !payments.data) {
    return <ErrorBlock message={payments.error ?? "没有读到账本"} onRetry={() => void payments.reload()} />;
  }

  const list = payments.data.payments;
  const total = list.reduce((sum, payment) => sum + payment.totalCents, 0);
  const cash = list.filter((payment) => payment.method === "cash").reduce((sum, payment) => sum + payment.totalCents, 0);
  const tng = total - cash;

  async function remove() {
    if (!voiding) return;
    setError(null);
    try {
      await api(`/api/payments/${voiding.id}`, { method: "DELETE" });
      setVoiding(null);
      await payments.reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : "没有撤销");
    }
  }

  return (
    <div className="grid gap-5">
      <PageHeading title="账本" />
      <div className="flex flex-wrap gap-2">
        {RANGES.map((item) => (
          <Button
            key={item.id}
            variant={range === item.id ? "default" : "outline"}
            className="rounded-full"
            onClick={() => setRange(item.id)}
          >
            {item.label}
          </Button>
        ))}
      </div>
      <div className="flex flex-wrap gap-2">
        <Button variant={technician === "" ? "secondary" : "outline"} className="rounded-full" onClick={() => setTechnician("")}>
          全部美甲师
        </Button>
        {(techs.data?.technicians ?? []).map((person) => (
          <Button
            key={person.id}
            variant={technician === person.id ? "secondary" : "outline"}
            className="rounded-full"
            onClick={() => setTechnician(person.id)}
          >
            {person.name}
          </Button>
        ))}
      </div>
      <Panel>
        <p className="text-sm text-muted-foreground">合计 {list.length} 笔</p>
        <p className="font-display text-4xl">{formatRM(total)}</p>
        <p className="mt-1 text-sm text-muted-foreground">
          现金 {formatRM(cash)} · TnG {formatRM(tng)}
        </p>
      </Panel>
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
      {list.length === 0 ? (
        <EmptyState title="这段时间还没有收款" body="收银之后，每一笔会出现在这里，可以按美甲师看。" />
      ) : (
        list.map((payment) => (
          <Panel key={payment.id}>
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="font-medium">{payment.customerName}</p>
                <p className="text-sm text-muted-foreground">
                  {formatStamp(payment.paidAt)} · {payment.technicianName} · {payment.method === "cash" ? "现金" : "TnG"}
                </p>
              </div>
              <p className="font-display text-2xl">{formatRM(payment.totalCents)}</p>
            </div>
            <ul className="mt-2 text-sm">
              {payment.items.map((item, index) => (
                <li key={`${item.key}-${index}`} className="flex justify-between gap-3 text-muted-foreground">
                  <span>{item.label}</span>
                  <span>{formatRM(item.amountCents)}</span>
                </li>
              ))}
            </ul>
            <Button variant="ghost" className="mt-2 px-0 text-destructive" onClick={() => setVoiding(payment)}>
              撤销这笔
            </Button>
          </Panel>
        ))
      )}
      <Dialog open={voiding !== null} onOpenChange={(open) => !open && setVoiding(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>撤销这笔收款？</DialogTitle>
            <DialogDescription>
              {voiding ? `${voiding.customerName} 的 ${formatRM(voiding.totalCents)} 会从账本里去掉。` : ""}
            </DialogDescription>
          </DialogHeader>
          <BigButton variant="destructive" onClick={() => void remove()}>
            撤销
          </BigButton>
        </DialogContent>
      </Dialog>
    </div>
  );
}
