"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { api } from "@/lib/api-client";
import { combineZoned, dayParts, formatTime, minutesToClock, salonToday, zonedClock, zonedDate } from "@/lib/format";
import { SALON_TZ } from "@/lib/format";
import type { Appointment, Customer, Technician } from "@/lib/types";
import { CustomerDialog } from "@/components/customer-dialog";
import { useQuery } from "@/components/gate";
import { BigButton, controlClass, EmptyState, ErrorBlock, Field, LoadingBlock, PageHeading, Panel, TextInput } from "@/components/widgets";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";

const STATUS: Record<Appointment["status"], string> = {
  booked: "已预约",
  done: "已完成",
  cancelled: "已取消",
};

export function BookScreen() {
  const today = salonToday();
  const [date, setDate] = useState(today);
  const days = useMemo(() => Array.from({ length: 7 }, (_, index) => addIso(today, index)), [today]);
  const query = useQuery<{ date: string; appointments: Appointment[] }>(`/api/appointments?date=${date}`);
  const customersQuery = useQuery<{ customers: Customer[] }>("/api/customers");
  const techsQuery = useQuery<{ technicians: Technician[] }>("/api/technicians");
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Appointment | null>(null);
  const [customerOpen, setCustomerOpen] = useState(false);

  if (
    (query.loading && !query.data) ||
    (customersQuery.loading && !customersQuery.data) ||
    (techsQuery.loading && !techsQuery.data)
  ) {
    return <LoadingBlock />;
  }
  if (query.error || !query.data) return <ErrorBlock message={query.error ?? "没有读到预约"} onRetry={() => void query.reload()} />;

  const customers = customersQuery.data?.customers ?? [];
  const technicians = techsQuery.data?.technicians ?? [];
  const appointments = query.data.appointments;

  return (
    <div className="grid gap-5">
      <PageHeading
        title="预约"
        action={
          <BigButton
            onClick={() => {
              setEditing(null);
              setOpen(true);
            }}
          >
            新预约
          </BigButton>
        }
      />
      <div className="flex gap-2 overflow-x-auto pb-1">
        {days.map((day) => {
          const parts = dayParts(day);
          const on = day === date;
          return (
            <button
              key={day}
              type="button"
              onClick={() => setDate(day)}
              className={`grid min-w-14 place-items-center rounded-2xl px-3 py-2 ${on ? "bg-primary text-primary-foreground" : "bg-card ring-1 ring-foreground/5"}`}
            >
              <span className="text-xs">{parts.week}</span>
              <span className="font-display text-2xl leading-none">{parts.day}</span>
            </button>
          );
        })}
      </div>
      <TextInput type="date" aria-label="跳到某一天" value={date} onChange={(event) => setDate(event.target.value)} className="max-w-48" />

      {appointments.length === 0 ? (
        <EmptyState title="这一天还没有预约" body="记下顾客、美甲师和时间。做完可以直接去收银。" />
      ) : (
        <div className="grid gap-3">
          {appointments.map((appointment) => (
            <Panel key={appointment.id} className={appointment.status === "cancelled" ? "opacity-60" : ""}>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="font-display text-2xl leading-none">
                    {formatTime(appointment.startsAt)}–{formatTime(appointment.endsAt)}
                  </p>
                  <p className="mt-2 font-medium">{appointment.customerName}</p>
                  <p className="text-sm text-muted-foreground">
                    {appointment.technicianName} · {STATUS[appointment.status]}
                    {appointment.note ? ` · ${appointment.note}` : ""}
                  </p>
                  <a className="text-sm underline underline-offset-2" href={`tel:${appointment.customerPhone}`}>
                    {appointment.customerPhone}
                  </a>
                </div>
              </div>
              {appointment.status === "booked" ? (
                <div className="mt-3 flex flex-wrap gap-2">
                  <Button
                    variant="outline"
                    className="rounded-full"
                    onClick={() => {
                      setEditing(appointment);
                      setOpen(true);
                    }}
                  >
                    改时间
                  </Button>
                  <Button variant="outline" className="rounded-full" onClick={() => void patch(appointment.id, { status: "done" }, query.reload)}>
                    完成
                  </Button>
                  <Button variant="ghost" className="rounded-full" onClick={() => void patch(appointment.id, { status: "cancelled" }, query.reload)}>
                    取消
                  </Button>
                  <Link
                    href={`/checkout?customer=${appointment.customerId}&tech=${appointment.technicianId}&appointment=${appointment.id}`}
                    className="inline-flex h-8 items-center rounded-full bg-primary px-3 text-sm text-primary-foreground"
                  >
                    去收银
                  </Link>
                </div>
              ) : null}
            </Panel>
          ))}
        </div>
      )}

      <AppointmentDialog
        open={open}
        onOpenChange={setOpen}
        date={date}
        editing={editing}
        customers={customers}
        technicians={technicians.filter((person) => person.active)}
        appointments={appointments}
        onNeedCustomer={() => setCustomerOpen(true)}
        onSaved={() => void query.reload()}
      />
      <CustomerDialog
        open={customerOpen}
        onOpenChange={setCustomerOpen}
        onSaved={() => void customersQuery.reload()}
      />
    </div>
  );
}

function AppointmentDialog({
  open,
  onOpenChange,
  date,
  editing,
  customers,
  technicians,
  appointments,
  onNeedCustomer,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  date: string;
  editing: Appointment | null;
  customers: Customer[];
  technicians: Technician[];
  appointments: Appointment[];
  onNeedCustomer: () => void;
  onSaved: () => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{editing ? "改预约" : "新预约"}</DialogTitle>
          <DialogDescription>记下谁来、哪一位美甲师、从几点到几点。</DialogDescription>
        </DialogHeader>
        {open ? (
          <AppointmentForm
            key={editing?.id ?? `new-${date}`}
            date={editing ? zonedDate(editing.startsAt) : date}
            editing={editing}
            customers={customers}
            technicians={technicians}
            appointments={appointments}
            onNeedCustomer={onNeedCustomer}
            onDone={() => {
              onOpenChange(false);
              onSaved();
            }}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

function AppointmentForm({
  date,
  editing,
  customers,
  technicians,
  appointments,
  onNeedCustomer,
  onDone,
}: {
  date: string;
  editing: Appointment | null;
  customers: Customer[];
  technicians: Technician[];
  appointments: Appointment[];
  onNeedCustomer: () => void;
  onDone: () => void;
}) {
  const defaults = editing
    ? { start: zonedClock(editing.startsAt), end: zonedClock(editing.endsAt) }
    : defaultTimes(date);
  const [customerId, setCustomerId] = useState(editing?.customerId ?? "");
  const [technicianId, setTechnicianId] = useState(
    editing?.technicianId ?? technicians.find((person) => person.name === "Yuki")?.id ?? technicians[0]?.id ?? "",
  );
  const [day, setDay] = useState(date);
  const [start, setStart] = useState(defaults.start);
  const [end, setEnd] = useState(defaults.end);
  const [note, setNote] = useState(editing?.note ?? "");
  const [query, setQuery] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const selected = customers.find((customer) => customer.id === customerId);
  const filtered = customers
    .filter((customer) => `${customer.name} ${customer.phone}`.toLowerCase().includes(query.trim().toLowerCase()))
    .slice(0, 6);
  const startIso = combineZoned(day, start);
  const endIso = combineZoned(day, end);
  const overlap = appointments.filter((appointment) => {
    if (appointment.status === "cancelled" || appointment.technicianId !== technicianId) return false;
    if (editing && appointment.id === editing.id) return false;
    if (!startIso || !endIso) return false;
    return new Date(appointment.startsAt) < new Date(endIso) && new Date(appointment.endsAt) > new Date(startIso);
  });

  async function save() {
    setSaving(true);
    setError(null);
    try {
      const payload = { customerId, technicianId, date: day, start, end, note };
      if (editing) {
        await api(`/api/appointments/${editing.id}`, { method: "PATCH", body: JSON.stringify(payload) });
      } else {
        await api("/api/appointments", { method: "POST", body: JSON.stringify(payload) });
      }
      onDone();
    } catch (err) {
      setError(err instanceof Error ? err.message : "没有记下");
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
      <Field label="顾客">
        {selected ? (
          <div className="flex items-center justify-between rounded-2xl bg-secondary px-3 py-2">
            <span>{selected.name}</span>
            <Button type="button" variant="ghost" onClick={() => setCustomerId("")}>
              换一位
            </Button>
          </div>
        ) : (
          <div className="grid gap-2">
            <TextInput value={query} onChange={(event) => setQuery(event.target.value)} placeholder="搜名字或手机号" />
            {filtered.map((customer) => (
              <button
                key={customer.id}
                type="button"
                className="rounded-2xl bg-muted px-3 py-2 text-left text-sm"
                onClick={() => setCustomerId(customer.id)}
              >
                {customer.name} · {customer.phone}
              </button>
            ))}
            <Button type="button" variant="outline" className="rounded-full" onClick={onNeedCustomer}>
              新顾客
            </Button>
          </div>
        )}
      </Field>
      <Field label="美甲师">
        <div className="flex flex-wrap gap-2">
          {technicians.map((person) => (
            <Button
              key={person.id}
              type="button"
              variant={person.id === technicianId ? "default" : "outline"}
              className="h-10 rounded-full"
              aria-pressed={person.id === technicianId}
              onClick={() => setTechnicianId(person.id)}
            >
              {person.name}
            </Button>
          ))}
        </div>
      </Field>
      <Field label="日期" htmlFor="appt-date">
        <input id="appt-date" type="date" className={controlClass} value={day} onChange={(event) => setDay(event.target.value)} required />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="开始" htmlFor="appt-start">
          <input id="appt-start" type="time" className={controlClass} value={start} onChange={(event) => setStart(event.target.value)} required />
        </Field>
        <Field label="结束" htmlFor="appt-end">
          <input id="appt-end" type="time" className={controlClass} value={end} onChange={(event) => setEnd(event.target.value)} required />
        </Field>
      </div>
      <Field label="备注" htmlFor="appt-note" hint="例如 Gel Mani，可以留空">
        <TextInput id="appt-note" value={note} onChange={(event) => setNote(event.target.value)} maxLength={200} />
      </Field>
      {overlap.length > 0 ? (
        <p className="rounded-2xl bg-accent px-3 py-2 text-sm text-accent-foreground">
          {overlap[0].technicianName} 这个时段已有预约（{formatTime(overlap[0].startsAt)}–{formatTime(overlap[0].endsAt)}）。仍可保存。
        </p>
      ) : null}
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
      <BigButton type="submit" disabled={saving || !customerId || !technicianId}>
        {saving ? "正在保存…" : "保存预约"}
      </BigButton>
    </form>
  );
}

async function patch(id: string, body: { status: Appointment["status"] }, reload: () => Promise<void>) {
  await api(`/api/appointments/${id}`, { method: "PATCH", body: JSON.stringify(body) });
  await reload();
}

function addIso(iso: string, days: number): string {
  const [year, month, date] = iso.split("-").map(Number);
  const next = new Date(Date.UTC(year, month - 1, date + days));
  return `${next.getUTCFullYear()}-${String(next.getUTCMonth() + 1).padStart(2, "0")}-${String(next.getUTCDate()).padStart(2, "0")}`;
}

function defaultTimes(date: string): { start: string; end: string } {
  if (date !== salonToday()) return { start: "11:00", end: "12:30" };
  const hour = Number(
    new Intl.DateTimeFormat("en-GB", { timeZone: SALON_TZ, hour: "2-digit", hourCycle: "h23" }).format(new Date()),
  );
  const startMin = Math.min(20 * 60, Math.max(10 * 60, (hour + 1) * 60));
  const endMin = Math.min(21 * 60 + 30, startMin + 90);
  return { start: minutesToClock(startMin), end: minutesToClock(Math.max(endMin, startMin + 30)) };
}
