"use client";

import Link from "next/link";
import { useState } from "react";
import { api } from "@/lib/api-client";
import { isAdmin } from "@/lib/access";
import { formatStamp, formatTime } from "@/lib/format";
import { WEEKDAY_LABEL, STATUS_LABEL } from "@/lib/labels";
import { formatRate } from "@/lib/commission";
import { formatRM } from "@/lib/money";
import type { Appointment, StaffHours, StaffLeave, Technician } from "@/lib/types";
import { useQuery } from "@/components/gate";
import { BigButton, ErrorBlock, Field, LoadingBlock, Panel, TextInput } from "@/components/widgets";

type Session = { role: string };
type Detail = {
  technician: Technician;
  account: { username: string; role: string } | null;
  hours: StaffHours[];
  leave: StaffLeave[];
  appointments: Appointment[];
  revenueCents: number;
  monthCents: number;
  earnsCommission: boolean;
  monthRateBps: number;
  monthCommissionCents: number;
};

export function StaffScreen({ id }: { id: string }) {
  const session = useQuery<Session>("/api/session");
  const detail = useQuery<Detail>(`/api/technicians/${id}`);
  if ((session.loading && !session.data) || (detail.loading && !detail.data)) return <LoadingBlock />;
  if (detail.error || !detail.data) return <ErrorBlock message={detail.error ?? "找不到这位美甲师"} onRetry={() => void detail.reload()} />;
  const admin = session.data ? isAdmin(session.data.role) : false;
  const { technician } = detail.data;

  return (
    <div className="grid gap-5">
      <Link href="/team" className="text-sm text-muted-foreground">
        返回美甲师
      </Link>
      <header>
        <h1 className="font-heading text-4xl">{technician.name}</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {technician.position || "美甲师"}
          {technician.phone ? ` · ${technician.phone}` : ""}
          {technician.email ? ` · ${technician.email}` : ""}
          {detail.data.account ? ` · 登录 ${detail.data.account.username}` : ""}
        </p>
      </header>
      <div className="grid grid-cols-2 gap-3">
        <Panel>
          <p className="text-sm text-muted-foreground">本月</p>
          <p className="font-display text-3xl">{formatRM(detail.data.monthCents)}</p>
          {detail.data.earnsCommission ? (
            <p className="mt-1 text-sm text-muted-foreground">
              提成 {formatRate(detail.data.monthRateBps)} · {formatRM(detail.data.monthCommissionCents)}
            </p>
          ) : (
            <p className="mt-1 text-sm text-muted-foreground">管理员不计提成</p>
          )}
        </Panel>
        <Panel>
          <p className="text-sm text-muted-foreground">累计</p>
          <p className="font-display text-3xl">{formatRM(detail.data.revenueCents)}</p>
        </Panel>
      </div>
      {admin ? <ProfileForm technician={technician} onSaved={() => void detail.reload()} /> : null}
      <HoursEditor id={technician.id} hours={detail.data.hours} canEdit={admin} onSaved={() => void detail.reload()} />
      <LeaveEditor id={technician.id} leave={detail.data.leave} canEdit={admin} onSaved={() => void detail.reload()} />
      <section className="grid gap-3">
        <h2 className="font-heading text-2xl">预约记录</h2>
        {detail.data.appointments.length === 0 ? (
          <p className="text-sm text-muted-foreground">还没有预约。</p>
        ) : (
          detail.data.appointments.map((appointment) => (
            <Panel key={appointment.id}>
              <p className="font-medium">
                {formatStamp(appointment.startsAt)}–{formatTime(appointment.endsAt)} · {appointment.customerName}
              </p>
              <p className="text-sm text-muted-foreground">
                {STATUS_LABEL[appointment.status]}
                {appointment.services.length > 0 ? ` · ${appointment.services.map((line) => line.name).join("、")}` : ""}
              </p>
            </Panel>
          ))
        )}
      </section>
    </div>
  );
}

function ProfileForm({ technician, onSaved }: { technician: Technician; onSaved: () => void }) {
  const [form, setForm] = useState({
    name: technician.name,
    phone: technician.phone,
    email: technician.email,
    position: technician.position,
    joinedOn: technician.joinedOn ?? "",
  });
  const [message, setMessage] = useState<string | null>(null);

  async function save(event: React.FormEvent) {
    event.preventDefault();
    setMessage(null);
    try {
      await api(`/api/technicians/${technician.id}`, { method: "PATCH", body: JSON.stringify(form) });
      onSaved();
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "没有改成");
    }
  }

  return (
    <form className="grid gap-3" onSubmit={(event) => void save(event)}>
      <h2 className="font-heading text-2xl">资料</h2>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="名字" htmlFor="edit-name">
          <TextInput id="edit-name" value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} required />
        </Field>
        <Field label="手机" htmlFor="edit-phone">
          <TextInput id="edit-phone" value={form.phone} onChange={(event) => setForm({ ...form, phone: event.target.value })} />
        </Field>
        <Field label="邮箱" htmlFor="edit-email">
          <TextInput id="edit-email" value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} />
        </Field>
        <Field label="职位" htmlFor="edit-position">
          <TextInput id="edit-position" value={form.position} onChange={(event) => setForm({ ...form, position: event.target.value })} />
        </Field>
        <Field label="入职日期" htmlFor="edit-joined">
          <TextInput id="edit-joined" type="date" value={form.joinedOn} onChange={(event) => setForm({ ...form, joinedOn: event.target.value })} />
        </Field>
      </div>
      {message ? <p className="text-sm text-destructive">{message}</p> : null}
      <BigButton type="submit">保存资料</BigButton>
    </form>
  );
}

function HoursEditor({
  id,
  hours,
  canEdit,
  onSaved,
}: {
  id: string;
  hours: StaffHours[];
  canEdit: boolean;
  onSaved: () => void;
}) {
  const [rows, setRows] = useState(() =>
    Array.from({ length: 7 }, (_, weekday) => {
      const row = hours.find((item) => item.weekday === weekday);
      return {
        weekday,
        working: row?.working ?? true,
        start: row?.start ?? "10:00",
        end: row?.end ?? "20:00",
        breakStart: row?.breakStart ?? "13:00",
        breakEnd: row?.breakEnd ?? "14:00",
      };
    }),
  );
  const [message, setMessage] = useState<string | null>(null);

  async function save() {
    setMessage(null);
    try {
      await api(`/api/technicians/${id}/hours`, { method: "PUT", body: JSON.stringify({ hours: rows }) });
      onSaved();
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "没有改成");
    }
  }

  return (
    <section className="grid gap-3">
      <h2 className="font-heading text-2xl">上班时间</h2>
      {rows.map((row) => (
        <div key={row.weekday} className="grid grid-cols-[4.5rem_auto_1fr_1fr] items-center gap-2 text-sm">
          <span>{WEEKDAY_LABEL[row.weekday]}</span>
          <label className="flex items-center gap-1">
            <input
              type="checkbox"
              checked={row.working}
              disabled={!canEdit}
              onChange={(event) => setRows((current) => current.map((item) => (item.weekday === row.weekday ? { ...item, working: event.target.checked } : item)))}
            />
            上班
          </label>
          <TextInput type="time" aria-label={`${WEEKDAY_LABEL[row.weekday]}开始`} value={row.start} disabled={!canEdit || !row.working} onChange={(event) => setRows((current) => current.map((item) => (item.weekday === row.weekday ? { ...item, start: event.target.value } : item)))} />
          <TextInput type="time" aria-label={`${WEEKDAY_LABEL[row.weekday]}结束`} value={row.end} disabled={!canEdit || !row.working} onChange={(event) => setRows((current) => current.map((item) => (item.weekday === row.weekday ? { ...item, end: event.target.value } : item)))} />
        </div>
      ))}
      {canEdit ? (
        <Field label="休息（每一天同一段）" htmlFor="break-start">
          <div className="grid grid-cols-2 gap-2">
            <TextInput id="break-start" type="time" value={rows[0]?.breakStart ?? ""} onChange={(event) => setRows((current) => current.map((item) => ({ ...item, breakStart: event.target.value })))} />
            <TextInput type="time" aria-label="休息结束" value={rows[0]?.breakEnd ?? ""} onChange={(event) => setRows((current) => current.map((item) => ({ ...item, breakEnd: event.target.value })))} />
          </div>
        </Field>
      ) : (
        <p className="text-sm text-muted-foreground">
          休息 {rows[0]?.breakStart}–{rows[0]?.breakEnd}
        </p>
      )}
      {message ? <p className="text-sm text-destructive">{message}</p> : null}
      {canEdit ? (
        <BigButton type="button" onClick={() => void save()}>
          保存上班时间
        </BigButton>
      ) : null}
    </section>
  );
}

function LeaveEditor({
  id,
  leave,
  canEdit,
  onSaved,
}: {
  id: string;
  leave: StaffLeave[];
  canEdit: boolean;
  onSaved: () => void;
}) {
  const [startsOn, setStartsOn] = useState("");
  const [endsOn, setEndsOn] = useState("");
  const [note, setNote] = useState("");
  const [message, setMessage] = useState<string | null>(null);

  async function add(event: React.FormEvent) {
    event.preventDefault();
    setMessage(null);
    try {
      await api(`/api/technicians/${id}/leave`, { method: "POST", body: JSON.stringify({ startsOn, endsOn, note }) });
      setStartsOn("");
      setEndsOn("");
      setNote("");
      onSaved();
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "没有记下");
    }
  }

  async function remove(leaveId: string) {
    setMessage(null);
    try {
      await api(`/api/leave/${leaveId}`, { method: "DELETE" });
      onSaved();
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "没有删掉");
    }
  }

  return (
    <section className="grid gap-3">
      <h2 className="font-heading text-2xl">请假</h2>
      {leave.length === 0 ? <p className="text-sm text-muted-foreground">没有请假。</p> : null}
      {leave.map((row) => (
        <div key={row.id} className="flex items-center justify-between gap-3 rounded-2xl bg-card px-3 py-2 ring-1 ring-foreground/5">
          <span className="text-sm">
            {row.startsOn} 至 {row.endsOn}
            {row.note ? ` · ${row.note}` : ""}
          </span>
          {canEdit ? (
            <button type="button" className="text-sm text-destructive" onClick={() => void remove(row.id)}>
              取消
            </button>
          ) : null}
        </div>
      ))}
      {canEdit ? (
        <form className="grid gap-2 sm:grid-cols-4" onSubmit={(event) => void add(event)}>
          <TextInput type="date" aria-label="请假开始" value={startsOn} onChange={(event) => setStartsOn(event.target.value)} required />
          <TextInput type="date" aria-label="请假结束" value={endsOn} onChange={(event) => setEndsOn(event.target.value)} required />
          <TextInput aria-label="请假备注" value={note} onChange={(event) => setNote(event.target.value)} placeholder="备注" />
          <BigButton type="submit">记下请假</BigButton>
        </form>
      ) : null}
      {message ? <p className="text-sm text-destructive">{message}</p> : null}
    </section>
  );
}
