"use client";

import { startTransition, useEffect, useState } from "react";
import { api, apiForm } from "@/lib/api-client";
import { formatRate } from "@/lib/commission";
import { isAdmin } from "@/lib/access";
import { formatStamp } from "@/lib/format";
import type { AuditEntry } from "@/lib/types";
import { useQuery } from "@/components/gate";
import { BigButton, ErrorBlock, Field, LoadingBlock, PageHeading, selectClass, TextInput } from "@/components/widgets";

type Account = {
  username: string;
  displayName: string;
  role: string;
  technicianId: string | null;
  hasAvatar: boolean;
  avatarAt: string | null;
};

export function SettingsScreen() {
  const { data, error, loading, reload } = useQuery<Account>("/api/session");
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);

  if (loading && !data) return <LoadingBlock />;
  if (error || !data) return <ErrorBlock message={error ?? "没有读到账号"} onRetry={() => void reload()} />;

  async function submit() {
    setSaving(true);
    setMessage(null);
    setSaved(false);
    try {
      await api("/api/password", {
        method: "POST",
        body: JSON.stringify({ currentPassword, newPassword, confirmPassword }),
      });
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setSaved(true);
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "没有改成");
    } finally {
      setSaving(false);
    }
  }

  const role = data.role === "admin" ? "管理员" : "店里账号";

  return (
    <div className="grid gap-5">
      <PageHeading title="设置" />
      <ProfilePhoto account={data} onChanged={() => void reload()} />
      <p className="text-sm leading-6 text-muted-foreground">
        现在是 {data.displayName}（{role}）。改密码要填现用密码，新密码输入两次。
      </p>
      <form
        className="grid gap-4 rounded-[1.75rem] bg-card p-5 shadow-sm ring-1 ring-foreground/5"
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
      >
        <Field label="现用密码" htmlFor="current-password">
          <TextInput
            id="current-password"
            type="password"
            autoComplete="current-password"
            value={currentPassword}
            onChange={(event) => setCurrentPassword(event.target.value)}
            required
          />
        </Field>
        <Field label="新密码" htmlFor="new-password">
          <TextInput
            id="new-password"
            type="password"
            autoComplete="new-password"
            value={newPassword}
            onChange={(event) => setNewPassword(event.target.value)}
            required
          />
        </Field>
        <Field label="再输入一次新密码" htmlFor="confirm-password">
          <TextInput
            id="confirm-password"
            type="password"
            autoComplete="new-password"
            value={confirmPassword}
            onChange={(event) => setConfirmPassword(event.target.value)}
            required
          />
        </Field>
        {message ? <p className="text-sm text-destructive">{message}</p> : null}
        {saved ? <p className="text-sm text-foreground">密码已改</p> : null}
        <BigButton type="submit" disabled={saving}>
          {saving ? "正在保存…" : "保存新密码"}
        </BigButton>
      </form>
      <PhoneCalendar />
      {isAdmin(data.role) ? <CommissionEditor /> : null}
      {isAdmin(data.role) ? <AuditList /> : null}
    </div>
  );
}

function ProfilePhoto({ account, onChanged }: { account: Account; onChanged: () => void }) {
  const [preview, setPreview] = useState<string | null>(null);
  const [cleared, setCleared] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);
  const remote = !cleared && account.hasAvatar && account.avatarAt ? `/api/profile/avatar?v=${encodeURIComponent(account.avatarAt)}` : null;
  const src = preview ?? remote ?? "/kitro-logo.jpg";

  async function upload(file: File | undefined) {
    if (!file) return;
    setBusy(true);
    setMessage(null);
    setSaved(false);
    const body = new FormData();
    body.set("file", file);
    try {
      await apiForm("/api/profile", body);
      if (preview) URL.revokeObjectURL(preview);
      setCleared(false);
      setPreview(URL.createObjectURL(file));
      setSaved(true);
      onChanged();
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "没有上传");
    } finally {
      setBusy(false);
    }
  }

  async function reset() {
    setBusy(true);
    setMessage(null);
    setSaved(false);
    try {
      await api("/api/profile", { method: "DELETE" });
      if (preview) URL.revokeObjectURL(preview);
      setPreview(null);
      setCleared(true);
      setSaved(true);
      onChanged();
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "没有改回店标");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="grid gap-3 rounded-[1.75rem] bg-card p-5 shadow-sm ring-1 ring-foreground/5">
      <h2 className="font-heading text-2xl">头像</h2>
      <p className="text-sm leading-6 text-muted-foreground">今日页左上角。没上传时用店标。</p>
      <div className="flex items-center gap-4">
        <img src={src} alt={account.hasAvatar || preview ? "头像" : "Kitro Nail Salon"} className="h-20 w-20 rounded-full object-cover ring-1 ring-foreground/10" />
        <div className="grid gap-2">
          <label className="inline-flex h-11 cursor-pointer items-center justify-center rounded-full bg-primary px-4 text-sm text-primary-foreground">
            {busy ? "正在保存…" : "上传头像"}
            <input
              className="sr-only"
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif"
              disabled={busy}
              onChange={(event) => {
                const file = event.target.files?.[0];
                event.target.value = "";
                void upload(file);
              }}
            />
          </label>
          {!cleared && (account.hasAvatar || preview) ? (
            <button type="button" className="text-left text-sm text-muted-foreground underline" disabled={busy} onClick={() => void reset()}>
              改回店标
            </button>
          ) : null}
        </div>
      </div>
      {saved ? <p className="text-sm">已保存。回到今日就能看见。</p> : null}
      {message ? <p className="text-sm text-destructive">{message}</p> : null}
    </section>
  );
}

const REMINDERS = [
  { value: "15", label: "15 分钟前" },
  { value: "30", label: "30 分钟前" },
  { value: "60", label: "1 小时前" },
  { value: "120", label: "2 小时前" },
  { value: "1440", label: "1 天前" },
  { value: "0", label: "不提醒" },
];

function PhoneCalendar() {
  const feed = useQuery<{ url: string; remindMinutes: number }>("/api/calendar-feed");
  const [minutes, setMinutes] = useState("");
  const [url, setUrl] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const chosen = minutes || String(feed.data?.remindMinutes ?? 60);
  const link = url || feed.data?.url || "";
  const iphone = link.replace(/^https?:/, "webcal:");

  async function save() {
    setSaving(true);
    setMessage(null);
    try {
      const next = await api<{ url: string; remindMinutes: number }>("/api/calendar-feed", {
        method: "POST",
        body: JSON.stringify({ remindMinutes: Number(chosen) }),
      });
      setUrl(next.url);
      setMinutes(String(next.remindMinutes));
      setMessage("已保存。用下面的链接订到手机日历。");
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "没有保存");
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="grid gap-3 rounded-[1.75rem] bg-card p-5 shadow-sm ring-1 ring-foreground/5">
      <h2 className="font-heading text-2xl">手机提醒</h2>
      <p className="text-sm leading-6 text-muted-foreground">
        网站打不开锁屏通知。把 Kitro 订进 iPhone 或 Android 自带的日历后，预约和休假会同步过去，由手机在你选的时间前提醒。
      </p>
      <Field label="提前多久响" htmlFor="remind-minutes">
        <select id="remind-minutes" className={selectClass} value={chosen} onChange={(event) => setMinutes(event.target.value)}>
          {REMINDERS.map((item) => (
            <option key={item.value} value={item.value}>
              {item.label}
            </option>
          ))}
        </select>
      </Field>
      <BigButton type="button" className="rounded-[10px]" disabled={saving || feed.loading} onClick={() => void save()}>
        {saving ? "正在保存…" : "保存提醒"}
      </BigButton>
      {link ? (
        <div className="grid gap-2">
          <a className="text-sm underline" href={iphone}>
            加到 iPhone 日历
          </a>
          <p className="text-sm leading-6 text-muted-foreground">
            Android：复制链接，打开 Google 日历，选「其他日历」再选「通过网址添加」。
          </p>
          <TextInput readOnly aria-label="日历链接" value={link} onFocus={(event) => event.currentTarget.select()} />
        </div>
      ) : null}
      {message ? <p className="text-sm">{message}</p> : null}
      {feed.error ? <p className="text-sm text-destructive">{feed.error}</p> : null}
    </section>
  );
}

type TierRow = { max: string; rate: string };

function CommissionEditor() {
  const query = useQuery<{ tiers: { minCents: number; maxCents: number; rateBps: number }[] }>("/api/commission");
  const [rows, setRows] = useState<TierRow[] | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const data = query.data;
    if (!data || rows) return;
    startTransition(() => {
      setRows(
        data.tiers.map((tier) => ({
          max: String(tier.maxCents / 100),
          rate: formatRate(tier.rateBps).replace("%", ""),
        })),
      );
    });
  }, [query.data, rows]);

  if (query.loading && !query.data) return <p className="text-sm text-muted-foreground">正在读取提成…</p>;
  if (!rows) return null;

  async function save() {
    const tiers = rows?.flatMap((row) => {
      const max = row.max.trim().replace(/,/g, "").replace(/^rm\s*/i, "");
      const rate = row.rate.trim().replace(/%$/, "");
      if (!/^\d+$/.test(max) || !/^\d+(\.\d{1,2})?$/.test(rate)) return [];
      return [{ maxCents: Number(max) * 100, rateBps: Math.round(Number(rate) * 100) }];
    });
    if (!tiers || tiers.length !== rows?.length) {
      setMessage("金额填整数，提成填 0 到 100");
      setSaved(false);
      return;
    }
    setSaving(true);
    setMessage(null);
    setSaved(false);
    try {
      await api("/api/commission", { method: "PUT", body: JSON.stringify({ tiers }) });
      setSaved(true);
      await query.reload();
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "没有保存");
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="grid gap-3">
      <h2 className="font-heading text-2xl">提成</h2>
      <p className="text-sm leading-6 text-muted-foreground">
        只算员工，管理员不计。按员工这段营业额整笔计算。做到 RM6000，就整笔按 15%，不是先拿 12% 再算超出的部分。超过最后一档，仍按最后一档算。
      </p>
      <div className="grid gap-3">
        {rows.map((row, index) => {
          const floor = index === 0 ? "0" : rows[index - 1]?.max.trim();
          const from = floor && /^\d+$/.test(floor) ? String(Number(floor) + (index === 0 ? 0 : 1)) : "";
          return (
            <div key={index} className="grid gap-2">
              <div className="flex items-center justify-between">
                <p className="text-sm text-muted-foreground">第 {index + 1} 档</p>
                {rows.length > 1 ? (
                  <button
                    type="button"
                    className="text-sm text-destructive"
                    onClick={() => setRows((current) => current?.filter((_, itemIndex) => itemIndex !== index) ?? null)}
                  >
                    去掉
                  </button>
                ) : null}
              </div>
              <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_4.5rem] items-end gap-2">
                <Field label="从 RM">
                  <TextInput value={from} readOnly aria-label={`第${index + 1}档从`} />
                </Field>
                <Field label="到 RM">
                  <TextInput
                    inputMode="numeric"
                    aria-label={`第${index + 1}档到`}
                    value={row.max}
                    onChange={(event) => {
                      const max = event.target.value;
                      setRows((current) => current?.map((item, itemIndex) => (itemIndex === index ? { ...item, max } : item)) ?? null);
                    }}
                  />
                </Field>
                <Field label="提成 %">
                  <TextInput
                    inputMode="decimal"
                    aria-label={`第${index + 1}档提成`}
                    value={row.rate}
                    onChange={(event) => {
                      const rate = event.target.value;
                      setRows((current) => current?.map((item, itemIndex) => (itemIndex === index ? { ...item, rate } : item)) ?? null);
                    }}
                  />
                </Field>
              </div>
            </div>
          );
        })}
      </div>
      <div className="grid gap-2 sm:flex sm:flex-wrap">
        <BigButton
          type="button"
          variant="outline"
          className="rounded-[10px]"
          disabled={rows.length >= 8}
          onClick={() => setRows((current) => (current ? [...current, { max: "", rate: current[current.length - 1]?.rate ?? "20" }] : current))}
        >
          加一档
        </BigButton>
        <BigButton type="button" className="rounded-[10px]" disabled={saving} onClick={() => void save()}>
          {saving ? "正在保存…" : "保存提成"}
        </BigButton>
      </div>
      {saved ? <p className="text-sm">提成已保存</p> : null}
      {message ? <p className="text-sm text-destructive">{message}</p> : null}
    </section>
  );
}

function AuditList() {
  const query = useQuery<{ entries: AuditEntry[] }>("/api/audit");
  if (query.loading && !query.data) return <p className="text-sm text-muted-foreground">正在读取操作记录…</p>;
  if (query.error || !query.data) return null;
  return (
    <section className="grid gap-3">
      <h2 className="font-heading text-2xl">操作记录</h2>
      {query.data.entries.length === 0 ? <p className="text-sm text-muted-foreground">还没有记录。</p> : null}
      {query.data.entries.length > 0 ? (
        <div className="overflow-x-auto rounded-[1.5rem] bg-white ring-1 ring-foreground/5">
          <table className="w-full min-w-[36rem] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-foreground/10 text-muted-foreground">
                <th className="px-4 py-3 font-medium">时间</th>
                <th className="px-4 py-3 font-medium">谁</th>
                <th className="px-4 py-3 font-medium">做了什么</th>
                <th className="px-4 py-3 font-medium">详情</th>
              </tr>
            </thead>
            <tbody>
              {query.data.entries.map((entry) => (
                <tr key={entry.id} className="border-b border-foreground/5 last:border-0">
                  <td className="whitespace-nowrap px-4 py-3 align-top">{formatStamp(entry.createdAt)}</td>
                  <td className="whitespace-nowrap px-4 py-3 align-top">{entry.actorName || "店里"}</td>
                  <td className="whitespace-nowrap px-4 py-3 align-top">{entry.action}</td>
                  <td className="px-4 py-3 align-top">{entry.detail}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
    </section>
  );
}
