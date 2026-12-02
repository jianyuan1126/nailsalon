"use client";

import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { api } from "@/lib/api-client";
import { BigButton, Field, TextInput } from "@/components/widgets";
import { Wordmark } from "@/components/app-shell";

function safeNext(value: string | null): string {
  if (!value || !value.startsWith("/") || value.startsWith("//") || value.startsWith("/login")) return "/";
  return value;
}

export function LoginScreen() {
  const router = useRouter();
  const params = useSearchParams();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function submit() {
    setSaving(true);
    setError(null);
    try {
      await api("/api/login", { method: "POST", body: JSON.stringify({ username, password }) });
      router.replace(safeNext(params.get("next")));
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "没有打开");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="mx-auto grid w-full max-w-md gap-6 pt-10">
      <Wordmark />
      <form
        className="grid gap-4 rounded-[1.75rem] bg-card p-5 shadow-sm ring-1 ring-foreground/5"
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
      >
        <div>
          <h1 className="font-heading text-3xl">进入 Kitro</h1>
          <p className="mt-2 text-sm leading-6 text-muted-foreground">
            这本账有顾客电话和收款记录。Yvonne 和 Yuki 各自用自己的账号进入。
          </p>
        </div>
        <Field label="账号" htmlFor="salon-username">
          <TextInput
            id="salon-username"
            autoComplete="username"
            value={username}
            onChange={(event) => setUsername(event.target.value)}
            required
          />
        </Field>
        <Field label="密码" htmlFor="salon-password">
          <TextInput
            id="salon-password"
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            required
          />
        </Field>
        {error ? <p className="text-sm text-destructive">{error}</p> : null}
        <BigButton type="submit" disabled={saving}>
          {saving ? "正在打开…" : "打开"}
        </BigButton>
      </form>
    </div>
  );
}
