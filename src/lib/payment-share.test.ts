import assert from "node:assert/strict";
import test from "node:test";
import { clipPayment } from "./payment-share.ts";

const ticket = {
  technicianId: "tech_yvonne",
  technicianName: "Yvonne、Yuki",
  subtotalCents: 10600,
  chargesCents: 0,
  totalCents: 10600,
  items: [
    { amountCents: 4800, kind: "service", technicianId: "tech_yvonne", technicianName: "Yvonne", label: "Mani" },
    { amountCents: 5800, kind: "service", technicianId: "tech_yuki", technicianName: "Yuki", label: "Pedi" },
  ],
};

test("keeps the whole receipt when nobody is filtered", () => {
  assert.equal(clipPayment(ticket, null), ticket);
});

test("keeps one artist's lines and amount on a shared receipt", () => {
  const share = clipPayment(ticket, "tech_yuki");
  assert.ok(share);
  assert.equal(share.totalCents, 5800);
  assert.deepEqual(share.items.map((item) => item.label), ["Pedi"]);
  assert.equal(share.technicianName, "Yuki");
});

test("keeps an older receipt that has no line artist", () => {
  const older = {
    technicianId: "tech_yuki",
    technicianName: "Yuki",
    subtotalCents: 4800,
    chargesCents: 0,
    totalCents: 4800,
    items: [{ amountCents: 4800, kind: "service", technicianId: null, technicianName: "", label: "Mani" }],
  };
  assert.equal(clipPayment(older, "tech_yuki")?.totalCents, 4800);
  assert.equal(clipPayment(older, "tech_yvonne"), null);
});
