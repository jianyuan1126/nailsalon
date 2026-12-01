"use client";

import { useState } from "react";
import { api } from "@/lib/api-client";
import type { Customer } from "@/lib/types";
import { BigButton, controlClass, Field, TextInput } from "@/components/widgets";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

export type CustomerDraft = {
  name: string;
  phone: string;
  birthMonth: string;
  birthDay: string;
};

export const emptyCustomerDraft = (): CustomerDraft => ({
  name: "",
  phone: "",
  birthMonth: "",
  birthDay: "",
});

function daysInMonth(month: number): number {
  if (month === 2) return 29;
  if ([4, 6, 9, 11].includes(month)) return 30;
  return 31;
}

export function CustomerDialog({
  open,
  onOpenChange,
  customer,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  customer?: Customer | null;
  onSaved: (customer: Customer, duplicatePhone: boolean) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{customer ? "改顾客资料" : "新顾客"}</DialogTitle>
          <DialogDescription>名字、手机号、生日。生日前一个月会在今天这一页提醒你。</DialogDescription>
        </DialogHeader>
        {open ? (
          <CustomerForm
            key={customer?.id ?? "new"}
            customer={customer}
            onSaved={(saved, duplicatePhone) => {
              onSaved(saved, duplicatePhone);
              onOpenChange(false);
            }}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

function CustomerForm({
  customer,
  onSaved,
}: {
  customer?: Customer | null;
  onSaved: (customer: Customer, duplicatePhone: boolean) => void;
}) {
  const [draft, setDraft] = useState<CustomerDraft>(() =>
    customer
      ? {
          name: customer.name,
          phone: customer.phone,
          birthMonth: String(customer.birthMonth),
          birthDay: String(customer.birthDay),
        }
      : emptyCustomerDraft(),
  );
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const month = Number(draft.birthMonth);
  const maxDay = month ? daysInMonth(month) : 31;

  async function save() {
    setSaving(true);
    setError(null);
    try {
      const payload = {
        name: draft.name,
        phone: draft.phone,
        birthMonth: Number(draft.birthMonth),
        birthDay: Number(draft.birthDay),
      };
      const result = customer
        ? await api<{ customer: Customer; duplicatePhone: boolean }>(`/api/customers/${customer.id}`, {
            method: "PATCH",
            body: JSON.stringify(payload),
          })
        : await api<{ customer: Customer; duplicatePhone: boolean }>("/api/customers", {
            method: "POST",
            body: JSON.stringify(payload),
          });
      onSaved(result.customer, result.duplicatePhone);
    } catch (err) {
      setError(err instanceof Error ? err.message : "没有存成");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form
      className="grid gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        void save();
      }}
    >
          <Field label="名字" htmlFor="customer-name">
            <TextInput
              id="customer-name"
              value={draft.name}
              onChange={(event) => setDraft({ ...draft, name: event.target.value })}
              autoComplete="name"
              required
            />
          </Field>
          <Field label="手机号" htmlFor="customer-phone">
            <TextInput
              id="customer-phone"
              value={draft.phone}
              onChange={(event) => setDraft({ ...draft, phone: event.target.value })}
              inputMode="tel"
              autoComplete="tel"
              placeholder="012-345 6789"
              required
            />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="生日 · 月" htmlFor="birth-month">
              <select
                id="birth-month"
                className={controlClass}
                value={draft.birthMonth}
                required
                onChange={(event) => {
                  const nextMonth = event.target.value;
                  const nextMax = nextMonth ? daysInMonth(Number(nextMonth)) : 31;
                  setDraft({
                    ...draft,
                    birthMonth: nextMonth,
                    birthDay: Number(draft.birthDay) > nextMax ? "" : draft.birthDay,
                  });
                }}
              >
                <option value="">选择</option>
                {Array.from({ length: 12 }, (_, index) => (
                  <option key={index + 1} value={index + 1}>
                    {index + 1}月
                  </option>
                ))}
              </select>
            </Field>
            <Field label="生日 · 日" htmlFor="birth-day">
              <select
                id="birth-day"
                className={controlClass}
                value={draft.birthDay}
                required
                onChange={(event) => setDraft({ ...draft, birthDay: event.target.value })}
              >
                <option value="">选择</option>
                {Array.from({ length: maxDay }, (_, index) => (
                  <option key={index + 1} value={index + 1}>
                    {index + 1}日
                  </option>
                ))}
              </select>
            </Field>
          </div>
          {error ? <p className="text-sm text-destructive">{error}</p> : null}
          <BigButton type="submit" disabled={saving}>
            {saving ? "正在保存…" : "保存"}
          </BigButton>
      </form>
  );
}
