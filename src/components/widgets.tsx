"use client";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "cn";
import { formatRM } from "@/lib/money";

export const controlClass =
  "h-12 w-full rounded-[10px] border border-input bg-card px-3.5 text-base text-foreground outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/40 md:text-base";

export const selectClass = `${controlClass} select-chevron appearance-none bg-[image:var(--select-chevron)] bg-no-repeat bg-[length:1rem] bg-[position:right_0.7rem_center] pr-9`;

export function BigButton({ className, ...props }: React.ComponentProps<typeof Button>) {
  return <Button className={cn("h-12 rounded-full px-5 text-base", className)} {...props} />;
}

export function Money({ cents, className }: { cents: number; className?: string }) {
  return <span className={cn("font-display tabular-nums tracking-tight", className)}>{formatRM(cents)}</span>;
}

export function PageHeading({
  title,
  action,
}: {
  title: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="mb-5 flex items-end justify-between gap-3">
      <h1 className="font-heading text-3xl tracking-tight">{title}</h1>
      {action}
    </div>
  );
}

export function LoadingBlock() {
  return (
    <div className="grid gap-3" aria-busy="true">
      <div className="h-28 animate-pulse rounded-[1.5rem] bg-muted" />
      <div className="h-20 animate-pulse rounded-[1.5rem] bg-muted" />
      <span className="sr-only">正在读取</span>
    </div>
  );
}

export function ErrorBlock({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="rounded-[1.5rem] bg-card px-5 py-6 ring-1 ring-foreground/5">
      <p className="text-sm">{message}</p>
      <BigButton className="mt-4" variant="outline" onClick={onRetry}>
        再试一次
      </BigButton>
    </div>
  );
}

export function EmptyState({
  title,
  body,
  action,
}: {
  title: string;
  body: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="rounded-[1.75rem] border border-dashed border-border bg-card/80 px-5 py-10 text-center">
      <p className="font-heading text-xl">{title}</p>
      <p className="mx-auto mt-2 max-w-sm text-sm leading-6 text-muted-foreground">{body}</p>
      {action ? <div className="mt-4 flex justify-center">{action}</div> : null}
    </div>
  );
}

export function Field({
  label,
  htmlFor,
  hint,
  children,
}: {
  label: string;
  htmlFor?: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="grid min-w-0 gap-1.5">
      <Label htmlFor={htmlFor}>{label}</Label>
      {children}
      {hint ? <p className="text-xs leading-5 text-muted-foreground">{hint}</p> : null}
    </div>
  );
}

export function TextInput(props: React.ComponentProps<typeof Input>) {
  return <Input {...props} className={cn(controlClass, props.className)} />;
}

export function Panel({ children, className }: { children: React.ReactNode; className?: string }) {
  return <section className={cn("rounded-[1.75rem] bg-card p-4 shadow-sm ring-1 ring-foreground/5", className)}>{children}</section>;
}
