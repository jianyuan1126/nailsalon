"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { BookOpen, CalendarDays, SunMedium, Users, Wallet } from "lucide-react";
import { ApiError, api, loginPath, needsLogin } from "@/lib/api-client";
import { cn } from "cn";
import { GateProvider, useGate } from "@/components/gate";

const NAV = [
  { href: "/", label: "今日", icon: SunMedium },
  { href: "/book", label: "预约", icon: CalendarDays },
  { href: "/checkout", label: "收银", icon: Wallet },
  { href: "/customers", label: "顾客", icon: Users },
  { href: "/ledger", label: "账本", icon: BookOpen },
];

function active(pathname: string, href: string): boolean {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function AppShell({ children }: { children: React.ReactNode }) {
  return (
    <GateProvider>
      <Frame>{children}</Frame>
    </GateProvider>
  );
}

function Frame({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { locked, setLocked } = useGate();
  const [birthdays, setBirthdays] = useState(0);
  const [accountName, setAccountName] = useState("");

  useEffect(() => {
    if (pathname === "/login") return;
    let cancelled = false;
    api<{ displayName: string }>("/api/session")
      .then((result) => {
        if (!cancelled) setAccountName(result.displayName);
      })
      .catch((error: unknown) => {
        if (needsLogin(error)) router.push(loginPath());
      });
    api<{ count: number }>("/api/birthdays")
      .then((result) => {
        if (!cancelled) setBirthdays(result.count);
      })
      .catch((error: unknown) => {
        if (needsLogin(error)) {
          router.push(loginPath());
          return;
        }
        if (error instanceof ApiError && error.status === 401) setLocked(true);
      });
    return () => {
      cancelled = true;
    };
  }, [pathname, router, setLocked]);

  async function lockShop() {
    try {
      await api("/api/logout", { method: "POST" });
    } finally {
      router.push("/login");
    }
  }

  if (pathname === "/login") {
    return <div className="mx-auto w-full max-w-3xl px-4 py-6">{children}</div>;
  }

  return (
    <div className="min-h-full md:grid md:grid-cols-[15.5rem_minmax(0,1fr)]">
      <aside className="sticky top-0 hidden h-svh flex-col border-r border-border bg-card/80 px-4 py-6 md:flex">
        <Wordmark />
        <nav className="mt-8 grid gap-1" aria-label="主要">
          {NAV.map((item) => (
            <NavLink key={item.href} item={item} pathname={pathname} birthdays={birthdays} />
          ))}
        </nav>
        <Link href="/team" className="mt-4 rounded-2xl px-3 py-2 text-sm font-medium text-foreground hover:bg-muted">
          美甲师
        </Link>
        <Link
          href="/settings"
          aria-current={pathname === "/settings" ? "page" : undefined}
          className="rounded-2xl px-3 py-2 text-sm font-medium text-foreground hover:bg-muted"
        >
          设置
        </Link>
        <div className="mt-auto grid gap-2 px-3">
          {accountName ? <p className="text-sm font-medium text-foreground">{accountName}</p> : null}
          <button type="button" className="text-left text-sm font-medium text-foreground" onClick={() => void lockShop()}>
            锁上
          </button>
          <p className="text-xs leading-5 text-muted-foreground">马来西亚时间 · 令吉</p>
        </div>
      </aside>
      <div className="min-w-0">
        <div className="mx-auto flex w-full max-w-3xl flex-col px-4 pt-4 pb-28 md:px-8 md:pt-8 md:pb-16">
          <header className="mb-5 flex items-center justify-between md:hidden">
            <Wordmark compact />
            <span className="flex items-center gap-3">
              <Link href="/settings" className="text-sm font-medium text-foreground">
                设置
              </Link>
              <button type="button" className="text-sm font-medium text-foreground" onClick={() => void lockShop()}>
                锁上
              </button>
              <Link href="/team" className="text-sm font-medium text-foreground">
                美甲师
              </Link>
            </span>
          </header>
          {locked ? <Locked /> : children}
        </div>
      </div>
      <nav
        className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-card/95 backdrop-blur md:hidden"
        style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
        aria-label="主要"
      >
        <ul className="grid grid-cols-5">
          {NAV.map((item) => {
            const Icon = item.icon;
            const on = active(pathname, item.href);
            return (
              <li key={item.href}>
                <Link
                  href={item.href}
                  aria-current={on ? "page" : undefined}
                  className={cn(
                    "relative flex flex-col items-center gap-1 py-2.5 text-[11px]",
                    on ? "text-primary" : "text-muted-foreground",
                  )}
                >
                  <Icon className="size-5" aria-hidden />
                  {item.label}
                  {item.href === "/customers" && birthdays > 0 ? (
                    <span className="absolute top-1 right-[calc(50%-1.3rem)] grid min-w-4 place-items-center rounded-full bg-primary px-1 text-[10px] leading-4 text-primary-foreground">
                      {birthdays}
                    </span>
                  ) : null}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </div>
  );
}

function NavLink({
  item,
  pathname,
  birthdays,
}: {
  item: (typeof NAV)[number];
  pathname: string;
  birthdays: number;
}) {
  const Icon = item.icon;
  const on = active(pathname, item.href);
  return (
    <Link
      href={item.href}
      aria-current={on ? "page" : undefined}
      className={cn(
        "flex items-center gap-3 rounded-2xl px-3 py-2.5 text-sm",
        on ? "bg-primary text-primary-foreground" : "text-foreground hover:bg-muted",
      )}
    >
      <Icon className="size-4" aria-hidden />
      <span className="flex-1">{item.label}</span>
      {item.href === "/customers" && birthdays > 0 ? (
        <span className={cn("rounded-full px-1.5 text-xs", on ? "bg-primary-foreground text-primary" : "bg-primary text-primary-foreground")}>
          {birthdays}
        </span>
      ) : null}
    </Link>
  );
}

export function Wordmark({ compact = false }: { compact?: boolean }) {
  return (
    <div className="flex items-center gap-2.5">
      <span className="grid size-10 place-items-center rounded-2xl bg-primary text-primary-foreground shadow-sm">
        <BottleIcon />
      </span>
      <span>
        <span className="block font-heading text-xl leading-none">甲记</span>
        {compact ? null : <span className="mt-1 block text-xs text-muted-foreground">预约 · 顾客 · 收银</span>}
      </span>
    </div>
  );
}

function BottleIcon() {
  return (
    <svg viewBox="0 0 24 24" className="size-5" aria-hidden>
      <path
        d="M12 2.5c2.6 3.4 3.5 5.6 3.5 7.8a3.5 3.5 0 0 1-7 0c0-2.2.9-4.4 3.5-7.8Z"
        fill="currentColor"
      />
      <path d="M9.2 15.2h5.6c.7 0 1.2.5 1.2 1.2v3.1c0 .6-.5 1-1 1H9c-.6 0-1-.4-1-1v-3.1c0-.7.5-1.2 1.2-1.2Z" fill="currentColor" />
    </svg>
  );
}

function Locked() {
  return (
    <section className="rounded-[1.75rem] bg-card px-5 py-8 shadow-sm ring-1 ring-foreground/5">
      <h1 className="font-heading text-3xl">这本账还没打开</h1>
      <p className="mt-3 text-sm leading-6 text-muted-foreground">
        甲记记下顾客电话、生日和每一笔收款。发布时请选「仅自己」。不要选公开，这样只有你能看见这些资料。
      </p>
    </section>
  );
}
