"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { addDays, monthStart, salonToday, weekStart, zonedClock, zonedDate } from "@/lib/format";
import type { Appointment, BookmarkMark, CatalogService, StaffLeave, Technician } from "@/lib/types";
import { BOOKMARK_COLORS, LABEL_COLORS } from "@/lib/label-colors";
import { isAdmin } from "@/lib/access";
import { api } from "@/lib/api-client";
import { BookingDialog } from "@/components/booking-dialog";
import { SwipeEdit } from "@/components/swipe-edit";
import { BookmarkDialog } from "@/components/bookmark-dialog";
import { useQuery } from "@/components/gate";
import { BigButton, ErrorBlock, LoadingBlock, PageHeading } from "@/components/widgets";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";

const WEEKDAYS = ["一", "二", "三", "四", "五", "六", "日"];

export function BookScreen() {
  const today = salonToday();
  const [date, setDate] = useState(today);
  const [pickedDay, setPickedDay] = useState(today);
  const [technicianId, setTechnicianId] = useState("");
  const [open, setOpen] = useState(false);
  const [dayOpen, setDayOpen] = useState(false);
  const [bookmarkOpen, setBookmarkOpen] = useState(false);
  const [editing, setEditing] = useState<Appointment | null>(null);
  const [slot, setSlot] = useState<{ date: string; start: string; technicianId: string } | null>(null);
  const session = useQuery<{ role: string }>("/api/session");
  const params = useSearchParams();
  const requestedId = params.get("appointment");
  const openedId = useRef<string | null>(null);

  const range = useMemo(() => {
    const start = weekStart(monthStart(date));
    return { from: start, to: addDays(start, 42) };
  }, [date]);

  const book = useQuery<{ appointments: Appointment[]; leave: StaffLeave[]; marks: BookmarkMark[] }>(
    `/api/appointments?from=${range.from}&to=${range.to}`,
  );
  const techs = useQuery<{ technicians: Technician[] }>("/api/technicians");
  const catalog = useQuery<{ services: CatalogService[] }>("/api/services");

  useEffect(() => {
    if (!requestedId || openedId.current === requestedId || !book.data) return;
    const found = book.data.appointments.find((item) => item.id === requestedId);
    if (!found) return;
    if (found.status === "completed" && !session.data) return;
    openedId.current = requestedId;
    const day = zonedDate(found.startsAt);
    setDate(day);
    setPickedDay(day);
    if (found.status === "completed" && !isAdmin(session.data?.role ?? "")) return;
    setSlot(null);
    setEditing(found);
    setOpen(true);
  }, [requestedId, book.data, session.data]);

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
  const names = new Map(techs.data.technicians.map((person) => [person.id, person.name]));
  const admin = session.data ? isAdmin(session.data.role) : false;
  const appointments = book.data.appointments
    .filter((appointment) => technicianId === "" || appointment.technicianId === technicianId)
    .slice()
    .sort((a, b) => a.startsAt.localeCompare(b.startsAt));
  const leave = book.data.leave.filter((row) => technicianId === "" || row.technicianId === technicianId);
  const marks = (book.data.marks ?? []).filter(
    (row) => technicianId === "" || row.technicianId === null || row.technicianId === technicianId,
  );
  const staffId = technicianId || technicians[0]?.id || "";
  const picked = appointments.filter(
    (appointment) => zonedDate(appointment.startsAt) === pickedDay && appointment.status !== "cancelled",
  );
  const dayLeave = leave.filter((row) => row.startsOn <= pickedDay && row.endsOn >= pickedDay);
  const dayMarks = marks.filter((row) => row.startsOn <= pickedDay && row.endsOn >= pickedDay);

  async function cancelLeave(id: string) {
    await api(`/api/leave/${id}`, { method: "DELETE" });
    void book.reload();
  }

  async function cancelMark(id: string) {
    await api(`/api/bookmark-marks/${id}`, { method: "DELETE" });
    void book.reload();
  }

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
          <div className="flex gap-2">
            <Button variant="outline" className="h-12 rounded-[10px] px-4" onClick={() => setBookmarkOpen(true)}>
              书签
            </Button>
            <BigButton className="rounded-[10px]" onClick={() => bookAt(date.startsWith(monthKey(date)) ? date : monthStart(date))}>
              新预约
            </BigButton>
          </div>
        }
      />
      <div className="flex items-center gap-2">
        <div className="flex min-w-0 flex-1 gap-2 overflow-x-auto pb-1">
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
        <select
          aria-label="月份"
          className="select-chevron h-10 w-fit shrink-0 appearance-none rounded-[10px] border border-input bg-card bg-[image:var(--select-chevron)] bg-no-repeat bg-[length:1rem] bg-[position:right_0.7rem_center] py-0 pr-9 pl-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/40"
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
      </div>
      <MonthGrid
        today={today}
        anchor={date}
        pickedDay={pickedDay}
        appointments={appointments}
        leave={leave}
        marks={marks}
        names={names}
        onSelect={(day) => {
          setPickedDay(day);
          setDayOpen(true);
        }}
      />
      <Dialog open={dayOpen} onOpenChange={setDayOpen}>
        <DialogContent>
          <DialogHeader className="pr-8">
            <DialogTitle>
              {Number(pickedDay.slice(5, 7))}月{Number(pickedDay.slice(8))}日
              {pickedDay === today ? " · 今天" : ""}
            </DialogTitle>
            <DialogDescription>这一天的书签、休假和预约。点一条预约可以修改。</DialogDescription>
          </DialogHeader>
          <div className="grid gap-2">
            {dayMarks.map((row) => (
              <div
                key={row.id}
                className="flex items-center justify-between gap-3 rounded-[10px] px-3 py-2 text-sm text-white"
                style={{ backgroundColor: BOOKMARK_COLORS[row.color] }}
              >
                <span className="min-w-0 truncate">
                  {row.name}
                  {row.technicianId ? ` · ${names.get(row.technicianId) ?? ""}` : ""}
                  {row.startsOn === row.endsOn ? "" : ` · ${row.startsOn} 至 ${row.endsOn}`}
                </span>
                <button type="button" className="shrink-0 underline" onClick={() => void cancelMark(row.id)}>
                  取消
                </button>
              </div>
            ))}
            {dayLeave.map((row) => (
              <div key={row.id} className="flex items-center justify-between gap-3 rounded-[10px] bg-secondary px-3 py-2 text-sm">
                <span>
                  {names.get(row.technicianId) ?? "美甲师"} 休假
                  {row.startsOn === row.endsOn ? "" : ` · ${row.startsOn} 至 ${row.endsOn}`}
                  {row.note ? ` · ${row.note}` : ""}
                </span>
                {admin ? (
                  <button type="button" className="shrink-0 text-destructive" onClick={() => void cancelLeave(row.id)}>
                    取消
                  </button>
                ) : null}
              </div>
            ))}
            {picked.length === 0 ? <p className="text-sm text-muted-foreground">这一天没有预约。</p> : null}
            {picked.map((appointment) => {
              const work = appointment.services.map((service) => service.name).join("、");
              const face = (
                <>
                  <span className="tabular-nums">
                    {zonedClock(appointment.startsAt)}–{zonedClock(appointment.endsAt)}
                  </span>
                  <span className="font-medium">{appointment.customerName}</span>
                  <span className="text-muted-foreground">
                    {appointment.technicianName}
                    {appointment.label ? ` · ${appointment.label.name}` : ""}
                    {work ? ` · ${work}` : ""}
                  </span>
                </>
              );
              if (appointment.status === "completed") {
                const card = <div className="grid gap-1 rounded-[10px] bg-secondary px-3 py-2 text-left text-sm ring-1 ring-foreground/5">{face}</div>;
                return admin ? (
                  <SwipeEdit key={appointment.id} className="rounded-[10px]" onEdit={() => edit(appointment)}>
                    {card}
                  </SwipeEdit>
                ) : (
                  <div key={appointment.id}>{card}</div>
                );
              }
              return (
                <button
                  key={appointment.id}
                  type="button"
                  onClick={() => edit(appointment)}
                  className="grid gap-1 rounded-[10px] bg-card px-3 py-2 text-left text-sm ring-1 ring-foreground/5"
                >
                  {face}
                </button>
              );
            })}
            <BigButton type="button" className="rounded-[10px]" onClick={() => bookAt(pickedDay)}>
              这天新预约
            </BigButton>
          </div>
        </DialogContent>
      </Dialog>
      <BookingDialog
        open={open}
        onOpenChange={setOpen}
        technicians={techs.data.technicians}
        services={catalog.data.services}
        initial={slot}
        appointment={editing}
        onSaved={() => void book.reload()}
      />
      <BookmarkDialog
        open={bookmarkOpen}
        onOpenChange={setBookmarkOpen}
        technicians={techs.data.technicians}
        day={pickedDay}
        onSaved={() => void book.reload()}
        onChanged={() => void book.reload()}
      />
    </div>
  );
}

function MonthGrid({
  today,
  anchor,
  pickedDay,
  appointments,
  leave,
  marks,
  names,
  onSelect,
}: {
  today: string;
  anchor: string;
  pickedDay: string;
  appointments: Appointment[];
  leave: StaffLeave[];
  marks: BookmarkMark[];
  names: Map<string, string>;
  onSelect: (date: string) => void;
}) {
  const start = weekStart(monthStart(anchor));
  const days = Array.from({ length: 42 }, (_, index) => addDays(start, index));
  const month = anchor.slice(0, 7);
  return (
    <div className="grid w-full grid-cols-7 gap-0.5">
      {WEEKDAYS.map((label) => (
        <div key={label} className="px-1 text-center text-xs text-muted-foreground">
          {label}
        </div>
      ))}
      {days.map((day) => {
        const rows = appointments.filter(
          (appointment) => zonedDate(appointment.startsAt) === day && appointment.status !== "cancelled",
        );
        const off = leave.filter((row) => row.startsOn <= day && row.endsOn >= day);
        const pinned = marks.filter((row) => row.startsOn <= day && row.endsOn >= day);
        const inMonth = day.startsWith(month);
        return (
          <button
            key={day}
            type="button"
            onClick={() => onSelect(day)}
            aria-label={`${Number(day.slice(5, 7))}月${Number(day.slice(8))}日，${pinned.length}个书签，${rows.length}场预约，${off.length}人休假`}
            className={`flex min-h-28 min-w-0 flex-col overflow-hidden rounded-md px-0.5 py-0.5 text-left ${
              inMonth ? "bg-card" : "bg-muted/40 text-muted-foreground"
            } ${day === pickedDay ? "ring-2 ring-primary" : day === today ? "ring-1 ring-primary" : ""}`}
          >
            <span className="px-0.5 text-xs leading-4">{Number(day.slice(8))}</span>
            <span className="mt-0.5 grid min-w-0 gap-0.5">
              {pinned.map((row) => (
                <span
                  key={row.id}
                  className="block overflow-hidden whitespace-nowrap rounded-[3px] px-0.5 text-[10px] leading-4 text-white"
                  style={{ backgroundColor: BOOKMARK_COLORS[row.color] }}
                >
                  {row.name}
                </span>
              ))}
              {off.map((row) => (
                <span key={row.id} className="block overflow-hidden whitespace-nowrap rounded-[3px] bg-[#6f625b] px-0.5 text-[10px] leading-4 text-white">
                  休假 {names.get(row.technicianId) ?? ""}
                </span>
              ))}
              {rows.map((appointment) => (
                <span
                  key={appointment.id}
                  className="block overflow-hidden whitespace-nowrap rounded-[3px] px-0.5 text-[10px] leading-4 text-white"
                  style={{ backgroundColor: appointment.label ? LABEL_COLORS[appointment.label.color] : "#b76e79" }}
                >
                  {zonedClock(appointment.startsAt)} {appointment.label?.name || appointment.customerName}
                </span>
              ))}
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
