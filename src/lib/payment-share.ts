type ShareItem = {
  amountCents: number;
  kind: string;
  technicianId: string | null;
  technicianName: string;
};

type SharePayment = {
  technicianId: string;
  technicianName: string;
  subtotalCents: number;
  chargesCents: number;
  totalCents: number;
  items: ShareItem[];
};

export function clipPayment<T extends SharePayment>(payment: T, technicianId: string | null): T | null {
  if (!technicianId) return payment;
  const split = payment.items.some((item) => item.technicianId);
  if (!split) return payment.technicianId === technicianId ? payment : null;
  const items = payment.items.filter((item) => item.technicianId === technicianId);
  if (items.length === 0) return null;
  let subtotalCents = 0;
  let chargesCents = 0;
  for (const item of items) {
    if (item.kind === "charge") chargesCents += item.amountCents;
    else subtotalCents += item.amountCents;
  }
  return {
    ...payment,
    technicianId,
    technicianName: items.find((item) => item.technicianName)?.technicianName ?? payment.technicianName,
    subtotalCents,
    chargesCents,
    totalCents: subtotalCents + chargesCents,
    items,
  };
}
