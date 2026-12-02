"use client";

import Link from "next/link";
import { useState } from "react";
import { daysUntilBirthday, shouldNotifyBirthday } from "@/lib/birthday";
import { formatMonthDay, salonToday } from "@/lib/format";
import type { Customer } from "@/lib/types";
import { CustomerDialog } from "@/components/customer-dialog";
import { useQuery } from "@/components/gate";
import { BigButton, EmptyState, ErrorBlock, LoadingBlock, PageHeading, TextInput } from "@/components/widgets";

export function CustomersScreen() {
  const { data, error, loading, reload } = useQuery<{ customers: Customer[] }>("/api/customers");
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const today = salonToday();

  const customers = data?.customers ?? [];
  const needle = query.trim().toLowerCase();
  const filtered = needle
    ? customers.filter((customer) => `${customer.name} ${customer.phone}`.toLowerCase().includes(needle))
    : customers;
  const upcoming = customers
    .filter((customer) => customer.birthMonth != null && customer.birthDay != null && shouldNotifyBirthday(customer.birthMonth, customer.birthDay, today))
    .sort(
      (a, b) =>
        daysUntilBirthday(a.birthMonth ?? 1, a.birthDay ?? 1, today) - daysUntilBirthday(b.birthMonth ?? 1, b.birthDay ?? 1, today),
    );

  if (loading && !data) return <LoadingBlock />;
  if (error) return <ErrorBlock message={error} onRetry={() => void reload()} />;

  return (
    <div className="grid gap-5">
      <PageHeading title="顾客" action={<BigButton onClick={() => setOpen(true)}>新顾客</BigButton>} />
      <TextInput value={query} onChange={(event) => setQuery(event.target.value)} placeholder="搜名字或手机号" aria-label="搜索顾客" />
      {notice ? <p className="rounded-2xl bg-accent px-3 py-2 text-sm text-accent-foreground">{notice}</p> : null}
      {upcoming.length > 0 ? (
        <p className="text-sm text-muted-foreground">未来 30 天有 {upcoming.length} 位生日，名字旁边会标出来。</p>
      ) : (
        <p className="text-sm text-muted-foreground">未来 30 天没有生日。</p>
      )}
      {filtered.length === 0 ? (
        <EmptyState title="名册还是空的" body="把常来的那位先记下来。生日前一个月，今天这一页会提醒你。" action={<BigButton onClick={() => setOpen(true)}>记下第一位</BigButton>} />
      ) : (
        <ul className="grid gap-2">
          {filtered.map((customer) => {
            const days = customer.birthMonth != null && customer.birthDay != null ? daysUntilBirthday(customer.birthMonth, customer.birthDay, today) : 999;
            const soon = days <= 30;
            return (
              <li key={customer.id}>
                <Link href={`/customers/${customer.id}`} className="flex items-center justify-between gap-3 rounded-[1.5rem] bg-card px-4 py-3 ring-1 ring-foreground/5">
                  <span>
                    <span className="block font-medium">{customer.name}</span>
                    <span className="text-sm text-muted-foreground">{customer.phone}</span>
                  </span>
                  <span className={`text-right text-sm ${soon ? "text-primary" : "text-muted-foreground"}`}>
                    {soon ? (days === 0 ? "今天生日" : `还有 ${days} 天`) : customer.birthMonth && customer.birthDay ? formatMonthDay(customer.birthMonth, customer.birthDay) : ""}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
      <CustomerDialog
        open={open}
        onOpenChange={setOpen}
        onSaved={(customer) => {
          setNotice(`${customer.name} 已记下。`);
          void reload();
        }}
      />
    </div>
  );
}
