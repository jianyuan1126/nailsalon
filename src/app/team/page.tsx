import type { Metadata } from "next";
import { TeamScreen } from "@/components/team-screen";

export const metadata: Metadata = { title: "美甲师" };

export default function TeamPage() {
  return <TeamScreen />;
}
