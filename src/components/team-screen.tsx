"use client";

import { useState } from "react";
import { api } from "@/lib/api-client";
import type { Technician } from "@/lib/types";
import { useQuery } from "@/components/gate";
import { BigButton, ErrorBlock, Field, LoadingBlock, PageHeading, Panel, TextInput } from "@/components/widgets";

export function TeamScreen() {
  const { data, error, loading, reload } = useQuery<{ technicians: Technician[] }>("/api/technicians");
  const [name, setName] = useState("");
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  if (loading && !data) return <LoadingBlock />;
  if (error || !data) return <ErrorBlock message={error ?? "没有读到美甲师"} onRetry={() => void reload()} />;

  async function add() {
    setSaving(true);
    setMessage(null);
    try {
      await api("/api/technicians", { method: "POST", body: JSON.stringify({ name }) });
      setName("");
      await reload();
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "没有加上");
    } finally {
      setSaving(false);
    }
  }

  async function saveName(person: Technician) {
    setMessage(null);
    try {
      await api(`/api/technicians/${person.id}`, { method: "PATCH", body: JSON.stringify({ name: draft }) });
      setEditing(null);
      await reload();
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "没有改成");
    }
  }

  async function toggle(person: Technician) {
    setMessage(null);
    try {
      await api(`/api/technicians/${person.id}`, {
        method: "PATCH",
        body: JSON.stringify({ active: !person.active }),
      });
      await reload();
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "没有改成");
    }
  }

  return (
    <div className="grid gap-5">
      <PageHeading title="美甲师" />
      <p className="text-sm leading-6 text-muted-foreground">
        做指甲的人。预约和收款都会记下是谁。Yuki 已经在名单里，还可以加人。这不是登录账号。
      </p>
      <form
        className="flex flex-col gap-3 sm:flex-row sm:items-end"
        onSubmit={(event) => {
          event.preventDefault();
          void add();
        }}
      >
        <Field label="新的美甲师" htmlFor="tech-name">
          <TextInput id="tech-name" value={name} onChange={(event) => setName(event.target.value)} placeholder="名字" required />
        </Field>
        <BigButton type="submit" disabled={saving}>
          {saving ? "正在加上…" : "加人"}
        </BigButton>
      </form>
      {message ? <p className="text-sm text-destructive">{message}</p> : null}
      <div className="grid gap-3">
        {data.technicians.map((person) => (
          <Panel key={person.id} className={person.active ? "" : "opacity-70"}>
            {editing === person.id ? (
              <form
                className="flex flex-col gap-2 sm:flex-row"
                onSubmit={(event) => {
                  event.preventDefault();
                  void saveName(person);
                }}
              >
                <TextInput value={draft} onChange={(event) => setDraft(event.target.value)} aria-label="美甲师名字" />
                <BigButton type="submit">保存</BigButton>
              </form>
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="font-heading text-2xl">{person.name}</p>
                  <p className="text-sm text-muted-foreground">{person.active ? "在店" : "休息"}</p>
                </div>
                <div className="flex gap-2">
                  <BigButton
                    type="button"
                    variant="outline"
                    onClick={() => {
                      setEditing(person.id);
                      setDraft(person.name);
                    }}
                  >
                    改名
                  </BigButton>
                  <BigButton type="button" variant="secondary" onClick={() => void toggle(person)}>
                    {person.active ? "先休息" : "回来"}
                  </BigButton>
                </div>
              </div>
            )}
          </Panel>
        ))}
      </div>
    </div>
  );
}
