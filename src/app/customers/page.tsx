import type { Metadata } from "next";
import { CustomersScreen } from "@/components/customers-screen";

export const metadata: Metadata = { title: "顾客" };

export default function CustomersPage() {
  return <CustomersScreen />;
}
