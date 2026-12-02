"use client";

import { useState } from "react";
import { api } from "@/lib/api-client";
import { formatMonthDay } from "@/lib/format";
import type { BirthdayNotice } from "@/lib/types";
import { useQuery } from "@/components/gate";
import { BigButton, EmptyState, ErrorBlock, LoadingBlock, PageHeading, Panel } from "@/components/widgets";

export function BirthdaysScreen() {
  const query = useQuery<{ birthdays: BirthdayNotice[] }>("/api/birthdays");
  const [error, setError] = useState<string | null>(null);

  if (query.loading && !query.data) return <LoadingBlock />;
  if (query.error || !query.data) return <ErrorBlock message={query.error ?? "没有读到生日"} onRetry={() => void query.reload()} />;

  async function contacted(id: string) {
    setError(null);
    try {
      await api(`/api/birthdays/${id}`, { method: "POST" });
      await query.reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : "没有记下");
    }
  }

  const rows = query.data.birthdays;

  return (
    <div className="grid gap-5">
      <PageHeading title="生日" />
      <p className="text-sm leading-6 text-muted-foreground">生日前一个月会出现在这里。联络过就点一下，明年同一时间会再提醒。</p>
      {rows.length === 0 ? <EmptyState title="这一个月没有生日" body="顾客登记了月和日之后，提前 30 天会列在这里。" /> : null}
      {rows.map((person) => (
        <Panel key={person.id} className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="font-heading text-2xl">{person.name}</p>
            <p className="text-sm text-muted-foreground">
              {formatMonthDay(person.birthMonth, person.birthDay)} · {person.days === 0 ? "今天" : `还有 ${person.days} 天`}
              {person.phone ? ` · ${person.phone}` : ""}
            </p>
          </div>
          {person.contactedAt ? (
            <p className="text-sm text-muted-foreground">已联络</p>
          ) : (
            <BigButton type="button" variant="secondary" onClick={() => void contacted(person.id)}>
              已联络
            </BigButton>
          )}
        </Panel>
      ))}
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
    </div>
  );
}
