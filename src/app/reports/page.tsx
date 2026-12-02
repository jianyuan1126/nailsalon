import type { Metadata } from "next";
import { ReportsScreen } from "@/components/reports-screen";

export const metadata: Metadata = { title: "报表" };

export default function ReportsPage() {
  return <ReportsScreen />;
}
