import type { Metadata } from "next";
import { DashboardScreen } from "@/components/dashboard-screen";

export const metadata: Metadata = { title: "今日" };

export default function HomePage() {
  return <DashboardScreen />;
}
