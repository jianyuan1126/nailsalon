"use client";

import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api-client";
import { daysUntilBirthday } from "@/lib/birthday";
import { formatMonthDay, formatStamp, formatTime, salonToday } from "@/lib/format";
import { formatRM } from "@/lib/money";
import type { Appointment, Customer, Payment } from "@/lib/types";
import { CustomerDialog } from "@/components/customer-dialog";
import { useQuery } from "@/components/gate";
import { BigButton, EmptyState, ErrorBlock, LoadingBlock, Money, Panel } from "@/components/widgets";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

const STATUS: Record<Appointment["status"], string> = {
  booked: "已预约",
  done: "已完成",
  cancelled: "已取消",
};

export function CustomerDetail({ id }: { id: string }) {
  const router = useRouter();
  const { data, error, loading, reload } = useQuery<{
    customer: Customer;
    payments: Payment[];
    appointments: Appointment[];
  }>(`/api/customers/${id}`);
  const [edit, setEdit] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const today = salonToday();

  if (loading && !data) return <LoadingBlock />;
  if (error || !data) return <ErrorBlock message={error ?? "找不到这位顾客"} onRetry={() => void reload()} />;

  const { customer, payments, appointments } = data;
  const days = daysUntilBirthday(customer.birthMonth, customer.birthDay, today);
  const spent = payments.reduce((sum, payment) => sum + payment.totalCents, 0);
  const canDelete = payments.length === 0 && appointments.length === 0;

  async function remove() {
    setActionError(null);
    try {
      await api(`/api/customers/${customer.id}`, { method: "DELETE" });
      router.push("/customers");
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "没有删掉");
      setConfirm(false);
    }
  }

  return (
    <div className="grid gap-5">
      <Link href="/customers" className="text-sm text-muted-foreground">
        返回名册
      </Link>
      <header className="flex items-start justify-between gap-3">
        <div>
          <h1 className="font-heading text-4xl">{customer.name}</h1>
          <a className="mt-1 block text-sm underline underline-offset-2" href={`tel:${customer.phone}`}>
            {customer.phone}
          </a>
          <p className={`mt-2 text-sm ${days <= 30 ? "text-primary" : "text-muted-foreground"}`}>
            生日 {formatMonthDay(customer.birthMonth, customer.birthDay)}
            {days === 0 ? " · 今天生日" : days <= 30 ? ` · 还有 ${days} 天` : ""}
          </p>
        </div>
        <Button variant="outline" className="rounded-full" onClick={() => setEdit(true)}>
          改资料
        </Button>
      </header>
      {notice ? <p className="rounded-2xl bg-accent px-3 py-2 text-sm text-accent-foreground">{notice}</p> : null}
      <div className="grid grid-cols-2 gap-3">
        <Link
          href={`/book`}
          className="rounded-[1.5rem] bg-card px-4 py-4 ring-1 ring-foreground/5"
        >
          <p className="text-xs text-muted-foreground">日程</p>
          <p className="font-heading text-2xl">去预约</p>
        </Link>
        <Link
          href={`/checkout?customer=${customer.id}`}
          className="rounded-[1.5rem] bg-primary px-4 py-4 text-primary-foreground"
        >
          <p className="text-xs text-primary-foreground/80">柜台</p>
          <p className="font-heading text-2xl">去收银</p>
        </Link>
      </div>
      <Panel>
        <p className="text-sm text-muted-foreground">来过的收款</p>
        <Money cents={spent} className="mt-1 block text-4xl" />
      </Panel>
      <section className="grid gap-3">
        <h2 className="font-heading text-2xl">预约</h2>
        {appointments.length === 0 ? (
          <EmptyState title="还没有预约" body="约好时间之后会出现在这里。" />
        ) : (
          appointments.map((appointment) => (
            <Panel key={appointment.id}>
              <p className="font-medium">
                {formatStamp(appointment.startsAt)}–{formatTime(appointment.endsAt)}
              </p>
              <p className="text-sm text-muted-foreground">
                {appointment.technicianName} · {STATUS[appointment.status]}
                {appointment.note ? ` · ${appointment.note}` : ""}
              </p>
            </Panel>
          ))
        )}
      </section>
      <section className="grid gap-3">
        <h2 className="font-heading text-2xl">收款</h2>
        {payments.length === 0 ? (
          <EmptyState title="还没有收款" body="做完指甲，在收银里选这位顾客。" />
        ) : (
          payments.map((payment) => (
            <Panel key={payment.id}>
              <div className="flex items-baseline justify-between">
                <p className="text-sm text-muted-foreground">{formatStamp(payment.paidAt)} · {payment.method === "cash" ? "现金" : "TnG"} · {payment.technicianName}</p>
                <span className="font-display text-xl">{formatRM(payment.totalCents)}</span>
              </div>
              <ul className="mt-2 text-sm">
                {payment.items.map((item, index) => (
                  <li key={`${item.key}-${index}`} className="flex justify-between gap-3">
                    <span>{item.label}</span>
                    <span>{formatRM(item.amountCents)}</span>
                  </li>
                ))}
              </ul>
            </Panel>
          ))
        )}
      </section>
      {actionError ? <p className="text-sm text-destructive">{actionError}</p> : null}
      {canDelete ? (
        <Button variant="ghost" className="justify-self-start text-destructive" onClick={() => setConfirm(true)}>
          删除这位顾客
        </Button>
      ) : (
        <p className="text-xs text-muted-foreground">已有预约或收款，不能删除，资料可以改。</p>
      )}
      <CustomerDialog
        open={edit}
        customer={customer}
        onOpenChange={setEdit}
        onSaved={(_customer, duplicatePhone) => {
          setNotice(duplicatePhone ? "已保存。这个手机号还有另一位顾客。" : "已保存。");
          void reload();
        }}
      />
      <Dialog open={confirm} onOpenChange={setConfirm}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>删除 {customer.name}？</DialogTitle>
            <DialogDescription>名册里不会再看到这位顾客。</DialogDescription>
          </DialogHeader>
          <BigButton variant="destructive" onClick={() => void remove()}>
            删除
          </BigButton>
        </DialogContent>
      </Dialog>
    </div>
  );
}
