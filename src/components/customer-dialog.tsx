"use client";

import { useState } from "react";
import { api } from "@/lib/api-client";
import type { Customer } from "@/lib/types";
import { BigButton, controlClass, Field, selectClass, TextInput } from "@/components/widgets";
import { Textarea } from "@/components/ui/textarea";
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
  notes: string;
};

export const emptyCustomerDraft = (): CustomerDraft => ({
  name: "",
  phone: "",
  birthMonth: "",
  birthDay: "",
  notes: "",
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
  onSaved: (customer: Customer) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{customer ? "改顾客资料" : "新顾客"}</DialogTitle>
          <DialogDescription>名字和手机号。生日可以不填；填了的话，生日前一个月会提醒你。</DialogDescription>
        </DialogHeader>
        {open ? (
          <CustomerForm
            key={customer?.id ?? "new"}
            customer={customer}
            onSaved={(saved) => {
              onSaved(saved);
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
  onSaved: (customer: Customer) => void;
}) {
  const [draft, setDraft] = useState<CustomerDraft>(() =>
    customer
      ? {
          name: customer.name,
          phone: customer.phone,
          birthMonth: customer.birthMonth == null ? "" : String(customer.birthMonth),
          birthDay: customer.birthDay == null ? "" : String(customer.birthDay),
          notes: customer.notes,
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
    const monthBlank = draft.birthMonth === "";
    const dayBlank = draft.birthDay === "";
    if (monthBlank !== dayBlank) {
      setError("生日可以不填；要填请把月和日都选上");
      setSaving(false);
      return;
    }
    try {
      const payload = {
        name: draft.name,
        phone: draft.phone,
        birthMonth: monthBlank ? null : Number(draft.birthMonth),
        birthDay: dayBlank ? null : Number(draft.birthDay),
        notes: draft.notes,
      };
      const result = customer
        ? await api<{ customer: Customer }>(`/api/customers/${customer.id}`, {
            method: "PATCH",
            body: JSON.stringify(payload),
          })
        : await api<{ customer: Customer }>("/api/customers", {
            method: "POST",
            body: JSON.stringify(payload),
          });
      onSaved(result.customer);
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
            <Field label="生日 · 月" htmlFor="birth-month" hint="可不填">
              <select
                id="birth-month"
                className={selectClass}
                value={draft.birthMonth}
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
            <Field label="生日 · 日" htmlFor="birth-day" hint="可不填">
              <select
                id="birth-day"
                className={selectClass}
                value={draft.birthDay}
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
          <Field label="备注" htmlFor="customer-notes">
            <Textarea id="customer-notes" value={draft.notes} onChange={(event) => setDraft({ ...draft, notes: event.target.value })} className={controlClass} />
          </Field>
          {error ? <p className="text-sm text-destructive">{error}</p> : null}
          <BigButton type="submit" disabled={saving}>
            {saving ? "正在保存…" : "保存"}
          </BigButton>
      </form>
  );
}
