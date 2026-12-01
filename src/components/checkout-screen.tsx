"use client";

import { useState } from "react";
import { useSearchParams } from "next/navigation";
import { daysUntilBirthday } from "@/lib/birthday";
import { api } from "@/lib/api-client";
import { salonToday } from "@/lib/format";
import { formatRM, parseRinggit } from "@/lib/money";
import { SERVICE_GROUPS, SERVICES, serviceByKey } from "@/lib/services";
import type { Customer, Payment, PayMethod, Technician } from "@/lib/types";
import { CustomerDialog } from "@/components/customer-dialog";
import { useQuery } from "@/components/gate";
import { BigButton, ErrorBlock, Field, LoadingBlock, Money, Panel, TextInput } from "@/components/widgets";
import { Button } from "@/components/ui/button";

type CustomLine = { id: string; key: string; cents: number };

export function CheckoutScreen() {
  const params = useSearchParams();
  const customersQuery = useQuery<{ customers: Customer[] }>("/api/customers");
  const techsQuery = useQuery<{ technicians: Technician[] }>("/api/technicians");
  const [customerId, setCustomerId] = useState(params.get("customer") ?? "");
  const [technicianPick, setTechnicianPick] = useState(params.get("tech") ?? "");
  const [appointmentId, setAppointmentId] = useState(params.get("appointment") ?? "");
  const [selected, setSelected] = useState<string[]>([]);
  const [customs, setCustoms] = useState<CustomLine[]>([]);
  const [prices, setPrices] = useState<Record<string, string>>({ "nail-art": "", cny: "" });
  const [method, setMethod] = useState<PayMethod | "">("");
  const [query, setQuery] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [receipt, setReceipt] = useState<Payment | null>(null);
  const [customerOpen, setCustomerOpen] = useState(false);
  const today = salonToday();

  const customers = customersQuery.data?.customers ?? [];
  const technicians = (techsQuery.data?.technicians ?? []).filter((person) => person.active);
  const technicianId =
    technicianPick || technicians.find((person) => person.name === "Yuki")?.id || technicians[0]?.id || "";
  const needle = query.trim().toLowerCase();
  const filtered = customers
    .filter((customer) => `${customer.name} ${customer.phone}`.toLowerCase().includes(needle))
    .slice(0, 6);

  const selectedCustomer = customers.find((customer) => customer.id === customerId);
  const total =
    selected.reduce((sum, key) => sum + (serviceByKey(key)?.cents ?? 0), 0) +
    customs.reduce((sum, line) => sum + line.cents, 0);

  if ((customersQuery.loading && !customersQuery.data) || (techsQuery.loading && !techsQuery.data)) {
    return <LoadingBlock />;
  }
  if (customersQuery.error || techsQuery.error) {
    return (
      <ErrorBlock
        message={customersQuery.error ?? techsQuery.error ?? "没有打开收银"}
        onRetry={() => {
          void customersQuery.reload();
          void techsQuery.reload();
        }}
      />
    );
  }

  function toggle(key: string) {
    setSelected((current) => (current.includes(key) ? current.filter((item) => item !== key) : [...current, key]));
  }

  function addCustom(key: string) {
    const cents = parseRinggit(prices[key] ?? "");
    if (cents === null) {
      setError("请填写价格，例如 30 或 30.50");
      return;
    }
    setError(null);
    setCustoms((current) => [...current, { id: crypto.randomUUID(), key, cents }]);
    setPrices((current) => ({ ...current, [key]: "" }));
  }

  function reset() {
    setSelected([]);
    setCustoms([]);
    setMethod("");
    setReceipt(null);
    setError(null);
    setCustomerId("");
    setQuery("");
    setAppointmentId("");
  }

  async function charge() {
    if (!selectedCustomer || !technicianId || !method || total <= 0) return;
    setSaving(true);
    setError(null);
    try {
      const result = await api<{ payment: Payment }>("/api/payments", {
        method: "POST",
        body: JSON.stringify({
          customerId: selectedCustomer.id,
          technicianId,
          appointmentId: appointmentId || null,
          method,
          items: [
            ...selected.map((key) => ({ key })),
            ...customs.map((line) => ({ key: line.key, amountCents: line.cents })),
          ],
        }),
      });
      setReceipt(result.payment);
    } catch (err) {
      setError(err instanceof Error ? err.message : "没有收成");
    } finally {
      setSaving(false);
    }
  }

  if (receipt) {
    return (
      <div className="grid gap-5">
        <h1 className="font-heading text-4xl">收好了</h1>
        <Panel>
          <p className="text-sm text-muted-foreground">
            {receipt.customerName} · {receipt.technicianName} · {receipt.method === "cash" ? "现金" : "TnG"}
          </p>
          <Money cents={receipt.totalCents} className="mt-2 block text-5xl" />
          <ul className="mt-4 grid gap-1 text-sm">
            {receipt.items.map((item, index) => (
              <li key={`${item.key}-${index}`} className="flex justify-between gap-3">
                <span>{item.label}</span>
                <span>{formatRM(item.amountCents)}</span>
              </li>
            ))}
          </ul>
        </Panel>
        <BigButton onClick={reset}>再收一笔</BigButton>
      </div>
    );
  }

  const missing = [
    !selectedCustomer ? "顾客" : null,
    total <= 0 ? "项目" : null,
    !method ? "付款方式" : null,
  ].filter(Boolean);

  return (
    <div className="grid gap-5 pb-28">
      <header>
        <h1 className="font-heading text-4xl">收银</h1>
        <p className="mt-1 text-sm text-muted-foreground">选顾客、项目，再选现金或 TnG。</p>
      </header>

      <Panel className="grid gap-3">
        <Field label="顾客">
          {selectedCustomer ? (
            <div className="flex items-center justify-between gap-3 rounded-2xl bg-secondary px-3 py-2">
              <span>
                <span className="block font-medium">{selectedCustomer.name}</span>
                <span className="text-sm text-muted-foreground">{selectedCustomer.phone}</span>
              </span>
              <Button type="button" variant="ghost" onClick={() => setCustomerId("")}>
                换一位
              </Button>
            </div>
          ) : (
            <div className="grid gap-2">
              <TextInput value={query} onChange={(event) => setQuery(event.target.value)} placeholder="搜名字或手机号" aria-label="搜索顾客" />
              {filtered.map((customer) => (
                <button
                  key={customer.id}
                  type="button"
                  className="rounded-2xl bg-muted px-3 py-2 text-left"
                  onClick={() => setCustomerId(customer.id)}
                >
                  <span className="block font-medium">{customer.name}</span>
                  <span className="text-sm text-muted-foreground">{customer.phone}</span>
                </button>
              ))}
              <Button type="button" variant="outline" className="rounded-full" onClick={() => setCustomerOpen(true)}>
                新顾客
              </Button>
            </div>
          )}
        </Field>
        {selectedCustomer && daysUntilBirthday(selectedCustomer.birthMonth, selectedCustomer.birthDay, today) <= 30 ? (
          <p className="text-sm text-primary">
            {daysUntilBirthday(selectedCustomer.birthMonth, selectedCustomer.birthDay, today) === 0
              ? "今天是这位顾客的生日。"
              : `还有 ${daysUntilBirthday(selectedCustomer.birthMonth, selectedCustomer.birthDay, today)} 天生日。`}
          </p>
        ) : null}
        <Field label="美甲师">
          <div className="flex flex-wrap gap-2">
            {technicians.map((person) => (
              <Button
                key={person.id}
                type="button"
                variant={person.id === technicianId ? "default" : "outline"}
                className="h-11 rounded-full px-4"
                aria-pressed={person.id === technicianId}
                onClick={() => setTechnicianPick(person.id)}
              >
                {person.name}
              </Button>
            ))}
          </div>
        </Field>
        {appointmentId ? <p className="text-xs text-muted-foreground">这笔会把对应预约标成已完成。</p> : null}
      </Panel>

      {SERVICE_GROUPS.map((group) => (
        <section key={group.id} className="grid gap-2">
          <h2 className="text-sm font-medium text-muted-foreground">{group.label}</h2>
          {group.id === "custom" ? (
            <div className="grid gap-2">
              {SERVICES.filter((service) => service.group === "custom").map((service) => (
                <div key={service.key} className="grid grid-cols-[1fr_7rem_auto] items-center gap-2 rounded-2xl bg-card p-3 ring-1 ring-foreground/5">
                  <span className="text-sm">{service.name}</span>
                  <TextInput
                    inputMode="decimal"
                    aria-label={`${service.name}价格`}
                    placeholder="RM"
                    value={prices[service.key] ?? ""}
                    onChange={(event) => setPrices((current) => ({ ...current, [service.key]: event.target.value }))}
                  />
                  <Button type="button" className="rounded-full" onClick={() => addCustom(service.key)}>
                    加上
                  </Button>
                </div>
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {SERVICES.filter((service) => service.group === group.id).map((service) => {
                const on = selected.includes(service.key);
                return (
                  <button
                    key={service.key}
                    type="button"
                    aria-pressed={on}
                    onClick={() => toggle(service.key)}
                    className={`flex min-h-14 items-center justify-between gap-2 rounded-2xl border px-3 py-3 text-left ${on ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card"}`}
                  >
                    <span>{service.name}</span>
                    <span className="font-display text-lg">{formatRM(service.cents ?? 0)}</span>
                  </button>
                );
              })}
            </div>
          )}
        </section>
      ))}

      {customs.length > 0 ? (
        <ul className="grid gap-2">
          {customs.map((line) => (
            <li key={line.id} className="flex items-center justify-between rounded-2xl bg-secondary px-3 py-2 text-sm">
              <span>
                {serviceByKey(line.key)?.name} · {formatRM(line.cents)}
              </span>
              <Button type="button" variant="ghost" onClick={() => setCustoms((current) => current.filter((item) => item.id !== line.id))}>
                去掉
              </Button>
            </li>
          ))}
        </ul>
      ) : null}

      <Field label="付款方式">
        <div className="grid grid-cols-2 gap-2">
          {(["cash", "tng"] as const).map((item) => (
            <button
              key={item}
              type="button"
              aria-pressed={method === item}
              onClick={() => setMethod(item)}
              className={`h-14 rounded-2xl text-base ${method === item ? "bg-primary text-primary-foreground" : "bg-card ring-1 ring-foreground/10"}`}
            >
              {item === "cash" ? "现金" : "TnG"}
            </button>
          ))}
        </div>
      </Field>

      {error ? <p className="text-sm text-destructive">{error}</p> : null}
      {missing.length > 0 ? <p className="text-sm text-muted-foreground">还差：{missing.join("、")}</p> : null}

      <div className="fixed inset-x-0 bottom-16 z-30 border-t border-border bg-card/95 px-4 py-3 backdrop-blur md:bottom-0 md:left-[15.5rem]">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-3">
          <div>
            <p className="text-xs text-muted-foreground">合计</p>
            <Money cents={total} className="text-3xl" />
          </div>
          <BigButton type="button" disabled={saving || missing.length > 0 || !technicianId} onClick={() => void charge()}>
            {saving ? "正在收款…" : "确认收款"}
          </BigButton>
        </div>
      </div>

      <CustomerDialog
        open={customerOpen}
        onOpenChange={setCustomerOpen}
        onSaved={(customer) => {
          setCustomerId(customer.id);
          void customersQuery.reload();
        }}
      />
    </div>
  );
}
