"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api-client";
import { isAdmin } from "@/lib/access";
import { salonToday } from "@/lib/format";
import type { Technician } from "@/lib/types";
import { useQuery } from "@/components/gate";
import { BigButton, ErrorBlock, Field, LoadingBlock, PageHeading, Panel, TextInput } from "@/components/widgets";

type Session = { role: string; technicianId: string | null };

export function TeamScreen() {
  const router = useRouter();
  const session = useQuery<Session>("/api/session");
  const team = useQuery<{ technicians: Technician[] }>("/api/technicians");
  const [form, setForm] = useState({
    name: "",
    phone: "",
    email: "",
    position: "美甲师",
    joinedOn: salonToday(),
    username: "",
    password: "",
  });
  const [message, setMessage] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (session.data?.role === "staff" && session.data.technicianId) {
      router.replace(`/team/${session.data.technicianId}`);
    }
  }, [router, session.data]);

  if ((session.loading && !session.data) || (team.loading && !team.data)) return <LoadingBlock />;
  if (session.error || !session.data) return <ErrorBlock message={session.error ?? "没有读到账号"} onRetry={() => void session.reload()} />;
  if (!isAdmin(session.data.role)) {
    return <p className="text-sm text-muted-foreground">只能看自己的业绩。</p>;
  }
  if (team.error || !team.data) return <ErrorBlock message={team.error ?? "没有读到美甲师"} onRetry={() => void team.reload()} />;

  async function add(event: React.FormEvent) {
    event.preventDefault();
    setSaving(true);
    setMessage(null);
    try {
      await api("/api/technicians", { method: "POST", body: JSON.stringify(form) });
      setForm({ name: "", phone: "", email: "", position: "美甲师", joinedOn: salonToday(), username: "", password: "" });
      await team.reload();
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "没有加上");
    } finally {
      setSaving(false);
    }
  }

  async function toggle(person: Technician) {
    setMessage(null);
    try {
      await api(`/api/technicians/${person.id}`, { method: "PATCH", body: JSON.stringify({ active: !person.active }) });
      await team.reload();
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "没有改成");
    }
  }

  return (
    <div className="grid gap-5">
      <PageHeading title="美甲师" />
      <p className="text-sm leading-6 text-muted-foreground">加人的时候会一起做登录账号。默认每天 10:00–20:00，休息 13:00–14:00，进个人页可以改。</p>
      <form className="grid gap-3 rounded-[1.75rem] bg-card p-4 ring-1 ring-foreground/5" onSubmit={(event) => void add(event)}>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="名字" htmlFor="staff-name">
            <TextInput id="staff-name" value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} required />
          </Field>
          <Field label="手机" htmlFor="staff-phone">
            <TextInput id="staff-phone" value={form.phone} onChange={(event) => setForm({ ...form, phone: event.target.value })} />
          </Field>
          <Field label="邮箱" htmlFor="staff-email">
            <TextInput id="staff-email" value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} />
          </Field>
          <Field label="职位" htmlFor="staff-position">
            <TextInput id="staff-position" value={form.position} onChange={(event) => setForm({ ...form, position: event.target.value })} />
          </Field>
          <Field label="入职日期" htmlFor="staff-joined">
            <TextInput id="staff-joined" type="date" value={form.joinedOn} onChange={(event) => setForm({ ...form, joinedOn: event.target.value })} />
          </Field>
          <Field label="登录名" htmlFor="staff-user" hint="小写英文或数字">
            <TextInput id="staff-user" value={form.username} onChange={(event) => setForm({ ...form, username: event.target.value })} required />
          </Field>
          <Field label="起始密码" htmlFor="staff-password">
            <TextInput id="staff-password" type="password" value={form.password} onChange={(event) => setForm({ ...form, password: event.target.value })} required />
          </Field>
        </div>
        {message ? <p className="text-sm text-destructive">{message}</p> : null}
        <BigButton type="submit" disabled={saving}>
          {saving ? "正在加上…" : "加人"}
        </BigButton>
      </form>
      <div className="grid gap-3">
        {team.data.technicians.map((person) => (
          <Panel key={person.id} className={person.active ? "" : "opacity-70"}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="font-heading text-2xl">{person.name}</p>
                <p className="text-sm text-muted-foreground">
                  {person.position || "美甲师"} · {person.active ? "在店" : "休息"}
                  {person.phone ? ` · ${person.phone}` : ""}
                </p>
              </div>
              <div className="flex gap-2">
                <Link href={`/team/${person.id}`} className="inline-flex h-12 items-center rounded-full border px-5 text-sm">
                  详情
                </Link>
                <BigButton type="button" variant="secondary" onClick={() => void toggle(person)}>
                  {person.active ? "先休息" : "回来"}
                </BigButton>
              </div>
            </div>
          </Panel>
        ))}
      </div>
    </div>
  );
}
