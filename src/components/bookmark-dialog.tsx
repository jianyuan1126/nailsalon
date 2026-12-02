"use client";

import { startTransition, useEffect, useState } from "react";
import { api } from "@/lib/api-client";
import { BOOKMARK_COLORS, type Bookmark, type BookmarkColor } from "@/lib/label-colors";
import type { Technician } from "@/lib/types";
import { BigButton, Field, TextInput } from "@/components/widgets";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";

export function BookmarkDialog({
  open,
  onOpenChange,
  technicians,
  day,
  onSaved,
  onChanged,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  technicians: Technician[];
  day: string;
  onSaved: () => void;
  onChanged: () => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader className="pr-8">
          <DialogTitle>书签</DialogTitle>
          <DialogDescription>自己起名字、选颜色，再标到这几天。例如蓝色 holiday，红色 fetch son back。不会挡住预约。</DialogDescription>
        </DialogHeader>
        {open ? (
          <BookmarkForm
            key={day}
            technicians={technicians.filter((person) => person.active)}
            day={day}
            onChanged={onChanged}
            onSaved={() => {
              onSaved();
              onOpenChange(false);
            }}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

function BookmarkForm({
  technicians,
  day,
  onSaved,
  onChanged,
}: {
  technicians: Technician[];
  day: string;
  onSaved: () => void;
  onChanged: () => void;
}) {
  const [bookmarks, setBookmarks] = useState<Bookmark[]>([]);
  const [bookmarkId, setBookmarkId] = useState("");
  const [name, setName] = useState("");
  const [color, setColor] = useState<BookmarkColor>("blue");
  const [technicianId, setTechnicianId] = useState("");
  const [startsOn, setStartsOn] = useState(day);
  const [endsOn, setEndsOn] = useState(day);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let live = true;
    api<{ bookmarks: Bookmark[] }>("/api/bookmarks")
      .then((data) => {
        if (!live) return;
        startTransition(() => setBookmarks(data.bookmarks));
      })
      .catch((err: unknown) => {
        if (!live) return;
        startTransition(() => setError(err instanceof Error ? err.message : "没有读到书签"));
      });
    return () => {
      live = false;
    };
  }, []);

  async function save(event: React.FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError(null);
    try {
      let id = bookmarkId;
      const typed = name.trim();
      if (typed) {
        const created = await api<{ bookmark: Bookmark }>("/api/bookmarks", {
          method: "POST",
          body: JSON.stringify({ name: typed, color }),
        });
        id = created.bookmark.id;
      }
      if (!id) {
        setError("请选择或新建一个书签");
        return;
      }
      await api("/api/bookmark-marks", {
        method: "POST",
        body: JSON.stringify({ bookmarkId: id, technicianId: technicianId || null, startsOn, endsOn }),
      });
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : "没有记下");
    } finally {
      setSaving(false);
    }
  }

  async function removeSelected() {
    if (!bookmarkId) return;
    setSaving(true);
    setError(null);
    try {
      await api(`/api/bookmarks/${bookmarkId}`, { method: "DELETE" });
      setBookmarks((current) => current.filter((item) => item.id !== bookmarkId));
      setBookmarkId("");
      onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : "没有删掉");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form className="grid min-w-0 gap-3" onSubmit={(event) => void save(event)}>
      {bookmarks.length > 0 ? (
        <Field label="已有书签">
          <div className="flex flex-wrap gap-2">
            {bookmarks.map((item) => (
              <Button
                key={item.id}
                type="button"
                variant={item.id === bookmarkId && name.trim() === "" ? "default" : "outline"}
                className="rounded-[10px]"
                onClick={() => {
                  setBookmarkId(item.id);
                  setName("");
                  setColor(item.color);
                }}
              >
                <span className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: BOOKMARK_COLORS[item.color] }} />
                {item.name}
              </Button>
            ))}
          </div>
          {bookmarkId && name.trim() === "" ? (
            <button type="button" className="justify-self-start text-sm text-destructive" disabled={saving} onClick={() => void removeSelected()}>
              删除这个书签
            </button>
          ) : null}
        </Field>
      ) : null}
      <Field label="新书签" htmlFor="bookmark-name">
        <TextInput
          id="bookmark-name"
          value={name}
          maxLength={24}
          placeholder="例如 holiday"
          onChange={(event) => setName(event.target.value)}
        />
        <div className="flex gap-2">
          {(Object.keys(BOOKMARK_COLORS) as BookmarkColor[]).map((item) => (
            <button
              key={item}
              type="button"
              aria-label={item}
              className={`size-8 rounded-full ${color === item ? "ring-2 ring-foreground ring-offset-2" : ""}`}
              style={{ backgroundColor: BOOKMARK_COLORS[item] }}
              onClick={() => setColor(item)}
            />
          ))}
        </div>
      </Field>
      <Field label="谁">
        <div className="grid grid-cols-2 gap-2">
          <Button type="button" variant={technicianId === "" ? "default" : "outline"} className="w-full rounded-[10px]" onClick={() => setTechnicianId("")}>
            全部
          </Button>
          {technicians.map((person) => (
            <Button
              key={person.id}
              type="button"
              variant={person.id === technicianId ? "default" : "outline"}
              className="w-full rounded-[10px]"
              onClick={() => setTechnicianId(person.id)}
            >
              {person.name}
            </Button>
          ))}
        </div>
      </Field>
      <div className="grid grid-cols-2 gap-2">
        <Field label="开始" htmlFor="bookmark-start">
          <DateBox id="bookmark-start" value={startsOn} onChange={setStartsOn} />
        </Field>
        <Field label="结束" htmlFor="bookmark-end">
          <DateBox id="bookmark-end" value={endsOn} onChange={setEndsOn} />
        </Field>
      </div>
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
      <BigButton type="submit" className="rounded-[10px]" disabled={saving || (!bookmarkId && name.trim() === "")}>
        {saving ? "正在保存…" : "保存书签"}
      </BigButton>
    </form>
  );
}

function DateBox({ id, value, onChange }: { id: string; value: string; onChange: (value: string) => void }) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  const label = match ? `${match[1]}/${match[2]}/${match[3]}` : "选择日期";
  return (
    <div className="relative h-12 min-w-0 overflow-hidden rounded-[10px] border border-input bg-card focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/40">
      <span className="pointer-events-none flex h-full items-center px-3.5 text-base">{label}</span>
      <input id={id} type="date" required value={value} onChange={(event) => onChange(event.target.value)} className="absolute inset-0 z-10 h-full w-full cursor-pointer opacity-0" />
    </div>
  );
}
