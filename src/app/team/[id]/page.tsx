import type { Metadata } from "next";
import { Suspense } from "react";
import { StaffScreen } from "@/components/staff-screen";

export const metadata: Metadata = { title: "美甲师" };

export default function StaffPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<p className="text-sm text-muted-foreground">打开美甲师…</p>}>
      <StaffRoute params={params} />
    </Suspense>
  );
}

async function StaffRoute({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <StaffScreen id={id} />;
}
