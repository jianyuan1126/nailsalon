import type { Metadata } from "next";
import { ServicesScreen } from "@/components/services-screen";

export const metadata: Metadata = { title: "项目" };

export default function ServicesPage() {
  return <ServicesScreen />;
}
