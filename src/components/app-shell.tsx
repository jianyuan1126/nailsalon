"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { startTransition, useEffect, useRef, useState } from "react";
import {
  BookOpen,
  CalendarDays,
  Cake,
  Ellipsis,
  LogOut,
  Settings,
  Sparkles,
  SunMedium,
  UserRound,
  Users,
  Wallet,
} from "lucide-react";
import { ApiError, api, loginPath, needsLogin } from "@/lib/api-client";
import { isAdmin } from "@/lib/access";
import { cn } from "cn";
import { GateProvider, useGate } from "@/components/gate";
import { ProfileMark } from "@/components/profile-mark";

type Item = {
  href: string;
  label: string;
  icon: typeof SunMedium;
  admin?: boolean;
};

const NAV: Item[] = [
  { href: "/", label: "今日", icon: SunMedium },
  { href: "/book", label: "预约", icon: CalendarDays },
  { href: "/customers", label: "顾客", icon: Users },
  { href: "/team", label: "美甲师", icon: UserRound },
  { href: "/services", label: "项目", icon: Sparkles, admin: true },
  { href: "/checkout", label: "收银", icon: Wallet },
  { href: "/birthdays", label: "生日", icon: Cake },
  { href: "/reports", label: "报表", icon: BookOpen },
  { href: "/settings", label: "设置", icon: Settings },
];

const MOBILE: Item[] = [
  { href: "/", label: "今日", icon: SunMedium },
  { href: "/book", label: "预约", icon: CalendarDays },
  { href: "/checkout", label: "收银", icon: Wallet },
  { href: "/customers", label: "顾客", icon: Users },
  { href: "/reports", label: "报表", icon: BookOpen },
];

type Session = { displayName: string; role: string; technicianId: string | null };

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
  const pageRef = useRef<HTMLDivElement>(null);
  const skipEnter = useRef(true);
  const [birthdays, setBirthdays] = useState(0);
  const [session, setSession] = useState<Session | null>(null);
  const [more, setMore] = useState(false);
  const wide = pathname === "/book" || pathname.startsWith("/reports");

  useEffect(() => {
    if (pathname === "/login") return;
    let cancelled = false;
    api<Session>("/api/session")
      .then((result) => {
        if (!cancelled) startTransition(() => setSession(result));
      })
      .catch((error: unknown) => {
        if (needsLogin(error)) router.push(loginPath());
      });
    api<{ count: number }>("/api/birthdays")
      .then((result) => {
        if (!cancelled) startTransition(() => setBirthdays(result.count));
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

  useEffect(() => {
    if (skipEnter.current) {
      skipEnter.current = false;
      return;
    }
    const node = pageRef.current;
    if (!node) return;
    node.classList.remove("page-enter");
    void node.offsetWidth;
    node.classList.add("page-enter");
  }, [pathname]);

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

  const admin = session ? isAdmin(session.role) : true;
  const items = NAV.filter((item) => admin || !item.admin).map((item) => {
    if (item.href === "/team" && session?.role === "staff" && session.technicianId) {
      return { ...item, href: `/team/${session.technicianId}` };
    }
    return item;
  });

  return (
    <div className="min-h-full md:grid md:grid-cols-[15.5rem_minmax(0,1fr)]">
      <aside className="sticky top-0 hidden h-svh min-w-0 flex-col overflow-hidden border-r border-border bg-card/80 px-4 py-6 md:flex">
        <Wordmark />
        <nav className="mt-8 grid gap-1" aria-label="主要">
          {items.map((item) => (
            <NavLink key={item.href} item={item} pathname={pathname} birthdays={birthdays} />
          ))}
        </nav>
        <div className="mt-auto grid gap-2 px-3">
          {session?.displayName ? <p className="text-sm font-medium text-foreground">{session.displayName}</p> : null}
          <button
            type="button"
            className="inline-flex h-10 items-center justify-center gap-2 rounded-[10px] border border-border bg-card px-3 text-sm"
            onClick={() => void lockShop()}
          >
            <LogOut className="size-4" aria-hidden />
            Sign out
          </button>
          <p className="text-xs leading-5 text-muted-foreground">马来西亚时间 · 令吉</p>
        </div>
      </aside>
      <div className="min-w-0">
        <div ref={pageRef} className={cn("page-enter mx-auto flex w-full flex-col px-4 pb-28 md:px-8 md:pt-8 md:pb-16", pathname === "/" ? "pt-4" : "pt-3", wide ? "max-w-6xl" : "max-w-3xl")}>
          {pathname === "/" ? (
            <header className="mb-5 flex items-center justify-between md:hidden">
              <ProfileMark className="size-11" />
              <button
                type="button"
                className="inline-flex h-10 items-center gap-2 rounded-[10px] border border-border bg-card px-3 text-sm"
                onClick={() => void lockShop()}
              >
                <LogOut className="size-4" aria-hidden />
                Sign out
              </button>
            </header>
          ) : null}
          {locked ? <Locked /> : children}
        </div>
      </div>
      <nav
        className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-card/95 backdrop-blur md:hidden"
        style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
        aria-label="主要"
      >
        <ul className="grid grid-cols-6">
          {MOBILE.map((item) => {
            const Icon = item.icon;
            const on = active(pathname, item.href);
            return (
              <li key={item.href}>
                <Link
                  href={item.href}
                  aria-current={on ? "page" : undefined}
                  className={cn("flex flex-col items-center gap-1 py-2.5 text-[11px] transition-colors", on ? "text-primary" : "text-muted-foreground")}
                >
                  <Icon className="size-5" aria-hidden />
                  {item.label}
                </Link>
              </li>
            );
          })}
          <li>
            <button
              type="button"
              className="flex w-full flex-col items-center gap-1 py-2.5 text-[11px] text-muted-foreground"
              onClick={() => setMore((open) => !open)}
            >
              <Ellipsis className="size-5" aria-hidden />
              更多
            </button>
          </li>
        </ul>
        {more ? (
          <div className="grid grid-cols-2 gap-2 border-t border-border px-3 py-3">
            {items
              .filter((item) => !MOBILE.some((mobile) => mobile.href === item.href || item.href.startsWith(`${mobile.href}/`)))
              .map((item) => {
                const Icon = item.icon;
                return (
                <Link
                  key={item.href}
                  href={item.href}
                  className="inline-flex items-center gap-2 rounded-2xl bg-muted px-3 py-2 text-sm"
                  onClick={() => setMore(false)}
                >
                  <Icon className="size-4 shrink-0" aria-hidden />
                  {item.label}
                  {item.href === "/birthdays" && birthdays > 0 ? ` · ${birthdays}` : ""}
                </Link>
                );
              })}
            <button
              type="button"
              className="col-span-2 inline-flex h-10 items-center justify-center gap-2 rounded-[10px] border border-border bg-card text-sm"
              onClick={() => void lockShop()}
            >
              <LogOut className="size-4" aria-hidden />
              Sign out
            </button>
          </div>
        ) : null}
      </nav>
    </div>
  );
}

function NavLink({
  item,
  pathname,
  birthdays,
}: {
  item: Item;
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
      {item.href === "/birthdays" && birthdays > 0 ? (
        <span className={cn("rounded-full px-1.5 text-xs", on ? "bg-primary-foreground text-primary" : "bg-primary text-primary-foreground")}>
          {birthdays}
        </span>
      ) : null}
    </Link>
  );
}

export function Wordmark({ compact = false }: { compact?: boolean }) {
  return (
    <div className={compact ? "flex items-center" : "grid justify-items-center gap-2"}>
      <img
        src="/kitro-logo.jpg"
        alt="Kitro Nail Salon"
        width={compact ? 44 : 112}
        height={compact ? 44 : 112}
        className={
          compact
            ? "size-11 shrink-0 rounded-full object-cover ring-1 ring-foreground/10"
            : "size-28 shrink-0 rounded-full object-cover shadow-sm ring-1 ring-foreground/10"
        }
      />
      {compact ? null : <span className="text-xs text-muted-foreground">预约 · 顾客 · 收银</span>}
    </div>
  );
}

function Locked() {
  return (
    <section className="rounded-[1.75rem] bg-card px-5 py-8 shadow-sm ring-1 ring-foreground/5">
      <h1 className="font-heading text-3xl">这本账还没打开</h1>
      <p className="mt-3 text-sm leading-6 text-muted-foreground">
        Kitro 记下顾客电话、生日和每一笔收款。发布时请选「仅自己」。不要选公开，这样只有你能看见这些资料。
      </p>
    </section>
  );
}
