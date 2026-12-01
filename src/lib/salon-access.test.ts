import assert from "node:assert/strict";
import test from "node:test";
import { hashPassword, passwordChangeError, verifyPassword } from "./salon-access.ts";

test("a hashed password matches only the same password", () => {
  const stored = hashPassword("shop-secret");
  assert.equal(verifyPassword("shop-secret", stored), true);
  assert.equal(verifyPassword("other-secret", stored), false);
  assert.equal(verifyPassword("shop-secret", "not-a-hash"), false);
});

test("changing a password needs a match and a different new password", () => {
  assert.equal(passwordChangeError("old-pass", "new-pass", "new-pass"), null);
  assert.equal(passwordChangeError("old-pass", "short", "short"), "新密码至少 6 个字");
  assert.equal(passwordChangeError("old-pass", "new-pass", "other-1"), "两次新密码不一样");
  assert.equal(passwordChangeError("old-pass", "old-pass", "old-pass"), "新密码要和现用密码不一样");
});
