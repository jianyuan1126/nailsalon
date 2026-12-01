import type { Metadata } from "next";
import { Suspense } from "react";
import { CheckoutScreen } from "@/components/checkout-screen";

export const metadata: Metadata = { title: "收银" };

export default function CheckoutPage() {
  return (
    <Suspense fallback={<p className="text-sm text-muted-foreground">打开收银…</p>}>
      <CheckoutScreen />
    </Suspense>
  );
}
