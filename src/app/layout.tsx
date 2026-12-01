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
  title: { default: "甲记", template: "%s · 甲记" },
  description: "美甲店的预约、顾客生日提醒和收银。现金或 TnG。",
  applicationName: "甲记",
  appleWebApp: { capable: true, title: "甲记", statusBarStyle: "default" },
};

export const viewport: Viewport = {
  themeColor: "#8e2a38",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="zh-CN" className={`${sans.variable} ${serif.variable} ${display.variable} h-full antialiased`}>
      <body className="min-h-full bg-background font-sans text-foreground">
        <Suspense fallback={<div className="p-8 text-sm text-muted-foreground">打开甲记…</div>}>
          <AppShell>{children}</AppShell>
        </Suspense>
      </body>
    </html>
  );
}
