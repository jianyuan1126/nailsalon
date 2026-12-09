export const CUSTOMER_PAGE_SIZE = 40;

export function customerPagePath(query: string, cursor: string | null, limit = CUSTOMER_PAGE_SIZE): string {
  const params = new URLSearchParams({ limit: String(limit) });
  const trimmed = query.trim();
  if (trimmed) params.set("q", trimmed);
  if (cursor) params.set("cursor", cursor);
  return `/api/customers?${params}`;
}
