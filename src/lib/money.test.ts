import assert from "node:assert/strict";
import test from "node:test";
import { formatRM, parseRinggit } from "./money.ts";

test("formats whole ringgit and sen", () => {
  assert.equal(formatRM(4800), "RM48");
  assert.equal(formatRM(4850), "RM48.50");
  assert.equal(formatRM(16800), "RM168");
});

test("parses prices the counter will type", () => {
  assert.equal(parseRinggit("30"), 3000);
  assert.equal(parseRinggit("30.5"), 3050);
  assert.equal(parseRinggit("RM 20"), 2000);
  assert.equal(parseRinggit("abc"), null);
  assert.equal(parseRinggit("0"), null);
  assert.equal(parseRinggit("-5"), null);
  assert.equal(parseRinggit("10.999"), null);
});
