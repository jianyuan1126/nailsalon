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

export const BOOKMARK_COLORS = {
  green: "#3dae6a",
  rose: "#b76e79",
  blue: "#3d7ec4",
  amber: "#d3922a",
  violet: "#8b67b8",
  red: "#d23b3b",
} as const;

export type BookmarkColor = keyof typeof BOOKMARK_COLORS;

export type Bookmark = {
  id: string;
  name: string;
  color: BookmarkColor;
};

export function isBookmarkColor(value: string): value is BookmarkColor {
  return Object.prototype.hasOwnProperty.call(BOOKMARK_COLORS, value);
}
