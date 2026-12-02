"use client";

import { useMemo, useState } from "react";
import { api } from "@/lib/api-client";
import { isAdmin } from "@/lib/access";
import { appointmentMinutes } from "@/lib/schedule";
import { clockMinutes, formatTime, minutesToClock, zonedClock, zonedDate } from "@/lib/format";
import { formatRM, parseRinggit } from "@/lib/money";
import { STATUS_LABEL } from "@/lib/labels";
import type { Appointment, AppointmentStatus, CatalogService, Customer, Technician } from "@/lib/types";
import { CustomerDialog } from "@/components/customer-dialog";
import { useQuery } from "@/components/gate";
import { BigButton, controlClass, Field, TextInput } from "@/components/widgets";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";

type Session = { role: string };

export function BookingDialog({
  open,
  onOpenChange,
  technicians,
  services,
  initial,
  appointment,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  technicians: Technician[];
  services: CatalogService[];
  initial: { date: string; start: string; technicianId: string } | null;
  appointment: Appointment | null;
  onSaved: () => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="w-[min(28rem,calc(100%-1.5rem))]">
        <DialogHeader className="pr-8">
          <DialogTitle>{appointment ? "改预约" : "新预约"}</DialogTitle>
          <DialogDescription>选顾客、美甲师和项目。结束时间按项目时长相加。</DialogDescription>
        </DialogHeader>
        {open ? (
          <BookingForm
            key={appointment?.id ?? `${initial?.date ?? ""}-${initial?.start ?? ""}-${initial?.technicianId ?? ""}`}
            technicians={technicians}
            services={services}
            initial={initial}
            appointment={appointment}
            onSaved={() => {
              onSaved();
              onOpenChange(false);
            }}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

function BookingForm({
  technicians,
  services,
  initial,
  appointment,
  onSaved,
}: {
  technicians: Technician[];
  services: CatalogService[];
  initial: { date: string; start: string; technicianId: string } | null;
  appointment: Appointment | null;
  onSaved: () => void;
}) {
  const session = useQuery<Session>("/api/session");
  const customersQuery = useQuery<{ customers: Customer[] }>("/api/customers");
  const admin = session.data ? isAdmin(session.data.role) : false;
  const active = technicians.filter((person) => person.active);
  const [walkIn, setWalkIn] = useState(appointment?.walkIn ?? false);
  const [walkName, setWalkName] = useState(appointment?.walkIn ? appointment.customerName : "Walk In");
  const [walkPhone, setWalkPhone] = useState(appointment?.walkIn ? appointment.customerPhone : "");
  const [customerId, setCustomerId] = useState(appointment?.customerId ?? "");
  const [query, setQuery] = useState("");
  const [technicianId, setTechnicianId] = useState(appointment?.technicianId ?? initial?.technicianId ?? active[0]?.id ?? "");
  const [date, setDate] = useState(appointment ? zonedDate(appointment.startsAt) : (initial?.date ?? ""));
  const [start, setStart] = useState(appointment ? zonedClock(appointment.startsAt) : (initial?.start ?? "10:00"));
  const [note, setNote] = useState(appointment?.note ?? "");
  const [status, setStatus] = useState<AppointmentStatus>(appointment?.status ?? "confirmed");
  const [picked, setPicked] = useState<string[]>(appointment?.services.map((line) => line.serviceId).filter((id): id is string => Boolean(id)) ?? []);
  const [prices, setPrices] = useState<Record<string, string>>(() => {
    const next: Record<string, string> = {};
    for (const line of appointment?.services ?? []) {
      if (line.serviceId && line.priceCents != null && (line.manualPrice || admin)) {
        next[line.serviceId] = (line.priceCents / 100).toString();
      }
    }
    return next;
  });
  const [customerOpen, setCustomerOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const customers = customersQuery.data?.customers ?? [];
  const needle = query.trim().toLowerCase();
  const filtered = customers.filter((customer) => `${customer.name} ${customer.phone}`.toLowerCase().includes(needle)).slice(0, 5);
  const chosen = services.filter((service) => picked.includes(service.id));
  const minutes = appointmentMinutes(chosen.map((service) => service.durationMinutes));
  const startMinutes = clockMinutes(start);
  const endLabel = startMinutes == null ? "" : minutesToClock(startMinutes + minutes);
  const total = chosen.reduce((sum, service) => {
    if (service.manualPrice) return sum + (parseRinggit(prices[service.id] ?? "") ?? 0);
    if (admin && prices[service.id]) return sum + (parseRinggit(prices[service.id]) ?? service.priceCents ?? 0);
    return sum + (service.priceCents ?? 0);
  }, 0);

  function toggle(id: string) {
    setPicked((current) => (current.includes(id) ? current.filter((item) => item !== id) : [...current, id]));
  }

  async function save() {
    setSaving(true);
    setError(null);
    const lines = chosen.map((service) => {
      if (service.manualPrice || (admin && prices[service.id])) {
        const amount = parseRinggit(prices[service.id] ?? "");
        return amount ? { serviceId: service.id, amountCents: amount } : { serviceId: service.id };
      }
      return { serviceId: service.id };
    });
    const payload = {
      technicianId,
      date,
      start,
      note,
      status,
      services: lines,
      ...(appointment || !walkIn ? { customerId } : { walkIn: { name: walkName, phone: walkPhone } }),
    };
    try {
      if (appointment) {
        await api(`/api/appointments/${appointment.id}`, { method: "PATCH", body: JSON.stringify(payload) });
      } else {
        await api("/api/appointments", { method: "POST", body: JSON.stringify(payload) });
      }
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : "没有记下");
    } finally {
      setSaving(false);
    }
  }

  const groups = useMemo(() => {
    const names = [...new Set(services.map((service) => service.categoryName))];
    return names.map((name) => ({ name, services: services.filter((service) => service.categoryName === name) }));
  }, [services]);

  return (
    <form
      className="grid min-w-0 gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        void save();
      }}
    >
      {appointment ? null : (
        <div className="flex gap-2">
          <Button type="button" variant={walkIn ? "outline" : "default"} className="rounded-[10px]" onClick={() => setWalkIn(false)}>
            老顾客
          </Button>
          <Button type="button" variant={walkIn ? "default" : "outline"} className="rounded-[10px]" onClick={() => setWalkIn(true)}>
            Walk In
          </Button>
        </div>
      )}
      {walkIn && !appointment ? (
        <div className="grid gap-3">
          <Field label="名字" htmlFor="walk-name">
            <TextInput id="walk-name" value={walkName} onChange={(event) => setWalkName(event.target.value)} required />
          </Field>
          <Field label="手机号" htmlFor="walk-phone" hint="可以先不填">
            <TextInput id="walk-phone" value={walkPhone} onChange={(event) => setWalkPhone(event.target.value)} inputMode="tel" />
          </Field>
        </div>
      ) : (
        <Field label="顾客">
          {customers.find((customer) => customer.id === customerId) ? (
            <div className="flex min-w-0 items-center justify-between gap-2 rounded-[10px] bg-secondary px-3 py-2">
              <span className="font-medium">{customers.find((customer) => customer.id === customerId)?.name}</span>
              {appointment ? null : (
                <Button type="button" variant="ghost" onClick={() => setCustomerId("")}>
                  换一位
                </Button>
              )}
            </div>
          ) : (
            <div className="grid gap-2">
              <TextInput value={query} onChange={(event) => setQuery(event.target.value)} placeholder="搜名字或手机号" aria-label="搜索顾客" />
              {filtered.map((customer) => (
                <button key={customer.id} type="button" className="rounded-[10px] bg-muted px-3 py-2 text-left" onClick={() => setCustomerId(customer.id)}>
                  {customer.name}
                  <span className="ml-2 text-sm text-muted-foreground">{customer.phone}</span>
                </button>
              ))}
              <Button type="button" variant="outline" className="rounded-[10px]" onClick={() => setCustomerOpen(true)}>
                新顾客
              </Button>
            </div>
          )}
        </Field>
      )}
      <Field label="美甲师">
        <div className="flex flex-wrap gap-2">
          {active.map((person) => (
            <Button key={person.id} type="button" variant={person.id === technicianId ? "default" : "outline"} className="rounded-[10px]" onClick={() => setTechnicianId(person.id)}>
              {person.name}
            </Button>
          ))}
        </div>
      </Field>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Field label="日期" htmlFor="book-date">
          <TextInput id="book-date" type="date" value={date} onChange={(event) => setDate(event.target.value)} required className="min-w-0" />
        </Field>
        <Field label="开始" htmlFor="book-start">
          <TextInput id="book-start" type="time" value={start} onChange={(event) => setStart(event.target.value)} required className="min-w-0" />
        </Field>
      </div>
      <div className="grid gap-2">
        {groups.map((group) => (
          <div key={group.name}>
            <p className="mb-1 text-xs text-muted-foreground">{group.name}</p>
            <div className="flex flex-wrap gap-2">
              {group.services.map((service) => (
                <Button key={service.id} type="button" variant={picked.includes(service.id) ? "default" : "outline"} className="h-auto min-h-9 max-w-full rounded-[10px] px-3 whitespace-normal" onClick={() => toggle(service.id)}>
                  {service.name}
                  {service.priceCents != null ? ` ${formatRM(service.priceCents)}` : ""}
                </Button>
              ))}
            </div>
          </div>
        ))}
      </div>
      {chosen.some((service) => service.manualPrice || admin) ? (
        <div className="grid gap-2">
          {chosen
            .filter((service) => service.manualPrice || admin)
            .map((service) => (
              <Field key={service.id} label={service.manualPrice ? `${service.name} 价格` : `${service.name} 改价`} htmlFor={`price-${service.id}`}>
                <TextInput
                  id={`price-${service.id}`}
                  inputMode="decimal"
                  placeholder={service.manualPrice ? "例如 30" : formatRM(service.priceCents ?? 0)}
                  value={prices[service.id] ?? ""}
                  onChange={(event) => setPrices((current) => ({ ...current, [service.id]: event.target.value }))}
                  required={service.manualPrice}
                />
              </Field>
            ))}
        </div>
      ) : null}
      <p className="text-sm text-muted-foreground">
        {chosen.length > 0 ? `大约 ${minutes} 分钟，到 ${endLabel}，${formatRM(total)}` : "先选项目"}
      </p>
      <Field label="状态">
        <div className="flex flex-wrap gap-2">
          {(appointment ? (Object.keys(STATUS_LABEL) as AppointmentStatus[]) : (["pending", "confirmed"] as AppointmentStatus[])).map((item) => (
            <Button key={item} type="button" variant={status === item ? "default" : "outline"} className="rounded-[10px]" onClick={() => setStatus(item)}>
              {STATUS_LABEL[item]}
            </Button>
          ))}
        </div>
      </Field>
      <Field label="备注" htmlFor="book-note">
        <Textarea id="book-note" value={note} onChange={(event) => setNote(event.target.value)} className={controlClass} />
      </Field>
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
      <BigButton type="submit" className="rounded-[10px]" disabled={saving || chosen.length === 0}>
        {saving ? "正在保存…" : "保存预约"}
      </BigButton>
      <CustomerDialog
        open={customerOpen}
        onOpenChange={setCustomerOpen}
        onSaved={(customer) => {
          setCustomerId(customer.id);
          void customersQuery.reload();
        }}
      />
    </form>
  );
}

export function appointmentWhen(appointment: Appointment): string {
  return `${formatTime(appointment.startsAt)}–${formatTime(appointment.endsAt)}`;
}
