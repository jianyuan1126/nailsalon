import type { Metadata } from "next";
import { redirect } from "next/navigation";

export const metadata: Metadata = { title: "报表" };

export default function LedgerPage() {
  redirect("/reports");
}
