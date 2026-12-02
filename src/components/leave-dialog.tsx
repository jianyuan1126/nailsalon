"use client";

import { useState } from "react";
import { api } from "@/lib/api-client";
import type { Technician } from "@/lib/types";
import { BigButton, Field, TextInput } from "@/components/widgets";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";

export function LeaveDialog({
  open,
  onOpenChange,
  technicians,
  day,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  technicians: Technician[];
  day: string;
  onSaved: () => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader className="pr-8">
          <DialogTitle>记休假</DialogTitle>
          <DialogDescription>这一天会标在日历上，预约时不能再排给这位美甲师。</DialogDescription>
        </DialogHeader>
        {open ? (
          <LeaveForm
            key={day}
            technicians={technicians.filter((person) => person.active)}
            day={day}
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

function LeaveForm({
  technicians,
  day,
  onSaved,
}: {
  technicians: Technician[];
  day: string;
  onSaved: () => void;
}) {
  const [technicianId, setTechnicianId] = useState(technicians[0]?.id ?? "");
  const [startsOn, setStartsOn] = useState(day);
  const [endsOn, setEndsOn] = useState(day);
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function save(event: React.FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await api(`/api/technicians/${technicianId}/leave`, {
        method: "POST",
        body: JSON.stringify({ startsOn, endsOn, note }),
      });
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : "没有记下");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form className="grid min-w-0 gap-3" onSubmit={(event) => void save(event)}>
      <Field label="美甲师">
        <div className="grid grid-cols-2 gap-2">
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
        <Field label="开始" htmlFor="leave-start">
          <DateBox id="leave-start" value={startsOn} onChange={setStartsOn} />
        </Field>
        <Field label="结束" htmlFor="leave-end">
          <DateBox id="leave-end" value={endsOn} onChange={setEndsOn} />
        </Field>
      </div>
      <Field label="备注" htmlFor="leave-note">
        <TextInput id="leave-note" value={note} onChange={(event) => setNote(event.target.value)} placeholder="例如 回乡" />
      </Field>
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
      <BigButton type="submit" className="rounded-[10px]" disabled={saving || !technicianId}>
        {saving ? "正在保存…" : "保存休假"}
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
