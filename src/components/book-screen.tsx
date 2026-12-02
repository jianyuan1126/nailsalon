"use client";

import { useMemo, useState } from "react";
import { addDays, monthStart, salonToday, weekStart, zonedClock, zonedDate } from "@/lib/format";
import type { Appointment, CatalogService, StaffLeave, Technician } from "@/lib/types";
import { BookingDialog } from "@/components/booking-dialog";
import { useQuery } from "@/components/gate";
import { BigButton, ErrorBlock, LoadingBlock, PageHeading } from "@/components/widgets";
import { Button } from "@/components/ui/button";

const WEEKDAYS = ["一", "二", "三", "四", "五", "六", "日"];

export function BookScreen() {
  const today = salonToday();
  const [date, setDate] = useState(today);
  const [pickedDay, setPickedDay] = useState(today);
  const [technicianId, setTechnicianId] = useState("");
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Appointment | null>(null);
  const [slot, setSlot] = useState<{ date: string; start: string; technicianId: string } | null>(null);

  const range = useMemo(() => {
    const start = weekStart(monthStart(date));
    return { from: start, to: addDays(start, 42) };
  }, [date]);

  const book = useQuery<{ appointments: Appointment[]; leave: StaffLeave[] }>(
    `/api/appointments?from=${range.from}&to=${range.to}`,
  );
  const techs = useQuery<{ technicians: Technician[] }>("/api/technicians");
  const catalog = useQuery<{ services: CatalogService[] }>("/api/services");

  if ((book.loading && !book.data) || (techs.loading && !techs.data) || (catalog.loading && !catalog.data)) {
    return <LoadingBlock />;
  }
  if (book.error || !book.data || techs.error || !techs.data || catalog.error || !catalog.data) {
    return (
      <ErrorBlock
        message={book.error ?? techs.error ?? catalog.error ?? "没有读到预约"}
        onRetry={() => {
          void book.reload();
          void techs.reload();
          void catalog.reload();
        }}
      />
    );
  }

  const technicians = techs.data.technicians.filter((person) => person.active);
  const appointments = book.data.appointments
    .filter((appointment) => technicianId === "" || appointment.technicianId === technicianId)
    .slice()
    .sort((a, b) => a.startsAt.localeCompare(b.startsAt));
  const staffId = technicianId || technicians[0]?.id || "";
  const picked = appointments.filter(
    (appointment) => zonedDate(appointment.startsAt) === pickedDay && appointment.status !== "cancelled",
  );

  function bookAt(day: string) {
    setEditing(null);
    setSlot({ date: day, start: "10:00", technicianId: staffId });
    setOpen(true);
  }

  function edit(appointment: Appointment) {
    setSlot(null);
    setEditing(appointment);
    setOpen(true);
  }

  return (
    <div className="grid gap-4">
      <PageHeading
        title="预约"
        action={
          <BigButton onClick={() => bookAt(date.startsWith(monthKey(date)) ? date : monthStart(date))}>新预约</BigButton>
        }
      />
      <select
        aria-label="月份"
        className="select-chevron h-10 w-fit appearance-none rounded-[10px] border border-input bg-card bg-[image:var(--select-chevron)] bg-no-repeat bg-[length:1rem] bg-[position:right_0.7rem_center] py-0 pr-9 pl-4 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/40"
        value={monthStart(date)}
        onChange={(event) => {
          setDate(event.target.value);
          setPickedDay(event.target.value);
        }}
      >
        {upcomingMonths(today).map((month) => (
          <option key={month} value={month}>
            {monthChip(month)}
          </option>
        ))}
      </select>
      <div className="flex gap-2 overflow-x-auto pb-1">
        <Button variant={technicianId === "" ? "secondary" : "outline"} className="rounded-full" onClick={() => setTechnicianId("")}>
          全部
        </Button>
        {technicians.map((person) => (
          <Button
            key={person.id}
            variant={technicianId === person.id ? "secondary" : "outline"}
            className="rounded-full"
            onClick={() => setTechnicianId(person.id)}
          >
            {person.name}
          </Button>
        ))}
      </div>
      <section className="grid gap-2">
        <h2 className="font-heading text-xl">
          {Number(pickedDay.slice(5, 7))}月{Number(pickedDay.slice(8))}日
          {pickedDay === today ? " · 今天" : ""}
        </h2>
        {picked.length === 0 ? <p className="text-sm text-muted-foreground">这一天没有预约。</p> : null}
        {picked.map((appointment) => {
          const work = appointment.services.map((service) => service.name).join("、");
          return (
            <button
              key={appointment.id}
              type="button"
              onClick={() => edit(appointment)}
              className="flex flex-wrap items-baseline gap-x-3 gap-y-1 rounded-2xl bg-card px-3 py-2 text-left text-sm ring-1 ring-foreground/5"
            >
              <span className="tabular-nums">
                {zonedClock(appointment.startsAt)}–{zonedClock(appointment.endsAt)}
              </span>
              <span className="font-medium">{appointment.customerName}</span>
              <span className="text-muted-foreground">{appointment.technicianName}</span>
              <span className="min-w-0 flex-1">{work || "未选项目"}</span>
            </button>
          );
        })}
      </section>
      <MonthGrid today={today} anchor={date} pickedDay={pickedDay} appointments={appointments} onSelect={setPickedDay} />
      <BookingDialog
        open={open}
        onOpenChange={setOpen}
        technicians={techs.data.technicians}
        services={catalog.data.services}
        initial={slot}
        appointment={editing}
        onSaved={() => void book.reload()}
      />
    </div>
  );
}

function MonthGrid({
  today,
  anchor,
  pickedDay,
  appointments,
  onSelect,
}: {
  today: string;
  anchor: string;
  pickedDay: string;
  appointments: Appointment[];
  onSelect: (date: string) => void;
}) {
  const start = weekStart(monthStart(anchor));
  const days = Array.from({ length: 42 }, (_, index) => addDays(start, index));
  const month = anchor.slice(0, 7);
  return (
    <div className="grid h-[calc(100svh-22rem)] min-h-[24rem] grid-cols-7 grid-rows-[auto_repeat(6,minmax(0,1fr))] gap-1">
      {WEEKDAYS.map((label) => (
        <div key={label} className="px-1 text-center text-xs text-muted-foreground">
          {label}
        </div>
      ))}
      {days.map((day) => {
        const rows = appointments.filter(
          (appointment) => zonedDate(appointment.startsAt) === day && appointment.status !== "cancelled",
        );
        const inMonth = day.startsWith(month);
        return (
          <button
            key={day}
            type="button"
            onClick={() => onSelect(day)}
            aria-label={`${Number(day.slice(5, 7))}月${Number(day.slice(8))}日，${rows.length}场预约`}
            className={`flex min-h-0 flex-col overflow-hidden rounded-[10px] px-1.5 py-1 text-left ${
              inMonth ? "bg-card" : "bg-muted/40 text-muted-foreground"
            } ${day === pickedDay ? "ring-2 ring-primary" : day === today ? "ring-1 ring-primary" : ""}`}
          >
            <span className="text-sm leading-5">{Number(day.slice(8))}</span>
            <span className="mt-0.5 grid gap-0.5">
              {rows.map((appointment) => {
                const work = appointment.services.map((service) => service.name).join("、");
                return (
                  <span key={appointment.id} className="truncate rounded-md bg-primary/10 px-1 text-[11px] leading-4">
                    {zonedClock(appointment.startsAt)} {work || "未选项目"}
                  </span>
                );
              })}
            </span>
          </button>
        );
      })}
    </div>
  );
}

function monthKey(iso: string): string {
  return iso.slice(0, 7);
}

function monthChip(iso: string): string {
  const [year, month] = iso.split("-");
  return `${Number(month)}月 ${year}`;
}

function upcomingMonths(today: string): string[] {
  const start = monthStart(today);
  return Array.from({ length: 12 }, (_, index) => shiftMonth(start, index));
}

function shiftMonth(iso: string, direction: number): string {
  const [year, month] = iso.split("-").map(Number);
  const next = new Date(Date.UTC(year, month - 1 + direction, 1));
  return `${next.getUTCFullYear()}-${String(next.getUTCMonth() + 1).padStart(2, "0")}-01`;
}
