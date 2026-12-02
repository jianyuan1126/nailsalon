export type ServiceGroup = "base" | "extend" | "effect" | "custom";

export type Service = {
  key: string;
  name: string;
  cents: number | null;
  minutes: number;
  group: ServiceGroup;
};

export const SERVICES: Service[] = [
  { key: "mani", name: "Mani", cents: 4800, minutes: 45, group: "base" },
  { key: "man-mani", name: "Man Mani", cents: 5800, minutes: 60, group: "base" },
  { key: "pedi", name: "Pedi", cents: 5800, minutes: 45, group: "base" },
  { key: "man-pedi", name: "Man Pedi", cents: 6800, minutes: 75, group: "base" },
  { key: "gel-mani", name: "Gel Mani", cents: 8800, minutes: 60, group: "base" },
  { key: "gel-pedi", name: "Gel Pedi", cents: 9800, minutes: 60, group: "base" },
  { key: "spa-gel-pedi", name: "Spa Gel Pedi", cents: 16800, minutes: 90, group: "base" },
  { key: "remove-gel", name: "Remove Gel", cents: 2000, minutes: 20, group: "extend" },
  { key: "remove-extension", name: "Remove Extension", cents: 5000, minutes: 30, group: "extend" },
  { key: "tips-extension", name: "Tips Extension", cents: 18800, minutes: 120, group: "extend" },
  { key: "overlay", name: "Overlay", cents: 5000, minutes: 45, group: "extend" },
  { key: "cateye", name: "Cateye", cents: 2000, minutes: 20, group: "effect" },
  { key: "powder", name: "墨镜粉 / 月光粉", cents: 5800, minutes: 30, group: "effect" },
  { key: "nail-art", name: "Nail art 设计", cents: null, minutes: 0, group: "custom" },
  { key: "cny", name: "CNY surcharge", cents: null, minutes: 0, group: "custom" },
  { key: "other", name: "Other charges", cents: null, minutes: 0, group: "custom" },
];

export const SERVICE_GROUPS: { id: ServiceGroup; label: string }[] = [
  { id: "base", label: "手脚" },
  { id: "extend", label: "卸甲 / 延长" },
  { id: "effect", label: "效果" },
  { id: "custom", label: "自己定价" },
];

export function serviceByKey(key: string): Service | undefined {
  return SERVICES.find((service) => service.key === key);
}
