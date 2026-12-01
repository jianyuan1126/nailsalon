import type { Metadata } from "next";
import { BookScreen } from "@/components/book-screen";

export const metadata: Metadata = { title: "预约" };

export default function BookPage() {
  return <BookScreen />;
}
