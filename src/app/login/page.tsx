import type { Metadata } from "next";
import { Suspense } from "react";
import { LoginScreen } from "@/components/login-screen";

export const metadata: Metadata = { title: "进入" };

export default function LoginPage() {
  return (
    <Suspense fallback={<p className="text-sm text-muted-foreground">打开 Kitro…</p>}>
      <LoginScreen />
    </Suspense>
  );
}
