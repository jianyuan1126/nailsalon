export function resolveCharge(input: {
  manual: boolean;
  catalogCents: number | null;
  requestedCents?: number;
  allowOverride: boolean;
  snapshotCents?: number | null;
}): { cents: number } | { error: string } {
  if (input.manual || input.catalogCents == null) {
    if (input.requestedCents == null || input.requestedCents <= 0) return { error: "请填写价格" };
    return { cents: input.requestedCents };
  }
  const catalog = input.catalogCents;
  const requested = input.requestedCents;
  if (requested == null || requested === catalog) return { cents: catalog };
  if (input.allowOverride) return { cents: requested };
  if (input.snapshotCents != null && requested === input.snapshotCents) return { cents: requested };
  return { error: "只有管理员可以改价" };
}
