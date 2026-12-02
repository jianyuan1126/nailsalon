"use client";

import { useState } from "react";
import { api } from "@/lib/api-client";
import { isAdmin } from "@/lib/access";
import { formatRM, parseRinggit } from "@/lib/money";
import type { CatalogService, ServiceCategory } from "@/lib/types";
import { useQuery } from "@/components/gate";
import { BigButton, ErrorBlock, Field, LoadingBlock, PageHeading, Panel, TextInput } from "@/components/widgets";

type Session = { role: string };

export function ServicesScreen() {
  const session = useQuery<Session>("/api/session");
  const catalog = useQuery<{ services: CatalogService[]; categories: ServiceCategory[] }>("/api/services?all=1");
  const [name, setName] = useState("");
  const [category, setCategory] = useState("");
  const [price, setPrice] = useState("");
  const [minutes, setMinutes] = useState("45");
  const [manual, setManual] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  if ((session.loading && !session.data) || (catalog.loading && !catalog.data)) return <LoadingBlock />;
  if (session.error || !session.data) return <ErrorBlock message={session.error ?? "没有读到账号"} onRetry={() => void session.reload()} />;
  if (!isAdmin(session.data.role)) {
    return (
      <div className="grid gap-3">
        <PageHeading title="价目" />
        <p className="text-sm text-muted-foreground">只有管理员可以改价目。</p>
      </div>
    );
  }
  if (catalog.error || !catalog.data) return <ErrorBlock message={catalog.error ?? "没有读到价目"} onRetry={() => void catalog.reload()} />;

  const categories = catalog.data.categories;

  async function add(event: React.FormEvent) {
    event.preventDefault();
    setSaving(true);
    setMessage(null);
    const priceCents = manual ? null : parseRinggit(price);
    if (!manual && priceCents == null) {
      setMessage("请填写价格，例如 48 或 48.00");
      setSaving(false);
      return;
    }
    try {
      await api("/api/services", {
        method: "POST",
        body: JSON.stringify({
          name,
          category: category || categories[0]?.name || "其他",
          durationMinutes: Number(minutes),
          manualPrice: manual,
          priceCents,
        }),
      });
      setName("");
      setPrice("");
      await catalog.reload();
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "没有加上");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="grid gap-5">
      <PageHeading title="价目" />
      <p className="text-sm leading-6 text-muted-foreground">价格和时长都在这里改。改过之后，以前的收款还是当时的价钱。</p>
      <form className="grid gap-3 rounded-[1.75rem] bg-card p-4 ring-1 ring-foreground/5" onSubmit={(event) => void add(event)}>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="新项目" htmlFor="service-name">
            <TextInput id="service-name" value={name} onChange={(event) => setName(event.target.value)} required />
          </Field>
          <Field label="分类" htmlFor="service-category">
            <TextInput id="service-category" list="categories" value={category} onChange={(event) => setCategory(event.target.value)} placeholder={categories[0]?.name ?? "手脚"} required />
            <datalist id="categories">
              {categories.map((item) => (
                <option key={item.id} value={item.name} />
              ))}
            </datalist>
          </Field>
          <Field label="时长（分钟）" htmlFor="service-minutes">
            <TextInput id="service-minutes" inputMode="numeric" value={minutes} onChange={(event) => setMinutes(event.target.value)} required />
          </Field>
          <Field label="价格" htmlFor="service-price" hint={manual ? "到柜台再填" : "令吉"}>
            <TextInput id="service-price" value={price} onChange={(event) => setPrice(event.target.value)} disabled={manual} placeholder="48" />
          </Field>
        </div>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={manual} onChange={(event) => setManual(event.target.checked)} />
          自己定价
        </label>
        {message ? <p className="text-sm text-destructive">{message}</p> : null}
        <BigButton type="submit" disabled={saving}>
          {saving ? "正在加上…" : "加项目"}
        </BigButton>
      </form>
      <div className="grid gap-3">
        {catalog.data.services.map((service) => (
          <ServiceRow key={service.id} service={service} categories={categories} onSaved={() => void catalog.reload()} />
        ))}
      </div>
    </div>
  );
}

function ServiceRow({
  service,
  categories,
  onSaved,
}: {
  service: CatalogService;
  categories: ServiceCategory[];
  onSaved: () => void;
}) {
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(service.name);
  const [category, setCategory] = useState(service.categoryName);
  const [price, setPrice] = useState(service.priceCents == null ? "" : String(service.priceCents / 100));
  const [minutes, setMinutes] = useState(String(service.durationMinutes));
  const [manual, setManual] = useState(service.manualPrice);
  const [message, setMessage] = useState<string | null>(null);

  async function save() {
    const priceCents = manual ? null : parseRinggit(price);
    if (!manual && priceCents == null) {
      setMessage("请填写价格");
      return;
    }
    setMessage(null);
    try {
      await api(`/api/services/${service.id}`, {
        method: "PATCH",
        body: JSON.stringify({
          name,
          category,
          durationMinutes: Number(minutes),
          manualPrice: manual,
          priceCents,
        }),
      });
      setEditing(false);
      onSaved();
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "没有改成");
    }
  }

  async function toggle() {
    setMessage(null);
    try {
      await api(`/api/services/${service.id}`, { method: "PATCH", body: JSON.stringify({ active: !service.active }) });
      onSaved();
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "没有改成");
    }
  }

  if (!editing) {
    return (
      <Panel className={service.active ? "" : "opacity-60"}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="font-heading text-2xl">{service.name}</p>
            <p className="text-sm text-muted-foreground">
              {service.categoryName} · {service.durationMinutes} 分钟 · {service.manualPrice ? "自己定价" : formatRM(service.priceCents ?? 0)}
              {service.active ? "" : " · 已停用"}
            </p>
          </div>
          <div className="flex gap-2">
            <BigButton type="button" variant="outline" onClick={() => setEditing(true)}>
              修改
            </BigButton>
            <BigButton type="button" variant="secondary" onClick={() => void toggle()}>
              {service.active ? "停用" : "启用"}
            </BigButton>
          </div>
        </div>
        {message ? <p className="mt-2 text-sm text-destructive">{message}</p> : null}
      </Panel>
    );
  }

  return (
    <Panel>
      <form
        className="grid gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          void save();
        }}
      >
        <TextInput value={name} onChange={(event) => setName(event.target.value)} aria-label="项目名字" required />
        <TextInput value={category} list="categories" onChange={(event) => setCategory(event.target.value)} aria-label="分类" required />
        <div className="grid grid-cols-2 gap-2">
          <TextInput value={minutes} onChange={(event) => setMinutes(event.target.value)} aria-label="分钟" inputMode="numeric" required />
          <TextInput value={price} onChange={(event) => setPrice(event.target.value)} aria-label="价格" disabled={manual} />
        </div>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={manual} onChange={(event) => setManual(event.target.checked)} />
          自己定价
        </label>
        {message ? <p className="text-sm text-destructive">{message}</p> : null}
        <div className="flex gap-2">
          <BigButton type="submit">保存</BigButton>
          <BigButton type="button" variant="outline" onClick={() => setEditing(false)}>
            取消
          </BigButton>
        </div>
      </form>
    </Panel>
  );
}
