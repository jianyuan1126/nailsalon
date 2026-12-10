"use client";

import { startTransition, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { api } from "@/lib/api-client";
import { isAdmin } from "@/lib/access";
import { daysUntilBirthday } from "@/lib/birthday";
import { customerPagePath } from "@/lib/customer-page";
import { formatStamp, formatTime, salonToday, zonedClock, zonedDate } from "@/lib/format";
import { formatRM, parseRinggit } from "@/lib/money";
import type { Appointment, CatalogService, Customer, Payment, PayMethod, Technician } from "@/lib/types";
import { CustomerDialog } from "@/components/customer-dialog";
import { useQuery } from "@/components/gate";
import { BigButton, ErrorBlock, Field, LoadingBlock, Money, Panel, TextInput } from "@/components/widgets";
import { Button } from "@/components/ui/button";
import { Banknote, Calendar, Check, Clock, Trash2 } from "lucide-react";

type Session = { role: string };
type Line = {
  localId: string;
  serviceId: string;
  name: string;
  manual: boolean;
  catalogCents: number | null;
  amount: string;
  technicianId: string;
};

export function CheckoutScreen() {
  const params = useSearchParams();
  const customerParam = params.get("customer") ?? "";
  const techParam = params.get("tech") ?? "";
  const appointmentParam = params.get("appointment") ?? "";
  const link = `${customerParam}|${techParam}|${appointmentParam}`;
  const appliedLink = useRef(link);
  const session = useQuery<Session>("/api/session");
  const techsQuery = useQuery<{ technicians: Technician[] }>("/api/technicians");
  const catalog = useQuery<{ services: CatalogService[] }>("/api/services");
  const admin = session.data ? isAdmin(session.data.role) : false;
  const [customerId, setCustomerId] = useState(customerParam);
  const [artistIds, setArtistIds] = useState<string[]>(techParam ? [techParam] : []);
  const [visitDate, setVisitDate] = useState(salonToday());
  const [visitTime, setVisitTime] = useState(() => zonedClock(new Date().toISOString()));
  const [appointmentId, setAppointmentId] = useState(appointmentParam);
  const [lines, setLines] = useState<Line[]>([]);
  const [loadedAppointment, setLoadedAppointment] = useState("");
  const [loose, setLoose] = useState(false);
  const [method, setMethod] = useState<PayMethod | "">("");
  const [query, setQuery] = useState("");
  const [matches, setMatches] = useState<Customer[]>([]);
  const [picked, setPicked] = useState<Customer | null>(null);
  const [matchError, setMatchError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [receipt, setReceipt] = useState<Payment | null>(null);
  const [customerOpen, setCustomerOpen] = useState(false);
  const today = salonToday();
  const openAppointments = useQuery<{ appointments: Appointment[] }>(
    customerId ? `/api/appointments?customer=${customerId}&open=1` : "/api/session",
  );

  const technicians = (techsQuery.data?.technicians ?? []).filter((person) => person.active);
  const services = catalog.data?.services ?? [];
  const fallbackArtist = technicians.find((person) => person.name === "Yuki")?.id || technicians[0]?.id || "";
  const selectedArtists = (artistIds.length > 0 ? artistIds : fallbackArtist ? [fallbackArtist] : []).filter((id) =>
    technicians.some((person) => person.id === id),
  );
  const selectedCustomer = picked?.id === customerId ? picked : null;
  const appointments = useMemo(() => {
    if (!customerId || !openAppointments.data || !("appointments" in openAppointments.data)) return [];
    return openAppointments.data.appointments.slice().sort((a, b) => a.startsAt.localeCompare(b.startsAt));
  }, [customerId, openAppointments.data]);

  useEffect(() => {
    if (link === appliedLink.current) return;
    appliedLink.current = link;
    if (!customerParam && !appointmentParam) return;
    startTransition(() => {
      setCustomerId(customerParam);
      setArtistIds(techParam ? [techParam] : []);
      setAppointmentId(appointmentParam);
      setLoadedAppointment("");
      setLoose(false);
      setLines([]);
      setQuery("");
    });
  }, [link, customerParam, techParam, appointmentParam]);

  useEffect(() => {
    if (!customerId) {
      setPicked(null);
      return;
    }
    let cancelled = false;
    api<{ customer: Customer }>(`/api/customers/${customerId}`)
      .then((result) => {
        if (!cancelled) setPicked(result.customer);
      })
      .catch(() => {
        if (cancelled) return;
        setPicked((current) => (current?.id === customerId ? current : null));
        setMatchError("找不到这位顾客");
      });
    return () => {
      cancelled = true;
    };
  }, [customerId]);

  useEffect(() => {
    if (customerId) return;
    let cancelled = false;
    const handle = setTimeout(() => {
      setMatchError(null);
      api<{ customers: Customer[] }>(customerPagePath(query, null, 8))
        .then((page) => {
          if (!cancelled) setMatches(page.customers);
        })
        .catch((err: unknown) => {
          if (!cancelled) setMatchError(err instanceof Error ? err.message : "没有找到顾客");
        });
    }, query.trim() ? 200 : 0);
    return () => {
      cancelled = true;
      clearTimeout(handle);
    };
  }, [query, customerId]);

  useEffect(() => {
    if (!customerId || loose || appointmentId || !openAppointments.data) return;
    if (appointments.length === 0) return;
    const visit = chooseVisit(appointments);
    startTransition(() => setAppointmentId(visit.id));
  }, [customerId, loose, appointmentId, appointments, openAppointments.data]);

  useEffect(() => {
    if (!appointmentId || appointmentId === loadedAppointment) return;
    const appointment = appointments.find((item) => item.id === appointmentId);
    if (!appointment) return;
    startTransition(() => {
      setArtistIds([appointment.technicianId]);
      setLines(linesFrom(appointment));
      setVisitDate(zonedDate(appointment.startsAt));
      setVisitTime(zonedClock(appointment.startsAt));
      setLoadedAppointment(appointmentId);
    });
  }, [appointmentId, appointments, loadedAppointment]);

  const subtotal = lines.filter((line) => !line.manual).reduce((sum, line) => sum + (parseRinggit(line.amount) ?? line.catalogCents ?? 0), 0);
  const charges = lines.filter((line) => line.manual).reduce((sum, line) => sum + (parseRinggit(line.amount) ?? 0), 0);
  const total = subtotal + charges;
  const groups = useMemo(() => {
    const names = [...new Set(services.map((service) => service.categoryName))];
    return names.map((name) => ({ name, services: services.filter((service) => service.categoryName === name && !service.manualPrice) }));
  }, [services]);
  const manuals = services.filter((service) => service.manualPrice);

  if ((techsQuery.loading && !techsQuery.data) || (catalog.loading && !catalog.data)) {
    return <LoadingBlock />;
  }
  if (techsQuery.error || catalog.error) {
    return <ErrorBlock message={techsQuery.error ?? catalog.error ?? "没有打开收银"} onRetry={() => void techsQuery.reload()} />;
  }

  function toggleService(service: CatalogService) {
    setLines((current) => {
      if (current.some((line) => line.serviceId === service.id)) {
        return current.filter((line) => line.serviceId !== service.id);
      }
      return [
        ...current,
        {
          localId: crypto.randomUUID(),
          serviceId: service.id,
          name: service.name,
          manual: service.manualPrice,
          catalogCents: service.priceCents,
          amount: service.priceCents == null ? "" : String(service.priceCents / 100),
          technicianId: selectedArtists[0] ?? "",
        },
      ];
    });
  }

  function reset() {
    setLines([]);
    setMethod("");
    setReceipt(null);
    setError(null);
    setCustomerId("");
    setQuery("");
    setAppointmentId("");
    setLoadedAppointment("");
    setLoose(false);
    setArtistIds([]);
    setVisitDate(salonToday());
    setVisitTime(zonedClock(new Date().toISOString()));
  }

  function toggleArtist(id: string) {
    const current = selectedArtists;
    if (current.includes(id)) {
      if (current.length === 1) return;
      const next = current.filter((artist) => artist !== id);
      const fallback = next[0] ?? "";
      setArtistIds(next);
      setLines((rows) => rows.map((line) => (line.technicianId === id ? { ...line, technicianId: fallback } : line)));
      return;
    }
    setArtistIds([...current, id]);
  }

  async function charge() {
    const owners = lines.map((line) => (selectedArtists.length === 1 ? selectedArtists[0] : line.technicianId));
    if (!selectedCustomer || selectedArtists.length === 0 || !visitDate || !visitTime || !method || total <= 0) return;
    if (owners.some((owner) => !owner || !selectedArtists.includes(owner))) return;
    setSaving(true);
    setError(null);
    try {
      const result = await api<{ payment: Payment }>("/api/payments", {
        method: "POST",
        body: JSON.stringify({
          customerId: selectedCustomer.id,
          technicianId: selectedArtists[0],
          appointmentId: appointmentId || null,
          date: visitDate,
          time: visitTime,
          method,
          items: lines.map((line, index) => {
            const amount = parseRinggit(line.amount);
            const technicianId = owners[index];
            if (line.manual || (admin && amount && amount !== line.catalogCents)) {
              return { serviceId: line.serviceId, technicianId, amountCents: amount ?? undefined };
            }
            if (line.catalogCents != null && amount === line.catalogCents) return { serviceId: line.serviceId, technicianId, amountCents: amount };
            return { serviceId: line.serviceId, technicianId, amountCents: amount ?? undefined };
          }),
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
      <div className="paid-screen grid gap-5">
        <div className="relative grid justify-items-center gap-3 py-2">
          {FIREWORKS.map((spark) => (
            <span
              key={`${spark.x}-${spark.y}-${spark.delay}`}
              className="paid-spark"
              style={{ "--x": spark.x, "--y": spark.y, background: spark.color, animationDelay: spark.delay } as React.CSSProperties}
            />
          ))}
          <span className="paid-pop grid size-16 place-items-center rounded-full bg-primary text-primary-foreground shadow-lg">
            <Check className="size-8" />
          </span>
          <h1 className="paid-rise font-heading text-4xl">收好了</h1>
        </div>
        <Panel className="paid-rise">
          <p className="text-sm text-muted-foreground">
            {formatStamp(receipt.paidAt)} · {receipt.customerName} · {receipt.method === "cash" ? "CASH" : "TNG"}
          </p>
          <Money cents={receipt.totalCents} className="paid-amount mt-2 block text-5xl" />
          <div className="mt-4 grid gap-3 text-sm">
            {groupByArtist(receipt.items).map((group) => (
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
          <p className="mt-3 text-sm text-muted-foreground">
            项目 {formatRM(receipt.subtotalCents)} · 附加 {formatRM(receipt.chargesCents)}
          </p>
        </Panel>
        <BigButton className="paid-rise rounded-[10px]" onClick={reset}>再收一笔</BigButton>
      </div>
    );
  }

  const unassigned = selectedArtists.length > 1 && lines.some((line) => !selectedArtists.includes(line.technicianId));
  const missing = [
    !selectedCustomer ? "顾客" : null,
    !visitDate || !visitTime ? "日期和时间" : null,
    total <= 0 ? "项目" : null,
    unassigned ? "项目的美甲师" : null,
    !method ? "付款方式" : null,
  ].filter(Boolean);

  return (
    <div className="grid gap-5 pb-28">
      <header>
        <h1 className="font-heading text-4xl">收银</h1>
        <p className="mt-1 text-sm text-muted-foreground">选顾客，带上预约里的项目，或直接收银、不挂到某一场预约。</p>
      </header>
      <Panel className="grid gap-3">
        <Field label="顾客">
          {selectedCustomer ? (
            <div className="flex items-center justify-between gap-3 rounded-2xl bg-secondary px-3 py-2">
              <span>
                <span className="block font-medium">{selectedCustomer.name}</span>
                <span className="text-sm text-muted-foreground">{selectedCustomer.phone}</span>
              </span>
              <Button type="button" variant="ghost" onClick={() => { setCustomerId(""); setAppointmentId(""); setLoadedAppointment(""); setLines([]); setLoose(false); }}>
                换一位
              </Button>
            </div>
          ) : customerId ? (
            <p className="rounded-2xl bg-secondary px-3 py-2 text-sm text-muted-foreground">{matchError ?? "正在读取顾客…"}</p>
          ) : (
            <div className="grid gap-2">
              <TextInput value={query} onChange={(event) => setQuery(event.target.value)} placeholder="搜名字或手机号" aria-label="搜索顾客" />
              {matches.map((customer) => (
                <button key={customer.id} type="button" className="rounded-2xl bg-muted px-3 py-2 text-left" onClick={() => { setPicked(customer); setLoose(false); setAppointmentId(""); setLoadedAppointment(""); setLines([]); setCustomerId(customer.id); }}>
                  <span className="block font-medium">{customer.name}</span>
                  <span className="text-sm text-muted-foreground">{customer.phone}</span>
                </button>
              ))}
              {matchError ? <p className="text-sm text-destructive">{matchError}</p> : null}
              <Button type="button" className="h-11 w-full rounded-[10px] bg-[#6e3b3f] text-[#fffaf5] hover:bg-[#6e3b3f]/90" onClick={() => setCustomerOpen(true)}>
                新顾客
              </Button>
            </div>
          )}
        </Field>
        {selectedCustomer && selectedCustomer.birthMonth && selectedCustomer.birthDay && daysUntilBirthday(selectedCustomer.birthMonth, selectedCustomer.birthDay, today) <= 30 ? (
          <p className="text-sm text-primary">
            {daysUntilBirthday(selectedCustomer.birthMonth, selectedCustomer.birthDay, today) === 0
              ? "今天是这位顾客的生日。"
              : `还有 ${daysUntilBirthday(selectedCustomer.birthMonth, selectedCustomer.birthDay, today)} 天生日。`}
          </p>
        ) : null}
        {selectedCustomer ? (
          <Field label="预约">
            <div className="flex min-w-0 flex-col gap-2">
              <Button type="button" variant={appointmentId === "" ? "default" : "outline"} className="h-auto max-w-full shrink self-start whitespace-normal rounded-full px-3 py-2" onClick={() => { setLoose(true); setAppointmentId(""); setLoadedAppointment(""); }}>
                不挂预约
              </Button>
              {appointments.map((appointment) => (
                <Button key={appointment.id} type="button" variant={appointmentId === appointment.id ? "default" : "outline"} className="h-auto max-w-full shrink whitespace-normal rounded-2xl px-3 py-2 text-left leading-5" onClick={() => { setLoose(false); setAppointmentId(appointment.id); }}>
                  {zonedDate(appointment.startsAt)} {formatTime(appointment.startsAt)} {appointment.technicianName}
                  {appointment.services.length > 0 ? ` · ${appointment.services.map((service) => service.name).join("、")}` : ""}
                </Button>
              ))}
            </div>
          </Field>
        ) : null}
        <div className="grid grid-cols-2 gap-3">
          <Field label="日期" htmlFor="visit-date">
            <PickerField id="visit-date" type="date" value={visitDate} display={showDate(visitDate)} onChange={setVisitDate} />
          </Field>
          <Field label="时间" htmlFor="visit-time">
            <PickerField id="visit-time" type="time" value={visitTime} display={showTime(visitTime)} onChange={setVisitTime} />
          </Field>
        </div>
        <Field label="美甲师">
          <div className="flex flex-wrap gap-2">
            {technicians.map((person) => (
              <Button key={person.id} type="button" variant={selectedArtists.includes(person.id) ? "default" : "outline"} aria-pressed={selectedArtists.includes(person.id)} className="h-11 rounded-full px-4" onClick={() => toggleArtist(person.id)}>
                {person.name}
              </Button>
            ))}
          </div>
        </Field>
      </Panel>
      <Panel className="grid gap-3">
        {groups.map((group) => (
          <div key={group.name}>
            <p className="mb-2 text-xs text-muted-foreground">{group.name}</p>
            <div className="flex flex-wrap gap-2">
              {group.services.map((service) => {
                const selected = lines.some((line) => line.serviceId === service.id);
                return (
                  <Button
                    key={service.id}
                    type="button"
                    variant={selected ? "default" : "outline"}
                    aria-pressed={selected}
                    className="rounded-full"
                    onClick={() => toggleService(service)}
                  >
                    {service.name} {formatRM(service.priceCents ?? 0)}
                  </Button>
                );
              })}
            </div>
          </div>
        ))}
        <div className="flex flex-wrap gap-2">
          {manuals.map((service) => {
            const selected = lines.some((line) => line.serviceId === service.id);
            return (
              <Button
                key={service.id}
                type="button"
                variant={selected ? "default" : "secondary"}
                aria-pressed={selected}
                className="rounded-full"
                onClick={() => toggleService(service)}
              >
                {service.name}
              </Button>
            );
          })}
        </div>
        {lines.length === 0 ? <p className="text-sm text-muted-foreground">还没有项目。</p> : null}
        {lines.map((line) => (
          <div key={line.localId} className="grid gap-2 rounded-2xl bg-primary/10 px-3 py-2">
            <div className="flex items-center gap-2">
              <span className="flex-1 text-sm font-medium">{line.name}</span>
              {line.manual || admin ? (
                <TextInput
                  className="max-w-28"
                  aria-label={`${line.name}价格`}
                  value={line.amount}
                  onChange={(event) => setLines((current) => current.map((item) => (item.localId === line.localId ? { ...item, amount: event.target.value } : item)))}
                />
              ) : (
                <span className="text-sm">{formatRM(line.catalogCents ?? 0)}</span>
              )}
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label={`去掉${line.name}`}
                onClick={() => setLines((current) => current.filter((item) => item.localId !== line.localId))}
              >
                <Trash2 />
              </Button>
            </div>
            {selectedArtists.length > 1 ? (
              <div className="flex flex-wrap gap-2">
                {selectedArtists.map((id) => {
                  const person = technicians.find((artist) => artist.id === id);
                  return (
                    <Button
                      key={id}
                      type="button"
                      variant={line.technicianId === id ? "default" : "outline"}
                      aria-pressed={line.technicianId === id}
                      className="h-8 rounded-full px-3 text-xs"
                      onClick={() => setLines((current) => current.map((item) => (item.localId === line.localId ? { ...item, technicianId: id } : item)))}
                    >
                      {person?.name ?? "美甲师"}
                    </Button>
                  );
                })}
              </div>
            ) : null}
          </div>
        ))}
        <div className="flex flex-wrap items-baseline justify-between gap-2 text-sm">
          <span>项目 {formatRM(subtotal)}</span>
          <span>附加 {formatRM(charges)}</span>
          <span className="font-heading text-xl">Total {formatRM(total)}</span>
        </div>
      </Panel>
      <div className="grid grid-cols-2 gap-3">
        <Button type="button" variant={method === "cash" ? "default" : "outline"} className={`h-16 justify-start gap-3 rounded-[1.25rem] px-4 text-base ${method === "cash" ? "bg-primary hover:bg-primary" : "bg-card hover:bg-card"}`} onClick={() => setMethod("cash")}>
          <span className="grid size-9 place-items-center rounded-xl bg-[#1f7a4d] text-white">
            <Banknote className="size-5" />
          </span>
          CASH
        </Button>
        <Button type="button" variant={method === "tng" ? "default" : "outline"} className={`h-16 justify-start gap-3 rounded-[1.25rem] px-4 text-base ${method === "tng" ? "bg-primary hover:bg-primary" : "bg-card hover:bg-card"}`} onClick={() => setMethod("tng")}>
          <TngIcon className="size-9" />
          TNG
        </Button>
      </div>
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
      {missing.length > 0 ? <p className="text-sm text-muted-foreground">还差 {missing.join("、")}</p> : null}
      <BigButton disabled={saving || missing.length > 0} onClick={() => void charge()}>
        {saving ? "正在收下…" : `收下 ${formatRM(total)}`}
      </BigButton>
      <CustomerDialog open={customerOpen} onOpenChange={setCustomerOpen} onSaved={(customer) => { setPicked(customer); setLoose(false); setAppointmentId(""); setLoadedAppointment(""); setLines([]); setCustomerId(customer.id); }} />
    </div>
  );
}

const FIREWORKS = [
  { x: "0px", y: "-86px", color: "#e2b15a", delay: "0s" },
  { x: "48px", y: "-72px", color: "#b76e79", delay: "0.02s" },
  { x: "78px", y: "-36px", color: "#fffaf5", delay: "0.04s" },
  { x: "84px", y: "8px", color: "#6aa7d8", delay: "0.06s" },
  { x: "62px", y: "52px", color: "#e2b15a", delay: "0.08s" },
  { x: "18px", y: "78px", color: "#b76e79", delay: "0.1s" },
  { x: "-28px", y: "74px", color: "#fffaf5", delay: "0.05s" },
  { x: "-66px", y: "46px", color: "#6aa7d8", delay: "0.07s" },
  { x: "-84px", y: "4px", color: "#e2b15a", delay: "0.03s" },
  { x: "-74px", y: "-40px", color: "#b76e79", delay: "0.09s" },
  { x: "-42px", y: "-74px", color: "#6aa7d8", delay: "0.06s" },
  { x: "22px", y: "-48px", color: "#fffaf5", delay: "0.28s" },
  { x: "56px", y: "-12px", color: "#e2b15a", delay: "0.32s" },
  { x: "36px", y: "36px", color: "#b76e79", delay: "0.3s" },
  { x: "-16px", y: "48px", color: "#6aa7d8", delay: "0.34s" },
  { x: "-52px", y: "8px", color: "#fffaf5", delay: "0.31s" },
  { x: "-40px", y: "-36px", color: "#e2b15a", delay: "0.36s" },
];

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

function linesFrom(appointment: Appointment): Line[] {
  return appointment.services
    .filter((line) => line.serviceId)
    .map((line) => ({
      localId: crypto.randomUUID(),
      serviceId: line.serviceId as string,
      name: line.name,
      manual: line.manualPrice,
      catalogCents: line.priceCents,
      amount: line.priceCents == null ? "" : String(line.priceCents / 100),
      technicianId: appointment.technicianId,
    }));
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

function chooseVisit(list: Appointment[]): Appointment {
  const now = Date.now();
  const at = (value: string) => Date.parse(value);
  const current = list.find((item) => at(item.startsAt) <= now && at(item.endsAt) > now);
  if (current) return current;
  const started = list.filter((item) => at(item.startsAt) <= now).sort((a, b) => at(b.startsAt) - at(a.startsAt));
  if (started[0]) return started[0];
  return [...list].sort((a, b) => at(a.startsAt) - at(b.startsAt))[0];
}

function TngIcon({ className }: { className?: string }) {
  return (
    <span className={`relative size-11 shrink-0 overflow-hidden rounded-[10px] ${className ?? ""}`}>
      <img src="/tng-ewallet.png" alt="" className="absolute max-w-none" style={{ width: "215%", height: "auto", left: "-55%", top: "-24%" }} />
    </span>
  );
}
