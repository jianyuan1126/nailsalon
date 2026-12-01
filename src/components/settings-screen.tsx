"use client";

import { useState } from "react";
import { api } from "@/lib/api-client";
import { useQuery } from "@/components/gate";
import { BigButton, ErrorBlock, Field, LoadingBlock, PageHeading, TextInput } from "@/components/widgets";

type Account = { username: string; displayName: string; role: string };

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
    </div>
  );
}
