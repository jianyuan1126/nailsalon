import assert from "node:assert/strict";
import test from "node:test";
import { resolveCharge } from "./pricing.ts";

test("a catalog price is kept when nobody overrides it", () => {
  assert.deepEqual(resolveCharge({ manual: false, catalogCents: 4800, allowOverride: false }), { cents: 4800 });
  assert.deepEqual(
    resolveCharge({ manual: false, catalogCents: 4800, requestedCents: 4800, allowOverride: false }),
    { cents: 4800 },
  );
});

test("only an admin can charge a different catalog price", () => {
  assert.deepEqual(
    resolveCharge({ manual: false, catalogCents: 4800, requestedCents: 4000, allowOverride: true }),
    { cents: 4000 },
  );
  assert.deepEqual(
    resolveCharge({ manual: false, catalogCents: 5000, requestedCents: 4800, allowOverride: false, snapshotCents: 4800 }),
    { cents: 4800 },
  );
  const refused = resolveCharge({ manual: false, catalogCents: 4800, requestedCents: 4000, allowOverride: false });
  assert.equal("error" in refused, true);
});

test("a handwritten charge uses the amount typed at the counter", () => {
  assert.deepEqual(resolveCharge({ manual: true, catalogCents: null, requestedCents: 3000, allowOverride: false }), {
    cents: 3000,
  });
  const missing = resolveCharge({ manual: true, catalogCents: null, allowOverride: true });
  assert.equal("error" in missing, true);
});
