export const LABEL_COLORS = {
  green: "#3dae6a",
  rose: "#b76e79",
  blue: "#3d7ec4",
  amber: "#d3922a",
  violet: "#8b67b8",
} as const;

export type LabelColor = keyof typeof LABEL_COLORS;

export type ShopLabel = {
  id: string;
  name: string;
  color: LabelColor;
};

export function isLabelColor(value: string): value is LabelColor {
  return Object.prototype.hasOwnProperty.call(LABEL_COLORS, value);
}
