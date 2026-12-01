import assert from "node:assert/strict";
import test from "node:test";
import { hasSalonSession, passwordMatches, sessionToken } from "./salon-access.ts";

test("password match ignores timing of the raw string and rejects a different password", () => {
  assert.equal(passwordMatches("shop-secret", "shop-secret"), true);
  assert.equal(passwordMatches("shop-secret", "other-secret"), false);
});

test("session cookie is accepted only for the password that signed it", () => {
  const token = sessionToken("shop-secret");
  const request = new Request("http://localhost/api/dashboard", {
    headers: { cookie: `jiayi=${token}` },
  });
  assert.equal(hasSalonSession(request, "shop-secret"), true);
  assert.equal(hasSalonSession(request, "other-secret"), false);
  assert.equal(hasSalonSession(new Request("http://localhost/api/dashboard"), "shop-secret"), false);
});
