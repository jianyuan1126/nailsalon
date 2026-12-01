import type { Metadata } from "next";
import { Suspense } from "react";
import { CustomerDetail } from "@/components/customer-detail";

export const metadata: Metadata = { title: "顾客" };

export default function CustomerPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<p className="text-sm text-muted-foreground">打开顾客…</p>}>
      <CustomerRoute params={params} />
    </Suspense>
  );
}

async function CustomerRoute({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <CustomerDetail id={id} />;
}
