import type { AppointmentStatus } from "@/lib/types";

export const STATUS_LABEL: Record<AppointmentStatus, string> = {
  pending: "待确认",
  confirmed: "已确认",
  completed: "已完成",
  cancelled: "已取消",
  no_show: "未到",
};

export const WEEKDAY_LABEL = ["周日", "周一", "周二", "周三", "周四", "周五", "周六"];

export function customerCode(id: string): string {
  return id.replace(/-/g, "").slice(0, 8).toUpperCase();
}
