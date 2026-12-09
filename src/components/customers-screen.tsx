"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { api, loginPath, needsLogin } from "@/lib/api-client";
import { daysUntilBirthday } from "@/lib/birthday";
import { customerPagePath } from "@/lib/customer-page";
import { formatMonthDay, salonToday } from "@/lib/format";
import type { Customer } from "@/lib/types";
import { CustomerDialog } from "@/components/customer-dialog";
import { useQuery } from "@/components/gate";
import { BigButton, EmptyState, ErrorBlock, LoadingBlock, PageHeading, TextInput } from "@/components/widgets";
import { Trash2 } from "lucide-react";

const REVEAL = 76;

type CustomerPage = { customers: Customer[]; nextCursor: string | null };

export function CustomersScreen() {
  const router = useRouter();
  const birthdays = useQuery<{ birthdays: unknown[] }>("/api/birthdays");
  const [query, setQuery] = useState("");
  const [debounced, setDebounced] = useState("");
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [listError, setListError] = useState<string | null>(null);
  const [revision, setRevision] = useState(0);
  const [open, setOpen] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const sentinel = useRef<HTMLDivElement>(null);
  const genRef = useRef(0);
  const busy = useRef(false);
  const cursorRef = useRef<string | null>(null);
  const queryRef = useRef("");
  const today = salonToday();
  cursorRef.current = nextCursor;
  queryRef.current = debounced;

  useEffect(() => {
    const handle = setTimeout(() => setDebounced(query.trim()), query.trim() ? 250 : 0);
    return () => clearTimeout(handle);
  }, [query]);

  useEffect(() => {
    const generation = ++genRef.current;
    busy.current = false;
    cursorRef.current = null;
    setCustomers([]);
    setNextCursor(null);
    setLoading(true);
    setListError(null);
    setOpenId(null);
    api<CustomerPage>(customerPagePath(debounced, null))
      .then((page) => {
        if (generation !== genRef.current) return;
        setCustomers(page.customers);
        setNextCursor(page.nextCursor);
        setLoading(false);
      })
      .catch((err: unknown) => {
        if (generation !== genRef.current) return;
        if (needsLogin(err)) {
          router.push(loginPath());
          return;
        }
        setCustomers([]);
        setNextCursor(null);
        setListError(err instanceof Error ? err.message : "网络不太稳，请再试一次");
        setLoading(false);
      });
  }, [debounced, revision, router]);

  const loadMore = useCallback(async () => {
    const cursor = cursorRef.current;
    const generation = genRef.current;
    if (!cursor || busy.current) return;
    busy.current = true;
    setLoadingMore(true);
    try {
      const page = await api<CustomerPage>(customerPagePath(queryRef.current, cursor));
      if (generation !== genRef.current) return;
      setCustomers((current) => {
        const seen = new Set(current.map((customer) => customer.id));
        const added = page.customers.filter((customer) => !seen.has(customer.id));
        return added.length === 0 ? current : [...current, ...added];
      });
      setNextCursor(page.nextCursor);
    } catch (err: unknown) {
      if (generation !== genRef.current) return;
      if (needsLogin(err)) {
        router.push(loginPath());
        return;
      }
      setListError(err instanceof Error ? err.message : "网络不太稳，请再试一次");
    } finally {
      busy.current = false;
      if (generation === genRef.current) setLoadingMore(false);
    }
  }, [router]);

  useEffect(() => {
    const node = sentinel.current;
    if (!node || !nextCursor) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) void loadMore();
      },
      { rootMargin: "240px" },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [nextCursor, loadMore, customers.length]);

  async function remove(customer: Customer) {
    setDeletingId(customer.id);
    setActionError(null);
    try {
      await api(`/api/customers/${customer.id}`, { method: "DELETE" });
      setCustomers((current) => current.filter((item) => item.id !== customer.id));
      setOpenId(null);
      setNotice(`${customer.name} 已删掉。`);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "没有删掉");
    } finally {
      setDeletingId(null);
    }
  }

  const upcomingCount = birthdays.data?.birthdays.length ?? null;

  return (
    <div className="grid gap-5">
      <PageHeading title="顾客" action={<BigButton onClick={() => setOpen(true)}>新顾客</BigButton>} />
      <TextInput value={query} onChange={(event) => setQuery(event.target.value)} placeholder="搜名字或手机号" aria-label="搜索顾客" />
      <p className="text-sm text-muted-foreground">向左滑可删除。</p>
      {notice ? <p className="rounded-2xl bg-accent px-3 py-2 text-sm text-accent-foreground">{notice}</p> : null}
      {actionError ? <p className="text-sm text-destructive">{actionError}</p> : null}
      {upcomingCount == null ? null : upcomingCount > 0 ? (
        <p className="text-sm text-muted-foreground">未来 30 天有 {upcomingCount} 位生日，名字旁边会标出来。</p>
      ) : (
        <p className="text-sm text-muted-foreground">未来 30 天没有生日。</p>
      )}
      {loading && customers.length === 0 ? <LoadingBlock /> : null}
      {!loading && listError && customers.length === 0 ? (
        <ErrorBlock message={listError} onRetry={() => setRevision((value) => value + 1)} />
      ) : null}
      {!loading && !listError && customers.length === 0 ? (
        debounced ? (
          <EmptyState title="没有找到" body="换个名字或手机号再搜。" />
        ) : (
          <EmptyState title="名册还是空的" body="把常来的那位先记下来。生日前一个月，今天这一页会提醒你。" action={<BigButton onClick={() => setOpen(true)}>记下第一位</BigButton>} />
        )
      ) : null}
      {customers.length > 0 ? (
        <ul className="grid gap-2">
          {customers.map((customer) => (
            <SwipeCustomerRow
              key={customer.id}
              customer={customer}
              today={today}
              revealed={openId === customer.id}
              deleting={deletingId === customer.id}
              onReveal={(next) => setOpenId(next ? customer.id : null)}
              onDelete={() => void remove(customer)}
            />
          ))}
        </ul>
      ) : null}
      {listError && customers.length > 0 ? <p className="text-sm text-destructive">{listError}</p> : null}
      {loadingMore ? <p className="text-center text-sm text-muted-foreground">正在读取…</p> : null}
      {nextCursor ? <div ref={sentinel} className="h-8" aria-hidden /> : null}
      <CustomerDialog
        open={open}
        onOpenChange={setOpen}
        onSaved={(customer) => {
          setNotice(`${customer.name} 已记下。`);
          setRevision((value) => value + 1);
        }}
      />
    </div>
  );
}

function SwipeCustomerRow({
  customer,
  today,
  revealed,
  deleting,
  onReveal,
  onDelete,
}: {
  customer: Customer;
  today: string;
  revealed: boolean;
  deleting: boolean;
  onReveal: (open: boolean) => void;
  onDelete: () => void;
}) {
  const [offset, setOffset] = useState(0);
  const [dragging, setDragging] = useState(false);
  const startRef = useRef<{ x: number; y: number; offset: number; dragging: boolean } | null>(null);
  const offsetRef = useRef(0);
  const draggedRef = useRef(false);
  const days = customer.birthMonth != null && customer.birthDay != null ? daysUntilBirthday(customer.birthMonth, customer.birthDay, today) : 999;
  const soon = days <= 30;

  function slide(next: number) {
    offsetRef.current = next;
    setOffset(next);
  }

  useEffect(() => {
    if (startRef.current?.dragging) return;
    slide(revealed ? -REVEAL : 0);
  }, [revealed]);

  function onPointerDown(event: React.PointerEvent<HTMLAnchorElement>) {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    startRef.current = { x: event.clientX, y: event.clientY, offset: offsetRef.current, dragging: false };
  }

  function onPointerMove(event: React.PointerEvent<HTMLAnchorElement>) {
    const start = startRef.current;
    if (!start) return;
    const dx = event.clientX - start.x;
    const dy = event.clientY - start.y;
    if (!start.dragging) {
      if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
      if (Math.abs(dy) > Math.abs(dx)) {
        startRef.current = null;
        return;
      }
      start.dragging = true;
      setDragging(true);
      event.currentTarget.setPointerCapture(event.pointerId);
    }
    slide(Math.min(0, Math.max(-REVEAL, start.offset + dx)));
  }

  function onPointerEnd(event: React.PointerEvent<HTMLAnchorElement>) {
    const start = startRef.current;
    startRef.current = null;
    if (!start?.dragging) return;
    draggedRef.current = true;
    setDragging(false);
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
    const next = offsetRef.current < -REVEAL / 2;
    slide(next ? -REVEAL : 0);
    onReveal(next);
  }

  return (
    <li className="relative overflow-hidden rounded-[1.5rem]">
      <button
        type="button"
        className="absolute inset-y-0 right-0 flex w-[4.75rem] items-center justify-center bg-destructive text-white disabled:opacity-60"
        aria-label={`删除 ${customer.name}`}
        tabIndex={revealed ? 0 : -1}
        disabled={deleting}
        onClick={onDelete}
      >
        <Trash2 className="size-5" />
      </button>
      <Link
        href={`/customers/${customer.id}`}
        className={`relative z-10 flex items-center justify-between gap-3 bg-card px-4 py-3 ring-1 ring-foreground/5 touch-pan-y ${dragging ? "" : "transition-transform duration-200 ease-out"}`}
        style={{ transform: `translateX(${offset}px)` }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerEnd}
        onPointerCancel={onPointerEnd}
        onClick={(event) => {
          if (draggedRef.current) {
            draggedRef.current = false;
            event.preventDefault();
            return;
          }
          if (revealed) {
            event.preventDefault();
            onReveal(false);
          }
        }}
      >
        <span className="min-w-0">
          <span className="block truncate font-medium">{customer.name}</span>
          <span className="text-sm text-muted-foreground">{customer.phone}</span>
        </span>
        <span className={`shrink-0 text-right text-sm ${soon ? "text-primary" : "text-muted-foreground"}`}>
          {soon ? (days === 0 ? "今天生日" : `还有 ${days} 天`) : customer.birthMonth && customer.birthDay ? formatMonthDay(customer.birthMonth, customer.birthDay) : ""}
        </span>
      </Link>
    </li>
  );
}
