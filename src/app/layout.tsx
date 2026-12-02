import type { Metadata, Viewport } from "next";
import { Fraunces, Noto_Sans_SC, Noto_Serif_SC } from "next/font/google";
import { Suspense } from "react";
import { AppShell } from "@/components/app-shell";
import "./globals.css";

const sans = Noto_Sans_SC({
  subsets: ["latin"],
  weight: ["400", "500", "700"],
  variable: "--font-noto",
  display: "swap",
});

const serif = Noto_Serif_SC({
  subsets: ["latin"],
  weight: ["600", "700"],
  variable: "--font-noto-serif",
  display: "swap",
});

const display = Fraunces({
  subsets: ["latin"],
  variable: "--font-fraunces",
  display: "swap",
});

export const metadata: Metadata = {
  title: { default: "Kitro Nail Salon", template: "%s · Kitro" },
  description: "Kitro Nail Salon 的预约、顾客生日提醒和收银。现金或 TnG。",
  applicationName: "Kitro Nail Salon",
  appleWebApp: { capable: true, title: "Kitro", statusBarStyle: "default" },
};

export const viewport: Viewport = {
  themeColor: "#b76e79",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="zh-CN" className={`${sans.variable} ${serif.variable} ${display.variable} h-full antialiased`}>
      <body className="min-h-full bg-background font-sans text-foreground">
        <style>{`
          @keyframes page-enter { from { opacity: 0; transform: translateY(8px); } to { opacity: 1; transform: none; } }
          @keyframes paid-pop { 0% { opacity: 0; transform: scale(0.55); } 65% { opacity: 1; transform: scale(1.08); } 100% { opacity: 1; transform: scale(1); } }
          @keyframes paid-rise { from { opacity: 0; transform: translateY(14px); } to { opacity: 1; transform: none; } }
          @keyframes paid-amount { from { opacity: 0; transform: scale(0.92); } to { opacity: 1; transform: scale(1); } }
          @keyframes paid-spark { 0% { opacity: 0; transform: translate(0, 0) scale(0.3); } 25% { opacity: 1; } 100% { opacity: 0; transform: translate(var(--x), var(--y)) scale(1); } }
          .page-enter { animation: page-enter 0.38s ease both; }
          .paid-pop { animation: paid-pop 0.55s cubic-bezier(0.2, 0.8, 0.2, 1) both; }
          .paid-rise { animation: paid-rise 0.5s ease 0.12s both; }
          .paid-amount { animation: paid-amount 0.45s ease 0.2s both; transform-origin: left center; }
          .paid-spark { position: absolute; top: 1.6rem; left: 50%; width: 0.55rem; height: 0.55rem; margin-left: -0.275rem; border-radius: 999px; background: #b76e79; animation: paid-spark 0.8s ease-out both; }
          .paid-spark-late { animation-delay: 0.08s; }
          @media (prefers-reduced-motion: reduce) {
            .page-enter, .paid-pop, .paid-rise, .paid-amount, .paid-spark { animation: none; }
          }
        `}</style>
        <Suspense fallback={<div className="p-8 text-sm text-muted-foreground">打开 Kitro…</div>}>
          <AppShell>{children}</AppShell>
        </Suspense>
      </body>
    </html>
  );
}
