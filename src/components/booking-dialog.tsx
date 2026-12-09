"use client";

import { useEffect, useMemo, useState } from "react";
import { api } from "@/lib/api-client";
import { customerPagePath } from "@/lib/customer-page";
import { isAdmin } from "@/lib/access";
import { appointmentMinutes } from "@/lib/schedule";
import { clockMinutes, formatTime, minutesToClock, zonedClock, zonedDate } from "@/lib/format";
import { formatRM, parseRinggit } from "@/lib/money";
import { LABEL_COLORS, type LabelColor, type ShopLabel } from "@/lib/label-colors";
import { STATUS_LABEL } from "@/lib/labels";
import type { Appointment, AppointmentStatus, CatalogService, Customer, Technician } from "@/lib/types";
import { CustomerDialog } from "@/components/customer-dialog";
import { useQuery } from "@/components/gate";
import { BigButton, controlClass, Field, TextInput } from "@/components/widgets";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { Calendar, Clock } from "lucide-react";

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
  const admin = session.data ? isAdmin(session.data.role) : false;
  const active = technicians.filter((person) => person.active);
  const [walkIn, setWalkIn] = useState(appointment?.walkIn ?? false);
  const [walkName, setWalkName] = useState(appointment?.walkIn ? appointment.customerName : "Walk In");
  const [walkPhone, setWalkPhone] = useState(appointment?.walkIn ? appointment.customerPhone : "");
  const [customerId, setCustomerId] = useState(appointment?.customerId ?? "");
  const [query, setQuery] = useState("");
  const [matches, setMatches] = useState<Customer[]>([]);
  const [chosenCustomer, setChosenCustomer] = useState<Customer | null>(null);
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
  const [labelId, setLabelId] = useState(appointment?.label?.id ?? "");
  const [addingLabel, setAddingLabel] = useState(false);
  const [labelName, setLabelName] = useState("");
  const [labelColor, setLabelColor] = useState<LabelColor>("green");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const labelsQuery = useQuery<{ labels: ShopLabel[] }>("/api/labels");

  const selected =
    chosenCustomer?.id === customerId
      ? chosenCustomer
      : appointment && customerId && appointment.customerId === customerId
        ? { id: appointment.customerId, name: appointment.customerName, phone: appointment.customerPhone }
        : null;

  useEffect(() => {
    if (walkIn || customerId) return;
    let cancelled = false;
    const handle = setTimeout(() => {
      api<{ customers: Customer[] }>(customerPagePath(query, null, 8))
        .then((page) => {
          if (!cancelled) setMatches(page.customers);
        })
        .catch(() => {
          if (!cancelled) setMatches([]);
        });
    }, query.trim() ? 200 : 0);
    return () => {
      cancelled = true;
      clearTimeout(handle);
    };
  }, [query, walkIn, customerId]);
  const chosen = services.filter((service) => picked.includes(service.id));
  const minutes = appointmentMinutes(chosen.map((service) => service.durationMinutes));
  const startMinutes = clockMinutes(start);
  const endLabel = startMinutes == null ? "" : minutesToClock(startMinutes + minutes);
  function amountFor(service: CatalogService): number {
    if (service.manualPrice) return parseRinggit(prices[service.id] ?? "") ?? 0;
    if (admin && prices[service.id]) return parseRinggit(prices[service.id]) ?? service.priceCents ?? 0;
    return service.priceCents ?? 0;
  }
  const total = chosen.reduce((sum, service) => sum + amountFor(service), 0);

  async function createLabel() {
    const name = labelName.trim();
    if (!name) return;
    setError(null);
    try {
      const created = await api<{ label: ShopLabel }>("/api/labels", {
        method: "POST",
        body: JSON.stringify({ name, color: labelColor }),
      });
      setLabelId(created.label.id);
      setLabelName("");
      setAddingLabel(false);
      void labelsQuery.reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : "没有记下标签");
    }
  }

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
      labelId: labelId || null,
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
        <div className="grid grid-cols-2 gap-2">
          <Button type="button" variant={walkIn ? "outline" : "default"} className="w-full rounded-[10px]" onClick={() => setWalkIn(false)}>
            老顾客
          </Button>
          <Button type="button" variant={walkIn ? "default" : "outline"} className="w-full rounded-[10px]" onClick={() => setWalkIn(true)}>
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
          {selected ? (
            <div className="flex min-w-0 items-center justify-between gap-2 rounded-[10px] bg-secondary px-3 py-2">
              <span className="font-medium">{selected.name}</span>
              {appointment ? null : (
                <Button type="button" variant="ghost" onClick={() => { setChosenCustomer(null); setCustomerId(""); }}>
                  换一位
                </Button>
              )}
            </div>
          ) : (
            <div className="grid gap-2">
              <TextInput value={query} onChange={(event) => setQuery(event.target.value)} placeholder="搜名字或手机号" aria-label="搜索顾客" />
              {matches.map((customer) => (
                <button key={customer.id} type="button" className="rounded-[10px] bg-muted px-3 py-2 text-left" onClick={() => { setChosenCustomer(customer); setCustomerId(customer.id); }}>
                  {customer.name}
                  <span className="ml-2 text-sm text-muted-foreground">{customer.phone}</span>
                </button>
              ))}
              <Button type="button" className="h-11 w-full rounded-[10px] bg-[#6e3b3f] text-[#fffaf5] hover:bg-[#6e3b3f]/90" onClick={() => setCustomerOpen(true)}>
                新顾客
              </Button>
            </div>
          )}
        </Field>
      )}
      <Field label="美甲师">
        <div className="grid grid-cols-2 gap-2">
          {active.map((person) => (
            <Button key={person.id} type="button" variant={person.id === technicianId ? "default" : "outline"} className="w-full rounded-[10px]" onClick={() => setTechnicianId(person.id)}>
              {person.name}
            </Button>
          ))}
        </div>
      </Field>
      <div className="grid grid-cols-2 gap-2">
        <Field label="日期" htmlFor="book-date">
          <PickerField id="book-date" type="date" value={date} display={showDate(date)} onChange={setDate} />
        </Field>
        <Field label="开始" htmlFor="book-start">
          <PickerField id="book-start" type="time" value={start} display={showTime(start)} onChange={setStart} />
        </Field>
      </div>
      <div className="grid gap-2">
        {groups.map((group) => (
          <div key={group.name}>
            <p className="mb-1 text-xs text-muted-foreground">{group.name}</p>
            <div className="grid grid-cols-2 gap-2">
              {group.services.map((service) => (
                <Button key={service.id} type="button" variant={picked.includes(service.id) ? "default" : "outline"} className="h-auto min-h-10 w-full rounded-[10px] px-2 py-2 text-center text-sm leading-snug whitespace-normal" onClick={() => toggle(service.id)}>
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
      <div className="rounded-[10px] border border-input bg-secondary/70 px-3 py-3">
        {chosen.length === 0 ? (
          <p className="text-sm text-muted-foreground">先选项目，这里会列出明细和 Total。</p>
        ) : (
          <div className="grid gap-1.5">
            {chosen.map((service) => (
              <div key={service.id} className="flex items-baseline justify-between gap-3 text-sm">
                <span className="min-w-0">{service.name}</span>
                <span className="shrink-0 tabular-nums">{formatRM(amountFor(service))}</span>
              </div>
            ))}
            <p className="mt-1 border-t border-foreground/10 pt-2 text-sm text-muted-foreground">
              大约 {minutes} 分钟{endLabel ? `，到 ${endLabel}` : ""}
            </p>
            <div className="flex items-baseline justify-between">
              <span className="font-medium">Total</span>
              <span className="font-display text-lg tabular-nums">{formatRM(total)}</span>
            </div>
          </div>
        )}
      </div>
      <Field label="标签">
        <div className="grid gap-2">
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant={labelId === "" ? "default" : "outline"} className="rounded-[10px]" onClick={() => setLabelId("")}>
              无标签
            </Button>
            {(labelsQuery.data?.labels ?? []).map((label) => (
              <Button
                key={label.id}
                type="button"
                variant={label.id === labelId ? "default" : "outline"}
                className="rounded-[10px]"
                onClick={() => setLabelId(label.id)}
              >
                <LabelDot color={label.color} />
                {label.name}
              </Button>
            ))}
          </div>
          {addingLabel ? (
            <div className="grid gap-2 rounded-[10px] border border-input p-3">
              <TextInput value={labelName} onChange={(event) => setLabelName(event.target.value)} placeholder="例如 预约 YY" aria-label="新标签" maxLength={16} />
              <div className="flex gap-2">
                {(Object.keys(LABEL_COLORS) as LabelColor[]).map((color) => (
                  <button
                    key={color}
                    type="button"
                    aria-label={color}
                    className={`size-8 rounded-full ${labelColor === color ? "ring-2 ring-foreground ring-offset-2" : ""}`}
                    style={{ backgroundColor: LABEL_COLORS[color] }}
                    onClick={() => setLabelColor(color)}
                  />
                ))}
              </div>
              <Button type="button" variant="outline" className="rounded-[10px]" onClick={() => void createLabel()}>
                添加
              </Button>
            </div>
          ) : (
            <Button type="button" variant="outline" className="rounded-[10px]" onClick={() => setAddingLabel(true)}>
              新标签
            </Button>
          )}
        </div>
      </Field>
      <Field label="状态">
        <div className="grid grid-cols-2 gap-2">
          {(appointment ? (Object.keys(STATUS_LABEL) as AppointmentStatus[]) : (["pending", "confirmed"] as AppointmentStatus[])).map((item) => (
            <Button key={item} type="button" variant={status === item ? "default" : "outline"} className="w-full rounded-[10px]" onClick={() => setStatus(item)}>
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
          setChosenCustomer(customer);
          setCustomerId(customer.id);
        }}
      />
    </form>
  );
}

export function appointmentWhen(appointment: Appointment): string {
  return `${formatTime(appointment.startsAt)}–${formatTime(appointment.endsAt)}`;
}

function LabelDot({ color }: { color: LabelColor }) {
  return <span className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: LABEL_COLORS[color] }} />;
}

function showDate(value: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return "选择日期";
  return `${match[1]}/${match[2]}/${match[3]}`;
}

function showTime(value: string): string {
  return /^\d{2}:\d{2}$/.test(value) ? value : "选择时间";
}

function PickerField({
  id,
  type,
  value,
  display,
  onChange,
}: {
  id: string;
  type: "date" | "time";
  value: string;
  display: string;
  onChange: (value: string) => void;
}) {
  return (
    <div className="relative h-12 min-w-0 overflow-hidden rounded-[10px] border border-input bg-card focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/40">
      <span className="pointer-events-none flex h-full items-center justify-between gap-2 px-3.5 text-base">
        <span className="truncate">{display}</span>
        {type === "date" ? <Calendar className="size-4 shrink-0 text-muted-foreground" /> : <Clock className="size-4 shrink-0 text-muted-foreground" />}
      </span>
      <input
        id={id}
        type={type}
        value={value}
        required
        onChange={(event) => onChange(event.target.value)}
        className="absolute inset-0 z-10 h-full w-full cursor-pointer opacity-0"
      />
    </div>
  );
}
