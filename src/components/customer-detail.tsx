"use client";

import Link from "next/link";
import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { api, apiForm } from "@/lib/api-client";
import { isAdmin } from "@/lib/access";
import { daysUntilBirthday } from "@/lib/birthday";
import { formatMonthDay, formatRegistered, formatShortDate, formatStamp, formatTime, salonToday } from "@/lib/format";
import { STATUS_LABEL } from "@/lib/labels";
import { formatRM } from "@/lib/money";
import type { Appointment, Customer, CustomerPhoto, Payment } from "@/lib/types";
import { CustomerDialog } from "@/components/customer-dialog";
import { useQuery } from "@/components/gate";
import { BigButton, EmptyState, ErrorBlock, LoadingBlock, Money, Panel } from "@/components/widgets";
import { SwipeEdit } from "@/components/swipe-edit";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";

export function CustomerDetail({ id }: { id: string }) {
  const router = useRouter();
  const params = useSearchParams();
  const receiptId = params.get("payment");
  const session = useQuery<{ role: string }>("/api/session");
  const { data, error, loading, reload } = useQuery<{
    customer: Customer;
    payments: Payment[];
    appointments: Appointment[];
    photos: CustomerPhoto[];
    spentCents: number;
  }>(`/api/customers/${id}`);
  const [edit, setEdit] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const today = salonToday();

  if (loading && !data) return <LoadingBlock />;
  if (error || !data) return <ErrorBlock message={error ?? "找不到这位顾客"} onRetry={() => void reload()} />;

  const { customer, payments, appointments, photos } = data;
  const days =
    customer.birthMonth != null && customer.birthDay != null
      ? daysUntilBirthday(customer.birthMonth, customer.birthDay, today)
      : null;
  const now = new Date().toISOString();
  const upcoming = appointments.filter(
    (appointment) =>
      (appointment.status === "pending" || appointment.status === "confirmed") && appointment.startsAt >= now,
  );
  const history = appointments.filter((appointment) => !upcoming.includes(appointment));
  const canDelete = payments.length === 0 && appointments.length === 0;
  const admin = session.data ? isAdmin(session.data.role) : false;
  const receipt = receiptId ? payments.find((payment) => payment.id === receiptId) ?? null : null;
  const settled = !receipt && payments.some((payment) => payment.status === "paid") && upcoming.length === 0;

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

  async function upload(file: File | undefined) {
    if (!file) return;
    setActionError(null);
    const body = new FormData();
    body.set("file", file);
    try {
      await apiForm(`/api/customers/${customer.id}/photos`, body);
      await reload();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "没有上传");
    }
  }

  async function removePhoto(photoId: string) {
    setActionError(null);
    try {
      await api(`/api/customers/${customer.id}/photos/${photoId}`, { method: "DELETE" });
      await reload();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "没有删掉");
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
          {customer.phone ? (
            <a className="mt-1 block text-sm underline underline-offset-2" href={`tel:${customer.phone}`}>
              {customer.phone}
            </a>
          ) : (
            <p className="mt-1 text-sm text-muted-foreground">没有手机号</p>
          )}
          <p className={`mt-2 text-sm ${days != null && days <= 30 ? "text-primary" : "text-muted-foreground"}`}>
            {customer.birthMonth && customer.birthDay ? `生日 ${formatMonthDay(customer.birthMonth, customer.birthDay)}` : "还没记生日"}
            {days === 0 ? " · 今天生日" : days != null && days <= 30 ? ` · 还有 ${days} 天` : ""}
          </p>
          <p className="text-sm text-muted-foreground">登记于 {formatRegistered(customer.createdAt)}</p>
          {customer.notes ? <p className="mt-2 text-sm">{customer.notes}</p> : null}
        </div>
        <Button variant="outline" className="rounded-full" onClick={() => setEdit(true)}>
          改资料
        </Button>
      </header>
      {notice ? <p className="rounded-2xl bg-accent px-3 py-2 text-sm text-accent-foreground">{notice}</p> : null}
      {receipt ? (
        <section className="grid gap-3">
          <h2 className="font-heading text-2xl">这一笔</h2>
          <PaymentCard payment={receipt} />
          <Link href={`/customers/${customer.id}`} className="text-sm text-muted-foreground">
            看这位顾客的全部记录
          </Link>
        </section>
      ) : (
        <>
      {settled ? (
        <Panel className="text-center">
          <p className="text-sm text-muted-foreground">累计消费</p>
          <Money cents={data.spentCents} className="mt-1 block text-4xl" />
        </Panel>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3">
            <Link href="/book" className="rounded-[1.5rem] bg-card px-4 py-4 ring-1 ring-foreground/5">
              <p className="text-xs text-muted-foreground">日程</p>
              <p className="font-heading text-2xl">去预约</p>
            </Link>
            <Link href={`/checkout?customer=${customer.id}`} className="rounded-[1.5rem] bg-primary px-4 py-4 text-primary-foreground">
              <p className="text-xs text-primary-foreground/80">柜台</p>
              <p className="font-heading text-2xl">去收银</p>
            </Link>
          </div>
          <Panel>
            <p className="text-sm text-muted-foreground">累计消费</p>
            <Money cents={data.spentCents} className="mt-1 block text-4xl" />
          </Panel>
        </>
      )}
      <section className="grid gap-3">
        <h2 className="font-heading text-2xl">接下来</h2>
        {upcoming.length === 0 ? (
          <EmptyState title="没有即将到来的预约" body="约好时间之后会出现在这里。" />
        ) : (
          upcoming.map((appointment) => <AppointmentRow key={appointment.id} appointment={appointment} admin={admin} />)
        )}
      </section>
      <section className="grid gap-3">
        <h2 className="font-heading text-2xl">做过的预约</h2>
        {history.length === 0 ? <p className="text-sm text-muted-foreground">还没有过去的预约。</p> : history.map((appointment) => (
          <AppointmentRow key={appointment.id} appointment={appointment} admin={admin} dateOnly />
        ))}
      </section>
      <section className="grid gap-3">
        <h2 className="font-heading text-2xl">收款</h2>
        {payments.length === 0 ? (
          <EmptyState title="还没有收款" body="做完指甲，在收银里选这位顾客。" />
        ) : (
          payments.map((payment) => <PaymentCard key={payment.id} payment={payment} />)
        )}
      </section>
      <section className="grid gap-3">
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-heading text-2xl">款式照片</h2>
          <label className="cursor-pointer rounded-full bg-secondary px-4 py-2 text-sm">
            上传
            <input
              className="sr-only"
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif"
              onChange={(event) => void upload(event.target.files?.[0])}
            />
          </label>
        </div>
        {photos.length === 0 ? <p className="text-sm text-muted-foreground">可以把以前的甲片拍下来。</p> : null}
        <div className="grid grid-cols-2 gap-3">
          {photos.map((photo) => (
            <figure key={photo.id} className="overflow-hidden rounded-[1.25rem] bg-card ring-1 ring-foreground/5">
              <img src={`/api/customers/${customer.id}/photos/${photo.id}`} alt={photo.caption || "甲片"} className="aspect-square w-full object-cover" />
              <figcaption className="flex items-center justify-between px-3 py-2 text-xs text-muted-foreground">
                <span>{photo.caption || formatStamp(photo.createdAt)}</span>
                <button type="button" className="text-destructive" onClick={() => void removePhoto(photo.id)}>
                  删除
                </button>
              </figcaption>
            </figure>
          ))}
        </div>
      </section>
      {actionError ? <p className="text-sm text-destructive">{actionError}</p> : null}
      {canDelete ? (
        <Button variant="ghost" className="justify-self-start text-destructive" onClick={() => setConfirm(true)}>
          删除这位顾客
        </Button>
      ) : (
        <p className="text-xs text-muted-foreground">已有预约或收款，不能删除，资料可以改。</p>
      )}
        </>
      )}
      <CustomerDialog
        open={edit}
        customer={customer}
        onOpenChange={setEdit}
        onSaved={() => {
          setNotice("已保存。");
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

function PaymentCard({ payment }: { payment: Payment }) {
  return (
    <Panel className={payment.status === "void" ? "opacity-60" : ""}>
      <div className="flex items-baseline justify-between gap-3">
        <p className="text-sm text-muted-foreground">
          {formatStamp(payment.paidAt)} · {payment.method === "cash" ? "现金" : "TnG"} · {payment.technicianName}
          {payment.status === "void" ? " · 已撤销" : ""}
        </p>
        <span className="font-display text-xl">{formatRM(payment.totalCents)}</span>
      </div>
      <div className="mt-3 grid gap-3 text-sm">
        {groupByArtist(payment.items).map((group) => (
          <div key={group.name}>
            <p className="font-medium">{group.name}</p>
            <ul className="mt-1 grid gap-1">
              {group.items.map((item, index) => (
                <li key={`${item.key}-${index}`} className="flex justify-between gap-3">
                  <span>{item.label}</span>
                  <span>{formatRM(item.amountCents)}</span>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </Panel>
  );
}

function AppointmentRow({ appointment, admin, dateOnly }: { appointment: Appointment; admin: boolean; dateOnly?: boolean }) {
  const router = useRouter();
  const face = (
    <Panel>
      <p className="font-medium">
        {dateOnly ? formatShortDate(appointment.startsAt) : `${formatStamp(appointment.startsAt)}–${formatTime(appointment.endsAt)}`}
      </p>
      <p className="text-sm text-muted-foreground">
        {appointment.technicianName} · {STATUS_LABEL[appointment.status]}
        {appointment.services.length > 0 ? ` · ${appointment.services.map((line) => line.name).join("、")}` : ""}
        {appointment.note ? ` · ${appointment.note}` : ""}
      </p>
    </Panel>
  );
  if (appointment.status !== "completed" || !admin) return face;
  return (
    <SwipeEdit onEdit={() => router.push(`/book?appointment=${appointment.id}`)}>
      {face}
    </SwipeEdit>
  );
}

function groupByArtist(items: Payment["items"]): { name: string; items: Payment["items"] }[] {
  const groups: { name: string; items: Payment["items"] }[] = [];
  for (const item of items) {
    const name = item.technicianName || "未指定";
    const found = groups.find((group) => group.name === name);
    if (found) found.items.push(item);
    else groups.push({ name, items: [item] });
  }
  return groups;
}
