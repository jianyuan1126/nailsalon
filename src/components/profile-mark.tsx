"use client";

import { useQuery } from "@/components/gate";
import { cn } from "cn";

export function ProfileMark({ className }: { className?: string }) {
  const session = useQuery<{ hasAvatar: boolean; avatarAt: string | null }>("/api/session");
  const photo = session.data?.hasAvatar && session.data.avatarAt
    ? `/api/profile/avatar?v=${encodeURIComponent(session.data.avatarAt)}`
    : null;
  return (
    <img
      src={photo ?? "/kitro-logo.jpg"}
      alt={photo ? "头像" : "Kitro Nail Salon"}
      width={44}
      height={44}
      className={cn("rounded-full object-cover ring-1 ring-foreground/10", className)}
    />
  );
}
