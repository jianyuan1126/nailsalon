import assert from "node:assert/strict";
import test from "node:test";
import { SERVICES, serviceByKey } from "./services.ts";

test("the counter menu matches the salon prices", () => {
  const price = (key: string) => serviceByKey(key)?.cents;
  assert.equal(price("mani"), 4800);
  assert.equal(price("man-mani"), 5800);
  assert.equal(price("pedi"), 5800);
  assert.equal(price("man-pedi"), 6800);
  assert.equal(price("gel-mani"), 8800);
  assert.equal(price("gel-pedi"), 9800);
  assert.equal(price("spa-gel-pedi"), 16800);
  assert.equal(price("remove-gel"), 2000);
  assert.equal(price("remove-extension"), 5000);
  assert.equal(price("tips-extension"), 18800);
  assert.equal(price("overlay"), 5000);
  assert.equal(price("cateye"), 2000);
  assert.equal(price("powder"), 5800);
  assert.equal(price("nail-art"), null);
  assert.equal(price("cny"), null);
  assert.equal(price("other"), null);
  assert.equal(SERVICES.length, 16);
  assert.equal(serviceByKey("mani")?.minutes, 45);
  assert.equal(serviceByKey("powder")?.name, "墨镜粉 / 月光粉");
  assert.equal(serviceByKey("nail-art")?.name, "Nail art 设计");
  assert.equal(serviceByKey("cny")?.name, "CNY surcharge");
  assert.equal(serviceByKey("other")?.name, "Other charges");
});
