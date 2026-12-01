import type { Metadata } from "next";
import { LedgerScreen } from "@/components/ledger-screen";

export const metadata: Metadata = { title: "账本" };

export default function LedgerPage() {
  return <LedgerScreen />;
}
