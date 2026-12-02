import type { Metadata } from "next";
import { BirthdaysScreen } from "@/components/birthdays-screen";

export const metadata: Metadata = { title: "生日" };

export default function BirthdaysPage() {
  return <BirthdaysScreen />;
}
