import assert from "node:assert/strict";
import test from "node:test";
import { isAdmin } from "./access.ts";

test("admin and the cursor identity can manage the shop", () => {
  assert.equal(isAdmin("admin"), true);
  assert.equal(isAdmin(""), true);
  assert.equal(isAdmin("staff"), false);
});
