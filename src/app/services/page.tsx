import type { Metadata } from "next";
import { ServicesScreen } from "@/components/services-screen";

export const metadata: Metadata = { title: "价目" };

export default function ServicesPage() {
  return <ServicesScreen />;
}
